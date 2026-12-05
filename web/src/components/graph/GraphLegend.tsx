/** Legend for the graph card header. */
export function GraphLegend() {
  return (
    <ul aria-label="Graph legend" className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-500">
      <Legend dot="bg-zinc-400" label="Active" />
      <Legend dot="bg-amber-500" label="Triggered" />
      <Legend dot="bg-blue-500" label="In review" />
      <Legend dot="bg-emerald-500" label="Executed" />
      <li className="flex items-center gap-1.5">
        <span aria-hidden="true" className="w-5 border-t-2 border-dashed border-indigo-300" /> Reacts to
      </li>
    </ul>
  );
}

function Legend({ dot, label }: { dot: string; label: string }) {
  return (
    <li className="flex items-center gap-1.5">
      <span aria-hidden="true" className={`h-2 w-2 rounded-full ${dot}`} />
      {label}
    </li>
  );
}
