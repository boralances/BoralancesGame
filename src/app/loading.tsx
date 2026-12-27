/** Fills the viewport, so swapping in the real page never moves the layout. */
export default function Loading() {
  return (
    <div role="status" aria-label="Loading page" className="min-h-dvh">
      <div className="h-15 border-b border-line-subtle bg-surface-1" />
      <div className="ui-page space-y-5">
        <div className="kc-shimmer h-9 w-56 rounded-control" />
        <div className="kc-shimmer h-40 rounded-card" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => <div key={i} className="kc-shimmer h-44 rounded-card" />)}
        </div>
      </div>
    </div>
  );
}
