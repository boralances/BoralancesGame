import { PYTHON_START, runWorker, TYPESCRIPT_BUILD, type RunError, type Runtime } from '@/lib/codeRunner';
import { parseDiagnostics, splitRunError } from '@/lib/diagnostics';
import { instrumentPython } from '@/components/ide/instrumentPython';
import { instrumentScript } from '@/components/ide/instrumentScript';
import { PYTHON_RECORDER } from '@/components/ide/pythonRecorder';
import { makeRecorder } from '@/components/ide/traceRecorder';
import { MAX_STEPS, type RawStep, type Snap, type TraceStep } from '@/components/ide/traceTypes';

export type TraceLanguage = 'python' | 'javascript' | 'typescript';

export interface Trace {
  steps: TraceStep[];
  /** Everything the program printed. */
  text: string;
  /** `limit`: stopped after MAX_STEPS. `time`: stopped by the time limit. */
  ending: 'done' | 'error' | 'limit' | 'time';
  /** The engine's report when `ending` is `error` or `time`. */
  report: string;
  /** The program ran, but could not be split into lines. */
  whole: boolean;
}

export const canTrace = (language: string): language is TraceLanguage =>
  language === 'python' || language === 'javascript' || language === 'typescript';

const COMMON = `let sent=0;const printed=()=>{const more=text.slice(sent);sent=text.length;return more};
const full=()=>{note({full:true});postMessage({channel:'kc-exit',text})};
const whole=()=>{note({whole:true});note({kind:'line',line:1,frame:0,stack:[['program',1]],scopes:[],more:printed()})};
const after=kind=>note({kind,line:1,frame:0,stack:[['program',1]],scopes:[],more:printed()});`;

/** Built on first use, because it holds the source text of two functions. */
const scriptBody = () => `${COMMON}
if(extra.typescript)globalThis.exports={};
${TYPESCRIPT_BUILD}
const [plain,plainPlace]=extra.typescript?build(code):[code,samePlace];
await compileJS(plain,plainPlace);
const recorder=(${makeRecorder.toString()})({max:extra.max,printed,send:note,full});
globalThis.__kc_recorder=recorder;
let traced;
try{
 const made=(${instrumentScript.toString()})(ts,code,extra.typescript);
 const [js,place]=extra.typescript?build(made.code):[made.code,samePlace];
 await compileJS(js,place);
 traced=[js,(line,column)=>{const at=place(line,column);return at&&made.back(at[0],at[1])}];
}catch{}
if(traced){
 try{await execJS(...traced)}catch(e){recorder.fail();throw e}
 recorder.finish();
}else{
 whole();
 try{await execJS(plain,plainPlace)}catch(e){after('error');throw e}
 after('end');
}`;

const PYTHON_BODY = `${COMMON}
${PYTHON_START}
const compiles=source=>{try{mp.runPython('compile('+JSON.stringify(source)+',"<stdin>","exec")');return true}catch{return false}};
const made=extra.made;
if(!compiles(code)){
 // The engine's own report of a syntax error is the clearest one.
 try{mp.runPython(code)}catch(e){throw report(e)}
}
if(made&&compiles(made.code)){
 let count=0;
 mp.registerJsModule('_kc_js',{post:json=>{
  const [kind,line,frame,stack,scopes,returned]=JSON.parse(json);
  note({kind,line,frame,stack,scopes,returned:returned??undefined,more:printed()});
  if(++count<extra.max||kind!=='line')return false;
  full();
  return true;
 }});
 mp.runPython('def _kc_setup():\\n space={"__name__":"kc"}\\n exec(compile('+JSON.stringify(${JSON.stringify(PYTHON_RECORDER)})+',"kc","exec"),space)\\n made=space["_Recorder"]()\\n made.names='+JSON.stringify(made.names)+'\\n made.program=globals()\\n globals()["'+made.recorder+'"]=made\\n_kc_setup()\\ndel _kc_setup');
 const tell=name=>{try{mp.runPython(made.recorder+'.'+name+'()')}catch{}};
 try{mp.runPython(made.code)}catch(e){flush();tell('fail');throw report(e)}
 flush();
 tell('finish');
}else{
 whole();
 try{mp.runPython(code)}catch(e){flush();after('error');throw report(e)}
 flush();
 after('end');
}`;

