// La página del regalo: "¿Sos vos?" → desatar el moño → romper el papel → ¡sorpresa!

import { decorate, BOW_SVG } from '../fx/common.js';
import { confetti } from '../fx/confetti.js';
import { html, $, mount, toast, vibrate, prefersReducedMotion } from '../lib/html.js';
import { parseGiftHash } from '../lib/links.js';
import { unlockIdentity, openFor, keyId } from '../lib/seal.js';
import * as store from '../lib/store.js';
import { formatBudget, formatDate, countdown } from '../lib/format.js';
import { buildIcs } from '../lib/ics.js';

decorate();
// Si cambia el link (otro regalo en la misma pestaña), empezamos de cero
window.addEventListener('hashchange', () => location.reload());

const app = $('#app');
const STRIPS = 6;
let data = null; // lo que viene en el link
let secret = null; // { r, w } a quién le regalás

init();

async function init() {
  try {
    data = await parseGiftHash(location.hash);
  } catch {
    return showBroken();
  }
  if (data.mode === 'simple') secret = { r: data.r, w: data.w };
  document.title = `🎁 Para ${data.g} · Secret Santa`;
  renderScene();
  showGate();
}

// ---------------------------------------------------------------------
// Escena: el regalo envuelto
// ---------------------------------------------------------------------

function wrapStyle() {
  // cada regalo tiene su papel, según el nombre
  const styles = ['wrap-red', 'wrap-green', 'wrap-cream'];
  let h = 0;
  for (const c of data.g) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return styles[h % styles.length];
}

function renderScene() {
  const ev = data.e || {};
  const strips = Array.from({ length: STRIPS }, (_, i) => html`<div class="strip" style="--i:${i}" data-strip="${i}"></div>`);
  mount(app, html`
    <p class="stage-kicker">${ev.n || 'Secret Santa'}</p>
    <h1 class="stage-title">Tenés un regalo <em>esperándote</em></h1>
    <div class="gift-area" id="gift-area">
      <div class="gift wiggle" id="gift">
        <div class="inside" id="inside" aria-live="polite"></div>
        <div class="paper ${wrapStyle()}" id="paper">${strips}</div>
        <div class="ribbon-v"></div>
        <div class="ribbon-h"></div>
        <div class="gift-tag"><small>Para</small>${data.g}</div>
      </div>
    </div>
    <div class="stage-help" id="help"></div>
    <div id="controls"></div>
    <div id="after"></div>
  `);
}

function setHelp(content) {
  mount($('#help'), content);
}

function setControls(content) {
  mount($('#controls'), content);
}

// ---------------------------------------------------------------------
// Paso 1: ¿Sos vos?
// ---------------------------------------------------------------------

function showGate() {
  setHelp(html`Abrilo cuando nadie esté mirando 👀`);
  setControls(html`
    <div class="gate">
      <p class="question">¿Sos <span class="hand">${data.g}</span>?</p>
      <div class="btn-row center">
        <button class="btn btn-big" id="yes">Sí, soy yo</button>
        <button class="btn btn-ghost" id="no">No</button>
      </div>
    </div>`);
  $('#yes').onclick = onYes;
  $('#no').onclick = () => {
    setHelp(html`<b>Entonces cerrá esto, che</b> 🙈<br>Este regalo es de ${data.g}. Si te llegó por error, avisale a quien organizó el sorteo.`);
    setControls(html`<button class="link-btn" id="back">Ups, sí era yo</button>`);
    $('#back').onclick = showGate;
  };
}

async function onYes() {
  if (secret) return showRibbon();
  // Modo a ciegas: ¿tenemos la clave guardada en este navegador?
  const jwk = store.getKey(keyId(data.k));
  if (jwk) {
    try {
      secret = await openFor(jwk, data);
      return showRibbon();
    } catch { /* la clave guardada no sirve, pedimos la palabra */ }
  }
  showSecretForm();
}

// ---------------------------------------------------------------------
// Paso 1b (modo a ciegas): palabra secreta
// ---------------------------------------------------------------------

