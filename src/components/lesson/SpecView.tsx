'use client';

import React from 'react';
import { nextModelStep } from '@/data/lessons/assist';
import { codePattern } from '@/data/lessons/codeAssist';
import { describeValues, graphReference, levelMap, nextGraphStep, wireLabel } from '@/data/lessons/graphAssist';
import { inspectorXyz, partDetails, shapeName } from '@/data/lessons/partSpec';
import type { BlenderChallenge, BlueprintChallenge, CodingChallenge, LessonChallenge } from '@/data/lessons/types';

/** Tier 2: the finished result described exactly, for the learner to build. */
export function SpecView({ challenge }: { challenge: LessonChallenge }) {
  if (challenge.track === 'blender') return <PartTable challenge={challenge} />;
  if (challenge.track === 'blueprints') return <GraphSpec challenge={challenge} />;
  if (challenge.track === 'coding') return <CodeSpec challenge={challenge} />;
  return null;
}

function OneWay({ message }: { message?: string }) {
  return <p>{message ? `When this step is done: ${message}` : 'This step is already complete.'}</p>;
}

function PartTable({ challenge }: { challenge: BlenderChallenge }) {
  const parts = challenge.initialScene?.guide;
  if (!parts?.length) return <OneWay message={challenge.initialScene && nextModelStep(challenge, challenge.initialScene)?.message} />;
  return (
    <div className="help-table">
      <table>
        <caption className="sr-only">Parts of the finished model</caption>
        <thead><tr><th scope="col">Part</th><th scope="col">Position XYZ</th><th scope="col">Scale XYZ</th></tr></thead>
        <tbody>
          {parts.map((p) => (
            <React.Fragment key={p.id}>
              <tr>
                <th scope="row">{p.name}<small>{shapeName(p.type)}</small></th>
                <td>{inspectorXyz(p.position).join(', ')}</td>
                <td>{inspectorXyz(p.scale).join(', ')}</td>
              </tr>
              {partDetails(p).length > 0 && <tr className="help-details"><td colSpan={3}>{partDetails(p).join(', ')}</td></tr>}
            </React.Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const TILES: Record<string, string> = { S: 'Start', F: 'Portal', '.': 'Floor', '*': 'Crystal', '~': 'Gap', '#': 'Wall', '>': 'Slide' };

function GraphSpec({ challenge }: { challenge: BlueprintChallenge }) {
  const ref = graphReference(challenge);
  if (!ref) return <OneWay message={nextGraphStep(challenge, { nodes: challenge.initialNodes ?? [], edges: challenge.initialEdges ?? [] }).message} />;
  const level = levelMap(challenge);
  return (
    <>
      <h4>Nodes</h4>
      <ul>{ref.nodes.map((n) => { const values = describeValues(ref, n); return <li key={n.id}><b>{n.data.title}</b>{values && `: ${values}`}</li>; })}</ul>
      {ref.edges.length > 0 && <><h4>Wires</h4><ul>{ref.edges.map((e) => <li key={e.id}>{wireLabel(ref, e)}</li>)}</ul></>}
      {level && <><h4>One course that works</h4><p>{Array.from(String(level), (t) => TILES[t] ?? t).join(' → ')}</p></>}
    </>
  );
}

function CodeSpec({ challenge }: { challenge: CodingChallenge }) {
  const { guide } = challenge.initialFile;
  return (
    <>
      {guide && <p>{guide}</p>}
      <h4>{challenge.solution ? 'Pattern. Replace each … with your own code.' : 'What the code looks like afterwards'}</h4>
      <pre tabIndex={0}>{codePattern(challenge)}</pre>
    </>
  );
}
