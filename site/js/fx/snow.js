// Nieve que cae... y se derrite cuando la tocás (estamos a 35°).

import { prefersReducedMotion } from '../lib/html.js';

export function startSnow() {
  if (prefersReducedMotion()) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'snow';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.prepend(canvas);
  const ctx = canvas.getContext('2d');
  let w = 0, h = 0, dpr = 1;
  let flakes = [];
  let running = true;

  const spawn = (top = false) => ({
    x: Math.random() * w,
    y: top ? -10 - Math.random() * 40 : Math.random() * h,
    r: 1 + Math.random() * 2.6,
    vy: 0.35 + Math.random() * 0.7,
    sway: Math.random() * Math.PI * 2,
    melt: 0,
  });

  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const target = Math.min(110, Math.round((w * h) / 9000));
    while (flakes.length < target) flakes.push(spawn());
    flakes.length = target;
  };

  const melt = (e) => {
    const x = e.clientX, y = e.clientY;
    for (const f of flakes) {
      if (!f.melt && Math.hypot(f.x - x, f.y - y) < 90) f.melt = 1;
    }
  };

  const tick = () => {
    if (!running) return;
    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < flakes.length; i++) {
      const f = flakes[i];
      if (f.melt) {
        // se convierte en gotita y se cae
        f.melt += 1;
        f.y += 2 + f.melt * 0.25;
        const a = Math.max(0, 1 - f.melt / 50);
        ctx.fillStyle = `rgba(160, 215, 255, ${a})`;
        ctx.beginPath();
        ctx.moveTo(f.x, f.y - f.r * 2.4);
        ctx.quadraticCurveTo(f.x + f.r * 1.3, f.y, f.x, f.y + f.r);
        ctx.quadraticCurveTo(f.x - f.r * 1.3, f.y, f.x, f.y - f.r * 2.4);
        ctx.fill();
        if (a <= 0) flakes[i] = spawn(true);
        continue;
      }
      f.sway += 0.012;
      f.y += f.vy;
      f.x += Math.sin(f.sway) * 0.35;
      if (f.y > h + 10) flakes[i] = spawn(true);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    requestAnimationFrame(tick);
  };

  resize();
  window.addEventListener('resize', resize);
  window.addEventListener('pointerdown', melt, { passive: true });
  document.addEventListener('visibilitychange', () => {
    const was = running;
    running = !document.hidden;
    if (running && !was) requestAnimationFrame(tick);
  });
  requestAnimationFrame(tick);
}
