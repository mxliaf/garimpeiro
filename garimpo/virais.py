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

from . import config, db, nichos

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
    """Exporta os vídeos mais vistos ainda sem produto identificado."""
    db.criar_tabelas()
    PASTA_CAPAS.mkdir(parents=True, exist_ok=True)
    videos = db.consultar(
        """
        SELECT v.video_id, v.url, v.titulo, v.descricao, v.canal, c.pais, v.visualizacoes, v.miniatura
        FROM videos v LEFT JOIN canais c ON c.canal_id = v.canal_id
        WHERE v.produto_palpite IS NULL AND v.visualizacoes >= :min_views
          AND COALESCE(c.ativo, 1) = 1
        ORDER BY v.visualizacoes DESC
        LIMIT :limite
        """,
        {"min_views": min_views, "limite": limite},
    )
    pendentes = []
    for v in videos:
        pendentes.append(
            {
                "video_id": v["video_id"],
                "url": v["url"],
                "titulo": v["titulo"],
                "descricao": (v["descricao"] or "")[:600],
                "canal": v["canal"],
                "pais": v["pais"],
                "visualizacoes": v["visualizacoes"],
                "capa": _baixar_capa(v["video_id"], v["miniatura"]),
            }
        )
    existentes = db.consultar("SELECT slug, nome, nome_en FROM virais ORDER BY slug")
    saida = PASTA / "pendentes.json"
    saida.write_text(
        json.dumps({"produtos_ja_conhecidos": existentes, "videos": pendentes}, ensure_ascii=False, indent=2)
    )
    return saida


def importar(caminho: str | Path) -> dict[str, int]:
    """Grava os produtos identificados e liga cada vídeo ao seu produto."""
    db.criar_tabelas()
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
                "agora": db.agora(),
            }
        )
    if produtos:
        db.executar(
            """
            INSERT INTO virais (slug, nome, nome_en, nicho, termos_busca, descricao, criado_em)
            VALUES (:slug, :nome, :nome_en, :nicho, :termos_busca, :descricao, :agora)
            ON CONFLICT (slug) DO UPDATE SET
                nome = excluded.nome,
                nome_en = COALESCE(excluded.nome_en, virais.nome_en),
                nicho = COALESCE(excluded.nicho, virais.nicho),
                termos_busca = COALESCE(excluded.termos_busca, virais.termos_busca),
                descricao = COALESCE(excluded.descricao, virais.descricao)
            """,
            produtos,
        )

    conhecidos = {r["slug"] for r in db.consultar("SELECT slug FROM virais")}
    ligacoes = []
    for video_id, valor in (dados.get("videos") or {}).items():
        alvo = SEM_PRODUTO if valor in (None, "", SEM_PRODUTO) else slug(valor)
        if alvo != SEM_PRODUTO and alvo not in conhecidos:
            continue  # produto não declarado em "produtos"; ignora para não criar ligação quebrada
        ligacoes.append({"video_id": video_id, "alvo": alvo})
    if ligacoes:
        db.executar("UPDATE videos SET produto_palpite = :alvo WHERE video_id = :video_id", ligacoes)

    return {
        "produtos": len(produtos),
        "videos_ligados": sum(1 for l in ligacoes if l["alvo"] != SEM_PRODUTO),
        "videos_sem_produto": sum(1 for l in ligacoes if l["alvo"] == SEM_PRODUTO),
    }


def desativar_canais(canal_ids: list[str]) -> int:
    """Para de acompanhar canais que não mostram produtos (comida, games, propaganda...)."""
    if not canal_ids:
        return 0
    return db.executar(
        "UPDATE canais SET ativo = 0 WHERE canal_id = :id", [{"id": c} for c in canal_ids]
    )


def ranking(min_views: int = 0, paises: list[str] | None = None) -> list[dict[str, Any]]:
    """Produtos virais somando os vídeos de cada um."""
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
