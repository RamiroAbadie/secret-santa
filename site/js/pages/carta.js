// Carta a Papá Noel: inscripción del modo a ciegas.
// Acá cada participante crea su par de claves (la privada no sale de su celu)
// y le devuelve al organizador un link con su clave pública y su carta.

import { decorate } from '../fx/common.js';
import { html, $, mount, toast, copyText } from '../lib/html.js';
import { parseInviteHash, replyLink, whatsappUrl, rootUrl } from '../lib/links.js';
import { createIdentity, keyId } from '../lib/seal.js';
import * as store from '../lib/store.js';
import { addReply } from '../lib/sorteo.js';
import { formatBudget, formatDate, cleanName } from '../lib/format.js';
import { countPage, countEvent } from '../lib/stats.js';

decorate();
countPage('Carta');
// Si cambia el link (otro regalo en la misma pestaña), empezamos de cero
window.addEventListener('hashchange', () => location.reload());

const app = $('#app');
const canShare = typeof navigator.share === 'function';
let inv = null;

init();

async function init() {
  try {
    inv = await parseInviteHash(location.hash);
  } catch {
    return showBroken();
  }
  const prev = store.getCarta(inv.s);
  if (prev) showDone(prev, { again: true });
  else showForm();
}

function header() {
  const ev = inv.e || {};
  const budget = formatBudget(ev.b);
  const when = formatDate(ev.d, ev.t);
  return html`
    <p class="stage-kicker">${ev.n || 'Secret Santa'}</p>
    <h1 class="stage-title">Escribí tu carta a <em>Papá Noel</em></h1>
    <p class="lead">${ev.o ? `${ev.o} te invitó` : 'Te invitaron'} al amigo invisible.${when ? ` El intercambio es el ${when}` : ''}${budget ? `, con un presupuesto de ${budget}` : ''}${when || budget ? '.' : ''}</p>`;
}

function showForm(prefill = {}) {
  mount(app, html`
    ${header()}
    <form class="letter" id="carta" autocomplete="off" novalidate>
      <div class="stamp" aria-hidden="true"><div>🎅</div></div>
      <div class="postmark" aria-hidden="true">Polo<br>Norte<br>★ 24 DIC ★</div>
      <h2>Querido Papá Noel:</h2>
      <div class="fields">
        <label class="field"><span>Me llamo</span>
          <input type="text" id="name" maxlength="40" required autocomplete="given-name" placeholder="Tu nombre, como te conocen en el grupo">
          <small>Si hay dos Juan, sumá el apellido.</small></label>
        <label class="field"><span>Este año me porté bien y me gustaría…</span>
          <textarea id="wish" class="hand-input" maxlength="400" rows="4" placeholder="Algo para el mate, un libro de misterio, medias divertidas (talle M)… Perfumes no, porfa."></textarea>
          <small>Lo lee sólo quien te regale. Podés dejarlo vacío.</small></label>
        <label class="field" for="secret"><span>Tu palabra secreta</span></label>
        <div class="secret-input">
          <input type="password" id="secret" minlength="5" required autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="Algo que no adivine nadie">
          <button type="button" class="icon-btn" id="peek" aria-label="Mostrar u ocultar">👁️</button>
        </div>
        <p class="hint">Con esta palabra vas a abrir tu regalo, <b>desde cualquier celu</b>. Que no la adivine nadie (ni quien organiza) y que te la acuerdes en un mes. No importan las mayúsculas.</p>
        <p class="hint" id="carta-msg" role="alert"></p>
        <button class="btn btn-big btn-block" type="submit" id="send">📮 Cerrar el sobre</button>
      </div>
    </form>`);

  const name = $('#name'), wish = $('#wish'), secret = $('#secret');
  name.value = prefill.name || '';
  wish.value = prefill.wish || '';
  $('#peek').onclick = () => { secret.type = secret.type === 'password' ? 'text' : 'password'; };

  $('#carta').onsubmit = async (e) => {
    e.preventDefault();
    const msg = $('#carta-msg');
    const n = cleanName(name.value);
    if (!n) { msg.textContent = 'Falta tu nombre 🙃'; return name.focus(); }
    if (secret.value.trim().length < 5) { msg.textContent = 'La palabra secreta tiene que tener al menos 5 letras.'; return secret.focus(); }
    msg.textContent = '';
    const btn = $('#send');
    btn.disabled = true;
    btn.textContent = 'Cerrando el sobre…';
    try {
      const id = await createIdentity(secret.value);
      store.saveKey(keyId(id.pub), id.jwk);
      const w = wish.value.trim().slice(0, 400);
      const url = await replyLink({ sid: inv.s, key: inv.key, name: n, wish: w, pub: id.pub, wk: id.wk });
      const carta = { name: n, wish: w, url, at: Date.now() };
      store.saveCarta(inv.s, carta);

      // ¿Este es el celu del organizador? Entonces va directo al buzón.
      const s = store.getSorteo(inv.s);
      let local = null;
      if (s) {
        local = addReply(s, { name: n, wish: w, pub: id.pub, wk: id.wk });
        store.saveSorteo(s);
      }
      countEvent('carta-escrita');
      showDone(carta, { local });
    } catch (err) {
      console.error(err);
      btn.disabled = false;
      btn.textContent = '📮 Cerrar el sobre';
      msg.textContent = 'Algo falló cerrando el sobre 😕 Probá de nuevo.';
    }
  };
}