function showSecretForm() {
  setHelp(html`Este regalo tiene <b>candado</b> 🔒`);
  setControls(html`
    <form class="secret-form" id="secret-form" autocomplete="off">
      <div class="card">
        <p>Se abre con la <b>palabra secreta</b> que elegiste cuando escribiste tu carta a Papá Noel.</p>
        <label class="field" for="secret"><span>Tu palabra secreta</span></label>
        <div class="secret-input">
          <input type="password" id="secret" autocapitalize="none" autocorrect="off" spellcheck="false" required>
          <button type="button" class="icon-btn" id="peek" aria-label="Mostrar u ocultar">👁️</button>
        </div>
        <p class="hint">No importan las mayúsculas.</p>
        <button class="btn btn-block" type="submit" id="unlock">Abrir el candado 🔓</button>
        <p class="hint" id="secret-msg" role="alert"></p>
      </div>
    </form>`);
  const input = $('#secret');
  input.focus();
  $('#peek').onclick = () => { input.type = input.type === 'password' ? 'text' : 'password'; };
  $('#secret-form').onsubmit = async (e) => {
    e.preventDefault();
    const btn = $('#unlock');
    const msg = $('#secret-msg');
    btn.disabled = true;
    btn.textContent = 'Buscando la llave…';
    msg.textContent = '';
    try {
      const jwk = await unlockIdentity(input.value, data.k, data.wk);
      secret = await openFor(jwk, data);
      store.saveKey(keyId(data.k), jwk);
      showRibbon();
    } catch (err) {
      btn.disabled = false;
      btn.textContent = 'Abrir el candado 🔓';
      if (err.message === 'wrong-secret') {
        msg.textContent = 'Esa no es 🤔 Probá de nuevo (fijate que no tenga espacios de más).';
        const card = $('#secret-form .card');
        card.classList.remove('shake-x');
        void card.offsetWidth;
        card.classList.add('shake-x');
        vibrate([20, 40, 20]);
        input.select();
      } else {
        showBroken();
      }
    }
  };
}

// ---------------------------------------------------------------------
// Paso 2: desatar el moño
// ---------------------------------------------------------------------

function showRibbon() {
  const area = $('#gift-area');
  const bow = document.createElement('button');
  bow.className = 'bow';
  bow.id = 'bow';
  bow.type = 'button';
  bow.setAttribute('aria-label', 'Desatar el moño');
  bow.innerHTML = BOW_SVG + '<span class="bow-hint" aria-hidden="true">¡tirá! ↓</span>';
  area.append(bow);
  setHelp(html`<b>Tirá del moño</b> para desatarlo 🎀<br><small class="muted">Arrastralo con el dedo para abajo</small>`);
  setControls('');
  $('#inside').innerHTML = '';
  bow.focus({ preventScroll: true });

  let start = null;
  let taps = 0;
  let done = false;

  const untie = () => {
    if (done) return;
    done = true;
    vibrate(35);
    bow.classList.remove('pulling');
    bow.classList.add('gone');
    $('#gift').classList.remove('wiggle');
    $('#gift-area').classList.add('untied');
    setTimeout(() => { bow.remove(); showTear(); }, prefersReducedMotion() ? 50 : 650);
  };

  bow.addEventListener('pointerdown', (e) => {
    start = { x: e.clientX, y: e.clientY };
    bow.setPointerCapture(e.pointerId);
    bow.classList.add('pulling');
  });
  bow.addEventListener('pointermove', (e) => {
    if (!start || done) return;
    const dx = e.clientX - start.x;
    const dy = Math.max(-20, e.clientY - start.y);
    const dist = Math.hypot(dx, dy);
    bow.style.transform = `translate(${dx * 0.45}px, ${dy * 0.55}px) rotate(${dx * 0.12}deg) scale(${1 + Math.min(dist, 90) / 600})`;
    if (dist > 85) untie();
  });
  const end = () => {
    if (!start || done) return;
    start = null;
    bow.classList.remove('pulling');
    bow.style.transform = '';
  };
  bow.addEventListener('pointerup', end);
  bow.addEventListener('pointercancel', end);
  bow.addEventListener('click', (e) => {
    // Con teclado (Enter/Espacio) se desata directo; con toques, al segundo
    if (e.detail === 0) return untie();
    taps++;
    if (taps >= 2) untie();
    else setHelp(html`¡Más fuerte! 💪 <b>Arrastralo para abajo</b><br><small class="muted">(o tocalo otra vez)</small>`);
  });
}

// ---------------------------------------------------------------------
// Paso 3: romper el papel
// ---------------------------------------------------------------------

