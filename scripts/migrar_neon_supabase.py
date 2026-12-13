"""Copia canais, vídeos e virais do Neon (DATABASE_URL no .env) para o Supabase, pela API.

Usa a chave secreta do web/.env.local; não precisa da senha do banco.
Pode rodar de novo: o que já existe é atualizado, nada é duplicado.

    .venv/bin/python scripts/migrar_neon_supabase.py          # copia
    .venv/bin/python scripts/migrar_neon_supabase.py --contar # só mostra quantas linhas há em cada lado
"""

from __future__ import annotations

import sys
from pathlib import Path

import requests

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ))

from garimpo import db  # noqa: E402  (usa DATABASE_URL = Neon)

TABELAS = {
    # tabela: (colunas copiadas, chave para não duplicar)
    "canais": (
        ["canal_id", "plataforma", "titulo", "pais", "inscritos", "palavra_chave", "playlist_envios",
         "ativo", "descoberto_em", "verificado_em"],
        "canal_id",
    ),
    "virais": (["slug", "nome", "nome_en", "nicho", "termos_busca", "descricao", "criado_em"], "slug"),
    "videos": (
        ["plataforma", "video_id", "url", "titulo", "descricao", "canal", "canal_id", "publicado_em",
         "visualizacoes", "curtidas", "comentarios", "miniatura", "palavra_chave", "produto_palpite", "coletado_em"],
        "plataforma,video_id",
    ),
}
LOTE = 500


def _env_web() -> dict[str, str]:
    valores = {}
    for linha in (RAIZ / "web" / ".env.local").read_text().splitlines():
        linha = linha.strip()
        if linha and not linha.startswith("#") and "=" in linha:
            k, v = linha.split("=", 1)
            valores[k.strip()] = v.strip().strip('"').strip("'")
    return valores


def _cabecalhos(chave: str) -> dict[str, str]:
    h = {"apikey": chave, "Content-Type": "application/json"}
    if chave.startswith("eyJ"):  # chave antiga (JWT)
        h["Authorization"] = f"Bearer {chave}"
    return h


def contar_supabase(url: str, h: dict[str, str], tabela: str) -> str:
    r = requests.get(f"{url}/rest/v1/{tabela}?select=*&limit=1", headers={**h, "Prefer": "count=exact"}, timeout=30)
    if not r.ok:
        return f"erro {r.status_code}: {r.json().get('message', r.text[:80])}"
    return r.headers.get("content-range", "?").split("/")[-1]


def main() -> None:
    env = _env_web()
    url = env["NEXT_PUBLIC_SUPABASE_URL"]
    h = _cabecalhos(env["SUPABASE_SECRET_KEY"])
    so_contar = "--contar" in sys.argv

    for tabela, (colunas, chave) in TABELAS.items():
        linhas = db.consultar(f"SELECT {', '.join(colunas)} FROM {tabela}")
        print(f"{tabela}: Neon tem {len(linhas)} | Supabase tem {contar_supabase(url, h, tabela)}")
        if so_contar:
            continue
        for i in range(0, len(linhas), LOTE):
            lote = linhas[i : i + LOTE]
            r = requests.post(
                f"{url}/rest/v1/{tabela}?on_conflict={chave}",
                headers={**h, "Prefer": "resolution=merge-duplicates,return=minimal"},
                json=lote,
                timeout=120,
            )
            if not r.ok:
                raise SystemExit(f"  erro ao enviar {tabela} (lote {i // LOTE + 1}): {r.status_code} {r.text[:200]}")
        if linhas:
            print(f"  → enviadas. Supabase agora tem {contar_supabase(url, h, tabela)}")


if __name__ == "__main__":
    main()
