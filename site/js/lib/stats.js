// Estadísticas anónimas con GoatCounter (https://www.goatcounter.com), sin cookies.
//
// Sólo se manda qué página se abrió (por ejemplo /secret-santa/regalo/) y algunos
// eventos ("sorteo hecho", "regalo abierto"), siempre con un título fijo.
// Nunca se manda:
//   - lo que va después del # (ahí viaja el sorteo),
//   - el título de la pestaña (en el regalo dice "Para Ana"),
//   - la dirección completa de la página anterior (sólo el sitio, ej. web.whatsapp.com).
// En localhost y en navegadores automatizados (los tests) no se carga nada.

const ENDPOINT = 'https://elboligoma.goatcounter.com/count';

// Para el test de privacidad: fuerza el envío aunque sea un navegador automatizado
const forced = (() => {
  try { return localStorage.getItem('ss:stats:forzar') === '1'; } catch { return false; }
})();

let loading = null;

function load() {
  if (loading) return loading;
  const local = /^(localhost|127\.|\[::1\])/.test(location.hostname);
  if (!forced && (navigator.webdriver || local)) return (loading = Promise.resolve(null));

  window.goatcounter = { no_onload: true, no_events: true, allow_local: forced };
  loading = new Promise((resolve) => {
    const s = document.createElement('script');
    s.async = true;
    s.src = new URL('../vendor/goatcounter.js', import.meta.url).href;
    s.dataset.goatcounter = ENDPOINT;
    s.onload = () => resolve(window.goatcounter?.count ? window.goatcounter : null);
    s.onerror = () => resolve(null);
    document.head.append(s);
  });
  return loading;
}

function referrerSite() {
  try { return document.referrer ? new URL(document.referrer).origin : ''; } catch { return ''; }
}

/** Cuenta una visita a esta página. title: un nombre fijo, ej. "Regalo". */
export async function countPage(title) {
  const gc = await load();
  try { gc?.count({ path: location.pathname, title, referrer: referrerSite() }); } catch { /* nada */ }
}

/** Cuenta un evento, ej. "regalo-abierto". */
export async function countEvent(name) {
  const gc = await load();
  try { gc?.count({ path: name, title: name, event: true, referrer: '' }); } catch { /* nada */ }
}
