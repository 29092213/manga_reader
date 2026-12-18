'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Library from '@/components/Library';
import Reader from '@/components/Reader';
import { api } from '@/lib/api';
import { deleteFile, getFile, listFileIds, putFile } from '@/lib/idb';
import { makeCover, openBlob, openUrl, prettyTitle } from '@/lib/pdf';

export default function Home() {
  const [books, setBooks] = useState(null);
  const [localIds, setLocalIds] = useState(new Set());
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [reading, setReading] = useState(null); // { pdf, id, title, page, rtl }
  const fileRef = useRef(null);
  const expectId = useRef(null);
  const pending = useRef(null);
  const readingId = useRef(null);
  const timer = useRef(null);

  const refresh = useCallback(async () => {
    try {
      const ids = await listFileIds().catch(() => []);
      setLocalIds(new Set(ids));
    } catch {}
    try {
      const { books } = await api('/api/progress');
      setBooks(books);
      localStorage.setItem('manga:cache', JSON.stringify(books));
      setError('');
    } catch (e) {
      const cached = JSON.parse(localStorage.getItem('manga:cache') || '[]');
      setBooks(cached);
      setError('Sem conexão com o banco de dados (' + e.message + '). Mostrando o último histórico salvo.');
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // ---- salvar progresso (com pequena espera para não gravar a cada página) ----
  const flush = useCallback((keepalive = false) => {
    clearTimeout(timer.current);
    const p = pending.current;
    if (!p) return;
    pending.current = null;
    api('/api/progress', { method: 'PUT', body: JSON.stringify(p), keepalive }, true).catch(() => {
      pending.current = pending.current || p; // tenta de novo na próxima
    });
  }, []);

  const onProgress = useCallback(
    ({ page, rtl }) => {
      const id = readingId.current;
      if (!id) return;
      pending.current = { id, page, rtl };
      setBooks((bs) =>
        bs ? bs.map((b) => (b.id === id ? { ...b, page, rtl, lastReadAt: new Date().toISOString() } : b)) : bs
      );
      clearTimeout(timer.current);
      timer.current = setTimeout(() => flush(false), 800);
    },
    [flush]
  );

  useEffect(() => {
    const hide = () => document.visibilityState === 'hidden' && flush(true);
    const leave = () => flush(true);
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', leave);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('pagehide', leave);
    };
  }, [flush]);

  // ---- botão "voltar" do celular fecha o leitor ----
  useEffect(() => {
    const pop = () => {
      if (!history.state?.reader) {
        flush(true);
        readingId.current = null;
        setReading((r) => {
          r?.pdf.destroy();
          return null;
        });
        refresh();
      }
    };
    window.addEventListener('popstate', pop);
    return () => window.removeEventListener('popstate', pop);
  }, [flush, refresh]);

  const start = useCallback(
    async (pdf, { title, url, blob }) => {
      const id = pdf.fingerprints[0];
      const known = (books || []).find((b) => b.id === id);
      let record = known;
      if (!known) {
        const cover = await makeCover(pdf).catch(() => null);
        record = { id, title, numPages: pdf.numPages, page: 1, rtl: true, cover, url: url || null };
        await api('/api/progress', { method: 'PUT', body: JSON.stringify(record) }).catch((e) =>
          setError('Não consegui salvar no banco: ' + e.message)
        );
      }
      if (blob) putFile(id, blob).then(() => setLocalIds((s) => new Set(s).add(id))).catch(() => {});
      if (expectId.current && expectId.current !== id) {
        alert('Atenção: este arquivo é diferente do que estava no histórico, então foi adicionado como um novo mangá.');
      }
      expectId.current = null;
      readingId.current = id;
      history.pushState({ reader: true }, '');
      setReading({ pdf, id, title: record.title, page: record.page, rtl: record.rtl });
    },
    [books]
  );

  const openFile = useCallback(
    async (file) => {
      setBusy('Abrindo ' + file.name + '…');
      try {
        const pdf = await openBlob(file);
        await start(pdf, { title: prettyTitle(file.name), blob: file });
      } catch (e) {
        setError('Não foi possível abrir o PDF: ' + e.message);
      } finally {
        setBusy('');
      }
    },
    [start]
  );

  const onOpen = useCallback(
    async (b) => {
      setBusy('Abrindo ' + b.title + '…');
      try {
        if (b.url) {
          const pdf = await openUrl(b.url);
          await start(pdf, { title: b.title, url: b.url });
        } else if (localIds.has(b.id)) {
          const blob = await getFile(b.id);
          if (!blob) throw new Error('arquivo não encontrado no aparelho');
          const pdf = await openBlob(blob);
          await start(pdf, { title: b.title, blob });
        } else {
          expectId.current = b.id;
          setBusy('');
          alert('Este PDF não está salvo neste aparelho.\nSelecione o arquivo “' + b.title + '” para continuar de onde parou.');
          fileRef.current?.click();
          return;
        }
      } catch (e) {
        setError('Não foi possível abrir: ' + e.message);
      } finally {
        setBusy((x) => (x.startsWith('Abrindo') ? '' : x));
      }
    },
    [localIds, start]
  );

  const onAddUrl = async () => {
    const url = window.prompt('Cole o link direto do PDF (precisa permitir acesso externo/CORS):');
    if (!url) return;
    setBusy('Abrindo link…');
    try {
      const pdf = await openUrl(url.trim());
      const name = decodeURIComponent(url.split('?')[0].split('/').pop() || 'Mangá');
      await start(pdf, { title: prettyTitle(name), url: url.trim() });
    } catch (e) {
      setError('Não consegui abrir o link: ' + e.message);
    } finally {
      setBusy('');
    }
  };

  const onDelete = async (b) => {
    if (!confirm('Remover “' + b.title + '” do histórico?')) return;
    await api('/api/progress?id=' + encodeURIComponent(b.id), { method: 'DELETE' }).catch((e) => setError(e.message));
    deleteFile(b.id).catch(() => {});
    refresh();
  };

  const close = useCallback(() => history.back(), []);

  return (
    <>
      <input
        ref={fileRef}
        type="file"
        accept="application/pdf,.pdf"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) openFile(f);
        }}
      />
      {!reading && (
        <Library
          books={books}
          localIds={localIds}
          loading={books === null}
          error={error}
          onPick={() => {
            expectId.current = null;
            fileRef.current?.click();
          }}
          onAddUrl={onAddUrl}
          onOpen={onOpen}
          onDelete={onDelete}
        />
      )}
      {reading && (
        <Reader
          key={reading.id}
          pdf={reading.pdf}
          title={reading.title}
          initialPage={reading.page}
          initialRtl={reading.rtl}
          onClose={close}
          onChange={onProgress}
        />
      )}
      {busy && <div className="busy"><div className="spin" /> {busy}</div>}
    </>
  );
}
