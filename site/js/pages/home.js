// Portada + editor del organizador.

import { decorate } from '../fx/common.js';
import { confetti } from '../fx/confetti.js';
import { html, $, mount, toast, copyText } from '../lib/html.js';
import * as store from '../lib/store.js';
import { draw, DrawError } from '../lib/draw.js';
import {
  createSorteo, addPeople, removePerson, expandExclusions, addReply,
} from '../lib/sorteo.js';
import {
  giftLinkSimple, giftLinkBlind, inviteLink, findReplies, openReply, whatsappUrl,
} from '../lib/links.js';
import { formatBudget, formatDate, splitNames } from '../lib/format.js';
import { initGuide } from './guia.js';
import { countPage, countEvent } from '../lib/stats.js';

decorate();

const homeEl = $('#home');
const editorEl = $('#editor');
const canShare = typeof navigator.share === 'function';

let current = null; // sorteo abierto
const ui = { openWish: new Set(), pasteOpen: false };
const invite = { key: '', url: '' };

// =====================================================================
// Ruteo
// =====================================================================

function route() {
  const h = location.hash;
  if (h.startsWith('#buzon.')) return receiveReply(h);
  const m = /^#\/sorteo\/([\w-]+)/.exec(h);
  if (m) {
    const s = store.getSorteo(m[1]);
    if (s) return openEditor(s);
    toast('No encontré ese sorteo en este navegador.');
    history.replaceState(null, '', location.pathname);
  }
  showHome();
}

window.addEventListener('hashchange', route);

function go(hash) {
  if (location.hash === hash) route();
  else location.hash = hash;
}

// =====================================================================
// Portada
// =====================================================================

function showHome() {
  current = null;
  editorEl.hidden = true;
  homeEl.hidden = false;
  document.title = 'Secret Santa · el amigo invisible sin vueltas';
  renderMine();
}

function renderMine() {
  const list = store.listSorteos();
  $('#mine-section').hidden = list.length === 0;
  mount($('#mine'), list.map((s) => html`
    <li>
      <span aria-hidden="true">${s.mode === 'ciegas' ? '🙈' : '⚡'}</span>
      <div class="info">
        <b>${s.ev.n || 'Sorteo sin nombre'}</b>
        <small>${s.people.length} ${s.people.length === 1 ? 'persona' : 'personas'} · ${s.demo ? '🧪 prueba · ' : ''}${s.drawnAt ? '✅ sorteado' : '✏️ en preparación'}${s.ev.d ? ' · ' + formatDate(s.ev.d) : ''}</small>
      </div>
      <a class="btn btn-sm btn-green" href="#/sorteo/${s.id}">Abrir</a>
      <button class="icon-btn" data-del="${s.id}" aria-label="Borrar ${s.ev.n || 'sorteo'}">🗑️</button>
    </li>`));
}

homeEl.addEventListener('click', async (e) => {
  const nw = e.target.closest('[data-new]');
  if (nw) {
    const s = createSorteo(nw.dataset.new);
    store.saveSorteo(s);
    countEvent('sorteo-creado-' + s.mode);
    go('#/sorteo/' + s.id);
    window.scrollTo({ top: 0 });
    return;
  }
  const del = e.target.closest('[data-del]');
  if (del) {
    const s = store.getSorteo(del.dataset.del);
    const ok = await ask('¿Borrar este sorteo?', `Se borra «${s?.ev.n || 'Sorteo sin nombre'}» de este navegador. Los links que ya mandaste siguen funcionando.`, 'Borrar');
    if (ok) {
      store.deleteSorteo(del.dataset.del);
      renderMine();
    }
  }
});

