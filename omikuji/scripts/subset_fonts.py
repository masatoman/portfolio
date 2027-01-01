"""Webフォントのサブセット生成。

正規 OFL 配布 (google/fonts リポジトリ) の TTF を取得し、 このアプリで実際に描画する
文字だけを含む WOFF2 を assets/fonts/ に書き出す。 Next.js が CSS 経由で読み込む際に
ファイル名へハッシュを付けるので、 キャッシュは長期で問題ない。

- Mochiy Pop One: 見出し用。 UI 文言 + 運勢名・項目ラベル・動物名・称号 + かな + ASCII
- Yomogi: 本文用。 上記 + data/*.json の全テキスト + 句読点
出力:
- assets/fonts/mochiy-pop-one.woff2, assets/fonts/yomogi.woff2
- lib/fonts.generated.json (各フォントの収録文字と縦メトリクス。 テストと CSS が参照)

実行: npm run fonts  (fonttools + brotli が必要: pip install fonttools brotli)
"""

import json
import pathlib
import urllib.request

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC_DIR = ROOT / "fonts-src"
OUT_DIR = ROOT / "assets" / "fonts"
DATA_DIR = ROOT / "data"

FONTS = {
    "mochiy": {
        "url": "https://raw.githubusercontent.com/google/fonts/main/ofl/mochiypopone/MochiyPopOne-Regular.ttf",
        "file": "MochiyPopOne-Regular.ttf",
        "out": "mochiy-pop-one.woff2",
    },
    "yomogi": {
        "url": "https://raw.githubusercontent.com/google/fonts/main/ofl/yomogi/Yomogi-Regular.ttf",
        "file": "Yomogi-Regular.ttf",
        "out": "yomogi.woff2",
    },
}

ASCII = "".join(chr(c) for c in range(0x20, 0x7F))
PUNCT = "、。，．・：；？！ー〜…‥「」『』（）【】〈〉《》―−＋％／＆　"
KANA = "".join(chr(c) for c in range(0x3041, 0x3097)) + "".join(chr(c) for c in range(0x30A1, 0x30FB))


def load(name):
    return json.loads((DATA_DIR / f"{name}.json").read_text(encoding="utf-8"))


def walk_strings(value):
    if isinstance(value, str):
        yield value
    elif isinstance(value, list):
        for v in value:
            yield from walk_strings(v)
    elif isinstance(value, dict):
        for k, v in value.items():
            if k in ("id", "fortuneId", "image", "color"):
                continue
            yield from walk_strings(v)


def ui_chars():
    # UI の固定文言は lib/strings.ts に集約している
    return set((ROOT / "lib" / "strings.ts").read_text(encoding="utf-8"))


def ensure_source(font):
    path = SRC_DIR / font["file"]
    if not path.exists():
        SRC_DIR.mkdir(parents=True, exist_ok=True)
        print(f"download {font['url']}")
        urllib.request.urlretrieve(font["url"], path)
    return path


def heading_chars():
    chars = set(ASCII) | set(KANA) | set(PUNCT) | ui_chars()
    for f in load("fortunes"):
        chars |= set(f["name"])
    for item in load("traditional-items"):
        chars |= set(item["label"])
    for item in load("original-items"):
        chars |= set(item["label"])
    for animal in load("guardian-animals"):
        chars |= set(animal["name"])
    chars |= set("".join(load("extras")["titles"]))
    return chars


def body_chars():
    chars = set(ASCII) | set(KANA) | set(PUNCT) | ui_chars()
    for name in ("fortunes", "poems", "traditional-items", "original-items", "guardian-animals", "extras"):
        for s in walk_strings(load(name)):
            chars |= set(s)
    return chars


def build(key, chars):
    font = FONTS[key]
    src = ensure_source(font)
    chars = {c for c in chars if c.isprintable() or c == "\u3000"}
    opts = subset.Options()
    opts.flavor = "woff2"
    opts.layout_features = ["*"]  # 縦書き用の vert/vrt2 を残す
    opts.name_IDs = ["*"]
    opts.name_languages = ["*"]
    opts.notdef_outline = True
    opts.hinting = False
    opts.desubroutinize = True
    tt = subset.load_font(str(src), opts)
    sub = subset.Subsetter(opts)
    sub.populate(text="".join(sorted(chars)))
    sub.subset(tt)
    out = OUT_DIR / font["out"]
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    subset.save_font(tt, str(out), opts)

    check = TTFont(str(out))
    cmap = check.getBestCmap()
    covered = sorted(chr(c) for c in cmap if chr(c) in chars)
    missing = sorted(c for c in chars if ord(c) not in cmap and not c.isspace())
    upm = check["head"].unitsPerEm
    hhea = check["hhea"]
    print(f"{key}: {out.stat().st_size / 1024:.1f} KB, {len(covered)} glyphs, missing in source font: {''.join(missing) or '-'}")
    return {
        "file": font["out"],
        "bytes": out.stat().st_size,
        "chars": "".join(covered),
        "missing": "".join(missing),
        "ascent": round(hhea.ascent / upm, 4),
        "descent": round(-hhea.descent / upm, 4),
        "lineGap": round(hhea.lineGap / upm, 4),
    }


def main():
    manifest = {
        "mochiy": build("mochiy", heading_chars()),
        "yomogi": build("yomogi", body_chars()),
    }
    (ROOT / "lib" / "fonts.generated.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )


if __name__ == "__main__":
    main()
