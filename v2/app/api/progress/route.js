import { NextResponse } from 'next/server';
import { getBooks } from '@/lib/mongodb';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function authorized(req) {
  const key = process.env.ACCESS_KEY;
  if (!key) return true; // sem chave configurada = aberto
  return req.headers.get('x-access-key') === key;
}
const deny = () => NextResponse.json({ error: 'Chave de acesso inválida' }, { status: 401 });
const fail = (e) => NextResponse.json({ error: e.message || 'Erro interno' }, { status: 500 });
const toBook = (d) => ({
  id: d._id,
  title: d.title,
  numPages: d.numPages,
  page: d.page,
  rtl: d.rtl,
  cover: d.cover || null,
  url: d.url || null,
  lastReadAt: d.lastReadAt,
});

// Lista o histórico (mais recentes primeiro)
export async function GET(req) {
  if (!authorized(req)) return deny();
  try {
    const col = await getBooks();
    const docs = await col.find({}).sort({ lastReadAt: -1 }).limit(200).toArray();
    return NextResponse.json({ books: docs.map(toBook) });
  } catch (e) {
    return fail(e);
  }
}

// Cria/atualiza o progresso de um PDF
export async function PUT(req) {
  if (!authorized(req)) return deny();
  try {
    const b = await req.json();
    if (typeof b.id !== 'string' || !b.id || b.id.length > 128) {
      return NextResponse.json({ error: 'id inválido' }, { status: 400 });
    }
    const set = { lastReadAt: new Date() };
    if (typeof b.title === 'string') set.title = b.title.slice(0, 200);
    if (Number.isInteger(b.numPages) && b.numPages > 0) set.numPages = b.numPages;
    if (Number.isInteger(b.page) && b.page > 0) set.page = b.page;
    if (typeof b.rtl === 'boolean') set.rtl = b.rtl;
    if (typeof b.cover === 'string' && b.cover.length < 80000) set.cover = b.cover;
    if (typeof b.url === 'string' && /^https?:\/\//.test(b.url) && b.url.length < 2000) set.url = b.url;

    const col = await getBooks();
    await col.updateOne(
      { _id: b.id },
      { $set: set, $setOnInsert: { createdAt: new Date() } },
      { upsert: true }
    );
    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

// Remove do histórico
export async function DELETE(req) {
  if (!authorized(req)) return deny();
  try {
    const id = new URL(req.url).searchParams.get('id');
    if (!id) return NextResponse.json({ error: 'id obrigatório' }, { status: 400 });
    const col = await getBooks();
    await col.deleteOne({ _id: id });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
