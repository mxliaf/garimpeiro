"""Coletor de vídeos virais no YouTube Shorts (YouTube Data API v3, oficial).

Funciona em duas etapas:

1. **Descobrir canais** (de vez em quando, ex.: 1 vez por semana): busca as
   palavras-chave da gringa e guarda os canais de produtos com bastante inscrito.
   Custa ~100 unidades de cota por busca.
2. **Acompanhar canais** (todo dia): pega os vídeos recentes de cada canal
   guardado. Custa ~2 unidades por canal, então dá para acompanhar centenas.

A busca direta por "mais vistos" do YouTube não traz os virais de verdade
(testado em 12/12/2026: mediana de ~1 mil views). Os canais especializados
trazem vídeos com centenas de milhares e milhões de views.

Cota grátis: 10.000 unidades por dia.
Grava no Supabase pela API (garimpo/nuvem.py).
"""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timedelta, timezone
from typing import Any, Callable, Iterable

import requests

from .. import config, nuvem
from ..db import agora
from ..palavras_chave import PALAVRAS_CHAVE_GRINGA

API = "https://www.googleapis.com/youtube/v3"
TEMPO_LIMITE = 30
INSCRITOS_MINIMOS = 50_000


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


def _data_limite(dias: int) -> str:
    return (datetime.now(timezone.utc) - timedelta(days=dias)).strftime("%Y-%m-%dT%H:%M:%SZ")


def _em_lotes(itens: list[str], tamanho: int = 50) -> Iterable[list[str]]:
    for i in range(0, len(itens), tamanho):
        yield itens[i : i + tamanho]


def _detalhes_videos(ids: list[str], palavra_chave: str | None) -> list[dict[str, Any]]:
    """Busca título, estatísticas e capa de até N vídeos (1 unidade a cada 50)."""
    videos = []
    for lote in _em_lotes(ids):
        for item in _get("videos", {"part": "snippet,statistics", "id": ",".join(lote), "maxResults": 50}).get("items", []):
            s, e = item.get("snippet", {}), item.get("statistics", {})
            capas = s.get("thumbnails", {})
            capa = (capas.get("high") or capas.get("medium") or capas.get("default") or {}).get("url")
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
                    "miniatura": capa,
                    "palavra_chave": palavra_chave,
                }
            )
    return videos


# ---------- etapa 1: descobrir canais ----------

def descobrir_canais(
    palavras: list[str] | None = None,
    dias: int = 30,
    inscritos_minimos: int = INSCRITOS_MINIMOS,
) -> dict[str, Any]:
    """Busca as palavras-chave e guarda os canais de produtos com bastante inscrito."""
    palavras = palavras or PALAVRAS_CHAVE_GRINGA
    candidatos: dict[str, str] = {}  # canal_id -> palavra-chave que o revelou
    erros: dict[str, str] = {}
    for palavra in palavras:
        try:
            busca = _get(
                "search",
                {
                    "part": "snippet",
                    "q": palavra,
                    "type": "video",
                    "videoDuration": "short",
                    "order": "relevance",
                    "publishedAfter": _data_limite(dias),
                    "maxResults": 50,
                },
            )
        except ErroYouTube as erro:
            erros[palavra] = str(erro)
            if "quota" in str(erro).lower():
                break
            continue
        for item in busca.get("items", []):
            candidatos.setdefault(item["snippet"]["channelId"], palavra)

    canais = []
    for lote in _em_lotes(list(candidatos)):
        for c in _get("channels", {"part": "snippet,statistics,contentDetails", "id": ",".join(lote)}).get("items", []):
            inscritos = int(c.get("statistics", {}).get("subscriberCount") or 0)
            if inscritos < inscritos_minimos:
                continue
            canais.append(
                {
                    "canal_id": c["id"],
                    "titulo": c["snippet"].get("title"),
                    "pais": c["snippet"].get("country"),
                    "inscritos": inscritos,
                    "palavra_chave": candidatos[c["id"]],
                    "playlist_envios": c.get("contentDetails", {}).get("relatedPlaylists", {}).get("uploads"),
                }
            )
    _salvar_canais(canais)
    return {"candidatos": len(candidatos), "canais_guardados": len(canais), "erros": erros}


