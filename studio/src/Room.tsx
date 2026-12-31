import { useEffect, useState, lazy, Suspense, useRef } from "react";
import { Mic, Volume2, ArrowRight, Square, Play } from "lucide-react";
import { api, clock, Config, Setup, Q, Row, Grade, Task } from "./data";
import { useVoice } from "./voice";
const Editor = lazy(() => import("./Editor"));
const templates: Record<string, string> = {
  javascript:
    "function solve(input) {\n  // Return the answer as a string or number\n  return '';\n}",
  python: "import sys\ntext = sys.stdin.read().strip()\nprint(text)",
  java: "import java.util.*;\npublic class Main {\n public static void main(String[] args) {\n  Scanner in = new Scanner(System.in);\n  System.out.println(in.nextLine());\n }\n}",
  cpp: "#include <iostream>\nusing namespace std;\nint main(){\n string s; getline(cin,s);\n cout<<s;\n}",
};
export function Orb({ level = 0 }: { level?: number }) {
  return (
    <div
      className="orb"
      aria-hidden
      style={{ transform: "scale(" + (1 + level * 0.18) + ")" }}
    >
      {Array.from({ length: 22 }, (_, i) => (
        <i
          key={i}
          style={{
            transform:
              "rotate(" + i * 8 + "deg) scaleX(" + (0.45 + i / 50) + ")",
          }}
        />
      ))}
    </div>
  );
}
export function Room({
  config,
  s,
  q,
  index,
  total,
  rows,
  done,
  exit,
  task,
  old,
}: {
  config: Config;
  s: Setup;
  q: Q;
  index: number;
  total: number;
  rows: Row[];
  done: (r: Row) => void;
  exit: () => void;
  task?: Task;
  old?: Row;
}) {
  const [answer, write] = useState(""),
    [error, warn] = useState(""),
    [busy, wait] = useState(false),
    [time, tick] = useState(0);
  const [language, lang] = useState("javascript"),
    [drafts, edit] = useState(templates),
    [checks, check] = useState(""),
    [running, run] = useState(false);
  const voice = useVoice(),
    start = useRef(Date.now()),
    timeout = useRef(false);
  const strict = s.persona === "Strict";
  function speak() {
    if (!window.speechSynthesis) {
      warn("Speech playback unavailable.");
      return;
    }
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(q.question));
  }
  useEffect(() => {
    if (s.voice) speak();
    const id = setInterval(
      () => tick(Math.floor((Date.now() - start.current) / 1000)),
      500,
    );
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (strict && time >= 90 && !busy && !timeout.current) {
      timeout.current = true;
      submit(!answer.trim());
    }
  }, [time, busy]);
  async function submit(skip = false) {
    if (busy) return;
    wait(true);
    warn("");
    voice.stop();
    window.speechSynthesis?.cancel();
    try {
      const text = skip ? "" : answer.trim();
      const code = task && !skip ? language + "\n" + drafts[language] : "";
      const grade = await api<Grade>("grade", {
        question: q,
        answer: text,
        persona: s.persona,
        level: s.level,
        role: s.role,
        prior: rows.map((r) => r.answer).slice(-6),
        code,
      });
      done({
        q,
        answer: text,
        grade,
        metrics: await voice.finish(text, s.record && !skip),
        code,
        checks,
        previous: old?.grade.score,
      });
    } catch (e) {
      warn((e as Error).message);
      wait(false);
    }
  }
  async function execute() {
    run(true);
    check("");
    try {
      const data = await api<{ passed: boolean[]; complexity: string }>("run", {
        language,
        task: task!.id,
        source: drafts[language],
      });
      check(
        data.passed
          .map((ok, i) => (i ? "Hidden " + i : "Sample") + (ok ? " ✓" : " ✕"))
          .join(" · ") +
          " — Reference solution: " +
          data.complexity,
      );
    } catch (e) {
      check((e as Error).message);
    } finally {
      run(false);
    }
  }
  return (
    <section className="room">
      <div className="bar">
        <span className="tag">
          {s.persona} / {index + 1} of {total}
        </span>
        <b>{clock(strict ? Math.max(0, 90 - time) : time)}</b>
        <button disabled={busy} onClick={exit}>
          End session
        </button>
      </div>
      <div className="progress">
        <i style={{ width: (100 * (index + 1)) / total + "%" }} />
      </div>
      <div className={"grid " + (task ? "wide" : "")}>
        <article className="panel">
          <Orb level={voice.level} />
          <small>{q.source}</small>
          <h2>{q.question}</h2>
          {q.context && <pre>{q.context}</pre>}
          <p>{config.personas[s.persona]}</p>
          <button disabled={voice.active || busy} onClick={speak}>
            <Volume2 />
            Read aloud
          </button>
          {s.persona === "Mentor" && (
            <details>
              <summary>Show a hint</summary>
              {q.tips}
            </details>
          )}
          {old && (
            <details>
              <summary>Review last attempt · {old.grade.score}/100</summary>
              {old.answer}
              <p>{old.grade.correction}</p>
            </details>
          )}
        </article>
        <article className="panel">
          {task && (
            <>
              <div className="bar">
                <select
                  aria-label="Language"
                  value={language}
                  onChange={(e) => {
                    lang(e.target.value);
                    check("");
                  }}
                >
                  {Object.keys(templates).map((l) => (
                    <option key={l}>{l}</option>
                  ))}
                </select>
                <button
                  disabled={
                    running ||
                    busy ||
                    (language !== "javascript" && !config.judge)
                  }
                  onClick={execute}
                >
                  <Play />
                  {running ? "Checking…" : "Run tests"}
                </button>
              </div>
              <p>
                {language === "javascript"
                  ? "Return solve(input) in local QuickJS."
                  : config.judge
                    ? "Read stdin and print stdout. Code goes to the configured Judge0 host."
                    : "Editing only. Connect Judge0 for this language."}
              </p>
              <Suspense fallback="Opening editor…">
                <Editor
                  language={language}
                  source={drafts[language]}
                  onChange={(v) => {
                    edit((prev) => ({ ...prev, [language]: v }));
                    check("");
                  }}
                />
              </Suspense>
              <p role="status">{checks}</p>
            </>
          )}
          <div className="bar">
            <h3>{task ? "Explain your solution" : "Your answer"}</h3>
            <small>
              {answer.trim() ? answer.trim().split(/\s+/).length : 0} words
            </small>
          </div>
          <textarea
            aria-label="Your answer"
            rows={task ? 4 : 8}
            maxLength={8000}
            readOnly={voice.active || busy}
            placeholder="Type here, or use your microphone…"
            value={answer}
            onChange={(e) => write(e.target.value)}
          />
          <div className="wave">
            {Array.from({ length: 64 }, (_, i) => (
              <i
                key={i}
                style={{
                  height:
                    3 +
                    voice.level * (10 + 30 * Math.abs(Math.sin(i * 2 + time))),
                }}
              />
            ))}
          </div>
          <button
            disabled={busy || voice.pending}
            onClick={() =>
              voice.active
                ? s.whisper
                  ? voice.transcribe(answer, write)
                  : voice.stop()
                : voice.start(s.record, s.whisper, answer, write)
            }
          >
            {voice.active ? (
              <>
                <Square />
                Stop mic
              </>
            ) : (
              <>
                <Mic />
                Use mic
              </>
            )}
          </button>
          <p className="fine">
            {s.whisper
              ? "Stop the mic to send this take to the configured Whisper server. "
              : "Browser transcription may send audio to your browser’s speech provider. "}
            {s.record
              ? "Only the last take is saved on this device."
              : "Audio replay is off."}
          </p>
          <div role="alert">{voice.notice || error}</div>
          <div className="bar">
            <button disabled={busy} onClick={() => submit(true)}>
              Skip
            </button>
            <button
              className="primary"
              disabled={
                busy ||
                (voice.active && s.whisper) ||
                !answer.trim() ||
                voice.pending ||
                running
              }
              onClick={() => submit()}
            >
              {busy ? "Reviewing…" : "Submit answer"}
              <ArrowRight />
            </button>
          </div>
        </article>
      </div>
    </section>
  );
}
