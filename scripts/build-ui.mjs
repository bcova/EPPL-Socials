// Rebuilds the Hub's own copy of its styling (Tailwind) and icons (Lucide) inside index.html,
// so the app does not load either from another website.
//
// Run after changing any class="..." or data-lucide="..." in index.html:
//   npm install --no-save postcss@8 autoprefixer@10.4.20 tailwindcss@3.4.17 lucide@1.96.0
//   node scripts/build-ui.mjs           rewrite the two generated blocks
//   node scripts/build-ui.mjs --check   change nothing; fail if they are out of date
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const postcss = require('postcss');
const tailwind = require('tailwindcss');
const autoprefixer = require('autoprefixer'); // adds the versions of some rules that Safari needs
const { icons } = require('lucide');

const FILE = new URL('../index.html', import.meta.url);
const html = fs.readFileSync(FILE, 'utf8');

const block = (name) => {
  const start = `<!-- BUILT ${name}: made by scripts/build-ui.mjs, do not edit by hand -->`, end = `<!-- /BUILT ${name} -->`;
  const a = html.indexOf(start), b = html.indexOf(end);
  if (a < 0 || b < a) throw new Error(`The ${name} markers are missing from index.html`);
  return { start, end, a, b: b + end.length };
};
const parts = { STYLES: block('STYLES'), ICONS: block('ICONS') };
let source = html; // the page without the generated blocks, so old classes do not keep themselves alive
for (const p of Object.values(parts)) source = source.replace(html.slice(p.a, p.b), '');

// ---- styling
const theme = {
  extend: {
    colors: {
      eppl: {
        dark: '#16301F', leaf: '#1F7A3F', leafDark: '#166332', sage: '#43A05A', teal: '#006877',
        tealLight: '#E6F2F4', leafLight: '#CDEBD3', bg: '#FBF4E4', border: '#D9CDB0'
      }
    },
    fontFamily: {
      serif: ['Bricolage Grotesque', 'system-ui', 'sans-serif'],
      sans: ['DM Sans', 'system-ui', 'sans-serif']
    }
  }
};
const css = (await postcss([tailwind({ content: [{ raw: source, extension: 'html' }], theme }), autoprefixer({ overrideBrowserslist: ['Safari >= 14', 'iOS >= 14', 'last 3 Chrome versions', 'last 3 Firefox versions', 'last 3 Edge versions'] })])
  .process('@tailwind base;@tailwind components;@tailwind utilities;', { from: undefined })).root;
css.walkComments(c => { if (!c.text.startsWith('!')) c.remove(); });
css.walk(n => { // drop the spacing, one top-level rule per line
  n.raws.before = n.parent === css ? '\n' : '';
  if (n.type === 'decl') n.raws.between = ':';
  else { n.raws.between = ''; n.raws.after = ''; n.raws.semicolon = false; }
});

// ---- icons
const names = [...new Set([...source.matchAll(/data-lucide="([^"]*)"/g)].map(m => m[1]))].sort();
const drawings = {};
for (const n of names) {
  const icon = icons[n.replace(/(^|-)([a-z0-9])/g, (_, __, c) => c.toUpperCase())];
  if (!icon) throw new Error(`Lucide has no icon called "${n}"`);
  drawings[n] = icon.map(([tag, attrs]) => `<${tag} ${Object.entries(attrs).filter(([k]) => k !== 'key').map(([k, v]) => `${k}="${v}"`).join(' ')}></${tag}>`).join('');
}
const iconScript = `<script>
    // Icons: Lucide v1.96.0 (ISC license, https://lucide.dev/license). Only the ${names.length} the Hub uses.
    (() => {
      const art = {
${names.map(n => `        '${n}': '${drawings[n]}'`).join(',\n')}
      };
      window.lucide = { createIcons() {
        document.querySelectorAll('i[data-lucide]').forEach(el => {
          const name = el.getAttribute('data-lucide');
          if (!art[name]) { console.warn('Missing icon: ' + name + ' (run scripts/build-ui.mjs)'); return; }
          const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
          const base = { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' };
          Object.entries(base).forEach(([k, v]) => svg.setAttribute(k, v));
          [...el.attributes].forEach(a => svg.setAttribute(a.name, a.value));
          svg.setAttribute('class', ['lucide', 'lucide-' + name, ...el.classList].join(' '));
          svg.innerHTML = art[name];
          el.replaceWith(svg);
        });
      } };
    })();
  </script>`;

const built = { STYLES: `<style>${css.toString()}\n  </style>`, ICONS: iconScript };
let out = html;
for (const [name, p] of Object.entries(parts)) {
  const next = `${p.start}\n  ${built[name]}\n  ${p.end}`;
  out = out.replace(html.slice(p.a, p.b), () => next);
}
if (process.argv.includes('--check')) {
  if (out !== html) { console.error('index.html is out of date: run node scripts/build-ui.mjs'); process.exit(1); }
  console.log('Styling and icons are up to date.');
} else {
  fs.writeFileSync(FILE, out);
  console.log(`Built ${Math.round(built.STYLES.length / 1024)} KB of styling and ${names.length} icons.`);
}
