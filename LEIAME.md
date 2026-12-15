# acervo-livros

Requer Node.js 20.9 ou mais novo.

1. `npm install`
2. `npm run dev` e abra http://localhost:3000
3. Para testar PWA e offline: `npm run build && npm start` (o service worker não roda no modo dev).
4. Deploy: `npx vercel --prod`.
5. No Android, abra a URL publicada no Chrome e toque em ⋮ > Instalar app.

## Fora desta primeira versão
shadcn/ui (a interface usa só Tailwind) e o adaptador da Wikisource.
