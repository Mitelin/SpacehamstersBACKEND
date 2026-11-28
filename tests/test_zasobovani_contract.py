from __future__ import annotations

import re
from pathlib import Path


REPO_ROOT = Path(__file__).resolve().parents[1]
ZASOBOVANI_GS = REPO_ROOT / "ZAMEK" / "SCRIPTS" / "ZASOBOVANI.gs"


def _read_text(path: Path) -> str:
    return path.read_text(encoding="utf-8", errors="replace")


def test_nakup_list_uses_all_project_divisions_for_stock() -> None:
    text = _read_text(ZASOBOVANI_GS)

    assert re.search(
        r"const\s+PROJECT_HANGAR_PARAM_ROWS\s*=\s*\[\s*2\s*,\s*3\s*,\s*5\s*,\s*12\s*\]",
        text,
    ), "Nakup list must infer stock divisions from manufacturing, reaction, research, and capital project hangars."

    assert re.search(
        r"PROJECT_HANGAR_PARAM_ROWS\.forEach\(row\s*=>\s*\{[\s\S]*?getRange\(row,\s*PROJECT_HANGAR_PARAM_COL,\s*1,\s*1\)",
        text,
    ), "Nakup list must scan all configured project hangar cells instead of only B2."


def test_nakup_list_minerals_use_manufacturing_stock_only() -> None:
    text = _read_text(ZASOBOVANI_GS)

    mineral_set = re.search(r"const\s+MANUFACTURING_MINERALS\s*=\s*new Set\(\[([^\]]+)\]\)", text)
    assert mineral_set is not None
    assert set(re.findall(r"'([^']+)'", mineral_set.group(1))) == {
        "Tritanium", "Pyerite", "Mexallon", "Isogen", "Nocxium", "Zydrine", "Megacyte",
    }
    assert re.search(r"manufacturingHangar\s*=\s*String\(sh\.getRange\(2,\s*PROJECT_HANGAR_PARAM_COL", text)
    assert "Corporation.getHangarByName('Manufactoring', label)" in text
    assert "Corporation.getHangarByName('Manufactoring', 'Produkty - Prebytky')" in text
    assert re.search(
        r"String\(row\[0\]\)\s*===\s*String\(hangar\.locationID\)\s*&&\s*"
        r"\(hangar\.locationType\s*===\s*'item'\s*\|\|\s*String\(row\[2\]\)\s*===\s*String\(hangar\.locationFlag\)\)",
        text,
    ), "Root hangars with shared location IDs must also match their division flag."
    assert re.search(
        r"MANUFACTURING_MINERALS\.has\(item\)\s*\?\s*!isManufacturingStock_\(rows\[i\]\)\s*:\s*!isProdHangar_\(hangar\)",
        text,
    )


def test_nakup_list_applies_global_buy_buffer_with_round_up() -> None:
    text = _read_text(ZASOBOVANI_GS)

    assert re.search(
        r"const\s+BUY_BUFFER_MULTIPLIER\s*=\s*1\.1\s*;",
        text,
    ), "Nakup list must keep a global +10% buy buffer."

    assert re.search(
        r"const\s+multiplier\s*=\s*gasVariant\s*\?\s*gasVariant\.multiplier\s*:\s*BUY_BUFFER_MULTIPLIER\s*;",
        text,
    ), "Nakup list must apply the +10% buffer to all materials, not only gas."

    assert re.search(
        r"prev\[1\]\s*\+=\s*Math\.ceil\(toBuy\s*\*\s*multiplier\)\s*;",
        text,
    ), "Nakup list must round buffered quantities up to whole numbers."