// WCAG 2.1 text-contrast audit for the running prototype (dev aid, not shipped).
// Usage in the browser console while `npm run dev` is running:
//   await import('/scripts/contrast-audit.js'); window.__contrast('#main')
// Returns the visible text elements below 4.5:1 (3:1 for large text). Text on hatched
// backgrounds is checked against both stripe colours (--hatch-a and --hatch-b).

const parse = (c) => {
  let m = c.match(/^rgba?\(([^)]+)\)/);
  if (m) {
    const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  }
  m = c.match(/^color\(srgb ([^)]+)\)/);
  if (m) {
    const p = m[1].split(/[\s/]+/).filter(Boolean).map(Number);
    return { r: p[0] * 255, g: p[1] * 255, b: p[2] * 255, a: p.length > 3 ? p[3] : 1 };
  }
  m = c.trim().match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (m) return { r: parseInt(m[1], 16), g: parseInt(m[2], 16), b: parseInt(m[3], 16), a: 1 };
  return null;
};
const over = (t, b) => ({ r: t.r * t.a + b.r * (1 - t.a), g: t.g * t.a + b.g * (1 - t.a), b: t.b * t.a + b.b * (1 - t.a), a: 1 });
const lum = (c) => {
  const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
};
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

function backgroundsFor(el) {
  const vars = getComputedStyle(document.body);
  const hatch = [parse(vars.getPropertyValue('--hatch-a')), parse(vars.getPropertyValue('--hatch-b'))];
  const chain = [];
  for (let n = el; n && n.nodeType === 1; n = n.parentElement) chain.unshift(n);
  let base = parse(getComputedStyle(document.body).backgroundColor);
  let hatched = false;
  for (const e of chain) {
    const cs = getComputedStyle(e);
    const bc = parse(cs.backgroundColor);
    if (bc && bc.a > 0) {
      base = over(bc, base);
      hatched = false;
    }
    if (/repeating-linear-gradient/.test(cs.backgroundImage)) hatched = true;
  }
  return hatched ? hatch : [base];
}

window.__contrast = (rootSelector = 'body') => {
  const out = [];
  const seen = new Set();
  for (const el of (document.querySelector(rootSelector) ?? document.body).querySelectorAll('*')) {
    const text = [...el.childNodes].filter((t) => t.nodeType === 3 && t.textContent.trim()).map((t) => t.textContent.trim()).join(' ');
    if (!text) continue;
    const cs = getComputedStyle(el);
    if (el.getBoundingClientRect().width === 0 || cs.visibility === 'hidden' || el.closest('.visually-hidden')) continue;
    const fg = parse(cs.color);
    if (!fg) continue;
    const size = parseFloat(cs.fontSize);
    const need = size >= 24 || (size >= 18.66 && Number(cs.fontWeight) >= 700) ? 3 : 4.5;
    for (const bg of backgroundsFor(el)) {
      const cr = ratio(over(fg, bg), bg);
      const key = `${text}|${el.className}`;
      if (cr < need && !seen.has(key)) {
        seen.add(key);
        out.push({ text: text.slice(0, 42), ratio: +cr.toFixed(2), need, className: String(el.className).slice(0, 40) });
      }
    }
  }
  return out;
};
