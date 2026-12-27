import type { IdeFile } from './workspace';

/** One page from the open HTML tab (or the first one) and every CSS and JS tab, in tab order. */
export function buildPage(files: IdeFile[], active: IdeFile): string {
  const ending = (end: string) => files.filter((file) => file.name.toLowerCase().endsWith(end));
  const page = pageOf(files, active);
  const hook = function () {
    const send = (kind: string, args: unknown[], at?: object) => {
      const text = args.map((v) => {
        try { return typeof v === 'object' ? JSON.stringify(v) : String(v); } catch { return '[object]'; }
      }).join(' ');
      parent.postMessage({ channel: 'ide-output', kind, text, ...at }, '*');
    };
    console.log = (...a) => send('log', a);
    console.warn = (...a) => send('warn', a);
    console.error = (...a) => send('error', a);
    window.onerror = (message, file, line, column) => send('crash', [message], { file, line, column });
    window.onunhandledrejection = (e) => {
      const place = /([\w.-]+\.js):(\d+):(\d+)/.exec(String(e.reason?.stack));
      send('crash', [String(e.reason)], place ? { file: place[1], line: +place[2], column: +place[3] } : {});
    };
    window.onload = () => send('ready', []);
  };
  // sourceURL makes the browser report errors with the tab's name and its own line numbers.
  const scripts = ending('.js').map((file) => JSON.stringify(`${file.content}\n//# sourceURL=${file.name}`).replaceAll('<', '\\u003c'));
  return '<!doctype html><meta charset="utf-8"><script>(' + hook.toString() + ')();</script>' +
    '<style>' + ending('.css').map((file) => file.content).join('\n') + '</style><body>' + (page?.content ?? '') +
    '<script>for(const code of [' + scripts.join(',') + ']){const s=document.createElement("script");s.textContent=code;document.body.append(s)}</script>';
}

/** The HTML tab a run shows: the open one, or the first. */
export const pageOf = (files: IdeFile[], active: IdeFile): IdeFile | undefined => {
  const pages = files.filter((file) => file.name.toLowerCase().endsWith('.html'));
  return pages.includes(active) ? active : pages[0];
};
