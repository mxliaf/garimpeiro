"""Configuração: lê as chaves do arquivo .env na raiz do projeto."""

from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv

RAIZ = Path(__file__).resolve().parent.parent
PASTA_DADOS = RAIZ / "data"
CAMINHO_BANCO = PASTA_DADOS / "garimpo.db"

load_dotenv(RAIZ / ".env")
# As chaves do Supabase ficam no arquivo do app web; os coletores leem de lá (sem copiar segredos).
load_dotenv(RAIZ / "web" / ".env.local")


def _segredo_streamlit(nome: str) -> str | None:
    """Lê dos "Secrets" do Streamlit Cloud, quando o painel roda online."""
    try:
        import streamlit as st

        valor = st.secrets.get(nome)
    except Exception:  # sem arquivo de segredos (rodando no computador) ou fora do Streamlit
        return None
    return str(valor).strip() if valor else None


def chave(nome: str) -> str | None:
    """Valor de uma configuração: primeiro o .env / ambiente, depois os Secrets do Streamlit."""
    valor = os.getenv(nome, "").strip()
    return valor or _segredo_streamlit(nome)


def database_url() -> str | None:
    """Endereço do banco Postgres (Neon). Vazio = usa SQLite local."""
    return chave("DATABASE_URL")


def supabase_url() -> str | None:
    return chave("SUPABASE_URL") or chave("NEXT_PUBLIC_SUPABASE_URL")


def supabase_chave_secreta() -> str | None:
    return chave("SUPABASE_SECRET_KEY")


def youtube_api_key() -> str | None:
    return chave("YOUTUBE_API_KEY")


def shopee_app_id() -> str | None:
    return chave("SHOPEE_APP_ID")


def shopee_app_secret() -> str | None:
    return chave("SHOPEE_APP_SECRET")


# Página do produto no painel de afiliada, onde aparecem os números de afiliados.
# O formato ainda precisa ser conferido com a conta logada; dá para trocar no .env.
MODELO_LINK_PAINEL_AFILIADO = (
    chave("SHOPEE_LINK_PAINEL") or "https://affiliate.shopee.com.br/offer/product_offer/{item_id}"
)


def link_painel_afiliado(item_id: str | None) -> str | None:
    if not item_id:
        return None
    return MODELO_LINK_PAINEL_AFILIADO.format(item_id=item_id)


def link_pagina_produto(shop_id: str | None, item_id: str | None) -> str | None:
    if not shop_id or not item_id:
        return None
    return f"https://shopee.com.br/product/{shop_id}/{item_id}"


def status_chaves() -> dict[str, bool]:
    """Quais chaves já foram preenchidas (sem revelar os valores)."""
    return {
        "YouTube Data API": youtube_api_key() is not None,
        "Shopee Afiliados (App ID)": shopee_app_id() is not None,
        "Shopee Afiliados (App Secret)": shopee_app_secret() is not None,
        "Banco online (Neon)": database_url() is not None,
    }