function showTear() {
  // La tarjeta de adentro recién se arma ahora
  mount($('#inside'), html`
    <span class="pre">Este año le regalás a…</span>
    <span class="who">${secret.r}</span>
    <span class="star" aria-hidden="true">★</span>`);
  setHelp(html`<b>¡Ahora rompé el papel!</b> Pasá el dedo por arriba 👆`);
  setControls(html`<button class="link-btn muted" id="rip">¿No te anda? Tocá acá para romperlo</button>`);

  const paper = $('#paper');
  let torn = 0;
  let pressing = false;
  let last = null;
  let finished = false;

  const finish = () => {
    if (finished) return;
    finished = true;
    setControls('');
    const rest = [...paper.querySelectorAll('.strip:not(.torn)')];
    rest.forEach((s, i) => setTimeout(() => tear(s, i % 2 ? 1 : -1), i * 90));
    setTimeout(reveal, rest.length * 90 + 250);
  };

  const tear = (strip, dir = 1) => {
    if (!strip || strip.classList.contains('torn')) return;
    strip.style.setProperty('--tx', `${dir * (60 + Math.random() * 120)}px`);
    strip.style.setProperty('--rot', `${dir * (20 + Math.random() * 50)}deg`);
    strip.classList.add('torn');
    vibrate(12);
    torn++;
    if (torn >= STRIPS - 2) finish();
  };

  const stripAt = (x, y) => {
    const el = document.elementFromPoint(x, y);
    return el && el.closest && el.closest('.strip:not(.torn)');
  };

  paper.addEventListener('pointerdown', (e) => {
    pressing = true;
    last = { x: e.clientX, y: e.clientY };
    try { paper.releasePointerCapture(e.pointerId); } catch { /* nada */ }
  });
  paper.addEventListener('pointermove', (e) => {
    if (!pressing || finished) return;
    const dx = e.clientX - last.x, dy = e.clientY - last.y;
    if (Math.hypot(dx, dy) < 14) return;
    tear(stripAt(e.clientX, e.clientY), dx >= 0 ? 1 : -1);
    last = { x: e.clientX, y: e.clientY };
  });
  window.addEventListener('pointerup', () => { pressing = false; });
  window.addEventListener('pointercancel', () => { pressing = false; });
  paper.addEventListener('click', (e) => {
    if (finished) return;
    tear(stripAt(e.clientX, e.clientY) || e.target.closest('.strip'), Math.random() < 0.5 ? -1 : 1);
  });
  $('#rip').onclick = () => {
    const next = paper.querySelector('.strip:not(.torn)');
    if (next) tear(next, 1);
  };
}

// ---------------------------------------------------------------------
// Paso 4: ¡sorpresa!
// ---------------------------------------------------------------------

function reveal() {
  const ev = data.e || {};
  vibrate([30, 60, 30, 60, 80]);
  const rect = $('#gift-area').getBoundingClientRect();
  confetti({ x: (rect.left + rect.width / 2) / innerWidth, y: (rect.top + rect.height / 2) / innerHeight });
  setHelp(html`<b>¡Shhh!</b> Esto queda entre vos y Papá Noel 🤫`);
  setControls('');

  const budget = formatBudget(ev.b);
  const when = formatDate(ev.d, ev.t);
  const left = countdown(ev.d);
  mount($('#after'), html`
    <section class="after card">
      <ul class="facts">
        ${when ? html`<li><span class="ico">📅</span><div><b>Cuándo</b><span>${when}</span>${left ? html` <span class="thermo">${left}</span>` : ''}</div></li>` : ''}
        ${budget ? html`<li><span class="ico">💰</span><div><b>Presupuesto</b><span>${budget}</span><br><small class="muted">Ni un peso más, que después viene enero.</small></div></li>` : ''}
        ${ev.p ? html`<li><span class="ico">📍</span><div><b>Dónde</b><span>${ev.p}</span></div></li>` : ''}
        <li><span class="ico">🌡️</span><div><b>Pronóstico</b><span>35° a la sombra (seguro)</span><br><small class="muted">Si regalás chocolate, que no se derrita.</small></div></li>
      </ul>
      ${secret.w
        ? html`<div class="wishes"><h3>💌 La carta de ${secret.r} a Papá Noel</h3><p>${secret.w}</p></div>`
        : html`<p class="callout"><span class="ico">🕵️</span><span>${secret.r} no dejó pistas. Te toca hacer de detective.</span></p>`}
      ${ev.m ? html`<p class="elf-note"><b>${ev.o ? `${ev.o}, el elfo a cargo,` : 'El elfo a cargo'} dice:</b> “${ev.m}”</p>` : ''}
      <div class="btn-row">
        ${ev.d ? html`<button class="btn btn-sm btn-green" id="ics">📅 Agendar</button>` : ''}
        <button class="btn btn-sm btn-light" id="rewrap">🎁 Volver a envolver</button>
      </div>
    </section>`);

  $('#rewrap').onclick = () => {
    renderScene();
    showRibbon();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const ics = $('#ics');
  if (ics) ics.onclick = () => downloadIcs(ev);
  $('#after').scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'nearest' });
}

function downloadIcs(ev) {
  const text = buildIcs(ev, { uid: (data.s || 'ss') + '-' + Date.now(), description: 'Secret Santa 🎅 ¡No te olvides el regalo!' });
  if (!text) return;
  const url = URL.createObjectURL(new Blob([text], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'secret-santa.ics';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  toast('📅 Listo, abrí el archivo para agendarlo');
}

// ---------------------------------------------------------------------

function showBroken() {
  document.title = 'Link roto · Secret Santa';
  mount(app, html`
    <section class="card oops">
      <div class="big" aria-hidden="true">🦌</div>
      <h2>Este link llegó mordido por un reno</h2>
      <p>Parece que se cortó en el camino. Pedile a quien organizó el sorteo que te lo mande de nuevo, y abrilo entero (con todo lo que viene después del <b>#</b>).</p>
      <a class="btn" href="../">Ir al inicio</a>
    </section>`);
}
