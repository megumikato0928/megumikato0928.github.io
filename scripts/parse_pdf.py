#!/usr/bin/env python3
"""Parse the 685-question PDF into structured JSON for the static site."""
from __future__ import annotations

import json
import re
import sys
from collections import Counter
from pathlib import Path

from pypdf import PdfReader

ROOT = Path(__file__).resolve().parent.parent
PDF_CANDIDATES = [
    ROOT / "source" / "复习资料（已加页码）.pdf",
    ROOT.parent / "复习资料（已加页码）.pdf",
]
DEFAULT_PDF = next((path for path in PDF_CANDIDATES if path.exists()), PDF_CANDIDATES[0])

HEADER_RE = re.compile(
    r"^\[(判断题|单选题|多选题)\]\[难度\s*(\d+)\]\[([^\]]*)\]\s*$", re.M
)
OPTION_RE = re.compile(r"^([A-D])[.．、][ \t]*(.*)$", re.M)
ANSWER_RE = re.compile(r"（\s*([A-D]+|对|错)\s*）。\s*$")
PAGE_RE = re.compile(r"\[\[PAGE:(\d+)\]\]")


def clean_join(text: str) -> str:
    """Join PDF-wrapped lines, keeping a space only between ASCII words."""
    lines = []
    for line in text.splitlines():
        line = line.strip()
        if not line or line.startswith("[[PAGE:"):
            continue
        lines.append(line)

    result = ""
    for line in lines:
        if not result:
            result = line
        elif re.search(r"[A-Za-z0-9]$", result) and re.match(r"^[A-Za-z0-9]", line):
            result += " " + line
        else:
            result += line
    return result.strip()


def extract_page_text(pdf_path: Path) -> list[tuple[int, str]]:
    reader = PdfReader(str(pdf_path))
    pages: list[tuple[int, str]] = []
    for page_no, page in enumerate(reader.pages, start=1):
        text = page.extract_text() or ""
        text = text.lstrip("\n")
        first, _, rest = text.partition("\n")
        if first.strip() == str(page_no):
            text = rest
        pages.append((page_no, text))
    return pages


def parse_questions(pages: list[tuple[int, str]]) -> list[dict]:
    chunks = [f"[[PAGE:{page_no}]]\n{text}" for page_no, text in pages]
    full = "\n".join(chunks)
    headers = list(HEADER_RE.finditer(full))
    questions: list[dict] = []

    for index, match in enumerate(headers):
        end = headers[index + 1].start() if index + 1 < len(headers) else len(full)
        body = full[match.end() : end]
        page_no = int(PAGE_RE.findall(full[: match.start()])[-1])
        q_type = match.group(1)
        difficulty = int(match.group(2))
        tag = match.group(3)

        if q_type == "判断题":
            stem_raw = body
            options: list[str] = []
            letters: list[str] = []
        else:
            option_match = OPTION_RE.search(body)
            if not option_match:
                raise ValueError(f"Question {len(questions) + 1}: no options found")
            stem_raw = body[: option_match.start()]
            option_rest = body[option_match.start() :]
            option_matches = list(OPTION_RE.finditer(option_rest))
            options = []
            letters = []
            for opt_index, opt in enumerate(option_matches):
                opt_end = (
                    option_matches[opt_index + 1].start()
                    if opt_index + 1 < len(option_matches)
                    else len(option_rest)
                )
                opt_text = clean_join(
                    opt.group(2) + option_rest[opt.end() : opt_end]
                )
                letters.append(opt.group(1))
                options.append(opt_text)
            if letters != ["A", "B", "C", "D"]:
                raise ValueError(
                    f"Question {len(questions) + 1}: unexpected options {letters}"
                )
            if any(not option for option in options):
                raise ValueError(f"Question {len(questions) + 1}: empty option")

        stem = clean_join(stem_raw)
        answer_match = ANSWER_RE.search(stem)
        if not answer_match:
            raise ValueError(
                f"Question {len(questions) + 1}: missing answer in {stem[-80:]!r}"
            )
        answer = answer_match.group(1)
        prompt = stem[: answer_match.start()].strip()

        if not prompt:
            raise ValueError(f"Question {len(questions) + 1}: empty prompt")
        if q_type == "判断题" and answer not in ("对", "错"):
            raise ValueError(f"Question {len(questions) + 1}: bad answer {answer!r}")
        if q_type == "单选题" and (len(answer) != 1 or answer not in "ABCD"):
            raise ValueError(f"Question {len(questions) + 1}: bad answer {answer!r}")
        if q_type == "多选题" and (
            len(answer) < 2 or any(char not in "ABCD" for char in answer)
        ):
            raise ValueError(f"Question {len(questions) + 1}: bad answer {answer!r}")

        questions.append(
            {
                "id": len(questions) + 1,
                "type": q_type,
                "difficulty": difficulty,
                "tag": tag,
                "prompt": prompt,
                "options": options,
                "answer": answer,
                "pdfPage": page_no,
            }
        )

    if len(questions) != 685:
        raise ValueError(f"Expected 685 questions, parsed {len(questions)}")
    return questions


def main() -> None:
    pdf_path = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_PDF
    pages = extract_page_text(pdf_path)
    questions = parse_questions(pages)
    type_counts = Counter(q["type"] for q in questions)

    payload = {
        "meta": {
            "title": "军事理论复习题库",
            "total": len(questions),
            "pdfPages": len(pages),
            "typeCounts": {
                "判断题": type_counts["判断题"],
                "单选题": type_counts["单选题"],
                "多选题": type_counts["多选题"],
            },
        },
        "questions": questions,
    }

    data_dir = ROOT / "data"
    data_dir.mkdir(exist_ok=True)
    json_path = data_dir / "questions.json"
    json_path.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    js_path = data_dir / "questions.js"
    js_path.write_text(
        "// Generated by scripts/parse_pdf.py — do not edit by hand.\n"
        "window.QUESTION_BANK = "
        + json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
        + ";\n",
        encoding="utf-8",
    )
    print(
        f"Parsed {len(questions)} questions from {len(pages)} pages "
        f"({type_counts['判断题']} 判断 / {type_counts['单选题']} 单选 / "
        f"{type_counts['多选题']} 多选)."
    )
    print(f"Wrote {json_path.relative_to(ROOT)} and {js_path.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
