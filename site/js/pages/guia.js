// Guía paso a paso: arma un sorteo de prueba y recorre todo el camino,
// desde cargar los nombres hasta abrir uno de los regalos.
//
// El paso en el que va la guía se guarda en sessionStorage, así sobrevive
// al pasar de la página del organizador a la del regalo (en la misma pestaña).
// Se puede cerrar en cualquier momento con la ✕ o con Escape.

import { html, $, mount, toast, prefersReducedMotion } from '../lib/html.js';
import * as store from '../lib/store.js';
import { createSorteo } from '../lib/sorteo.js';
import { rootUrl } from '../lib/links.js';
import { countEvent } from '../lib/stats.js';

const STATE = 'ss:guia';
const SEEN = 'ss:guia:visto:v1';
const DEMO_NAMES = 'Ana, Beto, Caro, Dani';

// ---------------------------------------------------------------------
// El sorteo de prueba
// ---------------------------------------------------------------------

const demo = () => (st?.sid ? store.getSorteo(st.sid) : null);
const firstName = () => demo()?.people[0]?.name || 'Ana';

function createDemo() {
  for (const s of store.listSorteos()) if (s.demo) store.deleteSorteo(s.id);
  const s = createSorteo('rapido');
  s.demo = true;
  Object.assign(s.ev, { n: 'Sorteo de prueba', b: 20000, p: 'En casa', m: 'Esto es una prueba: nadie recibe nada.' });
  store.saveSorteo(s);
  st.sid = s.id;
  save();
  goTo('editor');
}

function fillPeople() {
  const input = $('#add-name');
  if (!input) return;
  input.value = DEMO_NAMES;
  input.form.requestSubmit();
}

function addRule() {
  const pick = (sel, name, fallback) => {
    const el = $(sel);
    const opt = [...el.options].find((o) => o.textContent.trim() === name) || el.options[fallback];
    if (opt) el.value = opt.value;
  };
  if (!$('#ex-a')) return;
  const [a, b] = demo()?.people || [];
  pick('#ex-a', a?.name, 0);
  pick('#ex-b', b?.name, 1);
  $('#ex-kind').value = 'both';
  $('[data-act="ex-add"]').click();
}

function ripAll() {
  const t = setInterval(() => {
    const b = $('#rip');
    if (!b) return clearInterval(t);
    b.click();
  }, 160);
}

function demoGiftLink() {
  const s = demo();
  const p = s?.people[0];
  return p && s.links[p.id];
}

// ---------------------------------------------------------------------
// Los pasos
// ---------------------------------------------------------------------
// where: en qué pantalla tiene que estar (home, editor, regalo)
// target: lo que se resalta · until: algo que tiene que hacer la persona
// help: un botón que lo hace por ella · next: botón de avanzar a medida

