from pathlib import Path
import pytest

from app.config import load_settings
from app.router import route_product


@pytest.mark.asyncio
async def test_router_explicit_product():
    settings = load_settings(Path(__file__).resolve().parent.parent / "products.yaml")
    decision = await route_product("check anything", "CDS", settings, settings.default_model)
    assert decision.product.name == "CDS"
    assert decision.strategy == "explicit"


@pytest.mark.asyncio
async def test_router_keyword_bond():
    settings = load_settings(Path(__file__).resolve().parent.parent / "products.yaml")
    decision = await route_product("Why did the Treasury yield curve fail in Bond EOD?", None, settings, settings.default_model)
    assert decision.product.name == "BOND"
    assert decision.strategy == "keyword"


@pytest.mark.asyncio
async def test_router_keyword_cds():
    settings = load_settings(Path(__file__).resolve().parent.parent / "products.yaml")
    decision = await route_product("Check DTCC reporting failure for CDS-BATCH-2026-102", None, settings, settings.default_model)
    assert decision.product.name == "CDS"
    assert decision.strategy == "keyword"


@pytest.mark.asyncio
async def test_router_keyword_loan():
    settings = load_settings(Path(__file__).resolve().parent.parent / "products.yaml")
    decision = await route_product("Why did Loan syndication recon fail?", None, settings, settings.default_model)
    assert decision.product.name == "LOAN"
    assert decision.strategy == "keyword"
