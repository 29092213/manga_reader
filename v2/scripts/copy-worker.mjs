import { copyFileSync, mkdirSync, existsSync } from 'node:fs';
const src = 'node_modules/pdfjs-dist/legacy/build/pdf.worker.min.js';
if (existsSync(src)) {
  mkdirSync('public', { recursive: true });
  copyFileSync(src, 'public/pdf.worker.min.js');
  console.log('pdf.worker.min.js copiado para /public');
}
