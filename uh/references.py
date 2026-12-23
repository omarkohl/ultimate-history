import re
from dataclasses import dataclass
from functools import lru_cache


@dataclass(frozen=True)
class Reference:
    name: str
    date_start: str | None
    date_end: str | None
    description: str | None


def _dated(text: str) -> bool:
    parens = re.findall(r"\(([^()]*)\)", text)
    return bool(parens) and bool(re.search(r"\d", parens[-1]))


# Each save checks and writes all relations again, nearly all unchanged.
@lru_cache(maxsize=16384)
def parse_reference(value: str) -> Reference:
    value = value.strip()
    if not value:
        return Reference("", None, None, None)

    separators = sorted(re.finditer(r":\s*|[–—]\s+", value), key=lambda m: m.start())
    split = next(
        (
            m
            for m in separators
            if (head := value[: m.start()].rstrip()).endswith(")") and _dated(head)
        ),
        separators[0] if separators else None,
    )
    before, description = value, None
    if split:
        before = value[: split.start()].strip()
        description = value[split.end() :].strip() or None

    parens = list(re.finditer(r"\(([^)]+)\)", before))
    if not parens or not re.search(r"\d", parens[-1].group(1)):
        return Reference(before, None, None, description)

    last = parens[-1]
    parts = re.split(r"\s*[–—-]\s*", last.group(1))
    if len(parts) > 2:
        return Reference(value, None, None, None)
    return Reference(
        before[: last.start()].strip(),
        parts[0].strip(),
        parts[1].strip() if len(parts) == 2 else None,
        description,
    )


def format_reference(ref: Reference) -> str:
    result = ref.name
    if ref.date_start:
        result += (
            f" ({ref.date_start}–{ref.date_end})"
            if ref.date_end
            else f" ({ref.date_start})"
        )
    if ref.description:
        result += f": {ref.description}"
    return result
