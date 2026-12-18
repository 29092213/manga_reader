# Leitor de Mangá (PDF) — Next.js + MongoDB Atlas

Leitor leve, em tons claros, com:
- 🤏 **Zoom por pinça** (até 5×), **toque duplo** para ampliar e arrastar a página ampliada
- 👆 **Deslizar para o lado** para virar a página (modo **Mangá ←** ou **Livro →**, alternável no topo)
- 📚 **Histórico** com capa, barra de progresso e "Continuar lendo"
- ☁️ **Progresso salvo no MongoDB Atlas** (página, sentido de leitura, data)
- Toque nas bordas esquerda/direita vira a página; toque no centro mostra/esconde os controles
- Desktop: setas, espaço, `+`/`-`/`0`, Ctrl+scroll ou pinça do trackpad

## Como funciona com PDFs grandes
A Vercel limita uploads a ~4,5 MB, então o PDF **não é enviado ao servidor**:
- **Abrir PDF**: lê o arquivo direto do aparelho (só os trechos necessários) e guarda uma cópia no navegador (IndexedDB) para reabrir pelo histórico.
- **Adicionar link**: PDF hospedado em outro lugar (precisa permitir CORS e `Range`). Abre em qualquer aparelho.
- No Atlas fica apenas o progresso. Em outro aparelho, o histórico aparece e você seleciona o arquivo uma vez (ou use link).

## Passo a passo
1. **Atlas**: crie um cluster gratuito → *Database Access*: crie um usuário → *Network Access*: libere `0.0.0.0/0` (a Vercel usa IPs dinâmicos) → *Connect* → copie a string `mongodb+srv://...`.
2. Suba esta pasta para um repositório no GitHub.
3. Na **Vercel**: *Add New → Project* → importe o repositório. Em *Environment Variables* adicione:
   - `MONGODB_URI` = sua string do Atlas
   - `MONGODB_DB` = `mangareader` (opcional)
   - `ACCESS_KEY` = uma senha sua (recomendado; o app pede uma vez e lembra)
4. Deploy. No celular, abra o site e use *Adicionar à Tela de Início* para tela cheia.

Rodar local: `cp .env.example .env.local`, preencha, `npm install`, `npm run dev`.

## Coleção `books` (criada automaticamente)
`{ _id: <impressão digital do PDF>, title, numPages, page, rtl, cover, url?, lastReadAt, createdAt }`
