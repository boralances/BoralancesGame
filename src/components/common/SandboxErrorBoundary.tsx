'use client';

import React from 'react';
import { RotateCcw, TriangleAlert } from 'lucide-react';
import { Button, buttonClass } from '@/components/ui/Button';

interface Props {
  /** What stopped, in the player's words: "Blender viewport". */
  label: string;
  /** False where there is no dashboard to return to, such as the standalone IDE file. */
  homeLink?: boolean;
  children: React.ReactNode;
}
interface State {
  problem: string | null;
  nonce: number;
}

/** How long three.js gets to restore a lost context before we offer a restart. */
const RESTORE_GRACE_MS = 1200;

function contextStillLost(canvas: HTMLCanvasElement): boolean {
  const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
  return !gl || gl.isContextLost();
}

/**
 * Contains engine crashes. Only the sandbox remounts on restart, so the surrounding page
 * (contract, stage, filters) keeps its state.
 */
export class SandboxErrorBoundary extends React.Component<Props, State> {
  state: State = { problem: null, nonce: 0 };
  private host = React.createRef<HTMLDivElement>();
  private timer: ReturnType<typeof setTimeout> | undefined;

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { problem: error instanceof Error ? error.message : String(error) };
  }

  componentDidMount() {
    // webglcontextlost does not bubble, so listen in the capture phase.
    this.host.current?.addEventListener('webglcontextlost', this.onContextLost, true);
  }

  componentWillUnmount() {
    clearTimeout(this.timer);
    this.host.current?.removeEventListener('webglcontextlost', this.onContextLost, true);
  }

  private onContextLost = (event: Event) => {
    const canvas = event.target as HTMLCanvasElement;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      // R3F drops the context of canvases it has already unmounted. That is not a crash.
      if (canvas.isConnected && contextStillLost(canvas))
        this.setState({ problem: 'The graphics context was lost. The browser may be low on video memory.' });
    }, RESTORE_GRACE_MS);
  };

  private restart = () => this.setState(({ nonce }) => ({ problem: null, nonce: nonce + 1 }));

  render() {
    const { problem, nonce } = this.state;
    return (
      <div ref={this.host} className="w-full h-full min-h-0 min-w-0">
        {problem === null ? (
          <React.Fragment key={nonce}>{this.props.children}</React.Fragment>
        ) : (
          <div role="alert" className="flex h-full min-h-64 w-full flex-col items-center justify-center gap-5 bg-canvas p-6 text-center">
            <TriangleAlert className="size-8 text-warn" aria-hidden />
            <div>
              <h2 className="ui-title">{this.props.label} stopped</h2>
              <p className="ui-body mt-1 max-w-md break-words">{problem}</p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="primary" icon={<RotateCcw />} onClick={this.restart} className="min-h-10">Restart sandbox engine</Button>
              {this.props.homeLink !== false && (
                <a href="/" target="_top" className={buttonClass('secondary', 'md', 'min-h-10')}>Return to dashboard</a>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }
}
