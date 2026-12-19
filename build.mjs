import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const js = await build({
  entryPoints: ['app.js'], bundle: true, format: 'iife', target: 'es2020',
  minify: true, legalComments: 'inline', write: false, charset: 'utf8',
});
const css = await readFile('style.css', 'utf8');
const license = await readFile('node_modules/three/LICENSE', 'utf8');
const html = (await readFile('page.html', 'utf8'))
  .replace('</head>', () => '<!--\n' + license + '\n-->\n</head>')
  .replace('/* STYLES */', () => css)
  .replace('/* APP */', () => js.outputFiles[0].text.replace(/<\/script/gi, '<\\/script'));
await mkdir('dist', { recursive: true });
await writeFile('dist/index.html', html);
await writeFile('index.html', html);
console.log('Built index.html and dist/index.html');
