'use client';
import { timeAgo } from '@/lib/pdf';

function Card({ b, local, onOpen, onDelete }) {
  const pct = b.numPages ? Math.round((b.page / b.numPages) * 100) : 0;
  const done = b.numPages && b.page >= b.numPages;
  const where = b.url ? 'Online' : local ? 'No aparelho' : 'Escolher PDF';
  return (
    <div className="card" onClick={() => onOpen(b)} role="button" tabIndex={0}
      onKeyDown={(e) => e.key === 'Enter' && onOpen(b)}>
      <div className="cover">
        {b.cover ? <img src={b.cover} alt="" /> : <div className="nocover">📖</div>}
        {done && <span className="badge ok">Concluído</span>}
        <button className="del" aria-label="Remover do histórico"
          onClick={(e) => { e.stopPropagation(); onDelete(b); }}>×</button>
      </div>
      <div className="meta">
        <div className="name" title={b.title}>{b.title}</div>
        <div className="bar"><i style={{ width: pct + '%' }} /></div>
        <div className="sub">
          <span>Pág. {b.page} de {b.numPages} · {pct}%</span>
        </div>
        <div className="sub dim">
          <span>{timeAgo(b.lastReadAt)}</span>
          <span className={'tag' + (!b.url && !local ? ' warn' : '')}>{where}</span>
        </div>
      </div>
    </div>
  );
}

export default function Library({ books, localIds, error, loading, onPick, onAddUrl, onOpen, onDelete }) {
  const [last, ...rest] = books || [];
  return (
    <main className="lib">
      <header className="lib-head">
        <div>
          <h1>Meus mangás</h1>
          <p>Leia e continue de onde parou, em qualquer aparelho.</p>
        </div>
        <div className="actions">
          <button className="btn ghost" onClick={onAddUrl}>Adicionar link</button>
          <button className="btn primary" onClick={onPick}>Abrir PDF</button>
        </div>
      </header>

      {error && <div className="notice">⚠️ {error}</div>}

      {loading && <div className="empty">Carregando histórico…</div>}

      {!loading && books?.length === 0 && (
        <div className="empty">
          <div className="big">📚</div>
          <h2>Sua estante está vazia</h2>
          <p>Toque em <b>Abrir PDF</b> e escolha um mangá do seu aparelho.<br />
            Seu progresso fica salvo e o PDF reabre direto por aqui.</p>
          <button className="btn primary" onClick={onPick}>Abrir PDF</button>
          <ul className="tips">
            <li>🤏 Pinça para dar zoom · toque duplo para ampliar</li>
            <li>👆 Deslize para o lado para virar a página</li>
            <li>↔️ Alterne “Mangá ←” / “Livro →” no topo da leitura</li>
          </ul>
        </div>
      )}

      {last && (
        <section>
          <h3 className="sec">Continuar lendo</h3>
          <div className="hero" onClick={() => onOpen(last)} role="button" tabIndex={0}>
            <div className="hero-cover">{last.cover ? <img src={last.cover} alt="" /> : <span>📖</span>}</div>
            <div className="hero-body">
              <div className="name">{last.title}</div>
              <div className="bar"><i style={{ width: Math.round((last.page / last.numPages) * 100) + '%' }} /></div>
              <div className="sub">Página {last.page} de {last.numPages} · {timeAgo(last.lastReadAt)}</div>
              <span className="btn primary sm">Continuar</span>
            </div>
          </div>
        </section>
      )}

      {rest.length > 0 && (
        <section>
          <h3 className="sec">Histórico</h3>
          <div className="grid">
            {rest.map((b) => (
              <Card key={b.id} b={b} local={localIds.has(b.id)} onOpen={onOpen} onDelete={onDelete} />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
