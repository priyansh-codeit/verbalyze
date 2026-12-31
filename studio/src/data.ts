export type Q = {
  question: string;
  source: string;
  keywords: string[];
  tips: string;
  context: string;
  follow?: boolean;
};
export type Task = {
  id: string;
  title: string;
  description: string;
  sample: string[];
};
export type Config = {
  storageOffline?: boolean;
  roles: string[];
  personas: Record<string, string>;
  email: string;
  model: string;
  whisper: boolean;
  judge: boolean;
  tasks: Task[];
};
export type Setup = {
  mode: string;
  level: string;
  role: string;
  count: number;
  persona: string;
  repo: string;
  cv: string;
  job: string;
  weak: string;
  snippet: string;
  ext: string;
  record: boolean;
  whisper: boolean;
  voice: boolean;
  follow: boolean;
  task: string;
};
export type Cue = { time: number; text: string };
export type Metrics = {
  seconds: number;
  pauses: number;
  latency: number | null;
  longest: number;
  wpm: number;
  fillers: number;
  spoken: boolean;
  cues: Cue[];
  audio: string;
};
export type Grade = {
  engine: string;
  score: number;
  scores: Record<string, number>;
  strength: string;
  correction: string;
  followup: string;
  contradiction: string;
  example: string;
  missing: string[];
  complexity: string;
};
export type Row = {
  q: Q;
  answer: string;
  grade: Grade;
  metrics: Metrics;
  code: string;
  checks: string;
  previous?: number;
};
export type Report = {
  id: string;
  date: string;
  mode: string;
  role: string;
  rows: Row[];
  score: number;
  gaps: string[];
};
export type Plan = {
  questions: Q[];
  gaps: string[];
  matched: string[];
  skills: string[];
};
export async function api<T>(
  path: string,
  body?: unknown,
  method?: string,
): Promise<T> {
  const form = body instanceof FormData;
  const response = await fetch("/api/" + path, {
    headers: {
      "X-Verbalyze": "studio",
      ...(!form && body ? { "Content-Type": "application/json" } : {}),
    },
    method: method ?? (body ? "POST" : "GET"),
    body: form ? body : body ? JSON.stringify(body) : undefined,
  });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json)
    throw Error(
      typeof json?.detail === "string"
        ? json.detail
        : response.status === 429
          ? "Too many attempts. Try again in a minute."
          : response.status === 422
            ? "Check your inputs and field lengths."
            : "Studio API unavailable. Start the FastAPI server.",
    );
  return json;
}
export const modes: Record<string, string> = {
  technical: "Technical",
  behavioral: "Behavioral",
  "system-design": "System design",
  repository: "Defend your code",
  coding: "Live coding",
};
export const mean = (a: number[]) =>
  Math.round(a.reduce((x, y) => x + y, 0) / (a.length || 1));
export const clock = (time: number) =>
  Math.floor(time / 60) + ":" + String(Math.floor(time % 60)).padStart(2, "0");
