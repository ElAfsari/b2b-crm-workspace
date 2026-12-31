type Series = { name: string; color: string };
type Group = { label: string; values: number[] };

type Props = {
  /** What the chart shows, for screen readers. */
  title: string;
  series: Series[];
  groups: Group[];
  format?: (value: number) => string;
  /** For the axis, where space is tight. */
  formatShort?: (value: number) => string;
};

/** The smallest of 2, 4, 10, 20, 40, 100… that covers the value, so that half of it is a round number too. */
export function axisTop(max: number): number {
  let scale = 1;
  for (;;) {
    for (const step of [2, 4, 10]) if (step * scale >= max) return step * scale;
    scale *= 10;
  }
}

/** Stacked columns over time, with a tooltip on each and the same numbers in a table. */
export function Columns({ title, series, groups, format = String, formatShort = format }: Props) {
  const totals = groups.map(({ values }) => values.reduce((sum, value) => sum + value, 0));
  const top = axisTop(Math.max(...totals));

  return (
    <div className="panel-body">
      {series.length > 1 && (
        <div className="legend">
          {series.map(({ name, color }) => (
            <span key={name}>
              <i style={{ background: color }} />
              {name}
            </span>
          ))}
        </div>
      )}
      <div className="columns" role="group" aria-label={title}>
        {[top, top / 2, 0].map((tick) => (
          <div className="tick" key={tick} style={{ bottom: `${(100 * tick) / top}%` }}>
            <span>{formatShort(tick)}</span>
          </div>
        ))}
        {groups.map(({ label, values }, index) => (
          <div
            className="column"
            key={label}
            tabIndex={0}
            role="img"
            aria-label={`${label}: ${series.map(({ name }, s) => `${name} ${format(values[s])}`).join(", ")}`}
          >
            <div className="column-stack" style={{ height: `${(100 * totals[index]) / top}%` }}>
              {/* The first series sits on the baseline. */}
              {series
                .map(({ name, color }, s) => ({ name, color, value: values[s] }))
                .filter(({ value }) => value > 0)
                .reverse()
                .map(({ name, color, value }) => (
                  <div key={name} style={{ background: color, flexGrow: value }} />
                ))}
            </div>
            <div className="tooltip" aria-hidden="true">
              <span>{label}</span>
              {series.map(({ name, color }, s) => (
                <div key={name}>
                  <i style={{ background: color }} />
                  <b>{format(values[s])}</b> {name}
                </div>
              ))}
            </div>
            <span className="column-label">{label}</span>
          </div>
        ))}
      </div>
      <details className="chart-table">
        <summary>Show as table</summary>
        <table>
          <thead>
            <tr>
              <th />
              {series.map(({ name }) => (
                <th key={name}>{name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {groups.map(({ label, values }) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                {values.map((value, s) => (
                  <td key={series[s].name}>{format(value)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
