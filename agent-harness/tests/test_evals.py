import pytest

from app.config import load_settings
from app.evals import run_golden_evals


@pytest.mark.asyncio
async def test_golden_evals_against_live_services():
    settings = load_settings()
    results = await run_golden_evals(settings)
    failed = [r for r in results if not r["passed"]]
    assert not failed, f"Failed golden scenarios: {failed}"
