// Chamadas à API do app (com chave de acesso opcional)
export async function api(path, opts = {}, silent = false) {
  const key = localStorage.getItem('manga:key') || '';
  const res = await fetch(path, {
    ...opts,
    headers: { 'content-type': 'application/json', 'x-access-key': key, ...(opts.headers || {}) },
  });
  if (res.status === 401) {
    if (silent) throw new Error('Acesso negado');
    const k = window.prompt('Digite a chave de acesso do app:');
    if (k) {
      localStorage.setItem('manga:key', k);
      return api(path, opts, silent);
    }
    throw new Error('Acesso negado');
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || res.statusText);
  }
  return res.json();
}
