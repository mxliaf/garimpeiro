"""Banco de dados do garimpeiro.

- Online: Postgres (Neon), quando DATABASE_URL está configurada.
- No computador: SQLite em data/garimpo.db, quando não está.

As consultas usam SQL comum aos dois, com parâmetros no formato :nome.
"""

from __future__ import annotations

from contextlib import contextmanager
from datetime import datetime, timezone
from functools import lru_cache
from typing import Any, Iterable, Iterator

from sqlalchemy import create_engine, event, text
from sqlalchemy.engine import Connection, Engine

from . import config

_TABELAS = """
CREATE TABLE IF NOT EXISTS produtos (
    id                  {id},
    origem              TEXT NOT NULL,          -- shopee, gringa, exemplo
    item_id             TEXT,                   -- id do produto na Shopee
    shop_id             TEXT,
    nome                TEXT NOT NULL,
    nicho               TEXT,
    categoria           TEXT,
    preco               REAL,
    comissao_pct        REAL,                   -- 0.12 = 12%
    comissao_valor      REAL,                   -- ganho por venda, em R$
    vendas              INTEGER,
    avaliacao           REAL,                   -- 0 a 5
    loja                TEXT,
    imagem              TEXT,
    link_produto        TEXT,
    link_afiliado       TEXT,
    videos_concorrentes INTEGER,                -- quantos criadores já postaram
    nota                REAL,
    observacoes         TEXT,
    atualizado_em       TEXT NOT NULL,
    UNIQUE (origem, item_id)
);

CREATE TABLE IF NOT EXISTS videos (
    id              {id},
    plataforma      TEXT NOT NULL,              -- youtube, tiktok
    video_id        TEXT NOT NULL,
    url             TEXT NOT NULL,
    titulo          TEXT,
    descricao       TEXT,
    canal           TEXT,
    canal_id        TEXT,
    publicado_em    TEXT,
    visualizacoes   BIGINT,
    curtidas        BIGINT,
    comentarios     BIGINT,
    miniatura       TEXT,
    palavra_chave   TEXT,
    produto_id      BIGINT REFERENCES produtos(id) ON DELETE SET NULL,
    produto_palpite TEXT,
    coletado_em     TEXT NOT NULL,
    UNIQUE (plataforma, video_id)
);

CREATE TABLE IF NOT EXISTS avaliacoes (
    id          {id},
    produto_id  BIGINT NOT NULL REFERENCES produtos(id) ON DELETE CASCADE,
    estrelas    INTEGER,
    texto       TEXT NOT NULL,
    coletado_em TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS hashtags (
    produto_id  BIGINT NOT NULL REFERENCES produtos(id) ON DELETE CASCADE,
    hashtag     TEXT NOT NULL,
    ocorrencias INTEGER NOT NULL DEFAULT 1,
    PRIMARY KEY (produto_id, hashtag)
);

CREATE TABLE IF NOT EXISTS prompts (
    id          {id},
    produto_id  BIGINT NOT NULL REFERENCES produtos(id) ON DELETE CASCADE,
    tipo        TEXT NOT NULL,                  -- video, imagem, legenda, titulo, hashtags
    conteudo    TEXT NOT NULL,
    criado_em   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS canais (
    canal_id        TEXT PRIMARY KEY,
    plataforma      TEXT NOT NULL DEFAULT 'youtube',
    titulo          TEXT,
    pais            TEXT,                       -- código do país (US, IN, BR...), quando o canal informa
    inscritos       BIGINT,
    palavra_chave   TEXT,                       -- palavra-chave que revelou o canal
    playlist_envios TEXT,                       -- playlist com todos os vídeos enviados
    ativo           INTEGER NOT NULL DEFAULT 1, -- 0 = não acompanhar mais
    descoberto_em   TEXT NOT NULL,
    verificado_em   TEXT
);

-- Produtos identificados nos vídeos virais (a skill /garimpar preenche).
-- videos.produto_palpite guarda o "slug" do produto, ou '-' quando o vídeo não mostra um produto.
CREATE TABLE IF NOT EXISTS virais (
    slug            TEXT PRIMARY KEY,
    nome            TEXT NOT NULL,              -- nome em português
    nome_en         TEXT,                       -- nome em inglês (como aparece lá fora)
    nicho           TEXT,
    termos_busca    TEXT,                       -- termos para achar na Shopee, separados por barra vertical (|)
    descricao       TEXT,                       -- o que é e o que faz, em uma frase
    criado_em       TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_videos_produto ON videos(produto_id);
CREATE INDEX IF NOT EXISTS idx_videos_palpite ON videos(produto_palpite);
CREATE INDEX IF NOT EXISTS idx_videos_canal ON videos(canal_id);
CREATE INDEX IF NOT EXISTS idx_produtos_nota ON produtos(nota DESC)
"""


def agora() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


