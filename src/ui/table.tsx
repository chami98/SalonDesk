/** A plain data table: first column is the row's name, the rest are right-aligned figures. */
export function DataTable({ head, rows, testId }: { head: string[]; rows: (string | number)[][]; testId?: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm" data-testid={testId}>
        <thead>
          <tr className="border-b text-xs tracking-wide text-muted-foreground uppercase">
            {head.map((h, i) => <th key={h} scope="col" className={`py-2 font-medium ${i ? "pl-3 text-right" : "text-left"}`}>{h}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((row, r) => (
            <tr key={r} className="hover:bg-accent/60">
              {row.map((c, i) => i === 0
                ? <th key={i} scope="row" className="py-2 text-left font-normal break-words">{c}</th>
                : <td key={i} className="py-2 pl-3 text-right whitespace-nowrap tabular-nums">{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
