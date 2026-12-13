"""Ponte entre o banco e a skill /garimpar, que identifica os produtos dos vídeos virais.

    python -m garimpo.virais exportar [--min-views 100000] [--limite 60]
        Grava data/garimpar/pendentes.json com os vídeos ainda não analisados
        e baixa as capas para data/garimpar/capas/ (a IA olha as capas).

    python -m garimpo.virais importar data/garimpar/resultado.json
        Lê o resultado da análise e grava os produtos e a ligação vídeo → produto.

    python -m garimpo.virais desativar CANAL_ID [CANAL_ID ...]
        Para de acompanhar canais que não mostram produtos.

Formato de resultado.json:
{
  "produtos": [
    {"slug": "mini-seladora-portatil", "nome": "Mini seladora portátil",
     "nome_en": "Mini bag sealer", "nicho": "Cozinha",
     "termos_busca": ["mini seladora", "seladora de embalagem portátil"],
     "descricao": "Sela sacos plásticos com calor para conservar alimentos."}
  ],
  "videos": {"<video_id>": "mini-seladora-portatil", "<outro_id>": "-"}
}
"-" marca vídeos que não mostram um produto identificável (não voltam na próxima exportação).
"""

from __future__ import annotations

import argparse
import json
import re
import unicodedata
from pathlib import Path
from typing import Any

import requests

from . import config, db, nichos, nuvem

PASTA = config.PASTA_DADOS / "garimpar"
PASTA_CAPAS = PASTA / "capas"
SEM_PRODUTO = "-"


def slug(texto: str) -> str:
    base = unicodedata.normalize("NFKD", texto).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", base).strip("-")[:80]


def _baixar_capa(video_id: str, url: str | None) -> str | None:
    if not url:
        return None
    destino = PASTA_CAPAS / f"{video_id}.jpg"
    if destino.exists():
        return str(destino)
    try:
        resposta = requests.get(url, timeout=20)
        resposta.raise_for_status()
    except requests.RequestException:
        return None
    if not resposta.headers.get("content-type", "").startswith("image/"):
        return None
    destino.write_bytes(resposta.content)
    return str(destino)


def exportar(min_views: int = 100_000, limite: int = 60) -> Path:
    """Exporta os vídeos mais vistos ainda sem produto identificado (lê do Supabase)."""
    PASTA_CAPAS.mkdir(parents=True, exist_ok=True)
    inativos = {c["canal_id"] for c in nuvem.selecionar("canais", {"select": "canal_id", "ativo": "eq.0"})}
    candidatos = nuvem.selecionar(
        "videos",
        {
            "select": "video_id,url,titulo,descricao,canal,canal_id,visualizacoes,miniatura",
            "produto_palpite": "is.null",
            "visualizacoes": f"gte.{min_views}",
            "order": "visualizacoes.desc",
        },
        limite=limite + len(inativos) * 5,
    )
    videos = [v for v in candidatos if v["canal_id"] not in inativos][:limite]
    paises = {
        c["canal_id"]: c["pais"]
        for c in nuvem.selecionar("canais", {"select": "canal_id,pais"})
    }
    pendentes = []
    for v in videos:
        pendentes.append(
            {
                "video_id": v["video_id"],
                "url": v["url"],
                "titulo": v["titulo"],
                "descricao": (v["descricao"] or "")[:600],
                "canal": v["canal"],
                "pais": paises.get(v["canal_id"]),
                "visualizacoes": v["visualizacoes"],
                "capa": _baixar_capa(v["video_id"], v["miniatura"]),
            }
        )
    existentes = nuvem.selecionar("virais", {"select": "slug,nome,nome_en", "order": "slug"})
    saida = PASTA / "pendentes.json"
    saida.write_text(
        json.dumps({"produtos_ja_conhecidos": existentes, "videos": pendentes}, ensure_ascii=False, indent=2)
    )
    return saida


