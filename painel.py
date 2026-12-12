"""Painel do garimpeiro. Para abrir:  .venv/bin/streamlit run painel.py"""

from __future__ import annotations

import hmac
import time
from urllib.parse import quote_plus

import pandas as pd
import streamlit as st

from garimpo import config, db, exemplos, nichos, nota, virais
from garimpo.coletores import shopee, youtube
from garimpo.palavras_chave import PALAVRAS_CHAVE_GRINGA

st.set_page_config(page_title="Garimpeiro", page_icon="⛏️", layout="wide")


def exigir_senha() -> None:
    """Bloqueia o painel até digitarem a senha de APP_PASSWORD (Secrets / .env).

    Sem APP_PASSWORD configurada, o painel abre direto (uso no computador).
    """
    senha_certa = config.chave("APP_PASSWORD")
    if not senha_certa or st.session_state.get("autenticada"):
        return

    st.title("⛏️ Garimpeiro")
    with st.form("entrar"):
        senha = st.text_input("Senha", type="password")
        entrou = st.form_submit_button("Entrar", width="stretch")
    if entrou:
        if hmac.compare_digest(senha.encode(), senha_certa.encode()):
            st.session_state["autenticada"] = True
            st.rerun()
        time.sleep(2)  # atrasa tentativas repetidas
        st.error("Senha incorreta.")
    st.stop()


exigir_senha()
db.criar_tabelas()


# ---------- dados ----------

def carregar_produtos() -> pd.DataFrame:
    linhas = db.consultar("SELECT * FROM produtos")
    df = pd.DataFrame(linhas)
    if df.empty:
        return df
    df["nicho"] = df["nicho"].fillna(df["nome"].map(nichos.classificar))
    df["ganho_por_venda"] = df["comissao_valor"].where(
        df["comissao_valor"].notna(), (df["preco"] * df["comissao_pct"]).round(2)
    )
    df["nota"] = nota.calcular(df)
    df["painel_afiliado"] = df["item_id"].map(
        lambda i: None if str(i).startswith("exemplo") else config.link_painel_afiliado(i)
    )
    df["link_produto"] = df["link_produto"].fillna(
        df.apply(lambda r: config.link_pagina_produto(r["shop_id"], r["item_id"]), axis=1)
    )
    return df


@st.cache_data(ttl=300, show_spinner=False)
def carregar_videos() -> pd.DataFrame:
    linhas = db.consultar(
        """
        SELECT v.video_id, v.url, v.titulo, v.canal, c.pais, v.publicado_em, v.visualizacoes,
               v.curtidas, v.miniatura, v.palavra_chave, v.produto_palpite
        FROM videos v LEFT JOIN canais c ON c.canal_id = v.canal_id
        WHERE COALESCE(c.ativo, 1) = 1
        ORDER BY v.visualizacoes DESC
        """
    )
    return pd.DataFrame(linhas)


@st.cache_data(ttl=300, show_spinner=False)
def carregar_ranking_virais() -> pd.DataFrame:
    return pd.DataFrame(virais.ranking())


def link_busca_shopee(termo: str) -> str:
    return "https://shopee.com.br/search?keyword=" + quote_plus(termo)


def cartao_viral(p: pd.Series, capa: str | None, video: str | None) -> None:
    """Cartão de um produto que está viralizando lá fora."""
    with st.container(border=True):
        col_capa, col_info = st.columns([1, 3])
        with col_capa:
            if capa:
                st.image(capa, width="stretch")
            else:
                st.markdown("## 🔥")
        with col_info:
            st.markdown(f"**{p['nome']}**")
            extra = f" · _{p['nome_en']}_" if p.get("nome_en") else ""
            st.caption(f"{p['nicho'] or 'Outros'}{extra}")
            st.markdown(
                f"👀 **{_formatar(p['views_total'], '{:,.0f}')}** views · "
                f"🎬 {int(p['videos'])} vídeo(s) · 📺 {int(p['canais'])} canal(is)"
            )
            if p.get("descricao"):
                st.caption(p["descricao"])
        termos = [t.strip() for t in (p.get("termos_busca") or "").split("|") if t.strip()]
        botoes = st.columns(2)
        if video:
            botoes[0].link_button("Ver vídeo", video, width="stretch")
        if termos:
            botoes[1].link_button("Procurar na Shopee", link_busca_shopee(termos[0]), width="stretch")
        if len(termos) > 1:
            st.caption("Outros termos: " + " · ".join(termos[1:]))


def _formatar(valor, modelo: str, vazio: str = "—") -> str:
    """Formata no padrão brasileiro: 1.234,56."""
    if pd.isna(valor):
        return vazio
    texto = modelo.format(valor)
    return texto.replace(",", "_").replace(".", ",").replace("_", ".")