const STEPS = [
  {
    where: 'home', target: '#armar .modes',
    title: 'Dos maneras de armarlo',
    text: () => html`<b>Rápido:</b> vos cargás los nombres. <b>A ciegas:</b> cada uno se anota con una palabra secreta, y ni vos podés ver a quién le tocó.<br>Para practicar, armemos uno rápido de prueba.`,
    next: { label: 'Armar el de prueba', run: createDemo },
  },
  {
    where: 'editor', target: '[data-card="event"]',
    title: 'Los datos del intercambio',
    text: () => html`Nombre, fecha, presupuesto, lugar y un mensaje para todos. Te dejé algunos cargados: cambiá lo que quieras. Todo se guarda solo, en este navegador.`,
  },
  {
    where: 'editor', target: '[data-card="people"]',
    title: '¿Quiénes participan?',
    text: () => html`Escribí los nombres y tocá <b>Agregar</b>. Podés poner varios juntos, separados por coma. Hacen falta al menos 3.`,
    until: () => (demo()?.people.length || 0) >= 3,
    help: { label: 'Cargalos por mí', run: fillPeople },
  },
  {
    where: 'editor', target: '.people .person',
    title: 'Pistas para quien regala',
    text: () => html`Con el lápiz ✏️ podés anotar pistas o deseos de cada uno: talle, gustos, lo que no quiere. Las ve sólo la persona que le tiene que regalar.`,
  },
  {
    where: 'editor', target: '[data-card="rules"]',
    title: 'Reglas',
    text: () => html`Si hay parejas que no se tienen que regalar entre sí, marcalas acá. Más abajo podés evitar que dos personas se regalen mutuamente, o hacer una sola ronda.`,
    help: { label: () => { const [a, b] = demo()?.people || []; return a && b ? `Probá con ${a.name} ↔ ${b.name}` : 'Probá con una'; }, run: addRule, hideWhen: () => (demo()?.ex.length || 0) > 0 },
  },
  {
    where: 'editor', target: '#draw-card',
    title: 'Sortear',
    text: () => html`Tocá <b>Sortear</b>. El resultado no aparece en pantalla: queda cifrado adentro del link de cada uno.`,
    until: () => !!demo()?.drawnAt,
    help: { label: 'Sortear por mí', run: () => $('[data-act="draw"]')?.click() },
  },
  {
    where: 'editor', target: '#send-card',
    title: 'Mandar los links',
    text: () => html`Cada persona tiene su propio link. Mandáselo por privado con <b>WhatsApp</b>, o copialo. No hace falta que estén todos juntos: cada uno lo abre cuando quiere. El tilde <b>enviado</b> te ayuda a llevar la cuenta.`,
  },
  {
    where: 'editor', target: '.send-item',
    title: 'Lo que recibe cada uno',
    text: () => html`Veamos qué le aparece a ${firstName()} cuando abre su link. En un sorteo real no abras links de otros; este es de prueba.`,
    next: { label: () => `Abrir el regalo de ${firstName()}`, run: () => goTo('regalo') },
  },
  {
    where: 'regalo', target: '.gate',
    title: 'Primero confirma que es la persona',
    text: () => html`Así, si el link le llega a otra persona por error, no ve nada. Tocá <b>Sí, soy yo</b>.`,
    until: () => !!$('#bow') || !!$('#inside .who'),
  },
  {
    where: 'regalo', target: '#gift-area',
    title: 'Desatar el moño',
    text: () => html`Hay que tirar del moño para abajo con el dedo. También se puede tocar dos veces.`,
    until: () => !!$('#inside .who'),
    help: { label: 'Desatalo por mí', run: () => $('#bow')?.click() },
  },
  {
    where: 'regalo', target: '#gift-area',
    title: 'Romper el papel',
    text: () => html`Ahora pasá el dedo por arriba del papel para romperlo.`,
    until: () => !!$('#after .facts'),
    help: { label: 'Rompelo por mí', run: ripAll },
  },
  {
    where: 'regalo', target: '#after',
    title: 'A quién le regala',
    text: () => html`Arriba aparece a quién le regala. Acá, la fecha, el presupuesto, el lugar, las pistas y tu mensaje. <b>Volver a envolver</b> lo tapa de nuevo.`,
  },
  {
    where: 'regalo', target: null,
    title: 'Listo, eso es todo',
    text: () => html`Ya viste el recorrido completo. Para un sorteo real, empezá uno nuevo desde el inicio.<br>Si después te queda alguna duda, tocá <b>Guía</b> arriba de todo y la repasamos.`,
    final: true,
  },
];

// ---------------------------------------------------------------------
// Estado
// ---------------------------------------------------------------------

let page = 'home'; // en qué página estamos: home o regalo
let st = null; // { i, sid }
let ui = null; // { root, spot, card }
let shown = null; // { i, where, doneAtStart, advancing, scrolled, since }
let raf = 0;
let dock = 'bottom';

function load() {
  try { return JSON.parse(sessionStorage.getItem(STATE)); } catch { return null; }
}
function save() {
  try { sessionStorage.setItem(STATE, JSON.stringify(st)); } catch { /* nada */ }
}
function clear() {
  try { sessionStorage.removeItem(STATE); } catch { /* nada */ }
}
function markSeen() {
  try { localStorage.setItem(SEEN, '1'); } catch { /* nada */ }
}
function wasSeen() {
  try { return !!localStorage.getItem(SEEN); } catch { return true; }
}

/**
 * Arranca la guía en esta página.
 * page: 'home' | 'regalo'. En el regalo, sid es el sorteo del link abierto.
 */
export function initGuide(p, { sid } = {}) {
  page = p;
  const btn = document.getElementById('guia-btn');
  if (btn) btn.addEventListener('click', () => (st ? showStep() : start()));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && ui && !document.querySelector('dialog[open]')) close();
  });

  st = load();
  if (st && page === 'regalo' && sid !== st.sid) { st = null; return; }
  if (st) return showStep();
  if (page === 'home' && !location.hash && !wasSeen() && store.listSorteos().length === 0) offer();
}

/** ¿Hay una guía en curso? (lo que pase en el sorteo de prueba no se cuenta) */
export const guideActive = () => !!st;

function start() {
  markSeen();
  countEvent('guia-empezada');
  st = { i: 0, sid: null };
  save();
  if (here() !== 'home') goTo('home');
  showStep();
}

