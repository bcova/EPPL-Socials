// Source for avatar-kit.js (the cartoon-avatar maker). Rebuild only if you want to update the art styles:
//   npm i @dicebear/core @dicebear/collection esbuild
//   npx esbuild scripts/avatar-kit-entry.mjs --bundle --minify --format=iife --outfile=avatar-kit.js
// Everything runs in the browser: no names, emails, or network requests are involved.
import { createAvatar } from '@dicebear/core';
import * as collection from '@dicebear/collection';

const SKIP = new Set(['initials']); // initials is already our default look
const keys = Object.keys(collection).filter(k => !SKIP.has(k) && collection[k] && collection[k].meta);

window.EPPLAvatar = {
  styles: keys.map(k => {
    const m = collection[k].meta;
    return { id: k, title: m.title, creator: m.creator || '', license: (m.license && m.license.name) || '', licenseUrl: (m.license && m.license.url) || '', source: m.source || '' };
  }),
  svg(id, seed) { return createAvatar(collection[id], { seed: String(seed) }).toString(); }
};
