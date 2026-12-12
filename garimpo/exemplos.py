"""Produtos de EXEMPLO, só para ver o painel funcionando antes das chaves.

Os números são inventados. Eles aparecem marcados como "exemplo" no painel e
podem ser apagados com um clique.
"""

from __future__ import annotations

from urllib.parse import quote_plus

from . import db, nichos

_EXEMPLOS = [
    ("Mini seladora portátil de embalagens", 19.9, 0.12, 8400, 4.7, 12),
    ("Escova removedora de pelos de pet", 24.9, 0.10, 15200, 4.8, 85),
    ("Organizador de geladeira acrílico kit 6", 49.9, 0.08, 3100, 4.6, 7),
    ("Luminária LED com sensor de presença", 29.9, 0.14, 22000, 4.5, 240),
    ("Fatiador de legumes 10 em 1", 39.9, 0.09, 9800, 4.4, 160),
    ("Massageador elétrico de pescoço", 59.9, 0.11, 4300, 4.6, 33),
    ("Garrafa térmica com display de temperatura", 34.9, 0.13, 6700, 4.7, 54),
    ("Conjunto fitness legging e top", 79.9, 0.14, 12500, 4.5, 310),
]


def carregar() -> int:
    db.criar_tabelas()
    produtos = []
    for i, (nome, preco, comissao, vendas, avaliacao, concorrentes) in enumerate(_EXEMPLOS, start=1):
        produtos.append(
            {
                "origem": "exemplo",
                "item_id": f"exemplo-{i}",
                "nome": nome,
                "nicho": nichos.classificar(nome),
                "preco": preco,
                "comissao_pct": comissao,
                "comissao_valor": round(preco * comissao, 2),
                "vendas": vendas,
                "avaliacao": avaliacao,
                "videos_concorrentes": concorrentes,
                "link_produto": f"https://shopee.com.br/search?keyword={quote_plus(nome)}",
                "observacoes": "Dado de exemplo, inventado.",
            }
        )
    return db.salvar_produtos(produtos)
