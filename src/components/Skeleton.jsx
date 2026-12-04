function Skeleton({ variant = 'table', rows = 5, columns = 8, className = '' }) {
  if (variant === 'cards') {
    return (
      <div
        aria-label="Loading content"
        aria-busy="true"
        className={`grid grid-cols-2 gap-3 lg:grid-cols-4 ${className}`}
      >
        {Array.from({ length: rows }, (_, index) => (
          <div
            key={index}
            className="animate-pulse rounded-2xl border border-slate-200 bg-white p-4 sm:p-5"
          >
            <div className="flex items-center justify-between">
              <div className="h-3 w-24 rounded bg-slate-200" />
              <div className="size-9 rounded-xl bg-slate-100" />
            </div>
            <div className="mt-4 h-7 w-20 rounded bg-slate-200" />
          </div>
        ))}
      </div>
    )
  }

  if (variant === 'student-list') {
    return (
      <div aria-label="Loading students" aria-busy="true" className={className}>
        <div className="divide-y divide-slate-100 md:hidden">
          {Array.from({ length: rows }, (_, index) => (
            <div key={index} className="animate-pulse space-y-4 p-4">
              <div className="flex items-center gap-3">
                <div className="size-10 rounded-full bg-slate-100" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-2/3 rounded bg-slate-200" />
                  <div className="h-3 w-1/3 rounded bg-slate-100" />
                </div>
              </div>
              <div className="h-10 rounded-xl bg-slate-100" />
            </div>
          ))}
        </div>
        <div className="hidden animate-pulse space-y-3 p-5 md:block">
          <div className="h-8 rounded-lg bg-slate-100" />
          {Array.from({ length: rows }, (_, index) => (
            <div key={index} className="grid grid-cols-[1fr_2fr_1fr_auto] items-center gap-5 py-3">
              <div className="h-4 w-3/4 rounded bg-slate-200" />
              <div className="h-4 w-2/3 rounded bg-slate-100" />
              <div className="h-7 w-20 rounded-full bg-slate-100" />
              <div className="h-9 w-24 rounded-lg bg-slate-100" />
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div
      aria-label="Loading attendance"
      aria-busy="true"
      className={`overflow-x-auto p-4 ${className}`}
    >
      <div className="min-w-max animate-pulse space-y-2">
        <div
          className="grid gap-2"
          style={{ gridTemplateColumns: `repeat(${columns}, minmax(2rem, 1fr))` }}
        >
          {Array.from({ length: columns }, (_, index) => (
            <div key={index} className="h-9 rounded-lg bg-slate-100" />
          ))}
        </div>
        {Array.from({ length: rows }, (_, row) => (
          <div
            key={row}
            className="grid gap-2"
            style={{ gridTemplateColumns: `repeat(${columns}, minmax(2rem, 1fr))` }}
          >
            {Array.from({ length: columns }, (_, column) => (
              <div
                key={column}
                className={`h-9 rounded-lg ${
                  column === 0 ? 'bg-slate-200' : 'bg-slate-100'
                }`}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

export default Skeleton
