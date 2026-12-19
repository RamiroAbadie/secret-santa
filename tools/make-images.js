// Genera las imágenes estáticas (vista previa de links e ícono) con Playwright.
// Uso:  docker compose run --rm -v "$PWD:/work" -w /work test node tools/make-images.js
import { chromium } from '@playwright/test';

const BASE = process.env.BASE_URL || 'http://localhost:8080/secret-santa/';
const lights = '<div class="lights">' + '<i></i>'.repeat(30) + '</div>';

const gift = (label) => `
<svg viewBox="0 0 170 150" width="380" height="335">
  <ellipse cx="80" cy="144" rx="66" ry="6" fill="#000" opacity=".25"/>
  <rect x="22" y="62" width="116" height="80" rx="6" fill="#d42a3c"/>
  <g fill="#fdf6e8"><circle cx="40" cy="80" r="4"/><circle cx="58" cy="118" r="4"/><circle cx="112" cy="84" r="4"/>
  <circle cx="122" cy="124" r="4"/><circle cx="36" cy="128" r="3"/><circle cx="104" cy="106" r="3"/></g>
  <rect x="14" y="46" width="132" height="22" rx="5" fill="#a8182a"/>
  <rect x="72" y="46" width="16" height="96" fill="#eab04c"/>
  <rect x="72" y="46" width="16" height="22" fill="#c98b25"/>
  <path d="M80 46c-8-20-34-28-38-14-4 12 22 16 38 14zM80 46c8-20 34-28 38-14 4 12-22 16-38 14z" fill="#eab04c" stroke="#b67a1c" stroke-width="2"/>
  <circle cx="80" cy="45" r="6" fill="#c98b25"/>
  <g transform="rotate(12 140 92)">
    <path d="M120 82 L134 72 L166 72 L166 104 L134 104 L120 94Z" fill="#d2a874"/>
    <circle cx="131" cy="88" r="3" fill="#0e3b2c"/>
    <text x="138" y="86" font-family="Caveat" font-weight="700" font-size="11" fill="#1d2b3a">Para:</text>
    <text x="138" y="99" font-family="Caveat" font-weight="700" font-size="14" fill="#1d2b3a">${label}</text>
  </g>
</svg>`;

const page = (body) => `<!DOCTYPE html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="${BASE}css/styles.css">
<style>
  body { margin: 0; width: 1200px; height: 630px; overflow: hidden; }
  .og { position: relative; display: flex; align-items: center; justify-content: space-between; padding: 0 90px; height: 584px; }
  .og .hero-title { text-align: left; margin: 0; }
  .og .hero-title .t1 { font-size: 92px; transform: rotate(-4deg); }
  .og .hero-title .t2 { font-size: 170px; }
  .og .tagline { font-size: 46px; margin: 26px 0 0; text-align: left; }
  .og .sticker { top: 40px; right: 60px; width: 140px; height: 140px; font-size: 1.15rem; }
  .og .sticker b { font-size: 2.6rem; }
  .og h1.big { font-family: var(--font-display); font-weight: 800; font-size: 84px; line-height: 1; margin: 0; color: var(--crema); }
  .og h1.big em { color: var(--dorado); }
  .og p.sub { font-family: var(--font-hand); font-size: 44px; color: var(--dorado); margin: 22px 0 0; }
</style></head><body>${lights}${body}</body></html>`;

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1200, height: 630 } });
const p = await ctx.newPage();

async function render(html, path, opts = {}) {
  // Servimos el HTML desde el mismo origen del sitio para que carguen las tipografías
  const url = BASE + '__make-images.html';
  await p.unrouteAll();
  await p.route(url, (r) => r.fulfill({ body: html, contentType: 'text/html; charset=utf-8' }));
  await p.goto(url, { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path, ...opts });
  console.log('✓', path);
}

await render(page(`
  <div class="og">
    <div>
      <h1 class="hero-title"><span class="t1">Secret</span><span class="t2">Santa</span></h1>
      <p class="tagline">el amigo invisible que no se chusmea</p>
    </div>
    ${gift('vos')}
    <div class="sticker"><span>Navidad<b>35°</b>edición verano</span></div>
  </div>`), 'site/img/og.png');

await render(page(`
  <div class="og">
    <div>
      <h1 class="big">Tenés un regalo<br><em>esperándote</em></h1>
      <p class="sub">Abrilo cuando nadie esté mirando 🤫</p>
    </div>
    ${gift('vos')}
  </div>`), 'site/img/og-regalo.png');

// Ícono para "Agregar a inicio" (180×180)
await p.setViewportSize({ width: 180, height: 180 });
await render(`<!DOCTYPE html><html><body style="margin:0;background:#0e3b2c;display:grid;place-items:center;width:180px;height:180px">
  <img src="${BASE}img/favicon.svg" width="132" height="132"></body></html>`, 'site/img/apple-touch-icon.png');

await browser.close();
