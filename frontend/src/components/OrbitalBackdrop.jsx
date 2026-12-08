import React, { useEffect, useRef } from "react";

function createPerlin2D(seed = 2026) {
  const p = new Uint8Array(512);
  const perm = new Uint8Array(256);
  for (let i = 0; i < 256; i++) perm[i] = i;

  let s = seed >>> 0;
  for (let i = 255; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    const tmp = perm[i];
    perm[i] = perm[j];
    perm[j] = tmp;
  }
  for (let i = 0; i < 512; i++) p[i] = perm[i & 255];

  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const lerp = (a, b, t) => a + t * (b - a);
  const grad = (hash, x, y) => {
    const h = hash & 7;
    const u = h < 4 ? x : y;
    const v = h < 4 ? y : x;
    return ((h & 1) !== 0 ? -u : u) + ((h & 2) !== 0 ? -2.0 * v : 2.0 * v);
  };

  return (x, y) => {
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;
    const xf = x - Math.floor(x);
    const yf = y - Math.floor(y);
    const u = fade(xf);
    const v = fade(yf);

    const aa = p[p[X] + Y];
    const ab = p[p[X] + Y + 1];
    const ba = p[p[X + 1] + Y];
    const bb = p[p[X + 1] + Y + 1];

    const x1 = lerp(grad(aa, xf, yf), grad(ba, xf - 1, yf), u);
    const x2 = lerp(grad(ab, xf, yf - 1), grad(bb, xf - 1, yf - 1), u);
    return lerp(x1, x2, v) * 0.45;
  };
}

function mixRgb(a, b, t) {
  const k = Math.max(0, Math.min(1, t));
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k),
  ];
}

