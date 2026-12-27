import type { Monaco } from '@monaco-editor/react';
import type * as MonacoTypes from 'monaco-editor';
import type { CodeLanguage } from '@/engines/world3d/blockProgram';
import { HERO_SNIPPETS, heroCommands, type HeroCommand } from './heroCode';

/**
 * Python and JavaScript under names of their own. The IDE keeps the real ones, so its suggestions and the
 * quest's never meet, and a level does not have to start the TypeScript worker.
 */
export const HERO_LANGUAGE: Record<CodeLanguage, string> = { python: 'hero-python', js: 'hero-js' };

const NAMES: Record<CodeLanguage, string> = { python: 'Python', js: 'JavaScript' };
const defined = new WeakSet<object>();

const pairs = (list: string[]) => list.map((p) => ({ open: p[0], close: p[1] }));

function grammar(language: CodeLanguage): MonacoTypes.languages.IMonarchLanguage {
  const python = language === 'python';
  return {
    defaultToken: '',
    commands: heroCommands(language).map((c) => c.name),
    control: python ? ['for', 'in', 'while', 'if', 'elif', 'else', 'return', 'pass', 'break', 'continue'] : ['for', 'of', 'in', 'while', 'do', 'if', 'else', 'return', 'break', 'continue'],
    storage: python ? ['def', 'and', 'or', 'not'] : ['const', 'let', 'var', 'function', 'new', 'typeof'],
    constants: python ? ['True', 'False', 'None'] : ['true', 'false', 'null', 'undefined'],
    tokenizer: {
      root: [
        [python ? /#.*$/ : /\/\/.*$/, 'comment'],
        ...(python ? [] : ([[/\/\*/, 'comment', '@comment']] as MonacoTypes.languages.IMonarchLanguageRule[])),
        [/"(?:\\.|[^"\\])*"?|'(?:\\.|[^'\\])*'?|`(?:\\.|[^`\\])*`?/, 'string'],
        [/\d+(?:\.\d+)?/, 'number'],
        [/[a-zA-Z_$][\w$]*/, { cases: { hero: 'variable.language', range: 'function', '@commands': 'function', '@control': 'keyword.control', '@storage': 'storage', '@constants': 'constant', '@default': 'identifier' } }],
        [/[()[\]{}]/, '@brackets'],
        [/[.,;:]/, 'delimiter'],
        [/[-+*/%<>=!&|?]+/, 'operator'],
      ],
      comment: [[/\*\//, 'comment', '@pop'], [/[^*]+|\*/, 'comment']],
    },
  };
}

/** Pass as `beforeMount`, after the theme. Defining a language twice would load its grammar twice. */
export function defineHeroLanguages(monaco: Monaco): void {
  if (defined.has(monaco.languages)) return;
  defined.add(monaco.languages);
  for (const language of ['python', 'js'] as const) {
    const id = HERO_LANGUAGE[language];
    const python = language === 'python';
    monaco.languages.register({ id, aliases: [NAMES[language]] });
    monaco.languages.setMonarchTokensProvider(id, grammar(language));
    monaco.languages.setLanguageConfiguration(id, {
      comments: { lineComment: python ? '#' : '//' },
      brackets: [['(', ')'], ['[', ']'], ['{', '}']],
      autoClosingPairs: pairs(['()', '[]', '{}', '""', "''"]),
      surroundingPairs: pairs(['()', '[]', '{}', '""', "''"]),
      onEnterRules: python ? [{ beforeText: /:\s*(#.*)?$/, action: { indentAction: monaco.languages.IndentAction.Indent } }] : [],
    });
  }
}

const docs = ({ help }: HeroCommand, call: string, language: CodeLanguage) => ({ value: `${help}\n\n\`\`\`${HERO_LANGUAGE[language]}\n${call}\n\`\`\`` });
const callOf = (command: HeroCommand, language: CodeLanguage) =>
  `hero.${command.name}(${command.type === 'move' ? 3 : ''})${language === 'js' ? ';' : ''}`;

/** Suggestions and hover help while a quest editor is open. Call the result when it closes. */
export function provideHeroHelp(monaco: Monaco, language: CodeLanguage, levelFirst: () => ReadonlySet<string>, blocked: () => ReadonlySet<string>): () => void {
  const id = HERO_LANGUAGE[language];
  const commands = heroCommands(language);
  const { CompletionItemKind, CompletionItemInsertTextRule } = monaco.languages;

  const suggestions = monaco.languages.registerCompletionItemProvider(id, {
    triggerCharacters: ['.'],
    provideCompletionItems(model: MonacoTypes.editor.ITextModel, position: MonacoTypes.Position) {
      const before = model.getValueInRange({ startLineNumber: position.lineNumber, startColumn: 1, endLineNumber: position.lineNumber, endColumn: position.column });
      const word = model.getWordUntilPosition(position);
      const range = { startLineNumber: position.lineNumber, endLineNumber: position.lineNumber, startColumn: word.startColumn, endColumn: word.endColumn };
      if ((language === 'python' ? /#/ : /\/\//).test(before)) return { suggestions: [] };
      if (/\bhero\s*\.\s*\w*$/.test(before)) {
        const first = levelFirst();
        const off = blocked();
        return {
          suggestions: commands
            .filter((c) => !off.has(c.type))
            .map((c, i) => ({
              label: { label: c.name, description: first.has(c.type) ? 'This level' : c.label },
              kind: CompletionItemKind.Method,
              detail: c.signature,
              documentation: docs(c, callOf(c, language), language),
              insertText: c.insert,
              insertTextRules: CompletionItemInsertTextRule.InsertAsSnippet,
              sortText: (first.has(c.type) ? '0' : '1') + String(i).padStart(2, '0'),
              range,
            })),
        };
      }
      if (/\.\s*\w*$/.test(before)) return { suggestions: [] };
      return {
        suggestions: HERO_SNIPPETS[language].map((s, i) => ({
          label: s.label,
          kind: s.label === 'hero' ? CompletionItemKind.Variable : CompletionItemKind.Snippet,
          detail: s.detail,
          documentation: s.help,
          insertText: s.insert,
          insertTextRules: CompletionItemInsertTextRule.InsertAsSnippet,
          sortText: String(i),
          range,
        })),
      };
    },
  });

  const hover = monaco.languages.registerHoverProvider(id, {
    provideHover(model: MonacoTypes.editor.ITextModel, position: MonacoTypes.Position) {
      const word = model.getWordAtPosition(position);
      if (!word) return null;
      const range = new monaco.Range(position.lineNumber, word.startColumn, position.lineNumber, word.endColumn);
      if (word.word === 'hero') return { range, contents: [{ value: `**hero**\n\n${HERO_SNIPPETS[language][0].help}` }] };
      const command = commands.find((c) => c.name === word.word);
      return command ? { range, contents: [{ value: `**${command.signature}**` }, docs(command, callOf(command, language), language)] } : null;
    },
  });

  return () => {
    suggestions.dispose();
    hover.dispose();
  };
}