function close({ quiet = false } = {}) {
  markSeen();
  st = null;
  clear();
  cancelAnimationFrame(raf);
  ui?.root.remove();
  ui = null;
  shown = null;
  document.body.classList.remove('guia-on');
  if (!quiet && page === 'home') toast('Cuando quieras, la retomás desde «Guía», arriba de todo.');
}

function finish({ remove }) {
  const sid = st?.sid;
  countEvent('guia-terminada');
  close({ quiet: true });
  if (remove && sid) store.deleteSorteo(sid);
  location.href = rootUrl('');
}

// ---------------------------------------------------------------------
// Dónde estamos y cómo ir
// ---------------------------------------------------------------------

function here() {
  if (page === 'regalo') return 'regalo';
  const editor = $('#editor');
  if (editor && !editor.hidden) {
    return st?.sid && location.hash.startsWith('#/sorteo/' + st.sid) ? 'editor' : 'otro';
  }
  return 'home';
}

function goTo(where) {
  if (where === 'home') {
    if (page === 'home' && here() !== 'home') $('.brand')?.click();
    else if (page !== 'home') location.href = rootUrl('');
  } else if (where === 'editor') {
    const hash = '#/sorteo/' + st.sid;
    if (page === 'home') location.hash = hash;
    else location.href = rootUrl('') + hash;
  } else if (where === 'regalo') {
    const link = demoGiftLink();
    if (link) location.href = link;
  }
}

// ---------------------------------------------------------------------
// Pantalla
// ---------------------------------------------------------------------

function ensureUI() {
  if (ui) return;
  const root = document.createElement('div');
  root.className = 'guia';
  root.innerHTML = '<div class="guia-spot off"></div><section class="guia-card" role="dialog" aria-label="Guía paso a paso" aria-live="polite"></section>';
  document.body.append(root);
  ui = { root, spot: root.firstChild, card: root.lastChild };
  ui.card.addEventListener('click', onCardClick);
  document.body.classList.add('guia-on');
}

const actions = {};

function onCardClick(e) {
  const b = e.target.closest('[data-g]');
  if (b && actions[b.dataset.g]) actions[b.dataset.g]();
}

function setCard(content, handlers) {
  for (const k of Object.keys(actions)) delete actions[k];
  Object.assign(actions, handlers, { close: () => close() });
  mount(ui.card, content);
  ui.card.classList.remove('enter');
  void ui.card.offsetWidth;
  ui.card.classList.add('enter');
}

function closeBtn(label = 'Cerrar la guía') {
  return html`<button class="icon-btn guia-x" data-g="close" aria-label="${label}" title="${label}">✕</button>`;
}

function offer() {
  ensureUI();
  ui.root.classList.add('soft');
  shown = null;
  setCard(html`
    <div class="guia-head"><span class="guia-count">Guía</span>${closeBtn()}</div>
    <h3>¿Primera vez?</h3>
    <p>Te muestro cómo funciona con un sorteo de prueba, paso a paso: desde cargar los nombres hasta abrir un regalo. Son dos minutos.</p>
    <div class="guia-actions">
      <button class="btn btn-sm btn-light" data-g="no">Ahora no</button>
      <button class="btn btn-sm" data-g="yes">Empezar la guía</button>
    </div>`, {
    yes: () => { ui.root.classList.remove('soft'); start(); },
    no: () => close({ quiet: true }),
  });
  ui.spot.className = 'guia-spot off';
}

function showStep() {
  ensureUI();
  ui.root.classList.remove('soft');
  if (st.i >= STEPS.length) st.i = STEPS.length - 1;
  const step = STEPS[st.i];
  // Si se borró el sorteo de prueba, volvemos a empezar
  if (st.i > 0 && !demo()) { st = { i: 0, sid: null }; save(); return showStep(); }

  const where = here();
  if (step.where !== where) {
    // Puede que la pantalla esté cambiando: damos un momento antes de avisar
    shown = { i: st.i, where, away: true, since: performance.now(), rendered: false };
    ui.card.hidden = true;
    ui.spot.className = 'guia-spot off';
  } else {
    renderStep(step, where);
  }
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(tick);
}

