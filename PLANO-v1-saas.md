# Plano: plataforma de vídeos UGC com IA para afiliados

> Nome do produto: **a definir**. Não vamos usar nome, marca, textos nem visual do ShopMiner. Copiamos só a ideia e a arquitetura, que são comuns nesse mercado.

Este plano se baseia na análise do ShopMiner feita em 11/12/2026 (só arquivos públicos do site) e no que você já faz à mão com a skill `/mapear-shopee`.

---

## 1. O que vamos construir

Um app web onde a afiliada:

1. **cola o link** de um produto da Shopee (ou do TikTok Shop) ou escolhe um produto no minerador;
2. recebe a **ficha do produto** e um **roteiro** prontos, feitos pela IA;
3. **gera o vídeo vertical** com IA, a partir da foto real do produto;
4. recebe **legenda e hashtags** e baixa o vídeo para postar.

O app tem login, limite diário de gerações e planos pagos.

### O nosso diferencial

O ShopMiner pede que a pessoa escreva a cena e a fala sozinha. Nós vamos automatizar o que a sua skill `/mapear-shopee` já faz:

- **Fidelidade ao produto**: a ficha separa o que se vê nas fotos, o que o anúncio declara e o que não está confirmado. O prompt do vídeo nunca inventa.
- **Formato que vende**: as regras do `REFINAMENTO_FORMATO.md` (ação no 1º segundo, mãos usando o produto, antes e depois, narração desde o início) já entram no roteiro.
- **Do link ao vídeo**: a afiliada cola o link e sai com o vídeo, sem precisar saber escrever prompt.

---

## 2. Arquitetura (a mesma receita do ShopMiner, que funciona)

| Parte | Tecnologia | Por quê |
|---|---|---|
| Front-end | React + Vite + TypeScript + Tailwind + shadcn/ui | Mesma base do ShopMiner. Rápido de construir, roda em qualquer hospedagem estática. |
| Login, banco, arquivos | **Supabase** (Auth, Postgres com RLS, Storage) | Tudo num lugar, com plano grátis para começar. |
| Backend | **Supabase Edge Functions** (TypeScript) | Guardam as chaves de API e fazem as chamadas pagas. Nada sensível fica no navegador. |
| Vídeo | **Seedance** (ByteDance), por um revendedor de API | É o que o ShopMiner usa. Recebe imagem + texto e devolve um vídeo 9:16. |
| Textos (ficha, roteiro, legenda) | **Claude** pela API da Anthropic, modelo `claude-opus-5-5` | Lê as fotos do produto, segue as travas de fidelidade e devolve JSON estruturado. |
| Imagem de cena / persona | Modelo de imagem pelo mesmo revendedor | Opcional no começo. |
| Pagamento | Checkout brasileiro com webhook (Kiwify, Hotmart, PerfectPay ou Mercado Pago) | Pix e cartão parcelado, que é o que esse público usa. |
| Hospedagem | Vercel ou Netlify (front) + Supabase (resto) | Barato e sem servidor para manter. |

### Fluxo de uma geração de vídeo

```
App (navegador)
  └─► Edge Function "gerar-video"
        1. confere o login e o limite diário no banco (nunca no navegador)
        2. reserva 1 crédito e cria um registro em generation_jobs
        3. envia imagem + prompt ao revendedor (Seedance)
  ◄── devolve o id do job

Revendedor ──webhook──► Edge Function "video-pronto"
        4. baixa o vídeo e salva no Storage
        5. marca o job como pronto (ou devolve o crédito se falhou)

App acompanha o job pelo Supabase Realtime e mostra o vídeo
```

### Tabelas principais (primeira versão)

- `profiles`: dados da usuária, plano e datas.
- `products`: produtos importados (link, título, preço, comissão, fotos).
- `product_sheets`: ficha de fidelidade gerada pela IA (observado / declarado / não confirmado).
- `scripts`: roteiro, prompt do vídeo, legenda e hashtags.
- `generation_jobs`: cada pedido de vídeo ou imagem, com status, provedor, custo e erro.
- `generated_videos`: vídeos prontos, ligados ao job e ao produto.
- `usage_daily`: quantas gerações a usuária fez no dia (para o limite).
- `subscriptions`: compras recebidas pelo webhook do checkout.

