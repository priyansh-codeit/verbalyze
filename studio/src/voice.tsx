import { useEffect, useRef, useState } from "react";
import { get, set } from "idb-keyval";
import { api, Cue, Metrics, clock } from "./data";
export function useVoice() {
  const [active, update] = useState(false),
    [level, meter] = useState(0),
    [notice, warn] = useState(""),
    [pending, wait] = useState(false);
  const stream = useRef<MediaStream | null>(null),
    ctx = useRef<AudioContext | null>(null),
    anim = useRef(0),
    recognition = useRef<any>(null);
  const finished = useRef<Promise<Blob> | null>(null),
    recorder = useRef<MediaRecorder | null>(null),
    started = useRef(0);
  const cues = useRef<Cue[]>([]),
    latency = useRef<number | null>(null),
    longest = useRef(0),
    pauses = useRef(0),
    duration = useRef(0),
    generation = useRef(0);
  function stop() {
    generation.current++;
    if (stream.current)
      duration.current = (performance.now() - started.current) / 1000;
    if (recognition.current) {
      recognition.current.onresult = null;
      recognition.current.abort();
      recognition.current = null;
    }
    if (recorder.current?.state === "recording") recorder.current.stop();
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    cancelAnimationFrame(anim.current);
    ctx.current?.close();
    ctx.current = null;
    update(false);
    meter(0);
  }
  useEffect(
    () => () => {
      stop();
      window.speechSynthesis?.cancel();
    },
    [],
  );
  async function start(
    record: boolean,
    whisper: boolean,
    base: string,
    onText: (value: string) => void,
  ) {
    warn("");
    window.speechSynthesis?.cancel();
    wait(true);
    const id = ++generation.current;
    try {
      const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (id !== generation.current) {
        mic.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.current = mic;
      started.current = performance.now();
      latency.current = null;
      pauses.current = 0;
      longest.current = 0;
      cues.current = [];
      finished.current = null;
      const context = new AudioContext();
      ctx.current = context;
      const analyser = context.createAnalyser();
      analyser.fftSize = 1024;
      context.createMediaStreamSource(mic).connect(analyser);
      const samples = new Float32Array(1024);
      let last = -1,
        segment = -1,
        lastMeter = 0;
      function tick() {
        analyser.getFloatTimeDomainData(samples);
        const rms = Math.sqrt(
          samples.reduce((sum, n) => sum + n * n, 0) / samples.length,
        );
        const now = (performance.now() - started.current) / 1000;
        if (now - lastMeter > 0.06) {
          meter(Math.min(1, rms * 10));
          lastMeter = now;
        }
        if (rms > 0.024) {
          if (latency.current === null) latency.current = now;
          if (last < 0 || now - last > 1.2) {
            if (last >= 0) pauses.current++;
            segment = now;
          }
          last = now;
          longest.current = Math.max(longest.current, now - segment);
        }
        anim.current = requestAnimationFrame(tick);
      }
      tick();
      update(true);
      if ((record || whisper) && window.MediaRecorder) {
        const r = new MediaRecorder(mic);
        recorder.current = r;
        const blobs: Blob[] = [];
        finished.current = new Promise((resolve) => {
          r.ondataavailable = (e) => blobs.push(e.data);
          r.onstop = () => resolve(new Blob(blobs, { type: r.mimeType }));
        });
        r.start();
      } else if (record)
        warn("Audio recording is unavailable in this browser.");
      if (whisper) return;
      const Speech =
        (window as any).SpeechRecognition ||
        (window as any).webkitSpeechRecognition;
      if (!Speech) {
        warn("No speech recognition here. Enter your transcript manually.");
        return;
      }
      const rec = new Speech();
      recognition.current = rec;
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = "en-IN";
      let lastCue = 0;
      rec.onresult = (e: any) => {
        const parts = Array.from(e.results, (r: any) => r[0].transcript.trim());
        onText([base, ...parts].join(" ").trim());
        for (let i = e.resultIndex; i < e.results.length; i++)
          if (e.results[i].isFinal) {
            cues.current.push({ time: lastCue, text: parts[i] });
            lastCue = (performance.now() - started.current) / 1000;
          }
      };
      rec.onerror = () => {
        if (id === generation.current)
          warn(
            "Transcription stopped. Check the transcript or type your answer.",
          );
      };
      rec.onend = () => {
        if (id === generation.current) stop();
      };
      rec.start();
    } catch {
      stop();
      warn("Microphone unavailable. You can still type an answer.");
    } finally {
      wait(false);
    }
  }
  async function transcribe(base: string, write: (s: string) => void) {
    stop();
    if (!finished.current) return;
    wait(true);
    try {
      const form = new FormData();
      form.append("file", await finished.current, "voice.webm");
      const result = await api<{ cues: Cue[] }>("transcribe", form);
      cues.current = result.cues;
      write([base, ...result.cues.map((c) => c.text)].join(" ").trim());
    } catch (e) {
      warn((e as Error).message);
    } finally {
      wait(false);
    }
  }
  async function finish(text: string, save: boolean): Promise<Metrics> {
    stop();
    let audio = "";
    if (save && finished.current) {
      const blob = await finished.current;
      if (blob.size) {
        audio = crypto.randomUUID();
        try {
          await set(audio, blob);
        } catch {
          audio = "";
          warn("Audio storage failed.");
        }
      }
    }
    const seconds = duration.current;
    return {
      seconds,
      spoken: seconds > 0,
      wpm:
        seconds && text.trim()
          ? Math.round((text.trim().split(/\s+/).length * 60) / seconds)
          : 0,
      latency: latency.current,
      pauses: pauses.current,
      longest: longest.current,
      fillers: (text.match(/\b(um+|uh+|you know|basically)\b/gi) || []).length,
      cues: cues.current,
      audio,
    };
  }
  return { transcribe, start, stop, finish, active, pending, notice, level };
}
export function Replay({ metrics: m }: { metrics: Metrics }) {
  const [url, change] = useState(""),
    [time, seek] = useState(0);
  const player = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    let src = "",
      live = true;
    if (m.audio)
      get(m.audio).then((b) => {
        if (live && b) {
          src = URL.createObjectURL(b);
          change(src);
        }
      });
    return () => {
      live = false;
      if (src) URL.revokeObjectURL(src);
    };
  }, [m.audio]);
  if (!m.spoken) return null;
  return (
    <div className="replay">
      <p>
        {m.wpm} words/min · {m.seconds.toFixed(1)}s recorded interval ·{" "}
        {m.fillers} fillers · {m.pauses} pauses · {m.longest.toFixed(1)}s
        longest stretch · onset {m.latency?.toFixed(1) ?? "unknown"}s
      </p>
      {url ? (
        <>
          <audio
            ref={player}
            src={url}
            controls
            onTimeUpdate={(e) => seek(e.currentTarget.currentTime)}
          />
          {m.cues.map((c, i) => (
            <button
              className={
                time >= c.time && time < (m.cues[i + 1]?.time ?? Infinity)
                  ? "cue current"
                  : "cue"
              }
              key={i}
              onClick={() => {
                player.current!.currentTime = c.time;
                player.current!.play();
              }}
            >
              {clock(c.time)} {c.text}
            </button>
          ))}
        </>
      ) : (
        m.audio && <small>Replay is available on the recording device.</small>
      )}
    </div>
  );
}
