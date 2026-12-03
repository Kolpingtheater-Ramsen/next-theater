type Table = { head: string[]; rows: (string | number)[][] }

export function DataTable({ head, rows }: Table) {
  return (
    <div className='admin-table-scroll'>
      <table>
        <thead><tr>{head.map(cell => <th key={cell}>{cell}</th>)}</tr></thead>
        <tbody>
          {rows.map(row => (
            <tr key={String(row[0])}>
              <th scope='row'>{row[0]}</th>
              {row.slice(1).map((cell, index) => <td key={index}>{cell}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// Every chart keeps its numbers reachable as a table, not only through hovering.
export default function ChartCard({ title, hint, table, children }: {
  title: string; hint?: string; table?: Table; children: React.ReactNode
}) {
  return (
    <section className='admin-card'>
      <h2>{title}</h2>
      {hint && <p className='admin-muted admin-card-hint'>{hint}</p>}
      {children}
      {table && (
        <details>
          <summary>Als Tabelle</summary>
          <DataTable {...table} />
        </details>
      )}
    </section>
  )
}
