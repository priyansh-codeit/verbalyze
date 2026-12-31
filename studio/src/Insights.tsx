import { Report, Row, mean, modes } from "./data";
import { Replay } from "./voice";
export function Feedback({ row: r }: { row: Row }) {
  return (
    <div className="feedback">
      <small>
        {r.grade.engine} · {r.q.source}
      </small>
      <h3>{r.q.question}</h3>
      <blockquote>{r.answer || "Skipped"}</blockquote>
      {r.code && (
        <details>
          <summary>Submitted code</summary>
          <pre>{r.code}</pre>
          {r.checks}
        </details>
      )}
      <Replay metrics={r.metrics} />
      <div className="rubric">
        {Object.entries(r.grade.scores).map(([key, n]) => (
          <div key={key}>
            <span>
              {key} · {n}
            </span>
            <div className="progress">
              <i style={{ width: n + "%" }} />
            </div>
          </div>
        ))}
      </div>
      <p>
        <strong>Evidence</strong> {r.grade.strength}
      </p>
      <p>
        <strong>Improve</strong> {r.grade.correction}
      </p>
      {r.grade.contradiction && (
        <p className="alert">{r.grade.contradiction}</p>
      )}
      {r.grade.complexity && <p>{r.grade.complexity}</p>}
      <details>
        <summary>Example & follow-up</summary>
        <p>{r.grade.example}</p>
        <p>{r.grade.followup}</p>
      </details>
      {r.previous !== undefined && (
        <p>
          Previous attempt {r.previous} → {r.grade.score}
        </p>
      )}
    </div>
  );
}
export function Summary({
  report: r,
  retry,
}: {
  report: Report;
  retry: (row: Row) => void;
}) {
  return (
    <>
      <small>
        {modes[r.mode]} / {r.role} / {new Date(r.date).toLocaleDateString()}
      </small>
      <h1>
        Session review<span>.</span>
      </h1>
      <p>
        Average {r.score}/100 · {r.rows.length} responses. Practice signals
        measure vocabulary, reasoning markers and examples. They cannot verify
        correctness. AI feedback can also be wrong.
      </p>
      <div className="panel">
        <h3>Revision plan</h3>
        {r.gaps.length > 0 && (
          <p>
            Terms in the job description missing from the résumé ·{" "}
            {r.gaps.join(", ")}
          </p>
        )}
        {[...r.rows]
          .sort((a, b) => a.grade.score - b.grade.score)
          .slice(0, 3)
          .map((x, i) => (
            <p key={i}>
              {i + 1}. {x.grade.correction}
            </p>
          ))}
      </div>
      {r.rows.map((row, i) => (
        <article className="panel review" key={i}>
          <div className="bar">
            <b>
              Q{i + 1} · {row.grade.score}/100
            </b>
            <button onClick={() => retry(row)}>Retry question</button>
          </div>
          <Feedback row={row} />
        </article>
      ))}
      <button onClick={() => window.print()}>Print / save PDF</button>
    </>
  );
}
export function Dashboard({
  reports,
  open,
  clear,
}: {
  reports: Report[];
  open: (r: Report) => void;
  clear: () => void;
}) {
  if (!reports.length)
    return (
      <>
        <h1>
          Progress<span>.</span>
        </h1>
        <p>
          Complete a session to see your skill breakdown, weekly trend and
          replays.
        </p>
      </>
    );
  const rows = reports.flatMap((r) => r.rows);
  const group = rows.filter((x) => x.grade.engine === rows[0].grade.engine);
  const entries = Object.keys(group[0].grade.scores).map(
    (k) => [k, mean(group.map((x) => x.grade.scores[k]))] as const,
  );
  const points = (factor: number, actual = false) =>
    entries
      .map((e, i) => {
        const t = (i * 2 * Math.PI) / entries.length - Math.PI / 2;
        const a = factor * (actual ? e[1] / 100 : 1);
        return [100 + a * Math.cos(t), 100 + a * Math.sin(t)].join(",");
      })
      .join(" ");
  const day = (d: Date) =>
    Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000;
  const days = reports.map((r) => day(new Date()) - day(new Date(r.date)));
  const weeks = Array.from({ length: 8 }, (_, i) =>
    reports.filter((_, n) => Math.floor(days[n] / 7) === 7 - i),
  );
  const speech = rows.filter((r) => r.metrics.spoken);
  return (
    <>
      <small>Last {reports.length} sessions</small>
      <h1>
        Progress<span>.</span>
      </h1>
      <div className="grid">
        <section className="panel">
          <h3>{group[0].grade.engine} · skills</h3>
          {entries.length >= 3 && (
            <svg
              className="radar"
              viewBox="0 0 200 200"
              aria-label="Skill radar"
            >
              {[25, 50, 75, 95].map((n) => (
                <polygon
                  key={n}
                  points={points(n)}
                  stroke="#48485c"
                  fill="none"
                />
              ))}
              <polygon
                points={points(95, true)}
                fill="#ac9eff55"
                stroke="#bfafff"
                strokeWidth="2"
              />
            </svg>
          )}
          {entries.map(([k, v]) => (
            <div className="bar" key={k}>
              <span>{k}</span>
              <b>{v}%</b>
            </div>
          ))}
          <p>Latest evaluation method only.</p>
        </section>
        <section className="panel">
          <h3>Weekly average</h3>
          <div className="chart">
            {weeks.map((w, i) => {
              const n = mean(w.map((x) => x.score));
              return (
                <div key={i}>
                  <small>{w.length ? n : "–"}</small>
                  <i style={{ height: n + 2 }} />
                </div>
              );
            })}
          </div>
          <p>Eight weeks through today · mixed practice scores</p>
          <h3>Practice calendar</h3>
          <div className="heat">
            {Array.from({ length: 84 }, (_, i) => (
              <i
                key={i}
                title={83 - i + " days ago"}
                className={days.includes(83 - i) ? "lit" : ""}
              />
            ))}
          </div>
          <p>
            {speech.length
              ? mean(speech.map((r) => r.metrics.wpm)) +
                " words/min · " +
                mean(speech.map((r) => r.metrics.pauses)) +
                " pauses per take"
              : "Use voice to start tracking delivery."}
          </p>
        </section>
      </div>
      <h2>Recent sessions</h2>
      {reports.map((r) => (
        <button className="history" key={r.id} onClick={() => open(r)}>
          <span>
            {modes[r.mode]} · {r.role}
          </span>
          <small>{new Date(r.date).toLocaleDateString()}</small>
          <b>{r.score}/100 ↗</b>
        </button>
      ))}
      <button onClick={clear}>Delete history & recordings</button>
    </>
  );
}
