import { MongoClient } from 'mongodb';

// Reaproveita a conexão entre execuções (importante em serverless / Vercel).
// Se a conexão falhar, ela NÃO fica guardada: a próxima requisição tenta de novo.
export async function getBooks() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('Variável MONGODB_URI não configurada');
  if (!globalThis._mangaMongo) {
    const client = new MongoClient(uri, { maxPoolSize: 5, serverSelectionTimeoutMS: 8000 });
    globalThis._mangaMongo = client.connect().catch((e) => {
      globalThis._mangaMongo = null;
      throw e;
    });
  }
  const client = await globalThis._mangaMongo;
  return client.db(process.env.MONGODB_DB || 'mangareader').collection('books');
}
