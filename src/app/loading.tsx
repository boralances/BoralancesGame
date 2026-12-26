/** Fills the viewport, so swapping in the real page never moves the layout. */
export default function Loading() {
  return (
    <div role="status" aria-label="Loading page" className="min-h-dvh bg-[#070a14]">
      <div className="h-14 border-b border-white/10 bg-[#0b111f]" />
      <div className="max-w-7xl mx-auto px-5 pt-6 space-y-5">
        <div className="kc-shimmer h-9 w-56 rounded-lg" />
        <div className="kc-shimmer h-40 rounded-2xl" />
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[0, 1, 2].map((i) => <div key={i} className="kc-shimmer h-44 rounded-2xl" />)}
        </div>
      </div>
    </div>
  );
}
