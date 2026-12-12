# Plano v2: garimpeiro de produtos + gerador de prompts (uso próprio)

> Versão de 11/12/2026. O plano anterior, de uma plataforma para vender, está em [PLANO-v1-saas.md](PLANO-v1-saas.md).

## 1. O que muda

- **É para uso próprio.** Não precisa de login, planos, pagamento nem servidor na nuvem. Tudo roda no seu computador.
- **O vídeo você gera por fora** (Google Flow / YouTube Create). A ferramenta entrega os prompts prontos.
- **O foco é garimpar bem e escrever prompts fiéis ao produto.**

## 2. O que a ferramenta faz

```
1. GARIMPO NA GRINGA        palavras-chave (Amazon Finds, TikTok Made Me Buy It...)
   └─ vídeos virais recentes no YouTube Shorts e TikTok Creative Center
   └─ a IA identifica o produto de cada vídeo

2. GARIMPO NA SHOPEE        produto parecido na Shopee + produtos em alta por categoria
   └─ preço, comissão, vendas, avaliação (API oficial de afiliados)
   └─ concorrência: quantos criadores já divulgam

3. FILTRO                   vende muito + pouca concorrência + boa comissão
   └─ ranking com nota de oportunidade

4. FICHA DO PRODUTO         título, descrição, variações, fotos oficiais
   └─ avaliações positivas (o que compradores reais elogiam)
   └─ hashtags que os vídeos virais usam

5. REFERÊNCIAS              vídeos de outros criadores do mesmo produto
   └─ ganchos, cenas, ângulos que funcionaram

6. PROMPTS                  a evolução da sua skill /mapear-shopee
   └─ prompt de vídeo (Flow / YouTube Create) com travas de fidelidade
   └─ prompts de imagem
   └─ legenda, título e hashtags
```

## 3. De onde vêm os dados (e o que é possível)

| Dado | Fonte | Custo | Observação |
|---|---|---|---|
| Vídeos virais da gringa | **YouTube Data API** (oficial) | Grátis (cota diária de ~100 buscas) | Busca por cada palavra-chave da sua lista, filtrando por data e visualizações. |
| Produtos em alta no TikTok | **TikTok Creative Center** → Top Products | Grátis | Não tem API. Exige login. Leio a página no navegador com a sua conta, sem automação pesada. |
| Produtos da Shopee: preço, comissão, avaliação | **API oficial de Afiliados da Shopee** | Grátis | Você pede o App ID e o App Secret no painel de afiliada ("Open API"). Ainda falta confirmar se ela mostra o número de vendas. |
| **Quantos afiliados divulgam o produto** | Não existe fonte pública na Shopee | — | Ver a seção 4. |
| Criadores por produto no TikTok Shop | **FastMoss** (API paga) | ~US$ 0,01 por consulta | Opcional. É a única fonte com essa contagem. |
| Avaliações positivas | Página do produto na Shopee | Grátis | Leio no navegador com a sua conta, produto por produto, como a skill já faz. Sem contornar bloqueio ou CAPTCHA. |
| Vídeos de outros criadores | YouTube Data API (título, descrição, miniatura, visualizações) | Grátis | Para analisar cenas, uso os vídeos que você salvar pelo próprio app (TikTok, Shopee Vídeo). Não vou baixar vídeos do YouTube, porque os termos proíbem. |
| Prompts, ficha, legendas | **Claude, aqui no Claude Code** | Já incluso na sua assinatura | Nada de API paga: a geração roda como skill, igual à `/mapear-shopee`. |

## 4. O critério "menos de 200 afiliados"

A Shopee não mostra em lugar nenhum quantos afiliados divulgam um produto. Nem a API oficial. Por isso vamos medir a concorrência por aproximação:

1. **Vídeos encontrados:** quantos vídeos de criadores diferentes falam do produto no YouTube e no TikTok. É o que mais se aproxima de "quantos afiliados estão postando".
2. **TikTok Shop (opcional, pago):** a FastMoss informa quantos criadores divulgam cada produto. Aí dá para aplicar o "menos de 200" ao pé da letra.
3. **Sinal de oportunidade:** muitas vendas recentes + poucos vídeos = produto que vende mas ainda tem pouca gente divulgando.

A nota de oportunidade junta vendas, comissão, avaliação e concorrência. Você ajusta os pesos.

## 5. Imagens: só se for grátis

- A **API** do Gemini (Nano Banana) **não tem plano grátis** para gerar imagem. Nenhuma API boa de imagem é grátis.
- O grátis está nos apps do Google (Gemini, Flow, Whisk), usados por você no navegador.
- **Então:** a ferramenta entrega os prompts de imagem prontos, junto com as fotos oficiais de referência, para você gerar no Flow ou no Gemini.

## 6. Automação com o Google Flow

**O Google não tem API do Flow.** Existem três caminhos:

| Caminho | Como funciona | Custo | Risco |
|---|---|---|---|
| **A. Agente no seu Chrome** | Eu uso o Claude in Chrome: abro o Flow na sua conta, colo o prompt, anexo as fotos e clico em gerar. Você acompanha. | Só os créditos do Flow que você já tem | Médio. Automatizar a interface pode ir contra os termos do Google, e a tela muda com frequência. Fazendo poucos vídeos por vez, com você presente, o risco é menor. |
| **B. Ferramentas não oficiais** (gflow-cli, useapi.net) | Programas que controlam a sua sessão do Flow por trás | Grátis (gflow-cli) ou pago (useapi.net) | Alto. Não são autorizados pelo Google e podem levar ao bloqueio da sua conta Google. **Não recomendo.** |
| **C. API oficial do Veo** (Gemini API) | O mesmo modelo do Flow, por API paga | Fontes citam a partir de ~US$ 0,05 por segundo no Veo 3.1 Lite (a confirmar) | Nenhum. Mas é pago. |

**Recomendação:** começar pelo caminho **A**, como etapa opcional no fim. Se o custo do C se confirmar baixo, ele pode compensar mais do que o Seedance e a automação fica totalmente segura.

Atenção: segundo terceiros, o Veo 3.1 Fast e o Quality saíram do Flow em 05/12/2026 e o Lite virou o padrão. Vale conferir na sua conta.

## 7. Como fica por dentro

- **Painel**: Python + Streamlit, pensado para **celular e tablet** (cartões, filtros recolhidos). Você vê o ranking de produtos, as fichas e os prompts.
  - **Online, de qualquer lugar** (decisão de 11/12/2026): app privado no Streamlit Community Cloud + banco Postgres no Neon, os dois grátis. Passo a passo no `README.md`.
  - No computador, o mesmo painel roda com um banco SQLite local.
- **Coletores**: scripts Python para YouTube, Shopee e (opcional) FastMoss. Salvam tudo no banco local.
- **Skills do Claude Code** para a parte que precisa de inteligência:
  - `/garimpar`: roda os coletores, identifica os produtos dos vídeos virais e monta o ranking;
  - `/mapear-shopee` (evoluída): ficha + avaliações + referências → prompts.
- **Chaves de API** num arquivo `.env` que nunca vai para o Git.

## 8. Fases

### Fase 0: chaves (você, ~30 min)
- [ ] **Shopee Afiliados → Open API**: pedir o App ID e o App Secret.
- [ ] **Google Cloud → YouTube Data API v3**: criar uma chave (grátis). Eu passo o passo a passo.
- [ ] (Opcional) **FastMoss**, se quiser a contagem de criadores do TikTok Shop.

### Fase 1: base (1 a 2 dias)
- [x] Repositório Git, estrutura de pastas, `.env`, banco (SQLite local + Postgres online).
- [x] Painel no Streamlit com cartões para celular, filtros e links "ver afiliados".

### Fase 2: garimpo na gringa (2 a 3 dias)
- [ ] Coletor do YouTube com as suas 24 palavras-chave (últimos 7 a 30 dias, mais vistos).
- [ ] Leitura do Top Products do TikTok Creative Center.
- [ ] Skill que identifica o produto de cada vídeo e agrupa vídeos do mesmo produto.

**Pronto quando:** o painel lista os produtos que estão viralizando lá fora, com links e visualizações.

### Fase 3: garimpo na Shopee + filtro (2 a 3 dias)
- [ ] Cliente da API de afiliados: busca por palavra-chave e por categoria.
- [ ] Ligar cada produto viral da gringa a ofertas parecidas na Shopee.
- [ ] Medir a concorrência (seção 4) e calcular a nota de oportunidade.

**Pronto quando:** sai um ranking "vende muito + pouca concorrência + boa comissão".

### Fase 4: ficha completa (2 dias)
- [ ] Dados do anúncio + fotos oficiais (já existe na skill).
- [ ] Avaliações positivas: elogios mais repetidos, com as palavras dos compradores.
- [ ] Hashtags dos vídeos virais do produto.

### Fase 5: referências de criadores (1 a 2 dias)
- [ ] Vídeos do mesmo produto: ganchos dos títulos, miniaturas, visualizações.
- [ ] Análise de cenas dos vídeos que você salvar.

### Fase 6: prompts (2 dias)
- [ ] Nova versão da `/mapear-shopee` usando ficha + avaliações + referências.
- [ ] Prompts de vídeo para o Flow (e para o YouTube Create), prompts de imagem, legenda, título e hashtags.
- [ ] Tudo salvo e visível no painel, com botão de copiar.

### Fase 7 (opcional): envio assistido para o Flow
- [ ] Caminho A da seção 6, com você acompanhando.

## 9. Custos

- **Grátis:** YouTube Data API, API de afiliados da Shopee, TikTok Creative Center, painel local.
- **Já pago:** a sua assinatura do Claude (as skills rodam nela) e os créditos do Flow.
- **Opcional:** FastMoss, por consulta.
