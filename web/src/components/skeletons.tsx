export function ListSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="divide-y rounded-lg border" aria-busy="true" aria-label="Memuat">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex gap-4 px-5 py-4">
          <div className="bg-muted h-5 w-8 animate-pulse rounded" />
          <div className="flex-1 space-y-2">
            <div className="bg-muted h-4 w-2/3 animate-pulse rounded" />
            <div className="bg-muted h-3 w-1/2 animate-pulse rounded" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function BlockSkeleton({ className = "h-64" }: { className?: string }) {
  return (
    <div
      className={`bg-muted animate-pulse rounded-lg ${className}`}
      aria-busy="true"
      aria-label="Memuat"
    />
  );
}
