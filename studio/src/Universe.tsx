import { useEffect, useRef, type RefObject } from "react";

const { sin, cos, PI } = Math;
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

// Each sample follows the same path through the five scroll poses.
export default function Universe({
  meter,
  paused,
}: {
  meter: RefObject<AnalyserNode | null>;
  paused: boolean;
}) {
  const surface = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = surface.current!,
      ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;
    const stage = canvas.parentElement!,
      track = stage.parentElement!;
    const cards = Array.from(
      stage.querySelectorAll<HTMLElement>(".vu-overlay"),
    );
    const bars = track.querySelectorAll<HTMLElement>(".vu-mic .vu-bars i");
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    let w = 0,
      h = 0,
      dpr = 1,
      frame = 0,
      time = 0,
      last = 0,
      visible = false,
      dirty = true;
    let targetX = 0,
      targetY = 0,
      px = 0,
      py = 0,
      level = 0;
    const bins = new Uint8Array(128);
    const colors = Array.from(
      { length: 48 },
      (_, i) => "hsl(" + (186 + i * 2.43) + " 100% 73%)",
    );
    const stars = Array.from({ length: 440 }, () => [
      Math.random(),
      Math.random(),
      Math.random(),
      Math.random(),
    ]);
    const rows = 76,
      cols = 178;
    const points = Array.from({ length: rows * cols }, (_, i) => {
      const k = Math.floor(i / cols),
        u = (i % cols) / cols,
        v = k / (rows - 1),
        lat = (v - 0.5) * PI;
      return {
        u,
        v,
        sl: sin(lat),
        cl: cos(lat),
        angle: 2 * PI * u,
        j: Math.random() - 0.5,
      };
    });
    const resize = () => {
      w = stage.clientWidth;
      h = stage.clientHeight;
      dpr = Math.min(2, devicePixelRatio || 1);
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      dirty = true;
    };
    const pointer = (e: PointerEvent) => {
      targetX = e.clientX / w - 0.5;
      targetY = e.clientY / h - 0.5;
    };
    const scroll = () => {
      dirty = true;
    };
    function glow(x: number, y: number, r: number, c: string) {
      const gradient = ctx!.createRadialGradient(x, y, 0, x, y, r);
      gradient.addColorStop(0, c);
      gradient.addColorStop(1, "rgba(8,8,21,0)");
      ctx!.fillStyle = gradient;
      ctx!.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    function draw(now: number) {
      if (!visible || !ctx) return;
      frame = requestAnimationFrame(draw);
      const still = paused || reduce.matches;
      if (!dirty && (still || now - last < 30)) return;
      dirty = false;
      if (!still) time += Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = time;
      const mobile = w < 760;
      const step =
        clamp(-track.getBoundingClientRect().top / (track.offsetHeight - h)) *
        4;
      const p = still ? Math.round(step) : step;
      const [a, b, c, d] = [0, 1, 2, 3].map((n) =>
        smooth((p - n - 0.12) / 0.7),
      );
      cards.forEach((card, i) => {
        card.style.opacity = String(
          smooth((0.57 - Math.abs(p - 2 - i)) / 0.28),
        );
      });
      px += ((still ? 0 : targetX) - px) * 0.045;
      py += ((still ? 0 : targetY) - py) * 0.045;
      const analyser = meter.current;
      if (analyser) analyser.getByteFrequencyData(bins);
      else bins.fill(0);
      if (analyser && !still)
        bars.forEach((bar, i) =>
          bar.style.setProperty(
            "--level",
            String(0.15 + bins[i * 2 + 1] / 220),
          ),
        );
      level +=
        (bins.slice(1, 50).reduce((s, v) => s + v, 0) / 12495 - level) * 0.24;
      const r = Math.min(w * (mobile ? 0.37 : 0.205), h * 0.242, 265);
      const cx = mix(
        w * 0.5,
        mobile ? w * 0.5 : w * 0.5 + Math.min(w * 0.225, 278),
        a,
      );
      const cy = mix(
        h * (mobile ? 0.764 : 0.78),
        h * (mobile ? 0.72 : 0.53),
        a,
      );
      const size = Math.min(mobile ? w * 0.78 : w * 0.39, 500, h * 0.56);
      ctx.fillStyle = "#07080f";
      ctx.fillRect(0, 0, w, h);
      glow(w * 0.5, h * 0.4, w * 0.5, "#16112f8c");
      glow(cx, cy, r * 2.6, "#44209cc9");
      glow(cx - r * 0.7, cy + r * 0.05, r * 1.5, "#055fb891");
      glow(cx + r * 0.65, cy - r * 0.15, r * 1.28, "#872cce7a");
      for (const [x, y, k, j] of stars) {
        ctx.fillStyle = k > 0.5 ? "#bdadff" : "#86eaff";
        ctx.globalAlpha =
          (0.36 + 0.22 * sin(t * k * 2 + j * 70)) *
          clamp(Math.abs(x - 0.5) * 3 + 0.22);
        ctx.fillRect(
          x * w + px * 30 * k,
          ((((y + 1 - t * 0.006 * (1 + k)) % 1) + 1) % 1) * h + py * 14,
          1.6 * k + 0.4,
          1.6 * k + 0.4,
        );
      }
      ctx.globalCompositeOperation = "lighter";
      if (a < 1) {
        // Two banks of phase-shifted filaments surround the sphere.
        for (let side of [-1, 1]) {
          const grad = ctx.createLinearGradient(cx, 0, cx + side * w * 0.5, 0);
          grad.addColorStop(0, "#7e68ff00");
          grad.addColorStop(0.32, side < 0 ? "#3dd6fe" : "#d858ff");
          grad.addColorStop(0.72, side < 0 ? "#397cfe" : "#8244fa");
          grad.addColorStop(1, "#8b5dff75");
          ctx.strokeStyle = grad;
          for (let i = 0; i < 84; i++) {
            const f = i / 84;
            ctx.lineWidth = i % 8 === 0 ? 1.1 : 0.65;
            ctx.globalAlpha = (1 - a) * (i % 8 === 0 ? 0.32 : 0.102);
            ctx.beginPath();
            for (let j = 0; j <= 160; j++) {
              const q = j / 160,
                x = cx + side * q * w * 0.56;
              const y =
                cy +
                r *
                  (0.13 +
                    0.32 * sin(q * 6.6 + side * 0.6 + t * 0.36 + f * 2.7) +
                    0.24 * cos(q * 10 - f * 3 + t * 0.33) +
                    0.45 * (f - 0.5) +
                    level * sin(9 * q + t * 5)) +
                (q - 0.5) * py * 65;
              ctx.lineTo(x, y);
            }
            ctx.stroke();
          }
        }
      }
      ctx.globalAlpha = 1;
      const rot = t * 0.24 + px * 0.78,
        tilt = 0.32 + py * 0.7 + 0.17 * sin(t * 0.55);
      const ct = cos(tilt),
        st = sin(tilt);
      for (let i = 0; i < points.length; i += mobile ? 2 : 1) {
        const { u, v, sl, cl, angle, j } = points[i];
        const longitude = angle + rot + 0.55 * sin(v * 6 + t * 0.6);
        const x = cl * cos(longitude),
          y = sl * ct - cl * sin(longitude) * st,
          z = sl * st + cl * sin(longitude) * ct;
        const ripples =
          sin(4 * angle + v * 10 + t * 1.12) * 0.065 +
          sin(v * 17 + 2 * angle - t * 0.8) * 0.052;
        const bass = bins[Math.floor(u * 60)] / 255;
        const radius =
          (r * (0.91 + ripples * cl + level * 0.23 + bass * 0.12 + 0.012 * j)) /
          (1 - z * 0.13);
        const wave =
          0.08 +
          0.36 *
            (0.55 + 0.45 * cos(u * 7 - 3)) *
            (0.56 + 0.44 * sin(32 * u + t * 2)) *
            (0.65 + 0.35 * cos(17 * u - t));
        let dx = mix(radius * x + px * r * 0.12, size * (u - 0.5), a);
        let dy = mix(
          radius * y + py * r * 0.12,
          size * (v - 0.5) * wave * 1.55,
          a,
        );
        const lane = Math.floor(v * 3);
        dx = mix(dx, size * ((u - 0.5) * 0.69 + (0.5 - (lane % 2)) * 0.18), b);
        dy = mix(
          dy,
          size * ((lane - 1) * 0.225 + (((v * 3) % 1) - 0.5) * 0.14),
          b,
        );
        const bar = Math.floor(u * 8),
          m = (u * 8) % 1;
        dx = mix(dx, size * ((bar - 3.5) * 0.106 + (m - 0.5) * 0.068), c);
        dy = mix(
          dy,
          size *
            (0.26 -
              v *
                ([0.2, 0.29, 0.25, 0.39, 0.34, 0.48, 0.42, 0.55][bar] +
                  0.01 * sin(t * 3 + bar))),
          c,
        );
        const stop = Math.floor(u * 3),
          local = (u * 3) % 1;
        dx = mix(
          dx,
          size *
            (-0.36 +
              0.039 * cos(angle * 19) * v +
              0.025 * sin(stop * PI * 0.5)),
          d,
        );
        dy = mix(
          dy,
          size * ((stop - 1) * 0.235 + 0.039 * sin(angle * 19) * v),
          d,
        );
        if (d && i % 8 === 0) dy = mix(dy, size * (local - 0.5) * 0.47, d);
        const hue = clamp(0.48 + 0.38 * x + 0.13 * y + 0.09 * sin(v * 9 + t));
        ctx.fillStyle = i % 9 === 0 ? "#eef4ff" : colors[Math.floor(hue * 47)];
        ctx.globalAlpha =
          mix(0.13 + (0.7 * (z + 1)) / 2, 0.49, a) *
          (1 - 0.93 * (b - c)) *
          (1 - 0.75 * d);
        const dot =
          (mobile ? 1.1 : 1) * mix(0.63 + (0.49 + j * 0.65) * (1 + z), 1.03, a);
        ctx.fillRect(cx + dx, cy + dy, dot, dot);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      cancelAnimationFrame(frame);
      if (visible) {
        dirty = true;
        frame = requestAnimationFrame(draw);
      }
    });
    resize();
    observer.observe(stage);
    window.addEventListener("resize", resize);
    window.addEventListener("scroll", scroll, { passive: true });
    window.addEventListener("pointermove", pointer);
    reduce.addEventListener("change", scroll);
    return () => {
      visible = false;
      observer.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", scroll);
      window.removeEventListener("pointermove", pointer);
      reduce.removeEventListener("change", scroll);
    };
  }, [meter, paused]);
  return <canvas ref={surface} aria-hidden="true" />;
}
