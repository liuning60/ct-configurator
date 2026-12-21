import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { manualIndex } from './manual-index.mjs';

const js = await build({
  entryPoints: ['app.js'], bundle: true, format: 'iife', target: 'es2020',
  minify: true, legalComments: 'inline', write: false, charset: 'utf8',
});
const css = (await Promise.all(['style.css','workbench.css','selection.css','simulation.css','lab.css','product-guide.css','anatomy.css','gateway.css'].map(path=>readFile(path,'utf8')))).join('\n');
const license = await readFile('node_modules/three/LICENSE', 'utf8');
const mark = 'data:image/svg+xml;base64,'+(await readFile('brand-mark.svg')).toString('base64');
const brand = html => html.replaceAll('"brand-mark.svg"', '"'+mark+'"');
const html = brand(await readFile('page.html', 'utf8'))
  .replace('</head>', () => '<!--\n' + license + '\n-->\n</head>')
  .replace('/* STYLES */', () => css)
  .replace('/* APP */', () => js.outputFiles[0].text.replace(/<\/script/gi, '<\\/script'));
await mkdir('dist', { recursive: true });
const dimensions = brand(manualIndex());
await writeFile('dist/index.html', html);
await writeFile('dist/互感器交互课堂.html', html.replace('data-start="design"', 'data-start="lab"'));
await writeFile('dist/互感器结构拆解.html', html.replace('data-start="design"', 'data-start="anatomy"'));
await writeFile('dist/ESP32三路监控实验.html', html.replace('data-start="design"', 'data-start="tour"'));
await writeFile('dist/尺寸核对表.html', dimensions);
await writeFile('dist/dimensions.html', dimensions);
await writeFile('dimensions.html', dimensions);
await writeFile('index.html', html);
console.log('Built index.html and dimensions.html for GitHub Pages and dist/');
