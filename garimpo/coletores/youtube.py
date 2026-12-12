"""Coletor de vídeos virais no YouTube Shorts (YouTube Data API v3, oficial).

Custo de cota: cada busca (search.list) gasta 100 unidades; a consulta de
estatísticas (videos.list) gasta 1 unidade a cada 50 vídeos. A cota grátis é
de 10.000 unidades por dia, ou seja, cerca de 100 buscas.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

import requests

from .. import config, db
from ..palavras_chave import PALAVRAS_CHAVE_GRINGA

API = "https://www.googleapis.com/youtube/v3"
TEMPO_LIMITE = 30


class ErroYouTube(RuntimeError):
    pass


def _get(caminho: str, parametros: dict[str, Any]) -> dict[str, Any]:
    chave = config.youtube_api_key()
    if not chave:
        raise ErroYouTube("Falta a YOUTUBE_API_KEY no arquivo .env.")
    resposta = requests.get(f"{API}/{caminho}", params={**parametros, "key": chave}, timeout=TEMPO_LIMITE)
    if resposta.status_code != 200:
        try:
            motivo = resposta.json()["error"]["message"]
        except (ValueError, KeyError):
            motivo = resposta.text[:300]
        raise ErroYouTube(f"YouTube respondeu {resposta.status_code}: {motivo}")
    return resposta.json()


def buscar_shorts(palavra_chave: str, dias: int = 30, maximo: int = 50) -> list[dict[str, Any]]:
    """Busca os Shorts mais vistos dos últimos `dias` para uma palavra-chave."""
    desde = (datetime.now(timezone.utc) - timedelta(days=dias)).strftime("%Y-%m-%dT%H:%M:%SZ")
    busca = _get(
        "search",
        {
            "part": "snippet",
            "q": palavra_chave,
            "type": "video",
            "videoDuration": "short",
            "order": "viewCount",
            "publishedAfter": desde,
            "maxResults": min(maximo, 50),
            "relevanceLanguage": "en",
        },
    )
    ids = [item["id"]["videoId"] for item in busca.get("items", []) if item.get("id", {}).get("videoId")]
    if not ids:
        return []

    detalhes = _get("videos", {"part": "snippet,statistics", "id": ",".join(ids), "maxResults": 50})
    videos = []
    for item in detalhes.get("items", []):
        s = item.get("snippet", {})
        e = item.get("statistics", {})
        miniaturas = s.get("thumbnails", {})
        miniatura = (miniaturas.get("high") or miniaturas.get("medium") or miniaturas.get("default") or {}).get("url")
        videos.append(
            {
                "plataforma": "youtube",
                "video_id": item["id"],
                "url": f"https://www.youtube.com/shorts/{item['id']}",
                "titulo": s.get("title"),
                "descricao": s.get("description"),
                "canal": s.get("channelTitle"),
                "canal_id": s.get("channelId"),
                "publicado_em": s.get("publishedAt"),
                "visualizacoes": int(e["viewCount"]) if "viewCount" in e else None,
                "curtidas": int(e["likeCount"]) if "likeCount" in e else None,
                "comentarios": int(e["commentCount"]) if "commentCount" in e else None,
                "miniatura": miniatura,
                "palavra_chave": palavra_chave,
            }
        )
    return videos


def coletar(palavras: list[str] | None = None, dias: int = 30) -> dict[str, Any]:
    """Roda a busca para todas as palavras-chave e grava no banco."""
    db.criar_tabelas()
    palavras = palavras or PALAVRAS_CHAVE_GRINGA
    resultado: dict[str, Any] = {"gravados": 0, "erros": {}}
    for palavra in palavras:
        try:
            resultado["gravados"] += db.salvar_videos(buscar_shorts(palavra, dias=dias))
        except ErroYouTube as erro:
            resultado["erros"][palavra] = str(erro)
            if "quota" in str(erro).lower():
                break  # cota do dia acabou; não adianta continuar
    return resultado


if __name__ == "__main__":
    import json

    print(json.dumps(coletar(), ensure_ascii=False, indent=2))
