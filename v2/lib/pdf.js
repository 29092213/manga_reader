// Carrega o pdf.js só no navegador
let pdfjsPromise;
export function loadPdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import('pdfjs-dist/legacy/build/pdf').then((m) => {
      m.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.js';
      return m;
    });
  }
  return pdfjsPromise;
}

// Abre um File/Blob lendo só os trechos necessários (não carrega os 144 MB na memória)
export async function openBlob(blob) {
  const pdfjs = await loadPdfjs();
  class BlobRange extends pdfjs.PDFDataRangeTransport {
    constructor(b, initial) {
      super(b.size, initial);
      this.b = b;
    }
    requestDataRange(begin, end) {
      this.b
        .slice(begin, end)
        .arrayBuffer()
        .then((buf) => this.onDataRange(begin, new Uint8Array(buf)));
    }
  }
  const initial = new Uint8Array(await blob.slice(0, 65536).arrayBuffer());
  const range = new BlobRange(blob, initial);
  return pdfjs.getDocument({ range, length: blob.size, disableAutoFetch: true, disableStream: true }).promise;
}

// Abre por link (o servidor precisa permitir CORS e "Range")
export async function openUrl(url) {
  const pdfjs = await loadPdfjs();
  return pdfjs.getDocument({ url, disableAutoFetch: true }).promise;
}

export async function makeCover(pdf, width = 240) {
  const page = await pdf.getPage(1);
  const v1 = page.getViewport({ scale: 1 });
  const vp = page.getViewport({ scale: width / v1.width });
  const c = document.createElement('canvas');
  c.width = Math.floor(vp.width);
  c.height = Math.floor(vp.height);
  await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
  page.cleanup();
  return c.toDataURL('image/jpeg', 0.6);
}

export function prettyTitle(name) {
  return name
    .replace(/\.pdf$/i, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function timeAgo(date) {
  if (!date) return '';
  const diff = (new Date(date).getTime() - Date.now()) / 1000;
  const abs = Math.abs(diff);
  if (abs < 45) return 'agora';
  const rtf = new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto' });
  const table = [
    ['minute', 60],
    ['hour', 3600],
    ['day', 86400],
    ['month', 2592000],
    ['year', 31536000],
  ];
  let best = table[0];
  for (const t of table) if (abs >= t[1]) best = t;
  return rtf.format(Math.round(diff / best[1]), best[0]);
}
