# Garimpeiro

Garimpa produtos (Shopee + virais da gringa) e prepara prompts para vídeos de afiliada. Plano completo em [PLANO.md](PLANO.md).

## Abrir o painel

```bash
.venv/bin/streamlit run painel.py --server.address localhost
```

Depois abra http://localhost:8501 no navegador.

## Chaves de API

Copie `.env.example` para `.env` e cole as chaves lá. O `.env` nunca vai para o Git.
Não precisa colar as chaves no chat: basta salvar o arquivo e recarregar o painel.

### 1. YouTube Data API (grátis, ~10 minutos)

1. Acesse https://console.cloud.google.com e entre com a sua conta Google.
2. No topo, clique no seletor de projetos → **Novo projeto** → nome `Garimpeiro` → **Criar**.
3. Com o projeto selecionado, abra o menu ☰ → **APIs e serviços** → **Biblioteca**.
4. Busque **YouTube Data API v3** → abra → **Ativar**.
5. Menu ☰ → **APIs e serviços** → **Credenciais** → **+ Criar credenciais** → **Chave de API**.
6. Na chave criada, clique em **Editar chave** → em **Restrições de API**, escolha **Restringir chave** → marque só **YouTube Data API v3** → **Salvar**.
7. Copie a chave e cole no `.env`, na linha `YOUTUBE_API_KEY=`.

A cota grátis é de 10.000 unidades por dia. Uma busca com as 24 palavras-chave gasta cerca de 2.400.

### 2. API de Afiliados da Shopee (grátis, depende de aprovação)

1. Entre em https://affiliate.shopee.com.br com a sua conta de afiliada.
2. Procure a opção **Open API** no menu do painel (o lugar exato muda de tempos em tempos).
3. Peça o acesso e preencha o formulário. Como uso, descreva algo como: "ferramenta pessoal para pesquisar produtos e gerar meus links de afiliada".
4. Quando aprovarem, a página mostra o **AppID** e o **Secret**.
5. Cole no `.env`: `SHOPEE_APP_ID=` e `SHOPEE_APP_SECRET=`.

Se não achar a opção Open API, me avise que procuro com você.

## Testar as chaves

```bash
.venv/bin/python -m garimpo.coletores.shopee
```

```bash
.venv/bin/python -m garimpo.coletores.youtube
```

## Colocar online (celular e tablet, de qualquer lugar)

O painel fica no **Streamlit Community Cloud** (grátis, app privado: só abre para os e-mails convidados)
e os dados ficam no **Neon** (Postgres grátis). O código fica num repositório **privado** no GitHub.

### 1. Banco de dados no Neon (~5 minutos)

1. Crie uma conta em https://neon.com (dá para entrar com a conta Google ou GitHub).
2. **Create project** → nome `garimpeiro` → região **AWS US East** (perto dos servidores do Streamlit) → Postgres na versão sugerida.
3. Na tela do projeto, clique em **Connect** e copie a **Connection string** (começa com `postgresql://`).
4. Guarde essa string: ela vai nos Secrets do Streamlit (passo 3). Ela é uma senha, não compartilhe.

### 2. Repositório privado no GitHub

O código vai para um repositório privado na sua conta. Os arquivos `.env` e `data/` nunca são enviados.

### 3. Publicar no Streamlit Community Cloud (~10 minutos)

1. Entre em https://share.streamlit.io com a sua conta do GitHub e autorize o acesso ao repositório.
2. **Create app** → **Deploy a public app from GitHub** → escolha o repositório, a branch `main` e o arquivo `painel.py`.
3. Em **Advanced settings**: Python **3.12** e, em **Secrets**, cole (com os seus valores):

   ```toml
   DATABASE_URL = "postgresql://..."
   YOUTUBE_API_KEY = "..."
   SHOPEE_APP_ID = "..."
   SHOPEE_APP_SECRET = "..."
   ```

4. **Deploy**. Em alguns minutos o painel abre num endereço `....streamlit.app`.
5. **Deixe privado**: no app, **Share** → **Only specific people can view this app** → adicione só o seu e-mail.
   Você entra com um link enviado por e-mail. (O plano grátis permite 1 app privado.)
6. No celular, abra o endereço e use **Adicionar à tela inicial** para virar um ícone, como um app.

Depois de publicar, confira numa aba anônima que o endereço pede login. Se abrir direto, o app está público:
volte em **Share** e ajuste.
