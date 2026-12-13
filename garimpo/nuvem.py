"""Acesso ao Supabase pela API REST (PostgREST), com a chave secreta.

Usado pelos coletores e pela skill /garimpar. Não precisa da senha do banco
e funciona em qualquer rede (inclusive no robô do GitHub, que não tem IPv6).
"""

from __future__ import annotations

from typing import Any, Iterable

import requests

from . import config

TEMPO_LIMITE = 60
PAGINA = 1000  # o Supabase devolve no máximo 1000 linhas por pedido


class ErroNuvem(RuntimeError):
    pass


def _base() -> tuple[str, dict[str, str]]:
    url, chave = config.supabase_url(), config.supabase_chave_secreta()
    if not url or not chave:
        raise ErroNuvem("Faltam NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SECRET_KEY (web/.env.local).")
    cabecalhos = {"apikey": chave, "Content-Type": "application/json"}
    if chave.startswith("eyJ"):  # chave antiga em formato JWT
        cabecalhos["Authorization"] = f"Bearer {chave}"
    return url.rstrip("/") + "/rest/v1", cabecalhos


def _checar(resposta: requests.Response) -> requests.Response:
    if not resposta.ok:
        try:
            motivo = resposta.json().get("message") or resposta.text
        except ValueError:
            motivo = resposta.text
        raise ErroNuvem(f"Supabase respondeu {resposta.status_code}: {motivo[:300]}")
    return resposta


def lista_in(valores: Iterable[str]) -> str:
    """Monta o filtro in.(a,b,c) com aspas, para ids com caracteres especiais."""
    itens = ",".join('"' + str(v).replace('"', '\\"') + '"' for v in valores)
    return f"in.({itens})"


def selecionar(tabela: str, filtros: dict[str, str] | None = None, limite: int | None = None) -> list[dict[str, Any]]:
    """GET com paginação automática. `filtros` segue a sintaxe do PostgREST (ex.: {"ativo": "eq.1"})."""
    base, h = _base()
    linhas: list[dict[str, Any]] = []
    inicio = 0
    while True:
        fim = inicio + PAGINA - 1
        if limite is not None:
            fim = min(fim, limite - 1)
        r = _checar(
            requests.get(
                f"{base}/{tabela}",
                params=filtros or {},
                headers={**h, "Range-Unit": "items", "Range": f"{inicio}-{fim}"},
                timeout=TEMPO_LIMITE,
            )
        )
        lote = r.json()
        linhas.extend(lote)
        if len(lote) < fim - inicio + 1 or (limite is not None and len(linhas) >= limite):
            return linhas
        inicio = fim + 1


def inserir_ou_atualizar(tabela: str, linhas: list[dict[str, Any]], conflito: str, lote: int = 500) -> int:
    """Upsert: insere as novas e atualiza só as colunas enviadas das que já existem."""
    base, h = _base()
    for i in range(0, len(linhas), lote):
        _checar(
            requests.post(
                f"{base}/{tabela}",
                params={"on_conflict": conflito},
                headers={**h, "Prefer": "resolution=merge-duplicates,return=minimal"},
                json=linhas[i : i + lote],
                timeout=TEMPO_LIMITE * 2,
            )
        )
    return len(linhas)


def atualizar(tabela: str, filtros: dict[str, str], valores: dict[str, Any]) -> int:
    """PATCH nas linhas que batem com os filtros. Devolve quantas mudaram."""
    base, h = _base()
    r = _checar(
        requests.patch(
            f"{base}/{tabela}",
            params=filtros,
            headers={**h, "Prefer": "return=headers-only,count=exact"},
            json=valores,
            timeout=TEMPO_LIMITE,
        )
    )
    total = r.headers.get("Content-Range", "*/0").split("/")[-1]
    return int(total) if total.isdigit() else 0
