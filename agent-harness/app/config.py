from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path
from typing import List

import yaml


@dataclass(frozen=True)
class ProductConfig:
    name: str
    display_name: str
    base_url: str
    mcp_url: str
    swagger_url: str
    keywords: List[str]


@dataclass(frozen=True)
class HarnessSettings:
    ollama_base_url: str
    default_model: str
    products: List[ProductConfig]


def load_settings(config_path: Path | None = None) -> HarnessSettings:
    path = config_path or Path(__file__).resolve().parent.parent / "products.yaml"
    raw = yaml.safe_load(path.read_text(encoding="utf-8"))
    products = [
        ProductConfig(
            name=item["name"],
            display_name=item["display_name"],
            base_url=item["base_url"].rstrip("/"),
            mcp_url=item["mcp_url"],
            swagger_url=item["swagger_url"],
            keywords=[k.lower() for k in item.get("keywords", [])],
        )
        for item in raw.get("products", [])
    ]
    return HarnessSettings(
        ollama_base_url=os.getenv("OLLAMA_BASE_URL", "http://localhost:11434"),
        default_model=os.getenv("OLLAMA_MODEL", "qwen3:8b"),
        products=products,
    )
