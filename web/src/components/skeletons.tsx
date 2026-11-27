export function ListSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <div className="max-w-3xl space-y-6" aria-busy="true" aria-label="Memuat">
      <div className="bg-muted h-8 w-2/3 animate-pulse rounded" />
      <div className="border-t">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="flex gap-4 border-b py-4">
            <div className="bg-muted h-4 w-8 animate-pulse rounded" />
            <div className="flex-1 space-y-2">
              <div className="bg-muted h-4 w-2/3 animate-pulse rounded" />
              <div className="bg-muted h-3 w-1/3 animate-pulse rounded" />
            </div>
          </div>
        ))}
      </div>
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
