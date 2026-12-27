"""Reflow the private CV PDFs into text blocks for the HTML library."""

import argparse
from collections import Counter
import json
from pathlib import Path
import re
import unicodedata

import pymupdf

BULLET = re.compile(r"^[•●▪◦‣➢✓–—]\s*|^[-*]\s+")
TWO_COLUMN = {"finance-2026", "hospitality-el-2025", "hospitality-en-2023", "insurance-el-2024"}


def page_blocks(page, two_column):
    flags = pymupdf.TEXTFLAGS_DICT & ~pymupdf.TEXT_PRESERVE_IMAGES
    blocks = [block for block in page.get_text("dict", flags=flags)["blocks"] if block["type"] == 0]
    if not two_column:
        return sorted(blocks, key=lambda block: (round(block["bbox"][1] / 5), block["bbox"][0]))

    # The wide heading spans the page. Read the narrow sidebar first, then the main column.
    def column_order(block):
        left, top, _, _ = block["bbox"]
        column = 0 if top < 105 else 1 if left < 197 else 2
        return column, top, left

    return sorted(blocks, key=column_order)


def convert(path):
    result = []
    with pymupdf.open(path) as document:
        for page in document:
            blocks = page_blocks(page, path.stem in TWO_COLUMN)
            sizes = Counter(
                round(span["size"])
                for block in blocks for line in block["lines"] for span in line["spans"]
                if span["text"].strip()
            )
            if not sizes:
                raise ValueError(f"{path.name} has a page without extractable text")
            body_size = sizes.most_common(1)[0][0]
            for block in blocks:
                pending = None
                for line in block["lines"]:
                    spans = [span for span in line["spans"] if span["text"].strip()]
                    raw = "".join(span["text"] for span in line["spans"])
                    line_text = " ".join(unicodedata.normalize("NFC", raw).split())
                    if not line_text:
                        continue
                    bullet = BULLET.match(line_text)
                    heading = len(line_text) < 110 and all(
                        span["size"] >= body_size + 2.5 for span in spans
                    )
                    if bullet and line_text[bullet.end():]:
                        pending = {"type": "bullet", "text": line_text[bullet.end():]}
                        result.append(pending)
                    elif heading:
                        result.append({"type": "heading", "text": line_text})
                        pending = None
                    elif pending:
                        pending["text"] += " " + line_text
                    else:
                        pending = {"type": "paragraph", "text": line_text}
                        result.append(pending)
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path, help="Private directory containing the CV PDFs")
    options = parser.parse_args()
    paths = sorted(path for path in options.directory.glob("*.pdf")
                   if not path.stem.endswith(("-en", "-el")))
    if not paths:
        parser.error("No PDF files found")
    documents = {path.stem: convert(path) for path in paths}
    output = options.directory / "cv-source-documents.json"
    with output.open("w", encoding="utf-8") as file:
        json.dump(documents, file, ensure_ascii=False, indent=2)
        file.write("\n")
    output.chmod(0o600)
    print(f"Converted {len(documents)} CVs into {sum(map(len, documents.values()))} HTML text blocks.")


if __name__ == "__main__":
    main()
