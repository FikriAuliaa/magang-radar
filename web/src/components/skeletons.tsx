export function ListSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="grid gap-3 md:grid-cols-2" aria-busy="true" aria-label="Memuat">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="bg-muted h-36 animate-pulse rounded-xl" />
      ))}
    </div>
  );
}

export function BlockSkeleton({ className = "h-64" }: { className?: string }) {
  return (
    <div
      className={`bg-muted animate-pulse rounded-xl ${className}`}
      aria-busy="true"
      aria-label="Memuat"
    />
  );
}
