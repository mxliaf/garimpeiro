"""Classificação simples de nicho pelo nome do produto (português e inglês).

É um primeiro filtro por palavras. Mais tarde, a skill /garimpar pode
refinar o nicho com a IA.
"""

from __future__ import annotations

import re
import unicodedata

NICHOS: dict[str, list[str]] = {
    "Pet": ["pet", "cachorro", "gato", "coleira", "comedouro", "bebedouro", "arranhador", "dog", "cat"],
    "Bebê e infantil": ["bebe", "infantil", "crianca", "brinquedo", "mamadeira", "fralda", "baby", "kids", "toy"],
    "Cozinha": ["cozinha", "panela", "frigideira", "faca", "talher", "pote", "garrafa", "copo", "caneca",
                "liquidificador", "air fryer", "airfryer", "mixer", "fatiador", "ralador", "seladora", "selador",
                "tabua", "escorredor", "kitchen", "cook"],
    "Casa e organização": ["organizador", "prateleira", "gancho", "cabide", "luminaria", "abajur", "led",
                           "limpeza", "vassoura", "rodo", "tapete", "cortina", "almofada", "home", "cleaning",
                           "organizer", "lamp"],
    "Beleza e cuidados": ["maquiagem", "batom", "pincel", "skincare", "serum", "creme", "cabelo", "escova",
                          "secador", "chapinha", "unha", "perfume", "beauty", "makeup", "hair"],
    "Fitness e saúde": ["fitness", "academia", "legging", "top", "elastico", "halter", "yoga", "massageador",
                        "postura", "gym", "workout", "massage"],
    "Moda": ["vestido", "blusa", "camiseta", "calca", "saia", "conjunto", "jaqueta", "tenis", "sandalia",
             "bolsa", "mochila", "relogio", "oculos", "brinco", "colar", "sapato", "scarpin", "tamanco", "salto",
             "sapatilha", "rasteira", "papete", "chinelo", "bota", "macacao", "pantalona", "cropped", "roupa",
             "fashion", "dress", "shoes"],
    "Eletrônicos e gadgets": ["fone", "carregador", "cabo", "suporte", "celular", "smartwatch", "caixa de som",
                              "bluetooth", "usb", "camera", "mini", "gadget", "wireless", "charger", "phone"],
    "Carro": ["carro", "automotivo", "veicular", "car"],
    "Ferramentas": ["ferramenta", "furadeira", "parafusadeira", "chave", "trena", "tool", "drill"],
}

OUTROS = "Outros"


def _normalizar(texto: str) -> str:
    sem_acento = unicodedata.normalize("NFKD", texto).encode("ascii", "ignore").decode()
    espacado = re.sub(r"\s+", " ", sem_acento.lower())
    return f" {espacado} "


def classificar(nome: str | None) -> str:
    if not nome:
        return OUTROS
    texto = _normalizar(nome)
    for nicho, palavras in NICHOS.items():
        # palavra inteira (com plural), para "pet" não casar com "tapete" nem "car" com "cartão"
        if any(re.search(rf"\b{re.escape(palavra)}(s|es)?\b", texto) for palavra in palavras):
            return nicho
    return OUTROS


def todos() -> list[str]:
    return [*NICHOS.keys(), OUTROS]