function replyText(carta) {
  const ev = inv.e || {};
  return `📮 ¡Hola${ev.o ? ' ' + ev.o : ''}! Acá va mi carta para el Secret Santa${ev.n ? ` «${ev.n}»` : ''}. Abrila desde el celu donde armaste el sorteo:\n${carta.url}`;
}

function showDone(carta, { again = false, local = null } = {}) {
  const ev = inv.e || {};
  const org = ev.o || 'quien organiza';
  const inBox = local === 'new' || local === 'updated' || local === 'same';

  mount(app, html`
    ${header()}
    <section class="letter">
      <div class="stamp" aria-hidden="true"><div>📮</div></div>
      <h2>${again ? '¡Ya escribiste tu carta!' : '¡Sobre cerrado!'}</h2>
      ${inBox ? html`
        <p class="callout ok"><span class="ico">✅</span><span>Estás en el celu del organizador, así que tu carta ya cayó en el buzón.</span></p>
        <a class="btn btn-block" href="${rootUrl('') + '#/sorteo/' + inv.s}">Volver al sorteo</a>`
      : local === 'late' ? html`
        <p class="callout warn"><span class="ico">⏰</span><span>El sorteo ya se hizo. Para sumarte, hay que rehacerlo.</span></p>`
      : html`
        <p>Ahora <b>mandásela por privado a ${org}</b>. Hasta que no le llegue, no entrás en el sorteo.</p>
        <div class="btn-row">
          <a class="btn btn-wa" href="${whatsappUrl(replyText(carta), inv.ph)}" target="_blank" rel="noopener">💬 Mandar por WhatsApp</a>
          <button class="btn btn-light" id="copy">Copiar</button>
          ${canShare ? html`<button class="btn btn-light" id="share">Compartir</button>` : ''}
        </div>`}
      <p class="callout"><span class="ico">🔑</span><span>Acordate de tu palabra secreta: la vas a necesitar para abrir tu regalo si lo abrís en otro celu o navegador.</span></p>
      <p class="hint">Firmado: <span class="hand" style="font-size:1.5rem;color:var(--birome)">${carta.name}</span></p>
      <button class="link-btn muted" id="rewrite">Reescribir mi carta</button>
    </section>`);

  $('#copy')?.addEventListener('click', async () => {
    if (await copyText(replyText(carta))) toast('Copiado 📋 Pegáselo a ' + org);
  });
  $('#share')?.addEventListener('click', async () => {
    try { await navigator.share({ title: 'Mi carta a Papá Noel', text: replyText(carta) }); } catch { /* canceló */ }
  });
  $('#rewrite').onclick = () => showForm({ name: carta.name, wish: carta.wish });
}

function showBroken() {
  document.title = 'Link roto · Secret Santa';
  mount(app, html`
    <section class="card oops">
      <div class="big" aria-hidden="true">🔗</div>
      <h2>Esta invitación está incompleta</h2>
      <p>Parece que el link se cortó en el camino. Pedile a quien organiza que te lo mande de nuevo.</p>
      <a class="btn" href="../">Ir al inicio</a>
    </section>`);
}