def cartao_produto(p: pd.Series) -> None:
    """Um produto em formato de cartão (funciona bem no celular)."""
    with st.container(border=True):
        foto, info = st.columns([1, 3])
        if isinstance(p["imagem"], str) and p["imagem"]:
            foto.image(p["imagem"], width="stretch")
        else:
            foto.markdown("### 📦")
        info.markdown(f"**{p['nome']}**")
        info.caption(f"{p['nicho']} · nota {p['nota']:.0f}/100" + (" · exemplo" if p["origem"] == "exemplo" else ""))
        info.markdown(
            f"💰 {_formatar(p['preco'], 'R$ {:.2f}')} · "
            f"comissão {_formatar(p['comissao_pct'], '{:.0%}')} "
            f"(**{_formatar(p['ganho_por_venda'], 'R$ {:.2f}')}**/venda)  \n"
            f"🛒 {_formatar(p['vendas'], '{:,.0f}')} vendas · "
            f"⭐ {_formatar(p['avaliacao'], '{:.1f}')} · "
            f"🎬 {_formatar(p['videos_concorrentes'], '{:.0f}', '?')} concorrentes"
        )
        botoes = st.columns(3)
        if isinstance(p["link_produto"], str):
            botoes[0].link_button("Abrir produto", p["link_produto"], width="stretch")
        if isinstance(p["painel_afiliado"], str):
            botoes[1].link_button("Ver afiliados", p["painel_afiliado"], width="stretch")
        if isinstance(p["link_afiliado"], str):
            botoes[2].link_button("Meu link", p["link_afiliado"], width="stretch")


# ---------- barra lateral: chaves e coleta ----------

with st.sidebar:
    st.header("⛏️ Garimpeiro")

    with st.expander("Chaves de API", expanded=not all(config.status_chaves().values())):
        for nome, ok in config.status_chaves().items():
            st.write(("✅ " if ok else "⬜ ") + nome)
        st.caption("Preencha no arquivo .env (modelo em .env.example) e recarregue a página.")

    st.subheader("Coletar")
    dias = st.slider("Vídeos dos últimos (dias)", 3, 90, 30)
    n_canais = db.consultar("SELECT COUNT(*) AS n FROM canais WHERE ativo = 1")[0]["n"]
    st.caption(f"{n_canais} canais de produtos acompanhados. Atualizar gasta ~{max(n_canais, 1) * 2} unidades de cota.")
    if st.button("Atualizar vídeos dos canais", disabled=not (config.youtube_api_key() and n_canais), width="stretch"):
        barra = st.progress(0.0, text="Buscando vídeos...")
        r = youtube.acompanhar_canais(dias=dias, ao_progredir=lambda f, t: barra.progress(f / t, text=f"{f} de {t} canais"))
        barra.empty()
        carregar_videos.clear()
        st.success(f"{r['videos_gravados']} vídeos atualizados.")
        for canal, erro in list(r["erros"].items())[:3]:
            st.error(f"{canal}: {erro}")

    with st.expander("Descobrir canais novos"):
        escolhidas = st.multiselect(
            "Palavras-chave", PALAVRAS_CHAVE_GRINGA, default=PALAVRAS_CHAVE_GRINGA, label_visibility="collapsed"
        )
        st.caption(f"Gasta ~{len(escolhidas) * 100} das 10.000 unidades diárias. Faça no máximo 1 vez por semana.")
        if st.button("Descobrir canais", disabled=not config.youtube_api_key(), width="stretch"):
            with st.spinner("Procurando canais de produtos..."):
                r = youtube.descobrir_canais(escolhidas, dias=dias)
            st.success(f"{r['canais_guardados']} canais com 50 mil+ inscritos guardados.")
            for palavra, erro in list(r["erros"].items())[:3]:
                st.error(f"{palavra}: {erro}")

    termo_shopee = st.text_input("Buscar na Shopee (vazio = mais vendidos em geral)")
    paginas = st.number_input("Páginas (50 produtos cada)", 1, 20, 2)
    pode_shopee = bool(config.shopee_app_id() and config.shopee_app_secret())
    if st.button("Buscar produtos na Shopee", disabled=not pode_shopee, width="stretch"):
        with st.spinner("Buscando na Shopee..."):
            r = shopee.coletar([termo_shopee] if termo_shopee.strip() else None, paginas=int(paginas))
        st.success(f"{r['gravados']} produtos gravados.")
        for palavra, erro in r["erros"].items():
            st.error(f"{palavra}: {erro}")

    st.divider()
    if st.button("Carregar exemplos", width="stretch"):
        st.toast(f"{exemplos.carregar()} produtos de exemplo carregados.")
    if st.button("Apagar exemplos", width="stretch"):
        st.toast(f"{db.apagar_exemplos()} exemplos apagados.")


# ---------- abas ----------

aba_produtos, aba_virais, aba_ajuda = st.tabs(["Produtos", "Virais da gringa", "Como usar"])

