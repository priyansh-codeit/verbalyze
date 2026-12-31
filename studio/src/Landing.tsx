import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  AudioLines,
  Play,
  Pause,
  Mic,
  MicOff,
  X,
  Menu,
  Volume2,
  VolumeX,
  ChevronDown,
  Check,
  RotateCcw,
} from "lucide-react";
import Universe from "./Universe";
import { modes } from "./data";
import "@fontsource-variable/manrope";
import "@fontsource/instrument-serif/400-italic.css";
import "./landing.css";

const story = [
  [
    "Speak",
    "Start with your voice.",
    "Answer aloud or type at your own pace. Review your transcript before you send it.",
  ],
  [
    "Interview",
    "Go one question deeper.",
    "Explain a decision, then tackle a follow-up shaped by your answer and interviewer.",
  ],
  [
    "Analyze",
    "See where you lost the thread.",
    "Review examples, reasoning and delivery separately. Replay the moments you want to improve.",
  ],
  [
    "Improve",
    "Take a second shot.",
    "Pick a weak answer, try it again and compare attempts. Bring it back into your next session.",
  ],
];
const features = [
  [
    "Defend your code",
    "Bring a public GitHub repo or paste a function. Explain the choices behind a specific line.",
    "repository",
  ],
  [
    "Résumé intelligence",
    "Compare your résumé with a job description and practice the skills the role asks for.",
    "technical",
  ],
  [
    "Voice analysis",
    "Find long pauses, repeated fillers and changes in pace. Save audio only if you want a replay.",
    "behavioral",
  ],
  [
    "Adaptive interviews",
    "Get a follow-up on your last answer, from a gentler hint to a tougher design problem.",
    "system-design",
  ],
  [
    "Performance analytics",
    "Track weekly scores and compare skill breakdowns across practice sessions.",
    "technical",
  ],
  [
    "Interview memory",
    "Revisit a challenging question from your last session and explain it a different way.",
    "technical",
  ],
];
const people = [
  [
    "Mentor",
    "Friendly mentor",
    "Let’s start small. Walk me through something you enjoyed building.",
    "#86e8ed",
  ],
  [
    "Senior engineer",
    "Senior engineer",
    "Tell me about a trade-off in your code. How did you test it?",
    "#b19aff",
  ],
  [
    "Startup CTO",
    "Startup CTO",
    "You have one week to ship. What would you cut first?",
    "#ffab78",
  ],
  [
    "HR recruiter",
    "HR recruiter",
    "Tell me about a disagreement you helped your team resolve.",
    "#f598d7",
  ],
  [
    "Research professor",
    "Research professor",
    "Which assumption matters most, and how would you test it?",
    "#8dadff",
  ],
  [
    "Strict",
    "Strict interviewer",
    "You have ninety seconds. Explain your solution and its complexity.",
    "#92e7b0",
  ],
];
function Bars({ count = 42 }: { count?: number }) {
  return (
    <div className="vu-bars" aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <i
          key={i}
          style={{
            height:
              10 + Math.abs(Math.sin(i * 2.4) * Math.sin(i * 0.26)) * 85 + "%",
            animationDelay: -i * 0.13 + "s",
          }}
        />
      ))}
    </div>
  );
}
function Conversation() {
  return (
    <div className="vu-chat">
      <span>Why did you add a cache?</span>
      <span>To reduce repeated database reads.</span>
      <span>How did you handle stale data?</span>
    </div>
  );
}
function Roadmap() {
  return (
    <div className="vu-map">
      {[
        "Explain the bottleneck",
        "Give a concrete example",
        "Quantify the result",
      ].map((label, i) => (
        <div key={label}>
          <small>0{i + 1}</small>
          {label}
        </div>
      ))}
    </div>
  );
}
function Visual({ i }: { i: number }) {
  if (i === 0)
    return (
      <div className="vu-editor">
        <small>● &nbsp; ● &nbsp; ●　　 cache.ts</small>
        <code>
          const hit = cache.get(id)
          <br />
          <b>if (hit) return hit</b>
          <br />
          return fetchUser(id)
        </code>
      </div>
    );
  if (i === 1)
    return (
      <div className="vu-paper">
        <i />
        <b />
        <b />
        <b />
        <span>
          <Check /> Python
        </span>
      </div>
    );
  if (i === 2) return <Bars />;
  if (i === 3) return <Conversation />;
  const xy = (j: number, r: number) => [
    100 + r * Math.sin((j * Math.PI) / 3),
    90 - r * Math.cos((j * Math.PI) / 3),
  ];
  return (
    <svg className="vu-svg" viewBox="0 0 200 180" aria-hidden>
      {i === 4 ? (
        <>
          {[25, 47, 70].map((r) => (
            <polygon
              key={r}
              points={people.map((_, j) => xy(j, r).join(",")).join(" ")}
            />
          ))}
          <polygon
            className="vu-skill"
            points={[68, 41, 63, 48, 59, 40]
              .map((r, j) => xy(j, r).join(","))
              .join(" ")}
          />
        </>
      ) : (
        <>
          {people.map((_, j) => {
            const [x, y] = xy(j, j % 2 ? 75 : 57);
            return (
              <g key={j}>
                <path
                  d={`M100 90 L${x} ${y} L${xy(j + 1, j % 2 ? 57 : 75).join(" ")}`}
                />
                <circle
                  cx={x}
                  cy={y}
                  r={5 + (j % 3)}
                  style={{ animationDelay: -j * 0.45 + "s" }}
                />
              </g>
            );
          })}
          <circle cx="100" cy="90" r="14" />
        </>
      )}
    </svg>
  );
}
function Avatar({ n }: { n: number }) {
  return (
    <svg viewBox="-64 -64 128 128" className="vu-avatar" aria-hidden>
      {Array.from({ length: 20 }, (_, i) => (
        <ellipse
          key={i}
          rx={48 + 7 * Math.sin(i * 0.65 + n)}
          ry={14 + n * 4}
          transform={`rotate(${i * 9}) translate(${8 * Math.sin(i * 0.62 + n)},0)`}
        />
      ))}
    </svg>
  );
}
function Demo({ close, start }: { close: () => void; start: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState(0),
    [playing, play] = useState(
      !matchMedia("(prefers-reduced-motion: reduce)").matches,
    );
  useEffect(() => {
    const modal = ref.current!;
    modal.showModal();
    return () => modal.close();
  }, []);
  useEffect(() => {
    if (!playing) return;
    const id = setTimeout(
      () => (step === 3 ? play(false) : setStep(step + 1)),
      4800,
    );
    return () => clearTimeout(id);
  }, [playing, step]);
  return (
    <dialog
      className="vu-demo"
      ref={ref}
      onCancel={close}
      aria-label="Interview demo"
    >
      <div className="vu-row">
        <small>Sample interview · 0{step + 1} / 04</small>
        <button aria-label="Close demo" onClick={close}>
          <X />
        </button>
      </div>
      <div key={step} className="vu-frame">
        {
          [
            <>
              <Bars />
              <p>“I added a cache to cut repeated database reads.”</p>
            </>,
            <Conversation />,
            <>
              <Visual i={4} />
              <p>You explained why. Add a measured result.</p>
            </>,
            <>
              <Roadmap />
              <p>Try again with a before-and-after comparison.</p>
            </>,
          ][step]
        }
      </div>
      <div className="vu-row">
        <button
          aria-label={
            playing ? "Pause demo" : step === 3 ? "Replay demo" : "Play demo"
          }
          onClick={() => {
            if (!playing && step === 3) setStep(0);
            play(!playing);
          }}
        >
          {playing ? <Pause /> : step === 3 ? <RotateCcw /> : <Play />}
        </button>
        {story.map(([name], i) => (
          <button
            key={name}
            className="vu-index"
            aria-label={"Demo: " + name}
            aria-pressed={i === step}
            onClick={() => {
              setStep(i);
              play(false);
            }}
          >
            {i + 1}
          </button>
        ))}
        <button className="vu-go" onClick={start}>
          Try it <ArrowRight />
        </button>
      </div>
    </dialog>
  );
}

type Props = {
  enter: (mode?: string, persona?: string) => void;
  account: () => void;
  email: string;
  ready: boolean;
  error: string;
};
export default function Landing({
  enter,
  account,
  email,
  ready,
  error,
}: Props) {
  const [demo, setDemo] = useState(false),
    [sound, setSound] = useState(false),
    [menu, setMenu] = useState(false),
    [paused, pause] = useState(false);
  const [mic, setMic] = useState<"off" | "on" | "pending">("off"),
    [message, notify] = useState("");
  const meter = useRef<AnalyserNode | null>(null),
    stream = useRef<MediaStream | null>(null),
    context = useRef<AudioContext | null>(null),
    pending = useRef(0);
  const root = useRef<HTMLDivElement>(null);
  const last = useRef(-1);
  function stop() {
    pending.current++;
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    meter.current = null;
    context.current?.close();
    context.current = null;
    setMic("off");
  }
  async function listen() {
    if (mic !== "off") {
      stop();
      return;
    }
    const ticket = ++pending.current;
    setMic("pending");
    notify("");
    try {
      const ctx = new AudioContext();
      context.current = ctx;
      await ctx.resume();
      if (ticket !== pending.current) return;
      const input = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (ticket !== pending.current) {
        input.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.current = input;
      meter.current = ctx.createAnalyser();
      meter.current.fftSize = 256;
      ctx.createMediaStreamSource(input).connect(meter.current);
      input.getAudioTracks()[0].onended = stop;
      setMic("on");
    } catch {
      if (ticket === pending.current) {
        stop();
        notify(
          "Mic unavailable. Check browser permissions or continue without it.",
        );
      }
    }
  }
  function speak(i: number) {
    if (!window.speechSynthesis) return;
    if (last.current === i && window.speechSynthesis.speaking) return;
    last.current = i;
    window.speechSynthesis.cancel();
    const line = new SpeechSynthesisUtterance(people[i][2]);
    line.rate = [0.96, 1, 1.08, 1, 0.9, 1.1][i];
    line.pitch = [1.12, 0.93, 1, 1.08, 0.85, 0.92][i];
    window.speechSynthesis.speak(line);
  }
  useEffect(() => {
    const observer = new IntersectionObserver(
      (es) =>
        es.forEach((e) => {
          if (e.isIntersecting) e.target.classList.add("vu-in");
        }),
      { threshold: 0.08 },
    );
    root.current
      ?.querySelectorAll(".vu-reveal")
      .forEach((el) => observer.observe(el));
    const release = () => {
      if (
        document.hidden ||
        (context.current && window.scrollY > window.innerHeight * 0.9)
      ) {
        stop();
        if (document.hidden) window.speechSynthesis?.cancel();
      }
    };
    window.addEventListener("scroll", release);
    document.addEventListener("visibilitychange", release);
    return () => {
      observer.disconnect();
      stop();
      window.speechSynthesis?.cancel();
      window.removeEventListener("scroll", release);
      document.removeEventListener("visibilitychange", release);
    };
  }, []);
  const jump = (id: string) => {
    setMenu(false);
    document.getElementById("vu-" + id)?.scrollIntoView({
      behavior:
        paused || matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
    });
  };
  const cta = (
    <button className="vu-go" onClick={() => enter()} disabled={!ready}>
      Start free interview <ArrowRight />
    </button>
  );
  return (
    <div className={"vu" + (paused ? " vu-paused" : "")} ref={root}>
      <div className="vu-track">
        <div className="vu-stage" aria-hidden="true">
          <Universe meter={meter} paused={paused || demo} />
          <div className="vu-overlay">
            <Conversation />
          </div>
          <div className="vu-overlay vu-chart-label">
            Sample scores · last eight attempts
          </div>
          <div className="vu-overlay">
            <Roadmap />
          </div>
        </div>
        <section className="vu-intro">
          <div className="vu-top">
            <div className="vu-logo">
              <AudioLines />
              verbalyze
            </div>
            <div className={"vu-links" + (menu ? " vu-open" : "")}>
              {[
                ["features", "Features"],
                ["modes", "Interview modes"],
                ["how", "How it works"],
              ].map(([id, name]) => (
                <button key={id} onClick={() => jump(id)}>
                  {name}
                </button>
              ))}
            </div>
            <button className="vu-sign" disabled={!ready} onClick={account}>
              {email ? "Account" : "Sign in"}
            </button>
            <button
              className="vu-top-cta"
              disabled={!ready}
              onClick={() => enter()}
            >
              Get started <ArrowUpRight />
            </button>
            <button
              className="vu-menu"
              aria-label="Navigation"
              aria-expanded={menu}
              onClick={() => setMenu(!menu)}
            >
              {menu ? <X /> : <Menu />}
            </button>
          </div>
          <div className="vu-copy">
            <div className="vu-kicker">
              <i />
              Voice-first interview practice
            </div>
            <h1>
              The interview before
              <br />
              <em>the interview.</em>
            </h1>
            <p>
              Practice out loud with an interviewer that reads your résumé,
              <br className="vu-desktop" /> challenges your code and remembers
              where you got stuck.
            </p>
            <div className="vu-actions">
              {cta}
              <button
                className="vu-ghost"
                onClick={() => {
                  stop();
                  setDemo(true);
                }}
              >
                <Play fill="currentColor" />
                Watch demo
              </button>
            </div>
            {error && <p role="alert">{error}</p>}
          </div>
          <div className="vu-mic">
            <button onClick={listen} aria-pressed={mic === "on"}>
              {mic === "on" ? <MicOff /> : <Mic />}
              {mic === "off"
                ? "Try your mic"
                : mic === "pending"
                  ? "Cancel"
                  : "Stop mic"}
              <Bars count={12} />
            </button>
            <span role="status">
              {message ||
                (mic === "on" ? "Live visualization only · no recording" : "")}
            </span>
          </div>
          <button className="vu-scroll" onClick={() => jump("how")}>
            <ChevronDown /> Explore
          </button>
          <button
            className="vu-motion"
            aria-label={paused ? "Resume animation" : "Pause animation"}
            onClick={() => pause(!paused)}
          >
            {paused ? <Play /> : <Pause />}
          </button>
        </section>
        {story.map(([name, title, body], i) => (
          <section
            key={name}
            id={i === 0 ? "vu-how" : undefined}
            className="vu-step"
          >
            <div className="vu-reveal">
              <small>
                0{i + 1} / {name}
              </small>
              <h2>{title}</h2>
              <p>{body}</p>
              {i === 3 && cta}
            </div>
          </section>
        ))}
      </div>
      <section className="vu-section" id="vu-features">
        <small>Features</small>
        <h2>
          Put your answers <em>to the test.</em>
        </h2>
        <div className="vu-grid">
          {features.map(([name, body, mode], i) => (
            <button
              className="vu-tile vu-reveal"
              key={name}
              disabled={!ready}
              onClick={() => enter(mode)}
            >
              <div className="vu-mini">
                <Visual i={i} />
              </div>
              <strong>
                {name}
                <ArrowUpRight />
              </strong>
              <p>{body}</p>
            </button>
          ))}
        </div>
      </section>
      <section className="vu-section" id="vu-modes">
        <small>Interview modes</small>
        <h2>
          Choose your <em>challenge.</em>
        </h2>
        <div className="vu-options">
          {Object.entries(modes).map(([key, title]) => (
            <button key={key} disabled={!ready} onClick={() => enter(key)}>
              {title}
              <ArrowUpRight />
            </button>
          ))}
        </div>
        <div className="vu-row">
          <h3>Meet the interviewers</h3>
          <button
            className="vu-ghost"
            aria-pressed={sound}
            onClick={() => {
              if (sound) window.speechSynthesis?.cancel();
              else speak(0);
              setSound(!sound);
            }}
            disabled={!window.speechSynthesis}
          >
            {sound ? <Volume2 /> : <VolumeX />}Voice previews{" "}
            {sound ? "on" : "off"}
          </button>
        </div>
        <div className="vu-grid">
          {people.map(([id, name, quote, color], i) => (
            <button
              key={id}
              style={{ "--tone": color } as CSSProperties}
              disabled={!ready}
              className="vu-tile vu-person vu-reveal"
              onPointerEnter={(e) => {
                if (sound && e.pointerType === "mouse") speak(i);
              }}
              onFocus={() => {
                if (sound) speak(i);
              }}
              onClick={() => enter(undefined, id)}
            >
              <Avatar n={i} />
              <strong>
                {name}
                <ArrowUpRight />
              </strong>
              <p>“{quote}”</p>
            </button>
          ))}
        </div>
      </section>
      <section className="vu-end">
        <AudioLines />
        <h2>
          Your next interview
          <br />
          shouldn’t be <em>your first attempt.</em>
        </h2>
        {cta}
      </section>
      {demo && <Demo close={() => setDemo(false)} start={() => enter()} />}
    </div>
  );
}
