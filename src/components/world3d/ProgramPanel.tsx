'use client';

import { useImperativeHandle, useRef, useState, type Ref } from 'react';
import dynamic from 'next/dynamic';
import { Check, Copy, Redo2, Trash2, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { EmptyState } from '@/components/ui/Status';
import type { WorldAction } from '@/data/world3dLevels';
import { translateBlocks, type CodeLanguage } from '@/engines/world3d/blockProgram';
import type { World3DMode } from '@/store/useGameStore';
import { BlockList } from './BlockList';
import type { HeroCodeHandle } from './HeroCodeEditor';
import type { QuestPrograms } from './useQuestPrograms';

const Loading = ({ what }: { what: string }) => <div className="ui-well grid min-h-72 flex-1 place-items-center"><p className="ui-micro">Loading {what}</p></div>;

const HeroCodeEditor = dynamic(() => import('./HeroCodeEditor').then((m) => m.HeroCodeEditor), {
  ssr: false,
  loading: () => <Loading what="the code editor" />,
});
const World3DBlueprintEditor = dynamic(() => import('@/engines/world3d/World3DBlueprintEditor').then((m) => m.World3DBlueprintEditor), {
  ssr: false,
  loading: () => <Loading what="the graph" />,
});

export interface ProgramHandle {
  add: (type: WorldAction, count?: number) => void;
}

interface ProgramPanelProps {
  handle: Ref<ProgramHandle>;
  mode: World3DMode;
  programs: QuestPrograms;
  /** Locks everything that would change the program while it runs. */
  running: boolean;
  highlight: number;
  failed: boolean;
  /** Changes when the graph has to start over: another level or exercise. */
  graphKey: string;
  problem: { text: string; line?: number } | null;
  plan: WorldAction[];
  blocked: WorldAction[];
  fontSize: number;
  onRun: () => void;
  onTranslate: (to: CodeLanguage) => void;
  onGap: (pins: string) => void;
}

/** The program in the chosen mode, with the tools that belong to it. */
export function ProgramPanel({ handle, mode, programs, running, highlight, failed, graphKey, problem, plan, blocked, fontSize, onRun, onTranslate, onGap }: ProgramPanelProps) {
  const { blocks, setBlocks, history, undo, redo, code, setCode, translated, setTranslated, graph: drawn, setGraph, addNode } = programs;
  const editor = useRef<HeroCodeHandle>(null);
  const graph = useRef<((type: WorldAction) => void) | null>(null);
  const [copied, setCopied] = useState(false);
  const language: CodeLanguage | null = mode === 'python' || mode === 'js' ? mode : null;

  useImperativeHandle(handle, () => ({
    add(type, count = 1) {
      // While an editor is still loading, the command goes to the end of its program.
      if (language) {
        const text = translateBlocks([{ id: '', type, count }], language).trimEnd();
        if (editor.current) editor.current.insert(text);
        else setCode(language, (code[language].trim() ? code[language].trimEnd() + '\n' : '') + text);
      } else if (mode === 'blueprints') (graph.current ?? addNode)(type);
      else setBlocks((prev) => [...prev, { id: `blk-${Date.now()}-${Math.random()}`, type, count }]);
    },
  }), [language, mode, setBlocks, code, setCode, addNode]);

  if (language) {
    const text = code[language];
    const copy = async () => {
      try {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      } catch {
        /* The browser refused; the text is still in the editor. */
      }
    };
    const fromBlocks = translated?.language === language;
    return (
      <div className="flex flex-1 flex-col gap-2">
        <div className="flex min-h-8 flex-wrap items-center gap-x-2 gap-y-1">
          <p role="status" className="flex-[1_1_220px] text-[13px] text-ink-2">
            {fromBlocks ? 'Translated from your blocks. It runs the same actions.' : 'Commands above go in at the cursor.'}
          </p>
          <span className="ml-auto flex items-center gap-1">
            {fromBlocks && translated.replaced && (
              <Button variant="ghost" size="sm" disabled={running} onClick={() => { setCode(language, translated.replaced); setTranslated(null); }}>Bring back my old code</Button>
            )}
            <Button variant="ghost" size="sm" icon={copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />} onClick={copy}>{copied ? 'Copied' : 'Copy'}</Button>
          </span>
        </div>
        <HeroCodeEditor
          key={language}
          handle={editor}
          language={language}
          value={text}
          onChange={(next) => setCode(language, next)}
          onRun={onRun}
          fontSize={fontSize}
          activeLine={highlight}
          failed={failed}
          error={problem?.line ? { line: problem.line, message: problem.text.replace(/^Line \d+: /, '') } : null}
          plan={plan}
          blocked={blocked}
        />
      </div>
    );
  }

  if (mode === 'blueprints') return <World3DBlueprintEditor key={graphKey} activeIndex={highlight} onGap={onGap} initial={drawn} onGraphChange={setGraph} addRef={graph} />;

  return (
    <div className="flex flex-1 flex-col gap-2">
      <div className="flex flex-wrap items-center gap-1">
        <IconButton label="Undo" disabled={!history.past.length || running} onClick={undo}><Undo2 aria-hidden="true" /></IconButton>
        <IconButton label="Redo" disabled={!history.future.length || running} onClick={redo}><Redo2 aria-hidden="true" /></IconButton>
        <IconButton label="Clear" disabled={!blocks.length || running} onClick={() => setBlocks(() => [])}><Trash2 aria-hidden="true" /></IconButton>
        <span role="group" aria-label="Translate blocks" className="ml-auto flex items-center gap-1.5">
          <span className="text-[13px] text-ink-2">Translate to</span>
          {(['python', 'js'] as const).map((to) => (
            <Button key={to} size="sm" disabled={!blocks.length || running} onClick={() => onTranslate(to)}>{to === 'python' ? 'Python' : 'JS'}</Button>
          ))}
        </span>
      </div>
      <div className="ui-well min-h-36 grow p-2 lg:shrink-0 lg:basis-36 lg:overflow-y-auto">
        {blocks.length ? (
          <BlockList blocks={blocks} activeIndex={highlight} failed={failed} onChange={setBlocks} />
        ) : (
          <EmptyState title="Your program is empty" className="h-full py-5!">Choose a command above to begin. Step runs one action at a time.</EmptyState>
        )}
      </div>
    </div>
  );
}
