import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { del } from "idb-keyval";
import {
  AudioLines,
  ArrowRight,
  ChartNoAxesColumn,
  UserRound,
  Code2,
  MessagesSquare,
  Network,
  GitBranch,
  Braces,
} from "lucide-react";
import { api, Config, Setup, Plan, Report, Row, Q, mean, modes } from "./data";
import { Room, Orb } from "./Room";
import { Dashboard, Summary, Feedback } from "./Insights";
import "./style.css";
import Landing from "./Landing";

const icons = [Braces, MessagesSquare, Network, GitBranch, Code2];
const initial: Setup = {
  mode: "technical",
  role: "Frontend",
  level: "junior",
  count: 3,
  persona: "Mentor",
  cv: "",
  repo: "",
  job: "",
  snippet: "",
  ext: ".py",
  weak: "",
  record: false,
  whisper: false,
  voice: false,
  follow: true,
  task: "peak",
};
function App() {
  const [config, configure] = useState<Config>(),
    [screen, view] = useState(
      location.hash === "#studio" ? "studio" : "landing",
    ),
    [s, setup] = useState(initial),
    [reports, history] = useState<Report[]>([]),
    [error, warn] = useState(""),
    [busy, wait] = useState(false);
  const [plan, prepare] = useState<Plan>(),
    [rows, record] = useState<Row[]>([]),
    [index, step] = useState(0),
    [report, show] = useState<Report>(),
    [retry, setRetry] = useState<Row>(),
    [review, setReview] = useState<Row>(),
    [memory, remember] = useState(false),
    [register, signup] = useState(false);
  const change = (value: Partial<Setup>) =>
    setup((old) => ({ ...old, ...value }));
  const task = config?.tasks.find((t) => t.id === s.task);
  const weakest = reports[0]?.rows
    .filter((r) => !r.code)
    .sort((a, b) => a.grade.score - b.grade.score)[0];
  async function action(fn: () => Promise<void>) {
    wait(true);
    warn("");
    try {
      await fn();
    } catch (e) {
      warn((e as Error).message);
    } finally {
      wait(false);
    }
  }
  function go(name: string) {
    if (name === "landing" && location.hash)
      window.history.replaceState(
        null,
        "",
        location.pathname + location.search,
      );
    if (name !== "landing" && location.hash !== "#studio")
      window.history.pushState(null, "", "#studio");
    view(name);
    warn("");
    window.scrollTo(0, 0);
  }
  async function refresh() {
    const c = await api<Config>("config");
    configure(c);
    if (c.storageOffline)
      warn(
        "Account storage unavailable. You're in guest mode. Reload to retry.",
      );
    history(
      c.email ? [] : JSON.parse(localStorage.getItem("verbalyze.v2") || "[]"),
    );
    if (c.email) history(await api<Report[]>("history"));
  }
  useEffect(() => {
    const pop = () => {
      view(location.hash === "#studio" ? "studio" : "landing");
      window.scrollTo(0, 0);
    };
    window.addEventListener("popstate", pop);
    action(refresh);
    return () => window.removeEventListener("popstate", pop);
  }, []);
  async function begin() {
    const data = await api<Plan>("plan", {
      ...s,
      weak: memory && weakest ? weakest.q.question.slice(0, 850) : "",
    });
    if (s.mode === "coding" && task)
      data.questions = [
        {
          question: task.description + " Explain your complexity after coding.",
          keywords: ["time", "space", "because", "loop"],
          tips: "Give a complexity bound and walk through an edge case.",
          source: task.title,
          context: "Input\n" + task.sample[0] + "\nOutput\n" + task.sample[1],
        },
      ];
    prepare(data);
    step(0);
    record([]);
    setRetry(undefined);
    go("room");
  }
  async function finish(list: Row[]) {
    if (!list.length) {
      go("studio");
      return;
    }
    const result: Report = {
      id: crypto.randomUUID(),
      date: new Date().toISOString(),
      role: s.role,
      mode: s.mode,
      score: mean(list.map((r) => r.grade.score)),
      rows: list,
      gaps: plan?.gaps || [],
    };
    show(result);
    go("report");
    const all = [result, ...reports];
    history(all.slice(0, 60));
    if (config?.email) await api("history", result);
    else localStorage.setItem("verbalyze.v2", JSON.stringify(all.slice(0, 60)));
    for (const old of all.slice(60))
      for (const x of old.rows) if (x.metrics.audio) await del(x.metrics.audio);
  }
  function advance(row: Row) {
    const list = [...rows, row];
    record(list);
    if (!plan) return;
    const questions = [...plan.questions];
    if (
      s.follow &&
      s.mode !== "coding" &&
      !row.q.follow &&
      row.answer &&
      !retry
    ) {
      questions.splice(index + 1, 0, {
        ...row.q,
        question: row.grade.followup,
        follow: true,
        source: "Follow-up · " + row.q.source,
      });
    }
    prepare({ ...plan, questions });
    setRetry(undefined);
    if (index + 1 < questions.length) {
      step(index + 1);
      go("room");
    } else action(() => finish(list));
  }
  if (screen === "landing")
    return (
      <Landing
        email={config?.email ?? ""}
        ready={!!config && !busy}
        error={error}
        account={() => go("account")}
        enter={(mode, persona) => {
          if (mode) change({ mode });
          if (persona) change({ persona });
          go("studio");
        }}
      />
    );
  if (!config) return <main>{error || "Opening the studio…"}</main>;
  const locked = screen === "room" || screen === "feedback";
  const checkbox = (
    key: "follow" | "voice" | "record" | "whisper",
    title: string,
  ) => (
    <label className="check">
      <input
        type="checkbox"
        checked={s[key]}
        onChange={(e) => change({ [key]: e.target.checked })}
      />
      {title}
    </label>
  );
  const selector = (
    key: "level" | "role" | "persona" | "task",
    title: string,
    values: string[],
  ) => (
    <label>
      {title}
      <select
        value={s[key]}
        onChange={(e) => change({ [key]: e.target.value })}
      >
        {values.map((v) => (
          <option key={v} value={v}>
            {key === "task" ? config.tasks.find((t) => t.id === v)?.title : v}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <>
      <header>
        <nav>
          <button
            className="brand"
            disabled={locked || busy}
            onClick={() => go(screen === "studio" ? "landing" : "studio")}
          >
            <AudioLines />
            verbalyze
          </button>
          {!locked && (
            <>
              <button
                className={screen === "studio" ? "selected" : ""}
                disabled={busy}
                onClick={() => go("studio")}
              >
                Studio
              </button>
              <button
                className={screen === "progress" ? "selected" : ""}
                disabled={busy}
                onClick={() => go("progress")}
              >
                <ChartNoAxesColumn />
                Progress
              </button>
              <button disabled={busy} onClick={() => go("account")}>
                <UserRound />
                {config.email ? "Account" : "Sign in"}
              </button>
            </>
          )}
        </nav>
      </header>
      <main>
        {error && (
          <div className="alert" role="alert">
            {error}
          </div>
        )}
        {screen === "studio" && (
          <>
            <section className="hero">
              <div>
                <small>
                  <i className="dot" /> Interview studio
                </small>
                <h1>
                  Think out loud<span>.</span>
                </h1>
                <p>
                  Practice a tough question. Defend your decisions.
                  <br />
                  Hear what you could explain better.
                </p>
              </div>
              <Orb />
            </section>
            <div className="modes">
              {Object.entries(modes).map(([key, title], i) => {
                const Icon = icons[i];
                return (
                  <button
                    key={key}
                    aria-pressed={s.mode === key}
                    onClick={() => change({ mode: key })}
                  >
                    <Icon />
                    {title}
                  </button>
                );
              })}
            </div>
            <div className="grid">
              <section className="panel">
                <small>01 / Your session</small>
                <h2>{modes[s.mode]}</h2>
                <div className="fields">
                  {selector("role", "Target role", config.roles)}
                  {selector("level", "Experience", ["junior", "mid", "senior"])}
                  {selector(
                    "persona",
                    "Interviewer",
                    Object.keys(config.personas),
                  )}
                  {s.mode === "coding" ? (
                    selector(
                      "task",
                      "Challenge",
                      config.tasks.map((t) => t.id),
                    )
                  ) : (
                    <label>
                      Core questions
                      <select
                        value={s.count}
                        onChange={(e) => change({ count: +e.target.value })}
                      >
                        {[1, 2, 3, 4, 5].map((i) => (
                          <option key={i}>{i}</option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
                <p className="hint">{config.personas[s.persona]}</p>
                {s.mode === "repository" && (
                  <>
                    <label>
                      Public repository
                      <input
                        value={s.repo}
                        onChange={(e) => change({ repo: e.target.value })}
                        placeholder="owner/repo"
                      />
                    </label>
                    <details>
                      <summary>Or paste a function</summary>
                      <select
                        aria-label="File type"
                        value={s.ext}
                        onChange={(e) => change({ ext: e.target.value })}
                      >
                        {[".py", ".js", ".ts", ".tsx", ".jsx"].map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                      <textarea
                        aria-label="Source snippet"
                        rows={5}
                        value={s.snippet}
                        onChange={(e) => change({ snippet: e.target.value })}
                        maxLength={12000}
                      />
                    </details>
                    <p>
                      Paste overrides the URL. Only use shareable code. Source
                      excerpts appear in your history.
                    </p>
                  </>
                )}
                {s.mode !== "coding" && (
                  <details>
                    <summary>Personalize with résumé & job description</summary>
                    <label>
                      Import résumé PDF · 3 MB maximum
                      <input
                        type="file"
                        accept=".pdf"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file)
                            action(async () => {
                              const data = new FormData();
                              data.append("file", file);
                              change({
                                cv: (
                                  await api<{ text: string }>("resume", data)
                                ).text,
                              });
                            });
                        }}
                      />
                    </label>
                    <label>
                      Résumé text
                      <textarea
                        rows={4}
                        value={s.cv}
                        onChange={(e) => change({ cv: e.target.value })}
                        maxLength={12000}
                      />
                    </label>
                    <label>
                      Job description
                      <textarea
                        rows={4}
                        value={s.job}
                        onChange={(e) => change({ job: e.target.value })}
                        maxLength={6000}
                      />
                    </label>
                    <p>
                      One or more questions may quote this text. Remove personal
                      details before submitting.
                    </p>
                  </details>
                )}
              </section>
              <section className="panel settings">
                <small>02 / Coaching</small>
                <h2>{config.model ? "Local AI" : "Practice mode"}</h2>
                <p>
                  {config.model
                    ? "Answers and excerpts go to the configured Ollama model · " +
                      config.model
                    : "Rule-based practice signals. Connect Ollama for semantic evaluation and model answers."}
                </p>
                {s.mode !== "coding" &&
                  checkbox("follow", "Ask a follow-up after each response")}
                {weakest && s.mode !== "coding" && (
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={memory}
                      onChange={(e) => remember(e.target.checked)}
                    />
                    Revisit my weakest answer from last time
                  </label>
                )}
                {checkbox("voice", "Read questions aloud")}
                {config.whisper &&
                  checkbox(
                    "whisper",
                    "Send mic takes to this server for Whisper transcription",
                  )}
                {checkbox("record", "Save audio for replay on this device")}
                <p className="fine">
                  {config.email
                    ? "Reports sync to your account."
                    : "Guest reports stay in this browser."}{" "}
                  Voice is optional. Only enable replay on a personal device.
                </p>
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() => action(begin)}
                >
                  {busy ? "Preparing…" : "Start interview"}
                  <ArrowRight />
                </button>
              </section>
            </div>
          </>
        )}
        {screen === "account" && (
          <section className="panel account">
            <h2>
              {config.email ||
                (register ? "Create an account" : "Welcome back")}
            </h2>
            {config.email ? (
              <button
                disabled={busy}
                onClick={() =>
                  action(async () => {
                    await api("logout", {});
                    location.reload();
                  })
                }
              >
                Sign out
              </button>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const data = Object.fromEntries(
                    new FormData(e.currentTarget),
                  );
                  action(async () => {
                    await api(register ? "register" : "login", data);
                    await refresh();
                    setup(initial);
                    go("studio");
                  });
                }}
              >
                <label>
                  Email
                  <input name="email" type="email" required />
                </label>
                <label>
                  Password · 10+ characters
                  <input
                    name="password"
                    type="password"
                    required
                    minLength={10}
                    maxLength={128}
                  />
                </label>
                <button className="primary" disabled={busy}>
                  {register ? "Create account" : "Sign in"}
                </button>
                <button type="button" onClick={() => signup(!register)}>
                  {register ? "Already registered?" : "Create account"}
                </button>
                <p>Guest history stays separate from your account.</p>
              </form>
            )}
          </section>
        )}
        {screen === "room" && plan && (
          <Room
            key={index}
            s={s}
            config={config}
            q={plan.questions[index]}
            rows={rows}
            index={index}
            total={plan.questions.length}
            old={retry}
            task={s.mode === "coding" ? task : undefined}
            done={(r) => {
              setReview(r);
              go("feedback");
            }}
            exit={() => action(() => finish(rows))}
          />
        )}
        {screen === "feedback" && review && (
          <section className="panel">
            <small>Instant feedback / {review.grade.score} of 100</small>
            <Feedback row={review} />
            <div className="bar">
              <button onClick={() => action(() => finish([...rows, review]))}>
                End & save
              </button>
              <button className="primary" onClick={() => advance(review)}>
                Continue
                <ArrowRight />
              </button>
            </div>
          </section>
        )}
        {screen === "report" && report && (
          <Summary
            report={report}
            retry={(r) => {
              change({
                mode: report.mode,
                role: report.role,
                record: false,
                whisper: false,
                task:
                  config.tasks.find((t) => t.title === r.q.source)?.id ||
                  "peak",
              });
              setRetry(r);
              record([]);
              step(0);
              prepare({
                questions: [r.q],
                gaps: report.gaps,
                matched: [],
                skills: [],
              });
              go("room");
            }}
          />
        )}
        {screen === "progress" && (
          <Dashboard
            reports={reports}
            open={(r) => {
              show(r);
              go("report");
            }}
            clear={() => {
              if (confirm("Remove saved reports and their local recordings?"))
                action(async () => {
                  if (config.email) await api("history", undefined, "DELETE");
                  else localStorage.removeItem("verbalyze.v2");
                  for (const r of reports)
                    for (const row of r.rows)
                      if (row.metrics.audio) await del(row.metrics.audio);
                  history([]);
                  show(undefined);
                });
            }}
          />
        )}
      </main>
    </>
  );
}
class StartupBoundary extends React.Component<React.PropsWithChildren, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error("Verbalyze rendering failed", error, info.componentStack);
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return <main role="alert" style={{ padding: "3rem", color: "#f4f4ff", background: "#0c0d13", minHeight: "100vh" }}>
      <h1>Verbalyze</h1>
      <p>The interface could not load. Try reloading or opening the interview studio directly.</p>
      <button onClick={() => window.location.reload()}>Reload</button>{" "}
      <button onClick={() => { window.location.hash = "studio"; window.location.reload(); }}>Open interview studio</button>
    </main>;
  }
}
createRoot(document.getElementById("root")!).render(<StartupBoundary><App /></StartupBoundary>);