def importar(caminho: str | Path) -> dict[str, int]:
    """Grava os produtos identificados e liga cada vídeo ao seu produto (no Supabase)."""
    dados: dict[str, Any] = json.loads(Path(caminho).read_text())

    produtos = []
    for p in dados.get("produtos", []):
        nome = (p.get("nome") or "").strip()
        if not nome:
            continue
        produtos.append(
            {
                "slug": slug(p.get("slug") or nome),
                "nome": nome,
                "nome_en": p.get("nome_en"),
                "nicho": p.get("nicho") if p.get("nicho") in nichos.todos() else nichos.classificar(nome),
                "termos_busca": " | ".join(p.get("termos_busca") or []) or None,
                "descricao": p.get("descricao"),
            }
        )
    conhecidos = {r["slug"] for r in nuvem.selecionar("virais", {"select": "slug"})}
    for produto in produtos:
        # Só manda os campos preenchidos: assim um campo vazio não apaga o que já estava salvo.
        linha = {k: v for k, v in produto.items() if v is not None}
        if produto["slug"] not in conhecidos:
            linha["criado_em"] = db.agora()
        nuvem.inserir_ou_atualizar("virais", [linha], "slug")
        conhecidos.add(produto["slug"])

    por_alvo: dict[str, list[str]] = {}
    for video_id, valor in (dados.get("videos") or {}).items():
        alvo = SEM_PRODUTO if valor in (None, "", SEM_PRODUTO) else slug(valor)
        if alvo != SEM_PRODUTO and alvo not in conhecidos:
            continue  # produto não declarado em "produtos"; ignora para não criar ligação quebrada
        por_alvo.setdefault(alvo, []).append(video_id)
    for alvo, ids in por_alvo.items():
        for i in range(0, len(ids), 100):
            nuvem.atualizar("videos", {"video_id": nuvem.lista_in(ids[i : i + 100])}, {"produto_palpite": alvo})

    return {
        "produtos": len(produtos),
        "videos_ligados": sum(len(ids) for alvo, ids in por_alvo.items() if alvo != SEM_PRODUTO),
        "videos_sem_produto": len(por_alvo.get(SEM_PRODUTO, [])),
    }


def desativar_canais(canal_ids: list[str]) -> int:
    """Para de acompanhar canais que não mostram produtos (comida, games, propaganda...)."""
    total = 0
    for i in range(0, len(canal_ids), 100):
        total += nuvem.atualizar("canais", {"canal_id": nuvem.lista_in(canal_ids[i : i + 100])}, {"ativo": 0})
    return total


def ranking(min_views: int = 0, paises: list[str] | None = None) -> list[dict[str, Any]]:
    """Produtos virais somando os vídeos de cada um.

    Só o painel antigo (Streamlit, banco Neon) usa isto; o app novo lê a view virais_ranking do Supabase.
    """
    filtro_pais = ""
    parametros: dict[str, Any] = {"min_views": min_views}
    if paises:
        marcadores = ", ".join(f":p{i}" for i in range(len(paises)))
        filtro_pais = f"AND COALESCE(c.pais, '?') IN ({marcadores})"
        parametros.update({f"p{i}": p for i, p in enumerate(paises)})
    return db.consultar(
        f"""
        SELECT r.slug, r.nome, r.nome_en, r.nicho, r.termos_busca, r.descricao,
               COUNT(*) AS videos,
               COUNT(DISTINCT v.canal_id) AS canais,
               CAST(SUM(v.visualizacoes) AS BIGINT) AS views_total,
               MAX(v.visualizacoes) AS views_max,
               MAX(v.publicado_em) AS ultimo_video
        FROM virais r
        JOIN videos v ON v.produto_palpite = r.slug
        LEFT JOIN canais c ON c.canal_id = v.canal_id
        WHERE v.visualizacoes >= :min_views {filtro_pais}
        GROUP BY r.slug, r.nome, r.nome_en, r.nicho, r.termos_busca, r.descricao
        ORDER BY views_total DESC
        """,
        parametros,
    )


if __name__ == "__main__":
    analisador = argparse.ArgumentParser(description="Ponte da skill /garimpar")
    sub = analisador.add_subparsers(dest="comando", required=True)
    exp = sub.add_parser("exportar")
    exp.add_argument("--min-views", type=int, default=100_000)
    exp.add_argument("--limite", type=int, default=60)
    imp = sub.add_parser("importar")
    imp.add_argument("arquivo")
    des = sub.add_parser("desativar", help="para de acompanhar canais (ids separados por espaço)")
    des.add_argument("canais", nargs="+")
    args = analisador.parse_args()

    if args.comando == "exportar":
        print(exportar(args.min_views, args.limite))
    elif args.comando == "importar":
        print(json.dumps(importar(args.arquivo), ensure_ascii=False))
    else:
        print(f"{desativar_canais(args.canais)} canal(is) desativado(s)")