def _salvar_canais(canais: list[dict[str, Any]]) -> None:
    """Grava canais novos e atualiza os números dos antigos, sem mexer em 'ativo' nem em 'descoberto_em'."""
    if not canais:
        return
    existentes = {c["canal_id"] for c in nuvem.selecionar("canais", {"select": "canal_id"})}
    novos = [{**c, "plataforma": "youtube", "descoberto_em": agora()} for c in canais if c["canal_id"] not in existentes]
    antigos = [c for c in canais if c["canal_id"] in existentes]
    if novos:
        nuvem.inserir_ou_atualizar("canais", novos, "canal_id")
    if antigos:
        nuvem.inserir_ou_atualizar("canais", antigos, "canal_id")


# ---------- etapa 2: acompanhar canais ----------

def _videos_recentes_do_canal(canal: dict[str, Any], desde: str) -> list[dict[str, Any]]:
    itens = _get(
        "playlistItems",
        {"part": "contentDetails", "playlistId": canal["playlist_envios"], "maxResults": 50},
    ).get("items", [])
    ids = [
        i["contentDetails"]["videoId"]
        for i in itens
        if i.get("contentDetails", {}).get("videoPublishedAt", "") >= desde
    ]
    return _detalhes_videos(ids, canal["palavra_chave"]) if ids else []


def acompanhar_canais(
    dias: int = 30,
    limite_canais: int | None = None,
    ao_progredir: Callable[[int, int], None] | None = None,
) -> dict[str, Any]:
    """Pega os vídeos recentes de cada canal ativo e grava no banco.

    Busca 8 canais ao mesmo tempo; a gravação no banco fica na linha principal.
    `ao_progredir(feitos, total)` serve para mostrar uma barra de progresso.
    """
    canais = nuvem.selecionar(
        "canais",
        {
            "select": "canal_id,titulo,palavra_chave,playlist_envios",
            "ativo": "eq.1",
            "playlist_envios": "not.is.null",
            "order": "inscritos.desc.nullslast",
        },
    )
    if limite_canais:
        canais = canais[:limite_canais]

    desde = _data_limite(dias)
    gravados, erros, verificados = 0, {}, []
    with ThreadPoolExecutor(max_workers=8) as grupo:
        tarefas = {grupo.submit(_videos_recentes_do_canal, c, desde): c for c in canais}
        for feitos, tarefa in enumerate(as_completed(tarefas), start=1):
            canal = tarefas[tarefa]
            try:
                videos = tarefa.result()
            except ErroYouTube as erro:
                erros[canal["titulo"] or canal["canal_id"]] = str(erro)
                if "quota" in str(erro).lower():
                    for t in tarefas:
                        t.cancel()
                    break
            else:
                if videos:
                    momento = agora()
                    gravados += nuvem.inserir_ou_atualizar(
                        "videos", [{**v, "coletado_em": momento} for v in videos], "plataforma,video_id"
                    )
                verificados.append(canal["canal_id"])
            if ao_progredir:
                ao_progredir(feitos, len(canais))
    for i in range(0, len(verificados), 100):
        nuvem.atualizar("canais", {"canal_id": nuvem.lista_in(verificados[i : i + 100])}, {"verificado_em": agora()})
    return {"canais": len(canais), "videos_gravados": gravados, "erros": erros}


def coletar(palavras: list[str] | None = None, dias: int = 30) -> dict[str, Any]:
    """Atalho: descobre canais (se ainda não houver nenhum) e acompanha todos."""
    resultado: dict[str, Any] = {}
    if not nuvem.selecionar("canais", {"select": "canal_id"}, limite=1):
        resultado["descoberta"] = descobrir_canais(palavras, dias=dias)
    resultado["acompanhamento"] = acompanhar_canais(dias=dias)
    return resultado


if __name__ == "__main__":
    import argparse
    import json

    analisador = argparse.ArgumentParser(description="Coletor de virais do YouTube")
    analisador.add_argument("etapa", choices=["descobrir", "acompanhar", "tudo"])
    analisador.add_argument("--dias", type=int, default=30)
    args = analisador.parse_args()

    if args.etapa == "descobrir":
        saida = descobrir_canais(dias=args.dias)
    elif args.etapa == "acompanhar":
        saida = acompanhar_canais(dias=args.dias)
    else:
        saida = coletar(dias=args.dias)
    print(json.dumps(saida, ensure_ascii=False, indent=2))
