"""Zmenší písma z balíčků @fontsource-variable do src/app/pisma: jen latinka včetně rozšířené (čeština, slovenština,
polština a další) a jen tučnosti, které aplikace používá. Potřebuje `pip install fonttools brotli`. Spouští se ručně z kořene
projektu po aktualizaci písem: python3 scripts/build-fonts.py"""
from io import BytesIO
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

OUT = Path("src/app/pisma")
CHARS = {*range(0x20, 0x7F), *range(0xA0, 0x180), 0x218, 0x219, 0x21A, 0x21B, 0x2013, 0x2014, 0x2018, 0x2019, 0x201A, 0x201C, 0x201D, 0x201E, 0x2022, 0x2026, 0x2039, 0x203A, 0x20AC, 0x2122, 0x2212}
FONTS = {"figtree": (400, 800), "bricolage-grotesque": (700, 800)}

OUT.mkdir(exist_ok=True)
for name, weights in FONTS.items():
    for part in ("latin", "latin-ext"):
        font = TTFont(f"node_modules/@fontsource-variable/{name}/files/{name}-{part}-wght-normal.woff2")
        # Mezikrok přes paměť: po zúžení tučností nejsou tabulky v podobě, se kterou by výběr znaků uměl pracovat.
        narrow = BytesIO()
        font = instantiateVariableFont(font, {"wght": weights})
        font.flavor = None
        font.save(narrow)
        font = TTFont(BytesIO(narrow.getvalue()))
        options = subset.Options(layout_features=["ccmp", "locl", "kern", "mark", "mkmk", "tnum", "rvrn"], flavor="woff2", notdef_outline=True)
        subsetter = subset.Subsetter(options)
        subsetter.populate(unicodes=CHARS)
        subsetter.subset(font)
        font.flavor = "woff2"
        path = OUT / f"{name}-{part}.woff2"
        font.save(path)
        print(path, path.stat().st_size)
    (OUT / f"{name}-LICENSE.txt").write_text(Path(f"node_modules/@fontsource-variable/{name}/LICENSE").read_text())
