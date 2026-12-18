export function SkeletonView() {
  return (
    <section className="stack" aria-busy="true" aria-label="Loading security view">
      <div className="skeleton skeleton-hero" />
      <div className="grid-4">
        <div className="skeleton skeleton-kpi" />
        <div className="skeleton skeleton-kpi" />
        <div className="skeleton skeleton-kpi" />
        <div className="skeleton skeleton-kpi" />
      </div>
      <div className="grid-2">
        <div className="skeleton skeleton-card" />
        <div className="skeleton skeleton-card" />
      </div>
    </section>
  );
}