$('.brand').addEventListener('click', (e) => {
  e.preventDefault();
  history.pushState(null, '', location.pathname);
  showHome();
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

// =====================================================================
// Diálogo de confirmación
// =====================================================================

function ask(title, text, okLabel = 'Dale', cancelLabel = 'Mejor no') {
  const dlg = $('#dialog');
  $('#dialog-title').textContent = title;
  $('#dialog-text').textContent = text;
  $('#dialog-ok').textContent = okLabel;
  $('#dialog-cancel').textContent = cancelLabel;
  return new Promise((resolve) => {
    const done = (v) => {
      dlg.close();
      $('#dialog-ok').onclick = $('#dialog-cancel').onclick = null;
      resolve(v);
    };
    $('#dialog-ok').onclick = () => done(true);
    $('#dialog-cancel').onclick = () => done(false);
    dlg.oncancel = () => done(false);
    dlg.showModal();
  });
}

// =====================================================================
// Editor del organizador
// =====================================================================

function save() {
  if (current) store.saveSorteo(current);
}

function person(id) {
  return current.people.find((p) => p.id === id);
}

async function openEditor(s) {
  current = s;
  homeEl.hidden = true;
  editorEl.hidden = false;
  document.title = (s.ev.n || 'Nuevo sorteo') + ' · Secret Santa';
  await render();
}

async function refreshInvite() {
  if (!current || current.mode !== 'ciegas') return;
  const k = JSON.stringify([current.id, current.ev, current.phone]);
  if (invite.key !== k) {
    invite.key = k;
    invite.url = await inviteLink({ sid: current.id, key: current.key, event: current.ev, phone: current.phone });
  }
  const box = $('#invite-url');
  if (box) {
    box.textContent = invite.url;
    $('#invite-wa').href = whatsappUrl(inviteText());
    $('#invite-self').href = invite.url;
  }
}

function inviteText() {
  const ev = current.ev;
  return `🎄 ¡Sumate al Secret Santa${ev.n ? ` «${ev.n}»` : ''}!\n` +
    `Escribí tu carta a Papá Noel acá y mandámela de vuelta por privado 📮\n${invite.url}`;
}

function giftText(p) {
  const ev = current.ev;
  return `🎅 ¡Hola ${p.name}! Ya hicimos el sorteo del Secret Santa${ev.n ? ` «${ev.n}»` : ''}.\n` +
    `Tu regalo secreto te espera acá (es sólo para vos, no se lo muestres a nadie 🤫):\n${current.links[p.id]}`;
}

async function render() {
  const s = current;
  if (!s) return;
  const drawn = !!s.drawnAt;
  const parts = [html`
    <div class="editor-head">
      <button class="btn btn-ghost btn-sm" data-act="home">← Mis sorteos</button>
      <span class="pill">${s.demo ? '🧪 Prueba · ' : ''}${s.mode === 'ciegas' ? '🙈 Modo a ciegas' : '⚡ Modo rápido'}</span>
    </div>`];

  if (drawn) {
    parts.push(summaryCard(s), sendCard(s));
  } else {
    parts.push(eventCard(s), s.mode === 'ciegas' ? inviteCard(s) : peopleCard(s), rulesCard(s), drawCard(s));
  }
  parts.push(html`<p class="btn-row center"><button class="link-btn muted" data-act="delete">Borrar este sorteo</button></p>`);
  mount(editorEl, html`${parts}`);
  // valores de los campos (se setean por JS para no pelear con el escape)
  for (const el of editorEl.querySelectorAll('[data-f]')) el.value = getField(el.dataset.f) ?? '';
  for (const el of editorEl.querySelectorAll('[data-opt]')) el.checked = !!s.opt[el.dataset.opt];
  for (const el of editorEl.querySelectorAll('[data-wish]')) el.value = person(el.dataset.wish)?.wish || '';
  const exB = $('#ex-b');
  if (exB && s.people[1]) exB.value = s.people[1].id;
  if (!drawn) {
    checkFeasible();
    if (s.mode === 'ciegas') await refreshInvite();
  }
}

function getField(path) {
  const [a, b] = path.split('.');
  return b ? current[a][b] : current[a];
}

function setField(path, value) {
  const [a, b] = path.split('.');
  if (b) current[a][b] = value;
  else current[a] = value;
}

// ---------- Tarjetas ----------

function eventCard() {
  return html`
  <section class="card" data-card="event">
    <div class="tag-title"><span class="num">1</span> El evento</div>
    <div class="fields two">
      <label class="field full"><span>¿Cómo se llama el sorteo?</span>
        <input type="text" data-f="ev.n" maxlength="60" placeholder="Navidad en lo de la abuela" autocomplete="off"></label>
      <label class="field"><span>Fecha del intercambio</span>
        <input type="date" data-f="ev.d"></label>
      <label class="field"><span>Hora <small>(opcional)</small></span>
        <input type="time" data-f="ev.t"></label>
      <label class="field"><span>Presupuesto</span>
        <span class="input-money"><input type="number" data-f="ev.b" inputmode="numeric" min="0" step="500" placeholder="20000"></span></label>
      <label class="field"><span>Lugar <small>(opcional)</small></span>
        <input type="text" data-f="ev.p" maxlength="80" placeholder="Lo de la tía Marta"></label>
      <label class="field full"><span>Mensaje para todos <small>(opcional)</small></span>
        <textarea data-f="ev.m" maxlength="280" placeholder="Nos juntamos después de cenar."></textarea></label>
      <label class="field full"><span>Tu nombre, como organizador <small>(opcional)</small></span>
        <input type="text" data-f="ev.o" maxlength="40" placeholder="Rama" autocomplete="given-name"></label>
    </div>
  </section>`;
}

function personRow(p, { editable }) {
  const open = ui.openWish.has(p.id);
  return html`
  <li class="person">
    <div class="person-main">
      <span class="person-name">${p.name}${p.pub ? html` <span class="ok">✓ carta</span>` : ''}</span>
      ${editable || p.wish ? html`<button class="icon-btn" data-act="wish" data-id="${p.id}" aria-expanded="${open}" aria-label="${editable ? 'Pistas para' : 'Ver la carta de'} ${p.name}" title="${editable ? 'Pistas / deseos' : 'Ver carta'}">${editable ? (p.wish ? '📝' : '✏️') : '💌'}</button>` : ''}
      <button class="icon-btn" data-act="remove" data-id="${p.id}" aria-label="Sacar a ${p.name}" title="Sacar">✕</button>
    </div>
    ${open ? html`<div class="person-wish">${editable
      ? html`<textarea data-wish="${p.id}" maxlength="400" placeholder="Pistas o deseos de ${p.name} (los ve sólo quien le regala): talle, gustos, lo que NO quiere…"></textarea>`
      : html`<p>${p.wish}</p>`}</div>` : ''}
  </li>`;
}

function peopleCard(s) {
  return html`
  <section class="card" data-card="people">
    <div class="tag-title"><span class="num">2</span> ¿Quiénes participan?</div>
    <p class="hint">Si vos también participás, agregate: tu link lo abrís igual que los demás.</p>
    <form class="add-row" data-form="add" autocomplete="off">
      <label class="sr-only" for="add-name">Nombre</label>
      <input type="text" id="add-name" maxlength="200" placeholder="Nombre (o varios separados por coma)" enterkeyhint="done">
      <button class="btn btn-green" type="submit">Agregar</button>
    </form>
    ${s.people.length ? html`<ul class="people">${s.people.map((p) => personRow(p, { editable: true }))}</ul>` : ''}
    <p class="counter">${counterText(s.people.length)}</p>
  </section>`;
}

function counterText(n) {
  if (n === 0) return 'Todavía no hay nadie anotado';
  if (n < 3) return `${n} ${n === 1 ? 'anotado' : 'anotados'}… hacen falta al menos 3`;
  return `${n} anotados 🎉`;
}

function inviteCard(s) {
  return html`
  <section class="card" data-card="people">
    <div class="tag-title"><span class="num">2</span> Invitá al grupo</div>
    <p>Mandá este link al grupo. Cada uno escribe su <b>carta a Papá Noel</b>, elige una palabra secreta y te la devuelve <b>por privado</b>.</p>
    <label class="field"><span>Tu WhatsApp para recibir las cartas <small>(opcional)</small></span>
      <input type="tel" data-f="phone" inputmode="tel" placeholder="54 9 11 2233 4455" autocomplete="tel">
      <small>Con código de país y sin el 15. Si lo dejás vacío, cada uno te elige de sus contactos.</small></label>
    <div class="link-box" aria-label="Link de invitación"><span id="invite-url">Armando el link…</span></div>
    <div class="btn-row">
      <a class="btn btn-wa" id="invite-wa" href="#" target="_blank" rel="noopener"><span class="ico">💬</span> Mandar al grupo</a>
      <button class="btn btn-light" data-act="invite-copy">Copiar</button>
      ${canShare ? html`<button class="btn btn-light" data-act="invite-share">Compartir</button>` : ''}
    </div>
    <p class="hint">¿Jugás vos también? <a id="invite-self" href="#">Escribí tu carta</a> desde este mismo celu y cae directo en el buzón.</p>

    <h3 class="mt">📮 El buzón</h3>
    ${s.people.length
      ? html`<ul class="people">${s.people.map((p) => personRow(p, { editable: false }))}</ul>`
      : html`<p class="hint">Todavía no llegó ninguna carta. Cuando alguien te mande la suya, tocá el link <b>desde este celu y este navegador</b> y aparece acá solita.</p>`}
    <p class="counter">${s.people.length ? `${s.people.length} ${s.people.length === 1 ? 'carta' : 'cartas'} en el buzón${s.people.length < 3 ? ' · hacen falta al menos 3' : ''}` : ''}</p>
    <details class="paste">
      <summary class="link-btn">¿Te llegaron cartas que no aparecen? Pegalas acá</summary>
      <label class="sr-only" for="paste-replies">Links de cartas</label>
      <textarea id="paste-replies" placeholder="Pegá uno o varios links de cartas (podés copiar el chat entero)"></textarea>
      <p><button class="btn btn-sm btn-green" data-act="paste-replies">Meter en el buzón</button></p>
    </details>
  </section>`;
}

function rulesCard(s) {
  const opts = s.people.map((p) => html`<option value="${p.id}">${p.name}</option>`);
  return html`
  <section class="card" data-card="rules">
    <div class="tag-title"><span class="num">3</span> Reglas</div>
    <p class="hint">Parejas que no se tienen que regalar entre sí, o alguien que no le puede regalar a otra persona.</p>
    ${s.people.length >= 2 ? html`
      <div class="rule-builder">
        <label class="sr-only" for="ex-a">Persona</label>
        <select id="ex-a">${opts}</select>
        <label class="sr-only" for="ex-kind">Tipo de regla</label>
        <select id="ex-kind" class="kind">
          <option value="both">↔ son pareja</option>
          <option value="one">→ no le regala a</option>
        </select>
        <label class="sr-only" for="ex-b">Otra persona</label>
        <select id="ex-b">${opts}</select>
        <button class="btn btn-sm btn-light" data-act="ex-add">Agregar regla</button>
      </div>` : html`<p class="hint"><i>Primero sumá participantes.</i></p>`}
    ${s.ex.length ? html`<ul class="rules">${s.ex.map((e, i) => html`
      <li>${person(e.a)?.name} ${e.both ? '↔' : '→'} ${person(e.b)?.name}
        <button class="icon-btn" data-act="ex-del" data-i="${i}" aria-label="Sacar regla">✕</button></li>`)}</ul>` : ''}
    <label class="switch"><input type="checkbox" data-opt="noMutual">
      <span><b>Nada de “yo a vos y vos a mí”</b><small>Evita que dos se regalen mutuamente.</small></span></label>
    <label class="switch"><input type="checkbox" data-opt="singleLoop">
      <span><b>Una sola ronda</b><small>Todos quedan en una cadena: ideal para abrir los regalos de a uno, en orden.</small></span></label>
    <div id="feasible"></div>
  </section>`;
}

function drawCard(s) {
  const n = s.people.length;
  return html`
  <section class="card" id="draw-card">
    <div class="tag-title"><span class="num">4</span> Sortear</div>
    <div class="draw-zone" id="draw-zone">
      <div class="sack" aria-hidden="true">🎅</div>
      <p>${n >= 3 ? `Listo para sortear entre ${n} personas.` : 'Cuando haya al menos 3 personas, se puede sortear.'}</p>
      <button class="btn btn-big" data-act="draw" ${n < 3 ? 'disabled' : ''}><span class="ico">🎲</span> <span id="draw-label">Sortear</span></button>
      <p class="hint">El resultado no se muestra acá: nadie lo ve, ni vos.</p>
    </div>
  </section>`;
}

function summaryCard(s) {
  const ev = s.ev;
  const rules = s.ex.map((e) => `${person(e.a)?.name} ${e.both ? '↔' : '→'} ${person(e.b)?.name}`);
  return html`
  <section class="card">
    <div class="tag-title">✅ Sorteo hecho</div>
    <h2>${ev.n || 'Secret Santa'}</h2>
    <ul class="summary-list">
      ${ev.d ? html`<li>📅 ${formatDate(ev.d, ev.t)}</li>` : ''}
      ${formatBudget(ev.b) ? html`<li>💰 ${formatBudget(ev.b)}</li>` : ''}
      ${ev.p ? html`<li>📍 ${ev.p}</li>` : ''}
      <li>👥 ${s.people.map((p) => p.name).join(', ')}</li>
      ${rules.length ? html`<li>🚫 ${rules.join(' · ')}</li>` : ''}
    </ul>
    <p class="hint">Para cambiar algo hay que rehacer el sorteo y volver a mandar todos los links.</p>
    <button class="btn btn-sm btn-ghost" data-act="redo">Rehacer el sorteo</button>
  </section>`;
}

function sendCard(s) {
  const total = s.people.length;
  const sent = s.people.filter((p) => s.sent[p.id]).length;
  const pct = Math.round((sent / total) * 100);
  return html`
  <section class="card" id="send-card">
    <div class="tag-title">🎁 Repartí los regalos</div>
    <p>Mandale a cada uno <b>su</b> link, por privado. Cada link es personal: no lo mandes al grupo.</p>
    <p class="counter">${sent === total ? '¡Repartiste todos! Ahora a buscar regalos 🛍️' : `Mandaste ${sent} de ${total}`}</p>
    <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${sent}"><i style="width:${pct}%"></i></div>
    <ul class="send-list">
      ${s.people.map((p) => html`
      <li class="send-item ${s.sent[p.id] ? 'sent' : ''}">
        <div class="send-top">
          <span class="avatar" aria-hidden="true">${p.name.slice(0, 1).toUpperCase()}</span>
          <b>${p.name}</b>
          <label><input type="checkbox" data-sent="${p.id}" ${s.sent[p.id] ? 'checked' : ''}> enviado</label>
        </div>
        <div class="send-actions">
          <a class="btn btn-sm btn-wa" href="${whatsappUrl(giftText(p))}" target="_blank" rel="noopener" data-mark="${p.id}">💬 WhatsApp</a>
          <button class="btn btn-sm btn-light" data-act="copy" data-id="${p.id}">Copiar</button>
          ${canShare ? html`<button class="btn btn-sm btn-light" data-act="share" data-id="${p.id}">Compartir</button>` : ''}
        </div>
      </li>`)}
    </ul>
    ${s.mode === 'rapido' ? html`<p class="hint">🙈 No abras los links de los demás: cada uno muestra a quién le regala esa persona.</p>` : html`<p class="hint">🔒 Cada sobre se abre sólo con la palabra secreta de quien lo recibe. Ni vos podés espiar.</p>`}
  </section>`;
}

// ---------- Reglas: ¿hay combinación posible? ----------

function checkFeasible() {
  const box = $('#feasible');
  if (!box) return true;
  const s = current;
  if (s.people.length < 3) { box.innerHTML = ''; return false; }
  try {
    draw(s.people.map((p) => p.id), expandExclusions(s), { ...s.opt, maxSteps: 50000 });
    box.innerHTML = '';
    return true;
  } catch (err) {
    mount(box, html`<div class="callout warn"><span class="ico">⚠️</span><span>${drawErrorText(err)}</span></div>`);
    return false;
  }
}

function drawErrorText(err) {
  if (err instanceof DrawError && err.who) return `${person(err.who)?.name ?? 'Alguien'} ${err.message}`;
  return err.message || 'Algo salió mal con el sorteo.';
}

// ---------- Acciones ----------

editorEl.addEventListener('input', (e) => {
  const t = e.target;
  if (t.dataset.f) {
    let v = t.value;
    if (t.dataset.f === 'ev.b') v = v === '' ? '' : Math.max(0, Math.round(Number(v)) || 0);
    setField(t.dataset.f, v);
    if (t.dataset.f === 'ev.n') document.title = (v || 'Nuevo sorteo') + ' · Secret Santa';
    save();
  } else if (t.dataset.wish) {
    person(t.dataset.wish).wish = t.value.slice(0, 400);
    save();
  }
});

editorEl.addEventListener('change', async (e) => {
  const t = e.target;
  if (t.dataset.f) {
    await refreshInvite();
  } else if (t.dataset.opt) {
    current.opt[t.dataset.opt] = t.checked;
    save();
    checkFeasible();
  } else if (t.dataset.sent) {
    current.sent[t.dataset.sent] = t.checked;
    save();
    render();
  }
});

editorEl.addEventListener('submit', (e) => {
  e.preventDefault();
  if (e.target.dataset.form === 'add') {
    const input = $('#add-name');
    const names = splitNames(input.value);
    if (!names.length) return input.focus();
    const { added, repeated } = addPeople(current, names);
    if (repeated.length) toast(`${repeated.join(', ')} ya ${repeated.length === 1 ? 'estaba' : 'estaban'} 😉`);
    if (added.length) {
      save();
      render().then(() => $('#add-name')?.focus());
    }
    else input.select();
  }
});

editorEl.addEventListener('click', async (e) => {
  const mark = e.target.closest('[data-mark]');
  if (mark) {
    // el link de WhatsApp sigue su curso; marcamos como enviado
    current.sent[mark.dataset.mark] = true;
    save();
    setTimeout(render, 300);
    return;
  }
  if (e.target.closest('#invite-self')) return; // navega a la carta

  const btn = e.target.closest('[data-act]');
  if (!btn) return;
  const id = btn.dataset.id;
  switch (btn.dataset.act) {
    case 'home':
      history.pushState(null, '', location.pathname);
      showHome();
      break;
    case 'remove': {
      const p = person(id);
      if (current.mode === 'ciegas' && !(await ask(`¿Sacar a ${p.name}?`, 'Su carta se va del buzón. Si se arrepiente, te la puede volver a mandar.', 'Sacar'))) return;
      removePerson(current, id);
      save();
      render();
      break;
    }
    case 'wish':
      if (ui.openWish.has(id)) ui.openWish.delete(id);
      else ui.openWish.add(id);
      await render();
      editorEl.querySelector(`[data-wish="${id}"]`)?.focus();
      break;
    case 'ex-add': {
      const a = $('#ex-a').value, b = $('#ex-b').value, both = $('#ex-kind').value === 'both';
      if (a === b) return toast('Elegí dos personas distintas 🙃');
      const dup = current.ex.some((x) => (x.a === a && x.b === b) || (x.both && x.a === b && x.b === a));
      if (dup) return toast('Esa regla ya está');
      current.ex.push({ a, b, both });
      save();
      render();
      break;
    }
    case 'ex-del':
      current.ex.splice(Number(btn.dataset.i), 1);
      save();
      render();
      break;
    case 'draw':
      doDraw(btn);
      break;
    case 'redo':
      if (await ask('¿Rehacer el sorteo?', 'Se arma un sorteo nuevo y vas a tener que volver a mandar TODOS los links. Avisale a la gente que los links viejos ya no valen.', 'Rehacer')) {
        current.drawnAt = null;
        current.links = {};
        current.sent = {};
        save();
        render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      break;
    case 'copy':
      if (await copyText(current.links[id])) {
        current.sent[id] = true;
        save();
        toast(`Link de ${person(id).name} copiado 📋`);
        render();
      } else toast('No pude copiar 😕');
      break;
    case 'share':
      try {
        await navigator.share({ title: 'Secret Santa', text: giftText(person(id)) });
        current.sent[id] = true;
        save();
        render();
      } catch { /* canceló */ }
      break;
    case 'invite-copy':
      if (await copyText(invite.url)) toast('Link de invitación copiado 📋');
      break;
    case 'invite-share':
      try { await navigator.share({ title: 'Secret Santa', text: inviteText() }); } catch { /* canceló */ }
      break;
    case 'paste-replies':
      await importReplies($('#paste-replies').value);
      break;
    case 'delete':
      if (await ask('¿Borrar este sorteo?', 'Se borra de este navegador. Los links que ya mandaste siguen funcionando.', 'Borrar')) {
        store.deleteSorteo(current.id);
        history.pushState(null, '', location.pathname);
        showHome();
      }
      break;
  }
});

const DRAW_LINES = ['Mezclando papelitos…', 'Armando los links…', 'Cerrando sobres…'];

async function doDraw(btn) {
  const s = current;
  let assign;
  try {
    assign = draw(s.people.map((p) => p.id), expandExclusions(s), s.opt);
  } catch (err) {
    checkFeasible();
    toast(drawErrorText(err));
    return;
  }
  btn.disabled = true;
  const zone = $('#draw-zone');
  zone.classList.add('shaking');
  let i = 0;
  const label = $('#draw-label');
  label.textContent = DRAW_LINES[0];
  const timer = setInterval(() => { label.textContent = DRAW_LINES[++i % DRAW_LINES.length]; }, 550);

  try {
    const links = {};
    const started = Date.now();
    for (const p of s.people) {
      const r = person(assign.get(p.id));
      const common = { sid: s.id, event: s.ev, giver: p.name, receiver: r.name, wish: r.wish };
      links[p.id] = s.mode === 'ciegas'
        ? await giftLinkBlind({ ...common, pub: p.pub, wk: p.wk })
        : await giftLinkSimple(common);
    }
    assign = null; // el resultado no se guarda en ningún lado
    const wait = 2200 - (Date.now() - started);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    s.links = links;
    s.sent = {};
    s.drawnAt = Date.now();
    save();
    if (!s.demo) countEvent('sorteo-hecho-' + s.mode);
  } catch (err) {
    console.error(err);
    toast('Algo salió mal armando los links 😕');
  } finally {
    clearInterval(timer);
  }
  await render();
  confetti({ y: 0.3, count: 120 });
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// =====================================================================
// Buzón del modo a ciegas
// =====================================================================

const REPLY_MSG = {
  new: (n) => `📮 Llegó la carta de ${n}`,
  updated: (n) => `📮 ${n} reescribió su carta`,
  same: (n) => `La carta de ${n} ya estaba en el buzón`,
  late: (n) => `Ya sorteaste: para sumar a ${n}, rehacé el sorteo y volvé a abrir su carta`,
};

async function receiveReply(hash) {
  const [r] = findReplies(hash);
  const s = r && store.getSorteo(r.sid);
  if (!s) return orphanReply();
  try {
    const reply = await openReply(s.key, r.data);
    const status = addReply(s, reply);
    store.saveSorteo(s);
    history.replaceState(null, '', '#/sorteo/' + s.id);
    await openEditor(s);
    toast(REPLY_MSG[status](reply.name));
  } catch {
    history.replaceState(null, '', '#/sorteo/' + s.id);
    await openEditor(s);
    toast('Esa carta llegó rota 😕 Pedile que te la mande de nuevo.');
  }
}

function orphanReply() {
  current = null;
  homeEl.hidden = true;
  editorEl.hidden = false;
  const link = location.href;
  mount(editorEl, html`
  <section class="card oops">
    <div class="big" aria-hidden="true">📮</div>
    <h2>Esta carta es para el organizador</h2>
    <p>Este link es una carta a Papá Noel para quien organiza el sorteo. Si sos vos, abrilo desde el <b>mismo celu y el mismo navegador</b> donde armaste el sorteo (o copialo y pegalo en el buzón).</p>
    <div class="btn-row center">
      <button class="btn btn-light" data-act="copy-orphan">Copiar el link</button>
      <button class="btn btn-ghost" data-act="home">Ir al inicio</button>
    </div>
  </section>`);
  editorEl.querySelector('[data-act="copy-orphan"]').onclick = async () => {
    if (await copyText(link)) toast('Copiado 📋');
  };
}

async function importReplies(text) {
  const found = findReplies(text);
  if (!found.length) return toast('No encontré ninguna carta en lo que pegaste 🤔');
  const counts = { new: 0, updated: 0, same: 0, late: 0, bad: 0 };
  for (const r of found) {
    if (r.sid !== current.id) { counts.bad++; continue; }
    try {
      counts[addReply(current, await openReply(current.key, r.data))]++;
    } catch {
      counts.bad++;
    }
  }
  save();
  await render();
  const msg = [];
  if (counts.new) msg.push(`${counts.new} ${counts.new === 1 ? 'carta nueva' : 'cartas nuevas'}`);
  if (counts.updated) msg.push(`${counts.updated} ${counts.updated === 1 ? 'actualizada' : 'actualizadas'}`);
  if (counts.same) msg.push(`${counts.same} ya ${counts.same === 1 ? 'estaba' : 'estaban'}`);
  if (counts.late) msg.push(`${counts.late} tarde (ya sorteaste)`);
  if (counts.bad) msg.push(`${counts.bad} de otro sorteo o rotas`);
  toast('📮 ' + msg.join(' · '));
}

route();
initGuide('home');
countPage('Inicio');
