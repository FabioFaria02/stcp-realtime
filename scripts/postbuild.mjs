// GitHub Pages: servir a SPA em rotas profundas (/stop/CF2) através do 404.html.
import { copyFileSync, writeFileSync } from 'node:fs';
copyFileSync('dist/index.html', 'dist/404.html');
writeFileSync('dist/.nojekyll', '');
console.log('dist/404.html criado');
