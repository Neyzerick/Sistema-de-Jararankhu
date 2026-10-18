export default function DashboardLoading() {
  return (
    <div className="space-y-6 pb-6">
      <div className="flex items-center gap-3">
        <span className="h-11 w-11 animate-pulse rounded-2xl bg-white/8" />
        <div className="space-y-2">
          <div className="h-6 w-56 animate-pulse rounded-lg bg-white/8" />
          <div className="h-3 w-72 animate-pulse rounded-lg bg-white/5" />
        </div>
      </div>

      <div className="rounded-[1.6rem] border border-white/8 bg-[#111a2e]/60 p-5">
        <div className="mb-5 h-10 w-full max-w-md animate-pulse rounded-xl bg-white/5" />
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-14 w-full animate-pulse rounded-xl bg-white/5" />
          ))}
        </div>
      </div>

      <div className="flex items-center justify-center gap-2 py-6 text-slate-400">
        <span className="h-5 w-5 animate-spin rounded-full border-2 border-[#7c5cff] border-t-transparent" />
        <span className="text-sm font-semibold">Cargando módulo...</span>
      </div>
    </div>
  );
}
