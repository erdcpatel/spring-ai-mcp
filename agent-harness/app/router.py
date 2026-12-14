from __future__ import annotations

from dataclasses import dataclass, field
import re
from typing import List

from pydantic_ai import Agent
from pydantic_ai.models.openai import OpenAIChatModel
from pydantic_ai.providers.ollama import OllamaProvider
from pydantic_ai.settings import ModelSettings

from .config import HarnessSettings, ProductConfig


@dataclass(frozen=True)
class RoutingDecision:
    product: ProductConfig
    strategy: str
    reason: str
    router_prompt: str | None = None
    products: List[ProductConfig] = field(default_factory=list)

    def __post_init__(self) -> None:
        if not self.products:
            object.__setattr__(self, "products", [self.product])


async def route_product(
    prompt: str,
    explicit_product: str | None,
    settings: HarnessSettings,
    model_name: str,
) -> RoutingDecision:
    """Three-tier router: explicit selection -> keyword/ID match -> Qwen3 LLM classifier."""
    by_name = {p.name.upper(): p for p in settings.products}

    if explicit_product and explicit_product.upper() != "AUTO":
        key = explicit_product.upper()
        if key == "ALL":
            return RoutingDecision(
                product=settings.products[0],
                products=list(settings.products),
                strategy="explicit",
                reason="User selected ALL products in UI",
            )
        if key not in by_name:
            raise ValueError(f"Unknown product '{explicit_product}'. Available: {list(by_name.keys())}")
        return RoutingDecision(
            product=by_name[key],
            products=[by_name[key]],
            strategy="explicit",
            reason=f"User selected {key} in UI",
        )

    lowered = prompt.lower()
    scores: dict[str, int] = {p.name: 0 for p in settings.products}
    for product in settings.products:
        if product.name.lower() in lowered:
            scores[product.name] += 3
        if f"{product.name.lower()}-batch" in lowered:
            scores[product.name] += 5
        for kw in product.keywords:
            if kw in lowered:
                scores[product.name] += 1

    ranked = sorted(scores.items(), key=lambda item: item[1], reverse=True)
    if ranked and ranked[0][1] > 0 and (len(ranked) == 1 or ranked[0][1] > ranked[1][1]):
        chosen = by_name[ranked[0][0].upper()]
        return RoutingDecision(
            product=chosen,
            products=[chosen],
            strategy="keyword",
            reason=f"Matched domain terms for {chosen.name} (score={ranked[0][1]})",
        )

    # Tier 3: ask local Qwen model to classify single product vs ALL
    names_list: List[str] = [
        f"{p.name} ({p.display_name}; keywords={', '.join(p.keywords)})"
        for p in settings.products
    ]
    no_think = " /no_think" if "qwen3" in model_name.lower() else ""
    system_prompt = (
        "You are a financial product router. Given a user query and a list of products, "
        f"reply with ONLY the exact product code from: {[p.name for p in settings.products] + ['ALL']}. "
        "Reply ALL when the query spans multiple or all products (e.g., across products, platform-wide, or comparing products). "
        f"Products & capabilities: {'; '.join(names_list)}.{no_think}"
    )
    router_prompt = f"System: {system_prompt}\nUser: {prompt}"

    ollama_model = OpenAIChatModel(
        model_name,
        provider=OllamaProvider(base_url=f"{settings.ollama_base_url.rstrip('/')}/v1"),
    )
    classifier = Agent(
        ollama_model,
        system_prompt=system_prompt,
        model_settings=ModelSettings(temperature=0.0),
    )
    result = await classifier.run(prompt)
    raw_choice = str(result.output).strip().upper()
    if re.search(r"\bALL\b", raw_choice):
        return RoutingDecision(
            product=settings.products[0],
            products=list(settings.products),
            strategy="llm-router",
            reason=f"Qwen ({model_name}) routed cross-product query to ALL MCP-enabled products",
            router_prompt=router_prompt,
        )

    for product in settings.products:
        if product.name.upper() in raw_choice:
            return RoutingDecision(
                product=product,
                products=[product],
                strategy="llm-router",
                reason=f"Qwen ({model_name}) routed query to {product.name}",
                router_prompt=router_prompt,
            )

    # Safe default to first product if still ambiguous
    fallback = settings.products[0]
    return RoutingDecision(
        product=fallback,
        products=[fallback],
        strategy="llm-router",
        reason=f"Qwen ({model_name}) returned ambiguous output ('{raw_choice}'); defaulted to {fallback.name}",
        router_prompt=router_prompt,
    )
