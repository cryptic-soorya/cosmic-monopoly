// Shown by the App Router while a route segment streams in (Suspense boundary around every page).
export default function Loading() {
  return (
    <main className="grid min-h-screen place-items-center p-4">
      <div className="text-center" role="status">
        <div className="mx-auto mb-4 size-4 animate-pulse rounded-full bg-cosmic-nebula shadow-[var(--glow-nebula)]" />
        <p className="font-mono text-xs uppercase tracking-[0.3em] text-slate-400">Entering orbit…</p>
      </div>
    </main>
  )
}
