import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { manualIndex } from './manual-index.mjs';

const js = await build({
  entryPoints: ['app.js'], bundle: true, format: 'iife', target: 'es2020',
  minify: true, legalComments: 'inline', write: false, charset: 'utf8',
});
const css = (await Promise.all(['style.css','workbench.css'].map(path=>readFile(path,'utf8')))).join('\n');
const license = await readFile('node_modules/three/LICENSE', 'utf8');
const html = (await readFile('page.html', 'utf8'))
  .replace('</head>', () => '<!--\n' + license + '\n-->\n</head>')
  .replace('/* STYLES */', () => css)
  .replace('/* APP */', () => js.outputFiles[0].text.replace(/<\/script/gi, '<\\/script'));
await mkdir('dist', { recursive: true });
const dimensions = manualIndex();
await writeFile('dist/index.html', html);
await writeFile('dist/尺寸核对表.html', dimensions);
await writeFile('dist/dimensions.html', dimensions);
await writeFile('dimensions.html', dimensions);
await writeFile('index.html', html);
console.log('Built index.html and dimensions.html for GitHub Pages and dist/');
