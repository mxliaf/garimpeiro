"""Cliente da API oficial de Afiliados da Shopee (Brasil).

A API é GraphQL. Cada pedido é assinado com:
    Authorization: SHA256 Credential=<AppId>, Timestamp=<unix>, Signature=<sha256(AppId+Timestamp+corpo+Secret)>

Os nomes dos campos abaixo seguem a documentação pública de productOfferV2.
Quando as chaves chegarem, `testar_conexao()` confirma quais campos existem
(principalmente `sales`, o número de vendas).
"""

from __future__ import annotations

import hashlib
import json
import time
from typing import Any

import requests

from .. import config, db, nichos

ENDPOINT = "https://open-api.affiliate.shopee.com.br/graphql"
TEMPO_LIMITE = 30

# sortType da API: 1 relevância, 2 mais vendidos, 3 maior preço, 4 menor preço, 5 maior comissão
ORDEM = {"relevancia": 1, "mais_vendidos": 2, "maior_preco": 3, "menor_preco": 4, "maior_comissao": 5}

CAMPOS_PRODUTO = """
    itemId
    productName
    shopId
    shopName
    priceMin
    priceMax
    commissionRate
    commission
    sales
    ratingStar
    imageUrl
    productLink
    offerLink
    productCatIds
"""


class ErroShopee(RuntimeError):
    pass


def _assinatura(app_id: str, segredo: str, corpo: str, timestamp: int) -> str:
    return hashlib.sha256(f"{app_id}{timestamp}{corpo}{segredo}".encode()).hexdigest()


def _graphql(consulta: str, variaveis: dict[str, Any] | None = None) -> dict[str, Any]:
    app_id, segredo = config.shopee_app_id(), config.shopee_app_secret()
    if not app_id or not segredo:
        raise ErroShopee("Faltam SHOPEE_APP_ID e/ou SHOPEE_APP_SECRET no arquivo .env.")

    corpo = json.dumps({"query": consulta, "variables": variaveis or {}}, separators=(",", ":"))
    timestamp = int(time.time())
    cabecalhos = {
        "Content-Type": "application/json",
        "Authorization": (
            f"SHA256 Credential={app_id}, Timestamp={timestamp}, "
            f"Signature={_assinatura(app_id, segredo, corpo, timestamp)}"
        ),
    }
    resposta = requests.post(ENDPOINT, data=corpo, headers=cabecalhos, timeout=TEMPO_LIMITE)
    if resposta.status_code != 200:
        raise ErroShopee(f"Shopee respondeu {resposta.status_code}: {resposta.text[:300]}")
    dados = resposta.json()
    if dados.get("errors"):
        raise ErroShopee("Erro da API: " + "; ".join(e.get("message", str(e)) for e in dados["errors"]))
    return dados["data"]


def _num(valor: Any) -> float | None:
    """A API devolve números como texto; converte com segurança."""
    try:
        return float(valor) if valor not in (None, "") else None
    except (TypeError, ValueError):
        return None


def _para_produto(no: dict[str, Any]) -> dict[str, Any]:
    preco_min, preco_max = _num(no.get("priceMin")), _num(no.get("priceMax"))
    vendas = _num(no.get("sales"))
    return {
        "origem": "shopee",
        "item_id": str(no.get("itemId")),
        "shop_id": str(no.get("shopId")) if no.get("shopId") else None,
        "nome": no.get("productName") or "(sem nome)",
        "nicho": nichos.classificar(no.get("productName")),
        "categoria": ",".join(str(c) for c in no.get("productCatIds") or []) or None,
        "preco": preco_min if preco_min is not None else preco_max,
        "comissao_pct": _num(no.get("commissionRate")),
        "comissao_valor": _num(no.get("commission")),
        "vendas": int(vendas) if vendas is not None else None,
        "avaliacao": _num(no.get("ratingStar")),
        "loja": no.get("shopName"),
        "imagem": no.get("imageUrl"),
        "link_produto": no.get("productLink"),
        "link_afiliado": no.get("offerLink"),
    }


def buscar_produtos(
    palavra_chave: str | None = None,
    ordem: str = "mais_vendidos",
    pagina: int = 1,
    limite: int = 50,
    categoria_id: int | None = None,
) -> tuple[list[dict[str, Any]], bool]:
    """Busca ofertas de produtos. Devolve (produtos, tem_proxima_pagina)."""
    argumentos = [f"sortType: {ORDEM[ordem]}", f"page: {int(pagina)}", f"limit: {int(limite)}"]
    variaveis: dict[str, Any] = {}
    declaracoes = []
    if palavra_chave:
        argumentos.append("keyword: $palavra")
        declaracoes.append("$palavra: String")
        variaveis["palavra"] = palavra_chave
    if categoria_id:
        argumentos.append(f"productCatId: {int(categoria_id)}")

    cabecalho = f"query Ofertas({', '.join(declaracoes)})" if declaracoes else "query Ofertas"
    consulta = f"""
    {cabecalho} {{
      productOfferV2({', '.join(argumentos)}) {{
        nodes {{ {CAMPOS_PRODUTO} }}
        pageInfo {{ page limit hasNextPage }}
      }}
    }}
    """
    dados = _graphql(consulta, variaveis)["productOfferV2"]
    return [_para_produto(n) for n in dados.get("nodes", [])], bool(dados.get("pageInfo", {}).get("hasNextPage"))


def coletar(palavras: list[str] | None = None, paginas: int = 1, ordem: str = "mais_vendidos") -> dict[str, Any]:
    """Busca produtos (por palavra-chave ou em geral) e grava no banco."""
    db.criar_tabelas()
    resultado: dict[str, Any] = {"gravados": 0, "erros": {}}
    for palavra in palavras or [None]:
        for pagina in range(1, paginas + 1):
            try:
                produtos, tem_mais = buscar_produtos(palavra, ordem=ordem, pagina=pagina)
            except ErroShopee as erro:
                resultado["erros"][palavra or "(geral)"] = str(erro)
                break
            resultado["gravados"] += db.salvar_produtos(produtos)
            if not tem_mais:
                break
    return resultado


def testar_conexao() -> str:
    """Faz uma busca pequena para conferir as chaves e os campos disponíveis."""
    produtos, _ = buscar_produtos(limite=3)
    if not produtos:
        return "Conectou, mas a busca não trouxe produtos."
    p = produtos[0]
    return f"Conexão OK. Exemplo: {p['nome']} | vendas={p['vendas']} | comissão={p['comissao_pct']}"


if __name__ == "__main__":
    print(testar_conexao())