@lru_cache(maxsize=1)
def _motor() -> Engine:
    url = config.database_url()
    if url:
        # Neon entrega "postgresql://..."; o SQLAlchemy precisa saber que o driver é o psycopg 3
        url = url.replace("postgres://", "postgresql+psycopg://", 1).replace(
            "postgresql://", "postgresql+psycopg://", 1
        )
        return create_engine(url, pool_pre_ping=True, pool_recycle=300)

    config.PASTA_DADOS.mkdir(parents=True, exist_ok=True)
    motor = create_engine(f"sqlite:///{config.CAMINHO_BANCO}")

    @event.listens_for(motor, "connect")
    def _chaves_estrangeiras(conexao, _):
        conexao.execute("PRAGMA foreign_keys = ON")

    return motor


def online() -> bool:
    return _motor().dialect.name == "postgresql"


@contextmanager
def conectar() -> Iterator[Connection]:
    with _motor().begin() as conexao:
        yield conexao


def criar_tabelas() -> None:
    coluna_id = "BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY" if online() else "INTEGER PRIMARY KEY"
    with conectar() as c:
        for comando in _TABELAS.format(id=coluna_id).split(";"):
            linhas = [l.split("--")[0] for l in comando.splitlines()]
            sql = "\n".join(linhas).strip()
            if sql:
                c.execute(text(sql))


_CAMPOS_VIDEO = [
    "plataforma", "video_id", "url", "titulo", "descricao", "canal", "canal_id", "publicado_em",
    "visualizacoes", "curtidas", "comentarios", "miniatura", "palavra_chave",
]

_CAMPOS_PRODUTO = [
    "origem", "item_id", "shop_id", "nome", "nicho", "categoria", "preco", "comissao_pct",
    "comissao_valor", "vendas", "avaliacao", "loja", "imagem", "link_produto", "link_afiliado",
    "videos_concorrentes", "nota", "observacoes",
]


def salvar_videos(videos: Iterable[dict[str, Any]]) -> int:
    """Insere ou atualiza vídeos. Devolve quantos foram gravados."""
    sql = text(
        f"""
        INSERT INTO videos ({", ".join(_CAMPOS_VIDEO)}, coletado_em)
        VALUES ({", ".join(":" + c for c in _CAMPOS_VIDEO)}, :coletado_em)
        ON CONFLICT (plataforma, video_id) DO UPDATE SET
            titulo = excluded.titulo,
            descricao = excluded.descricao,
            visualizacoes = excluded.visualizacoes,
            curtidas = excluded.curtidas,
            comentarios = excluded.comentarios,
            miniatura = excluded.miniatura,
            coletado_em = excluded.coletado_em
        """
    )
    linhas = [{**{c: v.get(c) for c in _CAMPOS_VIDEO}, "coletado_em": agora()} for v in videos]
    if linhas:
        with conectar() as c:
            c.execute(sql, linhas)
    return len(linhas)


def salvar_produtos(produtos: Iterable[dict[str, Any]]) -> int:
    """Insere ou atualiza produtos. Campos vazios não apagam o que já existe."""
    colunas = [*_CAMPOS_PRODUTO, "atualizado_em"]
    atualizar = ", ".join(
        f"{c} = COALESCE(excluded.{c}, produtos.{c})" for c in colunas if c not in ("origem", "item_id")
    )
    sql = text(
        f"INSERT INTO produtos ({', '.join(colunas)}) VALUES ({', '.join(':' + c for c in colunas)}) "
        f"ON CONFLICT (origem, item_id) DO UPDATE SET {atualizar}"
    )
    linhas = [{**{c: p.get(c) for c in _CAMPOS_PRODUTO}, "atualizado_em": agora()} for p in produtos]
    if linhas:
        with conectar() as c:
            c.execute(sql, linhas)
    return len(linhas)


def salvar_canais(canais: Iterable[dict[str, Any]]) -> int:
    """Insere canais novos ou atualiza os números dos que já existem (sem mexer em 'ativo')."""
    sql = text(
        """
        INSERT INTO canais (canal_id, plataforma, titulo, pais, inscritos, palavra_chave, playlist_envios, descoberto_em)
        VALUES (:canal_id, 'youtube', :titulo, :pais, :inscritos, :palavra_chave, :playlist_envios, :agora)
        ON CONFLICT (canal_id) DO UPDATE SET
            titulo = excluded.titulo,
            pais = excluded.pais,
            inscritos = excluded.inscritos,
            playlist_envios = excluded.playlist_envios
        """
    )
    linhas = [{**c, "agora": agora()} for c in canais]
    if linhas:
        with conectar() as c:
            c.execute(sql, linhas)
    return len(linhas)


def executar(sql: str, parametros: dict[str, Any] | list[dict[str, Any]] | None = None) -> int:
    """Roda um comando que altera dados. Devolve quantas linhas mudaram."""
    with conectar() as c:
        return c.execute(text(sql), parametros or {}).rowcount


def consultar(sql: str, parametros: dict[str, Any] | None = None) -> list[dict[str, Any]]:
    with conectar() as c:
        resultado = c.execute(text(sql), parametros or {})
        return [dict(linha._mapping) for linha in resultado] if resultado.returns_rows else []


def apagar_exemplos() -> int:
    with conectar() as c:
        return c.execute(text("DELETE FROM produtos WHERE origem = 'exemplo'")).rowcount
