'use client';
import { useEffect, useRef, useState } from 'react';

const MAX_PX = 1800; // largura máxima do canvas (equilíbrio nitidez x memória no celular)

export default function Slide({ pdf, index, W, H, onAspect }) {
  const ref = useRef(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let task = null;
    (async () => {
      try {
        const page = await pdf.getPage(index + 1);
        if (cancelled) return;
        const v1 = page.getViewport({ scale: 1 });
        const aspect = v1.width / v1.height;
        onAspect(index, aspect);
        const dpr = Math.min(window.devicePixelRatio || 1, 3);
        const fitW = Math.min(W, H * aspect);
        const target = Math.min(fitW * dpr * 2, MAX_PX); // 2x para sobrar nitidez ao dar zoom
        const vp = page.getViewport({ scale: target / v1.width });
        const off = document.createElement('canvas');
        off.width = Math.floor(vp.width);
        off.height = Math.floor(vp.height);
        task = page.render({ canvasContext: off.getContext('2d'), viewport: vp });
        await task.promise;
        if (cancelled) return;
        const c = ref.current;
        c.width = off.width;
        c.height = off.height;
        c.getContext('2d').drawImage(off, 0, 0);
        page.cleanup();
        setReady(true);
      } catch (e) {
        if (e?.name !== 'RenderingCancelledException') console.error(e);
      }
    })();
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [pdf, index, W, H]);

  return (
    <>
      <canvas ref={ref} className={'pg' + (ready ? ' ready' : '')} />
      {!ready && <div className="spin" aria-label="Carregando página" />}
    </>
  );
}
