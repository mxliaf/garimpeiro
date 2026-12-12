"""Nota de oportunidade: vende muito + boa comissão + bem avaliado + pouca concorrência."""

from __future__ import annotations

import math

import pandas as pd

PESOS_PADRAO = {"vendas": 0.40, "comissao": 0.25, "avaliacao": 0.15, "concorrencia": 0.20}


def _percentil(serie: pd.Series) -> pd.Series:
    """Posição de cada valor entre 0 e 1 (vazios ficam em 0,5, neutro)."""
    if serie.notna().sum() == 0:
        return pd.Series(0.5, index=serie.index)
    return serie.rank(pct=True).fillna(0.5)


def calcular(df: pd.DataFrame, pesos: dict[str, float] | None = None) -> pd.Series:
    pesos = pesos or PESOS_PADRAO
    if df.empty:
        return pd.Series(dtype=float)

    vendas = _percentil(df["vendas"].map(lambda v: math.log1p(v) if pd.notna(v) else None).astype(float))
    ganho = df["comissao_valor"].where(df["comissao_valor"].notna(), df["preco"] * df["comissao_pct"])
    comissao = _percentil(ganho.astype(float))
    avaliacao = df["avaliacao"].astype(float).div(5).fillna(0.5).clip(0, 1)
    # menos vídeos concorrentes = melhor
    concorrencia = 1 - _percentil(df["videos_concorrentes"].astype(float))

    total = sum(pesos.values()) or 1
    nota = (
        pesos["vendas"] * vendas
        + pesos["comissao"] * comissao
        + pesos["avaliacao"] * avaliacao
        + pesos["concorrencia"] * concorrencia
    ) / total
    return (nota * 100).round(1)