Toda tabela com **RLS ligada**: cada usuária só enxerga as próprias linhas.

---

## 3. Fases

Cada fase termina em algo que dá para usar e testar.

### Fase 0: decisões e contas (1 a 2 dias)
- [ ] Decidir as pendências da seção 5.
- [ ] Criar o projeto na Supabase.
- [ ] Criar a conta no revendedor de vídeo e **testar à mão** 3 produtos reais: qualidade, tempo de geração e **custo por vídeo**.
- [ ] Criar a chave da API da Anthropic.
- [ ] Registrar o domínio e escolher o nome.

#### Comparação de revendedores do Seedance (pesquisa de 11/12/2026)

Custo de **um vídeo vertical de 10 s em 720p**, com áudio, em dólar e sem IOF. Os preços mudam com frequência: conferir de novo antes de decidir.

| Revendedor | Modelo | US$/s (720p) | Vídeo de 10 s | Fonte do preço |
|---|---|---|---|---|
| APIMart | Seedance 2.5 Flash | 0,1419 | **~1,42** | página do modelo |
| APIMart | Seedance 2.5 (plano Gold, padrão) | 0,216 | **~2,16** | página do modelo |
| Replicate | Seedance 2.5 | ~0,2312 | ~2,31 | só comparadores; a página da Replicate não mostra preço |
| BytePlus (oficial) | Seedance 2.5 | ~0,2312 | ~2,31 | só comparadores; a página oficial não carregou |
| fal.ai | Seedance 2.0 Fast | 0,2419 | ~2,42 | página do modelo (máx. 15 s) |
| fal.ai | Seedance 2.5 | ~0,473 | ~4,62 | página do modelo |

O APIMart Flash em 480p sai por ~US$ 0,63 o vídeo de 10 s.

Condições:
- **APIMart** (Singapura): créditos pré-pagos; reembolso do saldo não usado em até 7 dias; os termos dizem que **o resultado gerado é seu**; não tem webhook, então o app precisa ficar perguntando o status (o ShopMiner faz assim). É o revendedor que o ShopMiner usa.
- **fal.ai** (EUA): créditos pré-pagos em dólar (cartão ou ACH) que vencem em 1 ano; **tem webhook**; os termos permitem usar dentro de um produto, mas proíbem revender o serviço e não dizem com clareza que o vídeo gerado é seu. Ler com atenção antes de vender.
- **Replicate** (EUA): pagamento pré-pago ou fatura mensal (cartão via Stripe); uso comercial permitido, sujeito aos termos do modelo; tem webhook.

**Atenção à margem:** num plano de 5 vídeos por dia, uma usuária que usa tudo gera 150 vídeos por mês. Com vídeos de 8 s, isso custa cerca de US$ 170 por mês no APIMart Flash e US$ 260 no Seedance 2.5, bem acima de R$ 167. O ShopMiner só fecha a conta porque a maioria das usuárias não usa o limite todo. Os nossos limites e preços precisam sair desse cálculo.

**Recomendação para o teste:** começar pelo APIMart (o mais barato e com termos claros) comparando 2.5 Flash e 2.5 nos mesmos 3 produtos, e deixar o fal.ai como reserva por causa do webhook e da documentação.

### Fase 1: base do app (3 a 5 dias)
- [ ] Projeto React + Vite + TypeScript com Tailwind e shadcn/ui.
- [ ] Login por e-mail (link mágico ou senha) com Supabase Auth.
- [ ] Layout: menu lateral, tela inicial, perfil.
- [ ] Tabelas iniciais com RLS.

**Pronto quando:** dá para criar conta, entrar e ver uma tela vazia protegida.

### Fase 2: do link à ficha e ao roteiro (4 a 6 dias)
- [ ] Edge Function que recebe o link da Shopee e coleta título, variações, especificações e fotos.
  - A Shopee bloqueia robôs. Plano A: **API oficial de afiliados da Shopee** (precisa de aprovação da conta de afiliada). Plano B: a usuária cola o texto e as fotos.
