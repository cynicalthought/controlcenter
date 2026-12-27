"""Generate private English and Greek CV exports from the library's reviewed text."""

import argparse
from html import escape
import json
from pathlib import Path

from reportlab.lib.colors import HexColor
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Paragraph, SimpleDocTemplate


def export_cv(path, blocks, language):
    body = ParagraphStyle("CV body", fontName="CV Regular", fontSize=10.5, leading=15,
                          spaceAfter=6, alignment=TA_LEFT, textColor=HexColor("#182821"))
    heading = ParagraphStyle("CV heading", parent=body, fontName="CV Bold", fontSize=12,
                             leading=17, spaceBefore=11, keepWithNext=True, textColor=HexColor("#1c4d3a"))
    bullet = ParagraphStyle("CV bullet", parent=body, leftIndent=13, bulletIndent=1)
    story = []
    for block in blocks:
        text = escape(block["text"])
        kind = block["type"]
        if kind == "heading":
            story.append(Paragraph(text, heading))
        elif kind == "bullet":
            story.append(Paragraph(text, bullet, bulletText="•"))
        else:
            story.append(Paragraph(text, body))
    document = SimpleDocTemplate(str(path), pagesize=A4, leftMargin=47, rightMargin=47,
                                 topMargin=46, bottomMargin=46, title="CV" if language == "en" else "Βιογραφικό")
    document.build(story)
    path.chmod(0o600)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("--fonts", type=Path, default=Path("/System/Library/Fonts/Supplemental"))
    args = parser.parse_args()
    pdfmetrics.registerFont(TTFont("CV Regular", str(args.fonts / "Arial.ttf")))
    pdfmetrics.registerFont(TTFont("CV Bold", str(args.fonts / "Arial Bold.ttf")))
    documents = json.loads((args.directory / "cv-documents.json").read_text(encoding="utf-8"))
    for language in ("en", "el"):
        for role, blocks in documents[language].items():
            export_cv(args.directory / f"{role}-{language}.pdf", blocks, language)


if __name__ == "__main__":
    main()
