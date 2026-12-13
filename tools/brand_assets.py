"""Build web brand assets from the supplied logo and font files.

Usage: python tools/brand_assets.py

- Recolours the black wordmark paths so the logos read on navy (cream) or cream (navy).
  The neon mark (.cls-1, #39ff14) is kept as supplied.
- Converts the Shizenko display font to WOFF for the web.
"""
from __future__ import annotations

import re
import shutil
from pathlib import Path

from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
LOGOS = ROOT / "Bangladesh Hikes Logo items"
FONT = ROOT / "Font" / "ShizenkoJapanDemo-E4lRW.ttf"
OUT = ROOT / "frontend" / "public"

CREAM, NAVY, NEON = "#F3EAD8", "#0A1B33", "#39FF14"

VARIANTS = {
    "Bangldesh Hikes Horizontal.svg": "logo-horizontal",
    "Bangldesh Hikes Horizontal 2.svg": "logo-stacked",
    "Bangldesh Hikes Horizontal 3.svg": "logo-stacked-mono",
    "Bangldesh Hikes Horizontal 4.svg": "logo-line",
}


def recolour(svg: str, ink: str) -> str:
    style = f"<style>path{{fill:{ink}}}.cls-1{{fill:{NEON}}}</style>"
    svg = re.sub(r"<defs>.*?</defs>", "", svg, flags=re.S)
    return re.sub(r"(<svg[^>]*>)", r"\1" + style, svg, count=1)


def main() -> None:
    brand = OUT / "brand"
    brand.mkdir(parents=True, exist_ok=True)
    for src_name, base in VARIANTS.items():
        svg = (LOGOS / src_name).read_text(encoding="utf-8")
        for suffix, ink in (("cream", CREAM), ("navy", NAVY)):
            (brand / f"{base}-{suffix}.svg").write_text(recolour(svg, ink), encoding="utf-8")
    shutil.copyfile(LOGOS / "Bangladesh hikes.svg", brand / "mark-neon.svg")

    fonts = OUT / "fonts"
    fonts.mkdir(parents=True, exist_ok=True)
    font = TTFont(FONT)
    font.flavor = "woff"
    font.save(fonts / "shizenko.woff")
    shutil.copyfile(FONT, fonts / "shizenko.ttf")
    print("brand assets written to", OUT.relative_to(ROOT))


if __name__ == "__main__":
    main()