- [ ] Levar a lógica da `/mapear-shopee` para um prompt do Claude: fotos + texto → **ficha de fidelidade** em JSON.
- [ ] Segundo passo: ficha + regras de formato → **roteiro, prompt do vídeo, legenda e hashtags**.
- [ ] Tela para revisar e editar a ficha e o roteiro antes de gastar uma geração de vídeo.

**Pronto quando:** colar um link gera ficha + roteiro tão bons quanto os que você faz hoje com a skill.

### Fase 3: geração de vídeo (5 a 7 dias), o coração do produto
- [ ] Edge Function `gerar-video` (fluxo da seção 2) com o Seedance.
- [ ] Webhook `video-pronto`, com consulta periódica como reserva caso o webhook falhe.
- [ ] Vídeos salvos no Storage e mostrados na **Galeria**.
- [ ] Limite diário controlado no servidor; crédito devolvido quando a geração falha.
- [ ] Registro de custo por geração, para acompanharmos a margem.
- [ ] Suporte aos dois formatos da skill: 10 a 12 s (uma geração) e 20 s (duas partes emendadas).

**Pronto quando:** do link ao vídeo baixado, sem sair do app.

### Fase 4: planos e pagamento (3 a 4 dias)
- [ ] Página de planos.
- [ ] Webhook do checkout: compra aprovada libera o plano; reembolso ou chargeback retira.
- [ ] Limites por plano (por exemplo, mensal e vitalício).
- [ ] E-mail de boas-vindas.

**Pronto quando:** uma compra de teste libera o acesso sozinha.

### Fase 5: página de vendas e lançamento beta (3 a 5 dias)
- [ ] Landing page própria (texto, visual e vídeos nossos).
- [ ] Termos de uso e política de privacidade (LGPD).
- [ ] Pixels de anúncio (Meta, TikTok) com aviso de cookies.
- [ ] Beta com um grupo pequeno de afiliadas; medir custo real e qualidade.

### Fase 6: extras, depois do beta
Por ordem de valor provável:
1. **Minerador de produtos**: comissão e ganho por venda (API de afiliados da Shopee; TikTok Shop depois, pelo Kalodata ou parecido).
2. **Gerar imagem** do produto numa cena.
3. **Persona**: uma pessoa fixa criada por IA para aparecer em todos os vídeos da afiliada.
4. **Editor simples**: texto na tela, música baixinha, corte.
5. **Templates** por categoria (moda, casa, beleza).
6. **Indique e ganhe**, painel admin, suporte dentro do app.

---

## 4. Riscos e cuidados

- **Custo por vídeo**: é o que decide se o negócio dá lucro. Medir na Fase 0 e definir os limites diários a partir disso.
- **Produto deformado pela IA**: é o problema que a nossa ficha de fidelidade resolve. Sempre mandar a foto oficial como referência.
- **Dependência de um revendedor**: deixar o provedor de vídeo trocável (o ShopMiner já usa três). Começar com um e manter a estrutura pronta para outro.
- **Coleta na Shopee**: não contornar bloqueio nem CAPTCHA. Usar a API oficial ou o texto colado pela usuária.
- **Promessa de ganho**: não prometer vendas na página (o próprio ShopMiner avisa que não garante resultado). Evita problema com Procon e com as plataformas de anúncio.
- **Imagem de pessoas**: personas sempre fictícias; nunca gerar vídeo com rosto de pessoa real sem autorização.
- **Chaves de API**: só nas Edge Functions, nunca no código do navegador.

---

## 5. Decisões pendentes

1. **Para quem é o produto?** Vender como SaaS (como o ShopMiner) ou começar como ferramenta só sua? Isso define se as Fases 4 e 5 entram agora.
2. **Revendedor do Seedance**: APIMart (o do ShopMiner), fal.ai, Replicate ou outro. Escolher pelo teste de custo e qualidade da Fase 0.
3. **Checkout**: Kiwify, Hotmart, PerfectPay ou Mercado Pago.
4. **Modelo de texto**: o plano usa `claude-opus-5-5`, o melhor modelo atual. Se o custo pesar, dá para trocar por um modelo mais barato (Haiku 5.5) nas legendas e hashtags. A decisão é sua, depois de vermos o custo real.
5. **Nome e domínio** do produto.
6. **Onde fica o código**: criar um repositório Git (e um no GitHub) para o projeto.
