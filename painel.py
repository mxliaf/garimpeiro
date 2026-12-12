"""Painel do garimpeiro. Para abrir:  .venv/bin/streamlit run painel.py"""

from __future__ import annotations

import hmac
import time

import pandas as pd
import streamlit as st

from garimpo import config, db, exemplos, nichos, nota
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
        entrou = st.form_submit_button("Entrar", use_container_width=True)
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


def carregar_videos() -> pd.DataFrame:
    linhas = db.consultar("SELECT * FROM videos ORDER BY visualizacoes DESC")
    return pd.DataFrame(linhas)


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
            foto.image(p["imagem"], use_container_width=True)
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
            botoes[0].link_button("Abrir produto", p["link_produto"], use_container_width=True)
        if isinstance(p["painel_afiliado"], str):
            botoes[1].link_button("Ver afiliados", p["painel_afiliado"], use_container_width=True)
        if isinstance(p["link_afiliado"], str):
            botoes[2].link_button("Meu link", p["link_afiliado"], use_container_width=True)


# ---------- barra lateral: chaves e coleta ----------

with st.sidebar:
    st.header("⛏️ Garimpeiro")

    with st.expander("Chaves de API", expanded=not all(config.status_chaves().values())):
        for nome, ok in config.status_chaves().items():
            st.write(("✅ " if ok else "⬜ ") + nome)
        st.caption("Preencha no arquivo .env (modelo em .env.example) e recarregue a página.")

    st.subheader("Coletar")
    dias = st.slider("Vídeos dos últimos (dias)", 3, 90, 30)
    with st.expander(f"Palavras-chave da gringa"):
        escolhidas = st.multiselect(
            "Palavras-chave", PALAVRAS_CHAVE_GRINGA, default=PALAVRAS_CHAVE_GRINGA, label_visibility="collapsed"
        )
    st.caption(f"Gasta cerca de {len(escolhidas) * 100} das 10.000 unidades diárias grátis do YouTube.")
    if st.button("Buscar virais no YouTube", disabled=not config.youtube_api_key(), use_container_width=True):
        with st.spinner("Buscando no YouTube..."):
            r = youtube.coletar(escolhidas, dias=dias)
        st.success(f"{r['gravados']} vídeos gravados.")
        for palavra, erro in r["erros"].items():
            st.error(f"{palavra}: {erro}")

    termo_shopee = st.text_input("Buscar na Shopee (vazio = mais vendidos em geral)")
    paginas = st.number_input("Páginas (50 produtos cada)", 1, 20, 2)
    pode_shopee = bool(config.shopee_app_id() and config.shopee_app_secret())
    if st.button("Buscar produtos na Shopee", disabled=not pode_shopee, use_container_width=True):
        with st.spinner("Buscando na Shopee..."):
            r = shopee.coletar([termo_shopee] if termo_shopee.strip() else None, paginas=int(paginas))
        st.success(f"{r['gravados']} produtos gravados.")
        for palavra, erro in r["erros"].items():
            st.error(f"{palavra}: {erro}")

    st.divider()
    if st.button("Carregar exemplos", use_container_width=True):
        st.toast(f"{exemplos.carregar()} produtos de exemplo carregados.")
    if st.button("Apagar exemplos", use_container_width=True):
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
                if st.button(f"Mostrar mais ({len(resultado) - mostrar} restantes)", use_container_width=True):
                    st.session_state["mostrar"] = mostrar + 20
                    st.rerun()
        else:
            st.dataframe(
                resultado[[
                    "imagem", "nome", "nota", "nicho", "preco", "comissao_pct", "ganho_por_venda", "vendas",
                    "avaliacao", "videos_concorrentes", "link_produto", "painel_afiliado", "link_afiliado", "origem",
                ]],
                hide_index=True,
                use_container_width=True,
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
        st.info("Nenhum vídeo ainda. Use **Buscar virais no YouTube** na barra lateral (precisa da chave do YouTube).")
    else:
        palavra = st.selectbox("Palavra-chave", ["(todas)", *sorted(videos["palavra_chave"].dropna().unique())])
        if palavra != "(todas)":
            videos = videos[videos["palavra_chave"] == palavra]
        st.caption(f"{len(videos)} vídeos")
        st.dataframe(
            videos[["miniatura", "titulo", "visualizacoes", "curtidas", "canal", "publicado_em", "palavra_chave", "url"]],
            hide_index=True,
            use_container_width=True,
            column_config={
                "miniatura": st.column_config.ImageColumn("Capa", width="small"),
                "titulo": st.column_config.TextColumn("Título", width="large"),
                "visualizacoes": st.column_config.NumberColumn("Views", format="%d"),
                "curtidas": st.column_config.NumberColumn("Curtidas", format="%d"),
                "canal": "Canal",
                "publicado_em": "Publicado",
                "palavra_chave": "Palavra-chave",
                "url": st.column_config.LinkColumn("Vídeo", display_text="assistir"),
            },
        )

with aba_ajuda:
    st.markdown(
        """
        ### Como usar
        1. Preencha as chaves no arquivo `.env` (passo a passo no `README.md`).
        2. **Buscar virais no YouTube**: traz os Shorts mais vistos das palavras-chave da gringa.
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
