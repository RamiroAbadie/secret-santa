// Cosas que comparten todas las páginas: guirnalda de luces y nieve.

import { startSnow } from './snow.js';

export function decorate() {
  if (!window.isSecureContext || !globalThis.crypto?.subtle) {
    const warn = document.createElement('p');
    warn.className = 'callout warn';
    warn.setAttribute('role', 'alert');
    warn.textContent = '⚠️ Esta página tiene que abrirse con https:// (o en localhost) para poder cifrar los regalos.';
    document.querySelector('.page')?.prepend(warn);
  }
  for (const el of document.querySelectorAll('.lights')) {
    el.innerHTML = '<i></i>'.repeat(40);
  }
  startSnow();
}

export const BOW_SVG = `
<svg viewBox="0 0 132 92" aria-hidden="true">
  <defs>
    <linearGradient id="bowg" x1="0" x2="0" y1="0" y2="1">
      <stop offset="0" stop-color="#f8d98a"/>
      <stop offset="1" stop-color="#d89a2e"/>
    </linearGradient>
  </defs>
  <path d="M60 56 L44 90 L53 85 L58 92 L66 58Z" fill="#c98b25"/>
  <path d="M72 56 L88 90 L79 85 L74 92 L66 58Z" fill="#c98b25"/>
  <path d="M66 52 C46 18 8 14 10 40 C12 62 44 62 66 52Z" fill="url(#bowg)" stroke="#b67a1c" stroke-width="2"/>
  <path d="M66 52 C86 18 124 14 122 40 C120 62 88 62 66 52Z" fill="url(#bowg)" stroke="#b67a1c" stroke-width="2"/>
  <path d="M60 48 C46 30 26 26 22 38" fill="none" stroke="#b67a1c" stroke-width="2" opacity=".55"/>
  <path d="M72 48 C86 30 106 26 110 38" fill="none" stroke="#b67a1c" stroke-width="2" opacity=".55"/>
  <rect x="56" y="42" width="20" height="20" rx="7" fill="#eab04c" stroke="#b67a1c" stroke-width="2"/>
</svg>`;
