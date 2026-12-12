// Source for avatar-kit.js (the cartoon-avatar maker). Rebuild only if you want to update the art styles:
//   npm i @dicebear/core @dicebear/collection esbuild
//   npx esbuild scripts/avatar-kit-entry.mjs --bundle --minify --format=iife --outfile=avatar-kit.js
// Everything runs in the browser: no names, emails, or network requests are involved.
import { createAvatar } from '@dicebear/core';
import * as collection from '@dicebear/collection';

const SKIP = new Set(['initials']); // initials is already our default look
const keys = Object.keys(collection).filter(k => !SKIP.has(k) && collection[k] && collection[k].meta);

// Settings we don't offer as "customize" controls
const HIDE = new Set(['seed', 'flip', 'rotate', 'scale', 'radius', 'size', 'translateX', 'translateY', 'clip', 'randomizeIds',
  'backgroundColor', 'backgroundType', 'backgroundRotation', 'fontFamily', 'fontWeight', 'fontSize', 'chars', 'textColor']);
const isColor = (p) => p && p.type === 'array' && p.items && typeof p.items.pattern === 'string' && p.items.pattern.includes('a-fA-F0-9');

window.EPPLAvatar = {
  styles: keys.map(k => {
    const m = collection[k].meta;
    return { id: k, title: m.title, creator: m.creator || '', license: (m.license && m.license.name) || '', licenseUrl: (m.license && m.license.url) || '', source: m.source || '' };
  }),
  // Which parts/colors can be customized for a style (built from the style's own settings list)
  controls(id) {
    const props = collection[id].schema.properties, out = [];
    for (const [k, p] of Object.entries(props)) {
      if (HIDE.has(k) || k.endsWith('Probability')) continue;
      if (p.type === 'array' && p.items && Array.isArray(p.items.enum) && p.items.enum.length > 1) {
        out.push({ key: k, kind: 'enum', values: p.items.enum, optional: !!props[k + 'Probability'] });
      } else if (isColor(p)) {
        const vals = (p.default || []).filter(v => v !== 'transparent');
        if (vals.length > 1) out.push({ key: k, kind: 'color', values: vals });
      }
    }
    return out;
  },
  svg(id, seed, opts) { return createAvatar(collection[id], Object.assign({ seed: String(seed) }, opts || {})).toString(); }
};
