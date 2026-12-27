import { useCallback, useEffect, useMemo, useState } from 'react';
import type { World3DLevel, WorldAction } from '@/data/world3dLevels';
import type { CodeLanguage } from '@/engines/world3d/blockProgram';
import { compileBlocks, type BlockInstruction } from '@/engines/world3d/commandCompiler';
import { appendAction, chainActions, EMPTY_GRAPH, type QuestGraph } from '@/engines/world3d/questGraph';
import type { World3DMode } from '@/store/useGameStore';
import { compileHero, type HeroCompile } from './heroCode';

interface History {
  past: BlockInstruction[][];
  now: BlockInstruction[];
  future: BlockInstruction[][];
}
const EMPTY: History = { past: [], now: [], future: [] };

/** The four programs of one level: blocks with undo, Python, JavaScript and the graph. */
export function useQuestPrograms(level: World3DLevel, mode: World3DMode) {
  const [history, setHistory] = useState(EMPTY);
  const [code, setCodes] = useState({ python: level.starterPython, js: level.starterJs });
  // Tagged with its level, because the next level's graph mounts before the effect below clears this.
  const [drawn, setDrawn] = useState<{ level: World3DLevel; graph: QuestGraph }>({ level, graph: EMPTY_GRAPH });
  const graph = drawn.level === level ? drawn.graph : EMPTY_GRAPH;
  const nodes = useMemo(() => chainActions(graph), [graph]);
  const setGraph = useCallback((next: QuestGraph) => setDrawn({ level, graph: next }), [level]);
  const addNode = useCallback((type: WorldAction) => setDrawn((old) => ({ level, graph: appendAction(old.level === level ? old.graph : EMPTY_GRAPH, type) })), [level]);
  /** Code replaced by the last translation, so it can be brought back. */
  const [translated, setTranslated] = useState<{ language: CodeLanguage; replaced: string } | null>(null);
  const blocks = history.now;

  useEffect(() => {
    setHistory(EMPTY);
    setCodes({ python: level.starterPython, js: level.starterJs });
    setTranslated(null);
  }, [level]);

  const setBlocks = useCallback(
    (update: (prev: BlockInstruction[]) => BlockInstruction[]) => setHistory((h) => ({ past: [...h.past.slice(-49), h.now], now: update(h.now), future: [] })),
    []
  );
  const setCode = useCallback((language: CodeLanguage, text: string) => setCodes((old) => ({ ...old, [language]: text })), []);

  const compiled = useMemo<HeroCompile>(() => {
    if (mode === 'blocks') return compileBlocks(blocks);
    if (mode === 'blueprints') return { actions: nodes };
    return compileHero(code[mode], mode);
  }, [mode, blocks, code, nodes]);

  const signature = useMemo(() => {
    const program = mode === 'blocks' ? blocks.map((b) => b.type + '*' + (b.count ?? 1)).join() : mode === 'blueprints' ? nodes.join() : code[mode];
    return mode + ':' + program;
  }, [mode, blocks, code, nodes]);

  return {
    blocks, setBlocks, history, code, setCode, graph, setGraph, addNode, translated, setTranslated, compiled, signature,
    dirty: blocks.length > 0 || graph.nodes.length > 1 || !!code.python.trim() || !!code.js.trim(),
    undo: () => setHistory((h) => ({ now: h.past.at(-1)!, past: h.past.slice(0, -1), future: [h.now, ...h.future] })),
    redo: () => setHistory((h) => ({ now: h.future[0], past: [...h.past, h.now], future: h.future.slice(1) })),
  };
}

export type QuestPrograms = ReturnType<typeof useQuestPrograms>;