const isText = (value: unknown): value is string => typeof value === 'string';
const isNumber = (value: unknown): value is number => typeof value === 'number';
const pairs = (value: unknown, check: (item: unknown) => boolean): boolean =>
  Array.isArray(value) && value.every((pair) => Array.isArray(pair) && isText(pair[0]) && check(pair[1]));
const isSnap = (value: unknown): value is Snap =>
  Array.isArray(value) && isText(value[0]) && isText(value[1]) && (value[2] == null || pairs(value[2], isSnap)) && (value[3] == null || isNumber(value[3]));

/** The program can post messages of its own, so only complete steps are taken. */
function isStep(value: unknown): value is RawStep {
  const step = value as RawStep;
  return (
    !!step && ['line', 'end', 'error'].includes(step.kind) && isNumber(step.line) && isNumber(step.frame) && isText(step.more) &&
    pairs(step.stack, isNumber) && step.stack.length > 0 && pairs(step.scopes, (list) => pairs(list, isSnap)) &&
    (step.returned == null || pairs([step.returned], isSnap))
  );
}

/** Leads the line numbers of a Python report back to the learner's code and drops the recorder's own frames. */
function originalReport(report: string, lines: number[]): string {
  return report
    .replace(/^ {2}File "kc".*\n/gm, '')
    .replace(/^( {2}File "<stdin>", line )(\d+)/gm, (_, start: string, line: string) => start + (lines[Number(line)] ?? line));
}

export interface TraceOptions {
  stdin?: string;
  signal?: AbortSignal;
  /** Python prints the answers it reads, as a terminal does. */
  terminal?: boolean;
}

/** Runs a program once, in the worker, and records every line. Rejects only when it is stopped or cannot start. */
export async function traceProgram(language: TraceLanguage, code: string, { stdin = '', signal, terminal = false }: TraceOptions = {}): Promise<Trace> {
  const steps: TraceStep[] = [];
  let text = '';
  let limited = false;
  let whole = false;
  const note = (data: unknown) => {
    const flags = data as { full?: boolean; whole?: boolean } | null;
    if (flags?.full === true) limited = true;
    else if (flags?.whole === true) whole = true;
    // One step more than the limit: the end or the error.
    else if (isStep(data) && steps.length <= MAX_STEPS) {
      const { more, ...step } = data;
      text += more;
      steps.push({ ...step, out: text.length });
    }
  };
  const python = language === 'python';
  const made = python ? instrumentPython(code) : null;
  const input = { code, stdin, terminal, extra: python ? { made, max: MAX_STEPS } : { typescript: language === 'typescript', max: MAX_STEPS } };
  // Both script languages need the TypeScript parser.
  const runtime: Runtime = python ? 'python' : 'typescript';
  try {
    const all = await runWorker(runtime, python ? PYTHON_BODY : scriptBody(), input, signal, note);
    return { steps, text: all, ending: limited ? 'limit' : 'done', report: '', whole };
  } catch (error) {
    if (signal?.aborted) throw error;
    if (/^Time limit reached/.test((error as Error).message)) return { steps, text, ending: 'time', report: (error as Error).message, whole };
    const { stdout, report } = splitRunError(language, error as RunError);
    const shown = made && !whole ? originalReport(report, made.lines) : report;
    const last = steps.at(-1);
    if (last?.kind === 'error') {
      const line = parseDiagnostics(language, shown, code)[0]?.line;
      if (line) {
        last.line = line;
        last.stack = [[last.stack[0][0], line], ...last.stack.slice(1)];
      }
    }
    return { steps, text: stdout, ending: 'error', report: shown, whole };
  }
}