export default function OrbitalBackdrop() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    if (reduceMotion) return undefined;

    const noise2D = createPerlin2D(2026);
    const BASE_INK = [242, 238, 230];
    const ACCENT_BLUE = [14, 165, 233];
    const ACCENT_GREEN = [46, 229, 157];
    const TRAIL_LENGTH = 11;

    let width = 1;
    let height = 1;
    let dpr = 1;
    let cellSize = 160;
    let boxes = [];
    let particles = [];
    let time = 0;
    let rafId = 0;

    const pointer = { x: -9999, y: -9999, active: false };
    const isFinePointer = window.matchMedia?.("(pointer: fine)").matches ?? true;

    const buildBoxes = () => {
      boxes = [];
      const cols = Math.ceil(width / cellSize) + 1;
      const rows = Math.ceil(height / cellSize) + 1;
      const insets = [0, 6, 12];
      const spans = [
        [1, 1],
        [2, 1],
        [1, 2],
        [2, 2],
      ];

      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
          const hash = ((c * 73856093) ^ (r * 19349663)) >>> 0;
          if (hash % 5 !== 0) continue;
          const [wSpan, hSpan] = spans[(hash >>> 3) % spans.length];
          const inset = insets[(hash >>> 5) % insets.length];
          const hasTick = ((hash >>> 7) & 1) === 1;
          const isGreen = ((hash >>> 9) & 1) === 1;
          boxes.push({
            x: c * cellSize + inset,
            y: r * cellSize + inset,
            w: wSpan * cellSize - inset * 2,
            h: hSpan * cellSize - inset * 2,
            hasTick,
            isGreen,
            phase: (hash % 360) * (Math.PI / 180),
          });
        }
      }
    };

    const spawnParticle = (randomLife = false) => {
      const maxLife = 160 + Math.random() * 180;
      const x = Math.random() * width;
      const y = Math.random() * height;
      return {
        x,
        y,
        speed: 0.45 + Math.random() * 0.55,
        life: randomLife ? Math.random() * maxLife : 0,
        maxLife,
        isGreen: Math.random() > 0.55,
        trail: [{ x, y }],
      };
    };

    const initParticles = () => {
      const isMobile = width <= 768;
      const targetCount = isMobile
        ? 42
        : Math.min(130, Math.max(75, Math.floor((width * height) / 14000)));
      particles = Array.from({ length: targetCount }, () => spawnParticle(true));
    };

    const resize = () => {
      width = Math.max(1, window.innerWidth);
      height = Math.max(1, window.innerHeight);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      cellSize = width <= 768 ? 112 : 160;

      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      buildBoxes();
      initParticles();
    };

    const drawLinesAndBoxes = () => {
      const cols = Math.ceil(width / cellSize);
      const rows = Math.ceil(height / cellSize);

      ctx.lineWidth = 1;
      ctx.strokeStyle = `rgba(${BASE_INK[0]}, ${BASE_INK[1]}, ${BASE_INK[2]}, 0.055)`;
      ctx.beginPath();
      for (let c = 0; c <= cols; c++) {
        const x = Math.floor(c * cellSize) + 0.5;
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
      }
      for (let r = 0; r <= rows; r++) {
        const y = Math.floor(r * cellSize) + 0.5;
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();

      for (let c = 0; c <= cols; c++) {
        const gx = c * cellSize;
        for (let r = 0; r <= rows; r++) {
          const gy = r * cellSize;
          let prox = 0;
          if (pointer.active && isFinePointer) {
            const dist = Math.hypot(gx - pointer.x, gy - pointer.y);
            if (dist < 190) prox = 1 - dist / 190;
          }
          const accent = (c + r) % 2 === 0 ? ACCENT_BLUE : ACCENT_GREEN;
          const [cr, cg, cb] = mixRgb(BASE_INK, accent, prox);
          const alpha = 0.1 + prox * 0.42;
          ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${alpha.toFixed(3)})`;
          ctx.beginPath();
          const px = Math.floor(gx) + 0.5;
          const py = Math.floor(gy) + 0.5;
          ctx.moveTo(px - 3, py);
          ctx.lineTo(px + 3, py);
          ctx.moveTo(px, py - 3);
          ctx.lineTo(px, py + 3);
          ctx.stroke();
        }
      }

      for (const box of boxes) {
        const dx = Math.sin(time * 1.4 + box.phase) * 1.5;
        const dy = Math.cos(time * 1.2 + box.phase) * 1.5;
        const bx = Math.floor(box.x + dx) + 0.5;
        const by = Math.floor(box.y + dy) + 0.5;
        const bw = Math.max(8, box.w);
        const bh = Math.max(8, box.h);

        let prox = 0;
        if (pointer.active && isFinePointer) {
          const cx = bx + bw * 0.5;
          const cy = by + bh * 0.5;
          const dist = Math.hypot(cx - pointer.x, cy - pointer.y);
          if (dist < 237.5) prox = 1 - dist / 237.5;
        }

        const accent = box.isGreen ? ACCENT_GREEN : ACCENT_BLUE;
        const [sr, sg, sb] = mixRgb(BASE_INK, accent, prox);
        const strokeAlpha = 0.08 + prox * 0.34;
        ctx.strokeStyle = `rgba(${sr}, ${sg}, ${sb}, ${strokeAlpha.toFixed(3)})`;
        ctx.strokeRect(bx, by, bw, bh);

        if (box.hasTick) {
          ctx.beginPath();
          ctx.moveTo(bx, by + 10);
          ctx.lineTo(bx + 10, by);
          ctx.stroke();
        }

        if (prox > 0.05) {
          ctx.fillStyle = `rgba(${accent[0]}, ${accent[1]}, ${accent[2]}, ${(prox * 0.055).toFixed(3)})`;
          ctx.fillRect(bx, by, bw, bh);
        }
      }
    };

    const drawParticles = () => {
      ctx.lineWidth = 1;
      for (let i = 0; i < particles.length; i++) {
        const pt = particles[i];
        pt.life += 1;

        const angle = noise2D(pt.x * 0.0022, pt.y * 0.0022 + time) * Math.PI * 2.2;
        let vx = Math.cos(angle) * pt.speed;
        let vy = Math.sin(angle) * pt.speed;

        let prox = 0;
        if (pointer.active && isFinePointer) {
          const dx = pt.x - pointer.x;
          const dy = pt.y - pointer.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 190 && dist > 1) {
            prox = 1 - dist / 190;
            const nx = dx / dist;
            const ny = dy / dist;
            const push = prox * prox * 2.4;
            vx += (nx - ny * 0.35) * push;
            vy += (ny + nx * 0.35) * push;
          }
        }

        pt.x += vx;
        pt.y += vy;
        pt.trail.push({ x: pt.x, y: pt.y });
        if (pt.trail.length > TRAIL_LENGTH) pt.trail.shift();

        if (
          pt.life >= pt.maxLife ||
          pt.x < -20 ||
          pt.x > width + 20 ||
          pt.y < -20 ||
          pt.y > height + 20
        ) {
          particles[i] = spawnParticle(false);
          continue;
        }

        if (pt.trail.length < 2) continue;

        const lifeFade = Math.sin((pt.life / pt.maxLife) * Math.PI);
        const alpha = (0.14 + prox * 0.44) * lifeFade;
        const accent = pt.isGreen ? ACCENT_GREEN : ACCENT_BLUE;
        const [pr, pg, pb] = mixRgb(BASE_INK, accent, prox);

        ctx.strokeStyle = `rgba(${pr}, ${pg}, ${pb}, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(pt.trail[0].x, pt.trail[0].y);
        for (let t = 1; t < pt.trail.length; t++) {
          ctx.lineTo(pt.trail[t].x, pt.trail[t].y);
        }
        ctx.stroke();
      }
    };

    const step = () => {
      rafId = 0;
      if (document.hidden) return;
      time += 0.0018;
      ctx.clearRect(0, 0, width, height);
      drawLinesAndBoxes();
      drawParticles();
      rafId = requestAnimationFrame(step);
    };

    const onPointerMove = (e) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
    };

    const onPointerLeave = () => {
      pointer.active = false;
    };

    const onVisibility = () => {
      if (!document.hidden && !rafId) {
        rafId = requestAnimationFrame(step);
      }
    };

    resize();
    rafId = requestAnimationFrame(step);

    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onPointerLeave);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
      document.documentElement.removeEventListener("pointerleave", onPointerLeave);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return (
    <>
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#000000]" aria-hidden="true">
        <div
          className="absolute inset-0 hidden motion-reduce:block"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(242, 238, 230, 0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(242, 238, 230, 0.05) 1px, transparent 1px)",
            backgroundSize: "160px 160px",
          }}
        />
        <canvas ref={canvasRef} className="fixed inset-0 h-screen w-screen motion-reduce:hidden" />
      </div>

      <div
        className="pointer-events-none fixed inset-0 z-40 opacity-[0.032] mix-blend-screen"
        aria-hidden="true"
      >
        <svg className="h-full w-full" xmlns="http://www.w3.org/2000/svg">
          <filter id="arcFilmGrain">
            <feTurbulence type="fractalNoise" baseFrequency="0.82" numOctaves="3" stitchTiles="stitch" />
          </filter>
          <rect width="100%" height="100%" filter="url(#arcFilmGrain)" />
        </svg>
      </div>
    </>
  );
}
