# Garimpeiro (app web)

Next.js 16 + Supabase + Gemini. Telas:
- **Produtos**: o que a extensão capturou.
- **Virais**: o ranking da gringa.
- **Adicionar**: manual ou por print.
- **Estúdio de IA**: prompts, roteiros, legenda e hashtags.

## Rodar no computador

```bash
cp .env.example .env.local   # preencha as chaves
npm install
npm run dev                  # http://localhost:3000
```

## Publicar na Vercel

1. Na Vercel, clique em **Add New → Project** e importe o repositório `garimpeiro`.
2. Em **Root Directory**, escolha `web`.
3. Em **Environment Variables**, cadastre as mesmas variáveis do `.env.local`:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_SECRET_KEY`
   - `CAPTURE_SECRET_TOKEN`
   - `GEMINI_API_KEY`
4. Clique em **Deploy**. Cada `git push` na `main` publica de novo.

O banco fica em `../supabase/schema.sql`: rode no SQL Editor do Supabase, que pode ser rodado de novo sem perder nada. A extensão do Chrome fica em `../extensao/`.