with aba_produtos:
    df = carregar_produtos()
    if df.empty:
        st.info("Nenhum produto ainda. Use **Buscar produtos na Shopee** ou **Carregar exemplos** na barra lateral.")
    else:
        if (df["origem"] == "exemplo").any():
            st.warning("Há produtos de **exemplo** (números inventados) na lista. Apague-os quando tiver dados reais.")

        with st.expander("Filtros e ordem", expanded=False):
            f1, f2, f3 = st.columns(3)
            busca = f1.text_input("Nome contém")
            nichos_escolhidos = f2.multiselect("Nicho", nichos.todos())
            origens = f3.multiselect("Origem", sorted(df["origem"].unique()))

            f4, f5, f6, f7 = st.columns(4)
            maior_preco = df["preco"].max()
            teto = float(maior_preco) if pd.notna(maior_preco) and maior_preco > 0 else 1000.0
            faixa_preco = f4.slider("Preço (R$)", 0.0, teto, (0.0, teto))
            comissao_min = f5.slider("Comissão mínima (%)", 0, 50, 0)
            vendas_min = f6.number_input("Vendas mínimas", 0, step=100)
            avaliacao_min = f7.slider("Avaliação mínima", 0.0, 5.0, 0.0, 0.1)

            f8, f9, f10 = st.columns(3)
            concorrencia_max = f8.number_input("Máx. vídeos concorrentes", 0, value=200, step=10)
            incluir_sem_concorrencia = f9.checkbox("Incluir sem dado de concorrência", value=True)
            ordenar = f10.selectbox("Ordenar por", ["nota", "vendas", "ganho_por_venda", "avaliacao", "preco"])

        filtro = pd.Series(True, index=df.index)
        if busca:
            filtro &= df["nome"].str.contains(busca, case=False, na=False)
        if nichos_escolhidos:
            filtro &= df["nicho"].isin(nichos_escolhidos)
        if origens:
            filtro &= df["origem"].isin(origens)
        filtro &= df["preco"].isna() | df["preco"].between(*faixa_preco)
        filtro &= df["comissao_pct"].isna() | (df["comissao_pct"] * 100 >= comissao_min)
        filtro &= df["vendas"].isna() | (df["vendas"] >= vendas_min)
        filtro &= df["avaliacao"].isna() | (df["avaliacao"] >= avaliacao_min)
        sem_dado = df["videos_concorrentes"].isna()
        filtro &= (sem_dado & incluir_sem_concorrencia) | (df["videos_concorrentes"] <= concorrencia_max)

        resultado = df[filtro].sort_values(ordenar, ascending=(ordenar == "preco"))
        st.caption(f"{len(resultado)} de {len(df)} produtos")

        visao = st.radio("Ver como", ["Cartões", "Tabela"], horizontal=True, label_visibility="collapsed")
        if visao == "Cartões":
            mostrar = st.session_state.get("mostrar", 20)
            for _, p in resultado.head(mostrar).iterrows():
                cartao_produto(p)
            if len(resultado) > mostrar:
                if st.button(f"Mostrar mais ({len(resultado) - mostrar} restantes)", width="stretch"):
                    st.session_state["mostrar"] = mostrar + 20
                    st.rerun()
        else:
            st.dataframe(
                resultado[[
                    "imagem", "nome", "nota", "nicho", "preco", "comissao_pct", "ganho_por_venda", "vendas",
                    "avaliacao", "videos_concorrentes", "link_produto", "painel_afiliado", "link_afiliado", "origem",
                ]],
                hide_index=True,
                width="stretch",
                column_config={
                    "imagem": st.column_config.ImageColumn("Foto", width="small"),
                    "nome": st.column_config.TextColumn("Produto", width="large"),
                    "nota": st.column_config.ProgressColumn("Nota", min_value=0, max_value=100, format="%.0f"),
                    "nicho": "Nicho",
                    "preco": st.column_config.NumberColumn("Preço", format="R$ %.2f"),
                    "comissao_pct": st.column_config.NumberColumn("Comissão", format="percent"),
                    "ganho_por_venda": st.column_config.NumberColumn("Ganho/venda", format="R$ %.2f"),
                    "vendas": st.column_config.NumberColumn("Vendas", format="%d"),
                    "avaliacao": st.column_config.NumberColumn("⭐", format="%.1f"),
                    "videos_concorrentes": st.column_config.NumberColumn("Concorrentes", format="%d"),
                    "link_produto": st.column_config.LinkColumn("Produto", display_text="abrir"),
                    "painel_afiliado": st.column_config.LinkColumn("Painel afiliada", display_text="ver afiliados"),
                    "link_afiliado": st.column_config.LinkColumn("Seu link", display_text="link"),
                    "origem": "Origem",
                },
            )
        st.caption(
            "**Ver afiliados** abre o produto no painel de afiliada da Shopee, onde ficam os números de afiliados. "
            "A Shopee não libera esse número pela API."
        )

