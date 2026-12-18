'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import Slide from './Slide';

const MAX_SCALE = 5;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export default function Reader({ pdf, title, initialPage, initialRtl, onClose, onChange }) {
  const n = pdf.numPages;
  const [idx, setIdx] = useState(clamp(initialPage - 1, 0, n - 1));
  const [rtl, setRtl] = useState(initialRtl);
  const [ui, setUi] = useState(true);
  const [size, setSize] = useState({ W: 0, H: 0 });
  const [preview, setPreview] = useState(null);
  const previewRef = useRef(null);
  const wheelT = useRef(0);

  const stageRef = useRef(null);
  const trackRef = useRef(null);
  // Estado "quente" dos gestos fica em ref (sem re-render a cada movimento do dedo)
  const S = useRef({ s: 1, tx: 0, ty: 0, swipe: 0, busy: false, aspects: {}, idx: 0, rtl: true, n, W: 0, H: 0 });
  S.current.idx = idx;
  S.current.rtl = rtl;
  S.current.n = n;
  S.current.W = size.W;
  S.current.H = size.H;

  const apply = useCallback(() => {
    const stage = stageRef.current;
    const track = trackRef.current;
    if (!stage || !track) return;
    const { s, tx, ty, swipe } = S.current;
    stage.style.setProperty('--s', s);
    stage.style.setProperty('--tx', tx + 'px');
    stage.style.setProperty('--ty', ty + 'px');
    track.style.transform = `translate3d(${swipe}px,0,0)`;
  }, []);

  const anim = useCallback(() => {
    const stage = stageRef.current;
    stage.classList.add('anim');
    setTimeout(() => stage.classList.remove('anim'), 260);
  }, []);

  // Limites de arraste: a página (já encaixada na tela) não pode "fugir" do enquadramento
  const bounds = useCallback((s) => {
    const { W, H, idx: i, aspects } = S.current;
    const a = aspects[i] || W / H || 1;
    const fw = Math.min(W, H * a);
    const fh = fw / a;
    const cx = (W - fw) / 2;
    const cy = (H - fh) / 2;
    const axis = (len, c, f) =>
      s * f <= len ? [(len * (1 - s)) / 2, (len * (1 - s)) / 2] : [len - s * (c + f), -s * c];
    return { x: axis(W, cx, fw), y: axis(H, cy, fh) };
  }, []);

  // Ajusta tx/ty aos limites e devolve quanto "sobrou" na horizontal (vira deslize de página)
  const constrain = useCallback(() => {
    const c = S.current;
    const b = bounds(c.s);
    const nx = clamp(c.tx, b.x[0], b.x[1]);
    const over = c.tx - nx;
    c.tx = nx;
    c.ty = clamp(c.ty, b.y[0], b.y[1]);
    return over;
  }, [bounds]);

  const snapBack = useCallback(() => {
    const c = S.current;
    const track = trackRef.current;
    if (!track || c.swipe === 0) return;
    track.style.transition = 'transform .2s ease-out';
    c.swipe = 0;
    apply();
    setTimeout(() => {
      track.style.transition = 'none';
    }, 210);
  }, [apply]);

  const commit = useCallback(
    (target, animated) => {
      const c = S.current;
      target = clamp(target, 0, c.n - 1);
      if (target === c.idx) {
        snapBack();
        return;
      }
      const track = trackRef.current;
      const finish = () => {
        track.style.transition = 'none';
        flushSync(() => setIdx(target));
        c.idx = target;
        c.s = 1;
        c.tx = 0;
        c.ty = 0;
        c.swipe = 0;
        c.busy = false;
        apply();
      };
      const step = target - c.idx;
      if (animated && Math.abs(step) === 1) {
        c.busy = true;
        const dir = c.rtl ? -1 : 1;
        track.style.transition = 'transform .22s cubic-bezier(.2,.8,.2,1)';
        c.swipe = -step * dir * c.W;
        apply();
        setTimeout(finish, 230);
      } else {
        finish();
      }
    },
    [apply, snapBack]
  );

  const zoomAt = useCallback(
    (x, y, ns, animate) => {
      const c = S.current;
      ns = clamp(ns, 1, MAX_SCALE);
      const cx = (x - c.tx) / c.s;
      const cy = (y - c.ty) / c.s;
      c.s = ns;
      c.tx = x - ns * cx;
      c.ty = y - ns * cy;
      constrain();
      if (animate) anim();
      apply();
    },
    [apply, anim, constrain]
  );

  const turn = useCallback(
    (forward) => {
      const c = S.current;
      if (c.busy) return;
      commit(c.idx + (forward ? 1 : -1), true);
    },
    [commit]
  );

  // ---- Gestos: toque, pinça, arrastar, duplo toque, mouse/trackpad ----
  useEffect(() => {
    const el = stageRef.current;
    const pts = new Map();
    let g = null;
    let tap = null;

    const rel = (e) => {
      const r = el.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const dirOf = () => (S.current.rtl ? -1 : 1);

    const startPinch = () => {
      const [a, b] = [...pts.values()];
      const c = S.current;
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      g = {
        mode: 'pinch',
        d0: Math.hypot(a.x - b.x, a.y - b.y) || 1,
        s0: c.s,
        cx: (mid.x - c.tx) / c.s,
        cy: (mid.y - c.ty) / c.s,
      };
      c.swipe = 0;
      apply();
      if (tap) {
        clearTimeout(tap.timer);
        tap = null;
      }
    };

    const singleTap = (p) => {
      const c = S.current;
      const r = p.x / (c.W || 1);
      if (c.s <= 1.05 && (r < 0.25 || r > 0.75)) {
        // toque na borda esquerda/direita vira a página (mangá: esquerda = próxima)
        const leftZone = r < 0.25;
        const forward = c.rtl ? leftZone : !leftZone;
        turn(forward);
      } else {
        setUi((u) => !u);
      }
    };

    const doubleTap = (p) => {
      const c = S.current;
      if (c.s > 1.05) {
        c.s = 1;
        c.tx = 0;
        c.ty = 0;
        anim();
        apply();
      } else {
        zoomAt(p.x, p.y, 2.5, true);
      }
    };

    const handleTap = (p) => {
      const now = performance.now();
      if (tap && now - tap.t < 300 && Math.hypot(p.x - tap.x, p.y - tap.y) < 40) {
        clearTimeout(tap.timer);
        tap = null;
        doubleTap(p);
      } else {
        const timer = setTimeout(() => {
          tap = null;
          singleTap(p);
        }, 260);
        tap = { t: now, x: p.x, y: p.y, timer };
      }
    };

    const down = (e) => {
      const c = S.current;
      if (c.busy) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      try {
        el.setPointerCapture(e.pointerId);
      } catch {}
      trackRef.current.style.transition = 'none';
      const p = rel(e);
      pts.set(e.pointerId, p);
      if (pts.size === 1) {
        const t = performance.now();
        g = { mode: 'one', sx: p.x, sy: p.y, stx: c.tx, sty: c.ty, t0: t, moved: false, lx: p.x, lt: t, vx: 0 };
      } else if (pts.size === 2) {
        startPinch();
      }
    };

    const move = (e) => {
      if (!pts.has(e.pointerId) || !g) return;
      const p = rel(e);
      pts.set(e.pointerId, p);
      const c = S.current;

      if (g.mode === 'pinch' && pts.size >= 2) {
        const [a, b] = [...pts.values()];
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        c.s = clamp((g.s0 * d) / g.d0, 1, MAX_SCALE);
        c.tx = mid.x - c.s * g.cx;
        c.ty = mid.y - c.s * g.cy;
        constrain();
        apply();
        return;
      }
      if (g.mode !== 'one') return;

      const dx = p.x - g.sx;
      const dy = p.y - g.sy;
      if (!g.moved && Math.hypot(dx, dy) > 8) g.moved = true;
      if (!g.moved) return;

      const now = performance.now();
      if (now > g.lt) {
        const inst = (p.x - g.lx) / (now - g.lt);
        g.vx = g.vx * 0.6 + inst * 0.4;
        g.lx = p.x;
        g.lt = now;
      }

      let raw;
      if (c.s > 1.01) {
        c.tx = g.stx + dx;
        c.ty = g.sty + dy;
        raw = constrain(); // chegou na borda da página ampliada? o excedente vira deslize
      } else {
        raw = dx;
      }
      const want = raw * dirOf() < 0 ? c.idx + 1 : c.idx - 1;
      const exists = want >= 0 && want < c.n;
      c.swipe = exists ? raw : raw * 0.25; // "elástico" no começo/fim do livro
      apply();
    };

    const up = (e) => {
      if (!pts.has(e.pointerId)) return;
      const p = rel(e);
      pts.delete(e.pointerId);
      const c = S.current;
      if (!g) return;

      if (g.mode === 'pinch') {
        if (pts.size === 1) {
          const [r] = [...pts.values()];
          const t = performance.now();
          g = { mode: 'one', sx: r.x, sy: r.y, stx: c.tx, sty: c.ty, t0: t, moved: true, lx: r.x, lt: t, vx: 0 };
        } else {
          g = null;
        }
        if (c.s < 1.05) {
          c.s = 1;
          c.tx = 0;
          c.ty = 0;
          anim();
          apply();
        }
        return;
      }

      const gg = g;
      g = null;
      if (gg.moved) {
        const sw = c.swipe;
        const far = Math.abs(sw) > c.W * 0.18;
        const fast = Math.abs(gg.vx) > 0.5 && Math.abs(sw) > 24;
        if (far || fast) {
          const want = sw * dirOf() < 0 ? c.idx + 1 : c.idx - 1;
          if (want >= 0 && want < c.n) commit(want, true);
          else snapBack();
        } else {
          snapBack();
        }
      } else if (performance.now() - gg.t0 < 500) {
        handleTap(p);
      }
    };

    const cancel = () => {
      pts.clear();
      g = null;
      snapBack();
    };

    const wheel = (e) => {
      e.preventDefault();
      const c = S.current;
      const p = rel(e);
      if (e.ctrlKey || e.metaKey) {
        zoomAt(p.x, p.y, c.s * Math.exp(-e.deltaY * 0.01), false); // pinça do trackpad / Ctrl+scroll
        return;
      }
      if (c.s > 1.01) {
        c.tx -= e.deltaX;
        c.ty -= e.deltaY;
        constrain();
        apply();
        return;
      }
      const now = Date.now();
      if (now - wheelT.current < 350) return;
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (Math.abs(d) < 20) return;
      wheelT.current = now;
      turn(d > 0);
    };

    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', cancel);
    el.addEventListener('wheel', wheel, { passive: false });
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', cancel);
      el.removeEventListener('wheel', wheel);
      if (tap) clearTimeout(tap.timer);
    };
  }, [apply, anim, commit, constrain, snapBack, turn, zoomAt]);

  // Teclado (desktop)
  useEffect(() => {
    const onKey = (e) => {
      const c = S.current;
      if (e.target.tagName === 'INPUT' && e.key !== 'Escape') return;
      if (e.key === 'ArrowLeft') turn(c.rtl);
      else if (e.key === 'ArrowRight') turn(!c.rtl);
      else if (e.key === ' ' || e.key === 'PageDown') {
        e.preventDefault();
        turn(true);
      } else if (e.key === 'PageUp') turn(false);
      else if (e.key === 'Home') commit(0, false);
      else if (e.key === 'End') commit(c.n - 1, false);
      else if (e.key === '+' || e.key === '=') zoomAt(c.W / 2, c.H / 2, c.s * 1.4, true);
      else if (e.key === '-') zoomAt(c.W / 2, c.H / 2, c.s / 1.4, true);
      else if (e.key === '0') zoomAt(c.W / 2, c.H / 2, 1, true);
      else if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [turn, commit, zoomAt, onClose]);

  // Tamanho da tela (inclui girar o celular)
  useEffect(() => {
    const el = stageRef.current;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      setSize({ W: Math.round(r.width), H: Math.round(r.height) });
      S.current.s = 1;
      S.current.tx = 0;
      S.current.ty = 0;
      S.current.swipe = 0;
      requestAnimationFrame(apply);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [apply]);

  // Avisa o app (para salvar o progresso)
  useEffect(() => {
    onChange({ page: idx + 1, rtl });
  }, [idx, rtl]); // eslint-disable-line react-hooks/exhaustive-deps

  const endPreview = () => {
    const t = previewRef.current;
    if (t != null) {
      previewRef.current = null;
      setPreview(null);
      commit(t, false);
    }
  };

  const dir = rtl ? -1 : 1;
  const slides = [-1, 0, 1].map((o) => idx + o).filter((i) => i >= 0 && i < n);
  const shown = preview ?? idx;

  return (
    <div className="reader">
      <div ref={stageRef} className="stage">
        <div ref={trackRef} className="track">
          {size.W > 0 &&
            slides.map((i) => (
              <div key={i} className="slide" style={{ transform: `translate3d(${(i - idx) * dir * 100}%,0,0)` }}>
                <div className={'zl' + (i === idx ? ' cur' : '')}>
                  <Slide
                    pdf={pdf}
                    index={i}
                    W={size.W}
                    H={size.H}
                    onAspect={(k, a) => {
                      S.current.aspects[k] = a;
                    }}
                  />
                </div>
              </div>
            ))}
        </div>
      </div>

      <header className={'rbar top' + (ui ? '' : ' off')}>
        <button className="ic" onClick={onClose} aria-label="Voltar à biblioteca">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </button>
        <div className="ttl">{title}</div>
        <button
          className="chip"
          onClick={() => setRtl((v) => !v)}
          title="Alternar o sentido de leitura"
        >
          {rtl ? 'Mangá ←' : 'Livro →'}
        </button>
      </header>

      <footer className={'rbar bottom' + (ui ? '' : ' off')}>
        <span className="cnt">
          {shown + 1} / {n}
        </span>
        <input
          type="range"
          min={1}
          max={n}
          value={shown + 1}
          style={{ direction: rtl ? 'rtl' : 'ltr' }}
          onChange={(e) => {
            const v = Number(e.target.value) - 1;
            previewRef.current = v;
            setPreview(v);
          }}
          onPointerUp={endPreview}
          onTouchEnd={endPreview}
          onKeyUp={endPreview}
          onBlur={endPreview}
          aria-label="Ir para a página"
        />
      </footer>

      {!ui && (
        <div className="pill">
          {idx + 1}/{n}
        </div>
      )}
    </div>
  );
}