function renderStep(step, where) {
  const doneAtStart = step.until ? !!step.until() : true;
  shown = { i: st.i, where, doneAtStart, advancing: false, scrolled: false };
  ui.card.hidden = false;
  const prev = STEPS[st.i - 1];
  // Se puede volver dentro de la misma pantalla, salvo a pasos del regalo que ya pasaron
  const canBack = prev && prev.where === step.where && !prev.next && !(step.where === 'regalo' && prev.until);
  const label = typeof step.next?.label === 'function' ? step.next.label() : step.next?.label;

  let buttons;
  if (step.final) {
    buttons = html`
      <button class="btn btn-sm btn-light" data-g="keep">Terminar</button>
      <button class="btn btn-sm" data-g="remove">Borrar la prueba y terminar</button>`;
  } else {
    buttons = html`
      ${canBack ? html`<button class="btn btn-sm btn-ghost guia-back" data-g="back">Atrás</button>` : ''}
      ${step.help ? html`<button class="btn btn-sm btn-light" data-g="help" data-help>${typeof step.help.label === 'function' ? step.help.label() : step.help.label}</button>` : ''}
      ${!doneAtStart ? html`<span class="guia-wait">Te espero 👀</span>` : html`<button class="btn btn-sm" data-g="next">${label || 'Siguiente'}</button>`}`;
  }

  setCard(html`
    <div class="guia-head">
      <span class="guia-count">Guía · paso ${st.i + 1} de ${STEPS.length}</span>
      ${closeBtn()}
    </div>
    <div class="guia-bar" aria-hidden="true"><i style="width:${Math.round(((st.i + 1) / STEPS.length) * 100)}%"></i></div>
    <h3>${step.title}</h3>
    <p>${step.text()}</p>
    <div class="guia-actions">${buttons}</div>`, {
    next: () => advance(step),
    back: () => { st.i--; save(); showStep(); },
    help: () => step.help.run(),
    keep: () => finish({ remove: false }),
    remove: () => finish({ remove: true }),
  });
}

function renderAway(step) {
  shown.rendered = true;
  ui.card.hidden = false;
  const msg = {
    home: 'La guía sigue en el inicio.',
    editor: 'Estábamos armando el sorteo de prueba.',
    regalo: `Estábamos abriendo el regalo de prueba de ${firstName()}.`,
  }[step.where];
  setCard(html`
    <div class="guia-head"><span class="guia-count">Guía en pausa</span>${closeBtn()}</div>
    <p>${msg}</p>
    <div class="guia-actions">
      <button class="btn btn-sm btn-light" data-g="close">Salir de la guía</button>
      <button class="btn btn-sm" data-g="resume">Seguir con la guía</button>
    </div>`, { resume: () => goTo(step.where) });
}

function advance(step) {
  st.i = Math.min(st.i + 1, STEPS.length - 1);
  save();
  if (step.next?.run) step.next.run();
  showStep();
}

function target(step) {
  if (!step.target) return null;
  const el = document.querySelector(step.target);
  return el && el.getClientRects().length ? el : null;
}

function tick(now) {
  raf = requestAnimationFrame(tick);
  if (!ui || !st || !shown) return;
  const step = STEPS[st.i];
  const where = here();

  if (shown.away) {
    if (where === step.where) return showStep();
    if (!shown.rendered && now - shown.since > 700) renderAway(step);
    return;
  }
  if (where !== shown.where) return showStep();

  // Algo que tenía que hacer la persona: cuando lo hace, seguimos solos
  if (step.until && !shown.doneAtStart && !shown.advancing && step.until()) {
    shown.advancing = true;
    setTimeout(() => { if (st && shown?.i === st.i) advance(step); }, 650);
  }
  const helpBtn = ui.card.querySelector('[data-help]');
  if (helpBtn) helpBtn.hidden = !!step.help?.hideWhen?.() || shown.advancing;

  place(step);
}

function place(step) {
  const spot = ui.spot;
  if (!step.target) {
    spot.className = 'guia-spot full';
    spot.style.cssText = '';
    return;
  }
  const el = target(step);
  if (!el) {
    spot.className = 'guia-spot off';
    return;
  }
  if (!shown.scrolled) {
    shown.scrolled = performance.now();
    const r0 = el.getBoundingClientRect();
    const top = Math.max(0, scrollY + r0.top - 84);
    window.scrollTo({ top, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }
  const r = el.getBoundingClientRect();
  const pad = 8;
  const top = Math.max(-pad, r.top - pad);
  const bottom = Math.min(innerHeight + pad, r.bottom + pad);
  spot.className = 'guia-spot';
  spot.style.cssText = `left:${r.left - pad}px;top:${top}px;width:${r.width + pad * 2}px;height:${Math.max(0, bottom - top)}px`;

  // La tarjeta va abajo, salvo que tape lo que estamos mostrando. Se decide
  // una vez por paso, cuando terminó de moverse la página, para que no salte.
  if (!shown.docked && performance.now() - shown.scrolled > 900) {
    shown.docked = true;
    const h = ui.card.offsetHeight + 24;
    const want = r.top > h && r.bottom > innerHeight - h && r.top + r.height / 2 > innerHeight / 2 ? 'top' : 'bottom';
    if (want !== dock) {
      dock = want;
      ui.card.classList.toggle('top', dock === 'top');
    }
  }
}