with aba_virais:
    videos = carregar_videos()
    if videos.empty:
        st.info("Nenhum vídeo ainda. Use **Atualizar vídeos dos canais** na barra lateral (precisa da chave do YouTube).")
    else:
        visao = st.radio("Ver", ["Produtos virais", "Vídeos"], horizontal=True, label_visibility="collapsed")
        paises_disponiveis = sorted(videos["pais"].fillna("?").unique())
        with st.expander("Filtros", expanded=False):
            paises = st.multiselect(
                "País do canal", paises_disponiveis, placeholder="Todos",
                help="IN = Índia, US = Estados Unidos, BR = Brasil, ? = canal não informa",
            )
            min_views = st.select_slider(
                "Views mínimas por vídeo", [0, 10_000, 50_000, 100_000, 500_000, 1_000_000], value=100_000,
                format_func=lambda v: _formatar(v, "{:,.0f}"),
            )
        filtrados = videos[videos["visualizacoes"].fillna(0) >= min_views]
        if paises:
            filtrados = filtrados[filtrados["pais"].fillna("?").isin(paises)]

        if visao == "Produtos virais":
            ligados = filtrados[filtrados["produto_palpite"].notna() & (filtrados["produto_palpite"] != virais.SEM_PRODUTO)]
            ranking = carregar_ranking_virais()
            if ranking.empty or ligados.empty:
                pendentes = int(filtrados["produto_palpite"].isna().sum())
                st.info(
                    "Ainda não há produtos identificados com esses filtros. "
                    f"{pendentes} vídeo(s) esperando análise: peça **/garimpar** no Claude Code."
                )
            else:
                soma = (
                    ligados.groupby("produto_palpite")
                    .agg(views_total=("visualizacoes", "sum"), videos=("video_id", "count"), canais=("canal", "nunique"))
                    .reset_index()
                )
                topo = ligados.sort_values("visualizacoes", ascending=False).drop_duplicates("produto_palpite")
                topo = topo.set_index("produto_palpite")
                tabela = ranking.drop(columns=["views_total", "videos", "canais", "views_max", "ultimo_video"]).merge(
                    soma, left_on="slug", right_on="produto_palpite"
                )
                nichos_disp = sorted(tabela["nicho"].fillna("Outros").unique())
                nicho = st.selectbox("Nicho", ["(todos)", *nichos_disp])
                if nicho != "(todos)":
                    tabela = tabela[tabela["nicho"].fillna("Outros") == nicho]
                tabela = tabela.sort_values("views_total", ascending=False)
                st.caption(f"{len(tabela)} produtos · {int(tabela['videos'].sum())} vídeos")
                for _, p in tabela.iterrows():
                    t = topo.loc[p["slug"]] if p["slug"] in topo.index else None
                    cartao_viral(p, t["miniatura"] if t is not None else None, t["url"] if t is not None else None)
        else:
            st.caption(f"{len(filtrados)} vídeos (mostrando até 300)")
            st.dataframe(
                filtrados.head(300)[["miniatura", "titulo", "visualizacoes", "canal", "pais", "produto_palpite", "publicado_em", "url"]],
                hide_index=True,
                width="stretch",
                column_config={
                    "miniatura": st.column_config.ImageColumn("Capa", width="small"),
                    "titulo": st.column_config.TextColumn("Título", width="large"),
                    "visualizacoes": st.column_config.NumberColumn("Views", format="%d"),
                    "canal": "Canal",
                    "pais": "País",
                    "produto_palpite": "Produto",
                    "publicado_em": "Publicado",
                    "url": st.column_config.LinkColumn("Vídeo", display_text="assistir"),
                },
            )

with aba_ajuda:
    st.markdown(
        """
        ### Como usar
        1. Preencha as chaves no arquivo `.env` (passo a passo no `README.md`).
        2. **Atualizar vídeos dos canais**: traz os Shorts recentes dos canais de produtos da gringa.
           Depois, no Claude Code, rode **/garimpar** para identificar os produtos dos vídeos.
        3. **Buscar produtos na Shopee**: traz produtos com preço, comissão, vendas e avaliação.
        4. Use os **filtros** para nichar e ordene pela **nota de oportunidade**.
        5. Clique em **ver afiliados** para conferir a concorrência no painel de afiliada da Shopee.

        ### Nota de oportunidade (0 a 100)
        Junta vendas (40%), ganho por venda (25%), avaliação (15%) e pouca concorrência (20%).
        É relativa: compara os produtos que estão no banco entre si.

        ### Próximas etapas
        Ligar os virais da gringa aos produtos da Shopee, medir a concorrência, montar a ficha
        com avaliações e gerar os prompts.
        """
    )
