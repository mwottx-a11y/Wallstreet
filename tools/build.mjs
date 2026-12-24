// Bundle the game into one double-clickable HTML file: npm install && npm run build
// (The game itself needs no build; this is only for people who want a single portable file.)
import { build } from 'esbuild'; import { readFile, writeFile, mkdir } from 'node:fs/promises'; import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url)), rd = (p, e = 'utf8') => readFile(root + p, e);
const js = (await build({ entryPoints: [root + 'js/ui/app.js'], bundle: true, format: 'esm', write: false, charset: 'utf8', legalComments: 'none', minifyWhitespace: true })).outputFiles[0].text;
let css = await rd('css/app.css'); for (const m of new Set(css.match(/\.\.\/assets\/fonts\/[\w-]+\.woff2/g))) css = css.replaceAll(m, 'data:font/woff2;base64,' + (await rd(m.slice(3), null)).toString('base64'));
let html = await rd('index.html');
html = html.replace(/<link rel="stylesheet"[^>]*>/, () => `<style>${css}</style>`).replace(/<script type="module"[^>]*><\/script>/, () => `<script type="module">${js.replace(/<\/script/gi, '<\\/script')}</script>`);
await mkdir(root + 'dist', { recursive: true }); await writeFile(root + 'dist/covenant-lite.html', html); console.log(`dist/covenant-lite.html  ${(html.length / 1e6).toFixed(2)} MB`);
