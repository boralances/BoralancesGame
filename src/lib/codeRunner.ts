export interface CodeRunResult {
  logs: string[];
  error?: string;
  durationMs: number;
}

function evalSimpleExpr(expr: string, vars: Record<string, string | number>): string {
  const trimmed = expr.trim();
  // f-string: f"hello {name}"
  const fMatch = trimmed.match(/^f["']([\s\S]*)["']$/);
  if (fMatch) {
    return fMatch[1].replace(/\{([^}]+)\}/g, (_, inner) => evalSimpleExpr(inner, vars));
  }
  // quoted string
  const strMatch = trimmed.match(/^["'`]([\s\S]*)["'`]$/);
  if (strMatch) return strMatch[1];

  // variable lookup
  if (Object.prototype.hasOwnProperty.call(vars, trimmed)) {
    return String(vars[trimmed]);
  }

  // simple numeric arithmetic with known vars
  const replaced = trimmed.replace(/\b[a-zA-Z_]\w*\b/g, (tok) =>
    Object.prototype.hasOwnProperty.call(vars, tok) ? String(vars[tok]) : tok
  );
  if (/^[\d\s+\-*/().%]+$/.test(replaced)) {
    try {
      const val = Function(`"use strict"; return (${replaced});`)();
      if (typeof val === 'number' && !Number.isNaN(val)) return String(val);
    } catch {
      // fall through
    }
  }
  return trimmed;
}

export function runCodeSnippet(
  language: 'python' | 'go' | 'javascript' | 'typescript' | 'cpp' | 'web' | 'html' | 'css',
  code: string
): CodeRunResult {
  const start = performance.now();
  const logs: string[] = [];

  try {
    if (language === 'javascript' || language === 'typescript' || language === 'web') {
      const fakeConsole = {
        log: (...args: unknown[]) => logs.push(args.map((a) => String(a)).join(' ')),
        warn: (...args: unknown[]) => logs.push(`[warn] ${args.map((a) => String(a)).join(' ')}`),
        error: (...args: unknown[]) => logs.push(`[error] ${args.map((a) => String(a)).join(' ')}`),
      };
      // Strip simple TS type annotations for quick execution
      const jsCode = code
        .replace(/:\s*(number|string|boolean|void|any)\b/g, '')
        .replace(/\bexport\s+/g, '');
      const fn = new Function('console', jsCode);
      fn(fakeConsole);
      if (logs.length === 0) logs.push('(Program finished with no console output)');
    } else if (language === 'python') {
      const vars: Record<string, string | number> = {};
      const lines = code.split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line || line.startsWith('#')) continue;

        const rangeMatch = line.match(/^for\s+(\w+)\s+in\s+range\((\d+)(?:,\s*(\d+))?\):$/);
        if (rangeMatch) {
          const iterVar = rangeMatch[1];
          const lo = rangeMatch[3] ? Number(rangeMatch[2]) : 0;
          const hi = rangeMatch[3] ? Number(rangeMatch[3]) : Number(rangeMatch[2]);
          const bodyLines: string[] = [];
          while (i + 1 < lines.length && /^\s+/.test(lines[i + 1])) {
            i++;
            bodyLines.push(lines[i].trim());
          }
          for (let n = lo; n < Math.min(hi, lo + 20); n++) {
            vars[iterVar] = n;
            for (const b of bodyLines) {
              const pm = b.match(/^print\(([\s\S]+)\)$/);
              if (pm) {
                logs.push(
                  pm[1]
                    .split(',')
                    .map((p) => evalSimpleExpr(p, vars))
                    .join(' ')
                );
              }
            }
          }
          continue;
        }

        const assignMatch = line.match(/^([a-zA-Z_]\w*)\s*=\s*(.+)$/);
        if (assignMatch && !line.startsWith('print(')) {
          const val = evalSimpleExpr(assignMatch[2], vars);
          vars[assignMatch[1]] = /^-?\d+(\.\d+)?$/.test(val) ? Number(val) : val;
          continue;
        }

        const printMatch = line.match(/^print\(([\s\S]+)\)$/);
        if (printMatch) {
          const out = printMatch[1]
            .split(',')
            .map((p) => evalSimpleExpr(p, vars))
            .join(' ');
          logs.push(out);
        }
      }
      if (logs.length === 0) logs.push('No supported print statements found. This simulator supports basic assignments and output.');
    } else if (language === 'go') {
      const vars: Record<string, string | number> = {};
      const lines = code.split(/\r?\n/);
      for (const raw of lines) {
        const line = raw.trim();
        if (!line || line.startsWith('//')) continue;
        const assign = line.match(/^(?:var\s+)?([a-zA-Z_]\w*)\s*:?=\s*(.+)$/);
        if (assign) {
          const val = evalSimpleExpr(assign[2], vars);
          vars[assign[1]] = /^-?\d+(\.\d+)?$/.test(val) ? Number(val) : val;
          continue;
        }
        const pr = line.match(/^fmt\.Print(?:ln|f)?\(([\s\S]+)\)$/);
        if (pr) {
          logs.push(
            pr[1]
              .split(',')
              .map((p) => evalSimpleExpr(p, vars))
              .join(' ')
          );
        }
      }
      if (logs.length === 0) logs.push('No supported print statements found. This simulator supports basic assignments and output.');
    } else if (language === 'cpp') {
      const vars: Record<string, string | number> = {};
      const lines = code.split(/\r?\n/);
      for (const raw of lines) {
        const line = raw.trim().replace(/;$/, '');
        if (!line || line.startsWith('//') || line.startsWith('#')) continue;
        const assign = line.match(
          /^(?:const\s+)?(?:int|int32|float|double|auto|std::string)\s+([a-zA-Z_]\w*)\s*=\s*(.+)$/
        );
        if (assign) {
          const cleaned = assign[2].replace(/f$/, '');
          const val = evalSimpleExpr(cleaned, vars);
          vars[assign[1]] = /^-?\d+(\.\d+)?$/.test(val) ? Number(val) : val;
          continue;
        }
        const coutMatch = line.match(/^std::cout\s*<<\s*([\s\S]+)$/);
        if (coutMatch) {
          const parts = coutMatch[1]
            .split('<<')
            .map((p) => p.trim())
            .filter((p) => p !== 'std::endl' && p !== '"\\n"')
            .map((p) => evalSimpleExpr(p, vars));
          logs.push(parts.join(''));
          continue;
        }
        const ueLog = line.match(/UE_LOG\([^,]+,\s*[^,]+,\s*TEXT\("([^"]+)"\)/);
        if (ueLog) {
          logs.push(`[UE_LOG] ${ueLog[1]}`);
        }
      }
      if (logs.length === 0) logs.push('No supported print statements found. This simulator supports basic assignments and output.');
    } else {
      logs.push('HTML/CSS preview updated live.');
    }

    return {
      logs,
      durationMs: Math.max(1, Math.round(performance.now() - start)),
    };
  } catch (err) {
    return {
      logs,
      error: err instanceof Error ? err.message : String(err),
      durationMs: Math.max(1, Math.round(performance.now() - start)),
    };
  }
}
