import re
from dataclasses import dataclass, replace
from functools import lru_cache

from uh.model import Language

_MONTH_DAYS = {
    "January": 31,
    "February": 29,
    "March": 31,
    "April": 30,
    "May": 31,
    "June": 30,
    "July": 31,
    "August": 31,
    "September": 30,
    "October": 31,
    "November": 30,
    "December": 31,
}
_MONTHS = list(_MONTH_DAYS)
_DATE = re.compile(
    r"(c\. )?(?:(?:([1-9]\d?) )?(" + "|".join(_MONTHS) + r") )?"
    r"((?:[1-9]\d{0,2}(?:,\d{3})+|[1-9]\d*)( BCE)?)"
)


@dataclass(frozen=True)
class _Style:
    """`day` and `month` have the text around them, `year` the text for BCE."""

    months: tuple[str, ...]
    estimated: str
    day: str
    month: str
    bce: str
    thousands: str


_STYLES: dict[Language, _Style] = {
    "de": _Style(
        months=(
            "Januar",
            "Februar",
            "März",
            "April",
            "Mai",
            "Juni",
            "Juli",
            "August",
            "September",
            "Oktober",
            "November",
            "Dezember",
        ),
        estimated="ca. ",
        day="{}. ",
        month="{} ",
        bce=" v. Chr.",
        thousands=".",
    ),
    "es": _Style(
        months=(
            "enero",
            "febrero",
            "marzo",
            "abril",
            "mayo",
            "junio",
            "julio",
            "agosto",
            "septiembre",
            "octubre",
            "noviembre",
            "diciembre",
        ),
        estimated="c. ",
        day="{} de ",
        month="{} de ",
        bce=" a. C.",
        thousands=" ",
    ),
    "pt": _Style(
        months=(
            "janeiro",
            "fevereiro",
            "março",
            "abril",
            "maio",
            "junho",
            "julho",
            "agosto",
            "setembro",
            "outubro",
            "novembro",
            "dezembro",
        ),
        estimated="c. ",
        day="{} de ",
        month="{} de ",
        bce=" a. C.",
        thousands=" ",
    ),
}
FORMATS = "1815, June 1815 or 18 June 1815, each also with c. before or BCE after"


@dataclass(frozen=True)
class _Date:
    year: int
    month: int | None
    day: int | None
    year_text: str
    estimated: bool


@lru_cache(maxsize=4096)
def _parse(raw: str) -> _Date:
    m = _DATE.fullmatch(raw)
    day = int(m.group(2)) if m and m.group(2) else None
    if m is None or (day is not None and day > _MONTH_DAYS[m.group(3)]):
        raise ValueError(f"invalid date: {raw!r}; use {FORMATS}")
    year = int(re.sub(r"\D", "", m.group(4)))
    month = _MONTHS.index(m.group(3)) + 1 if m.group(3) else None
    return _Date(
        -year if m.group(5) else year, month, day, m.group(4), bool(m.group(1))
    )


def year_of(raw: str) -> int | None:
    return None if raw == "" else _parse(raw).year


@lru_cache(maxsize=4096)
def short_date(raw: str) -> str:
    """The date without day and month, as relations show it."""
    try:
        date = _parse(raw)
    except ValueError:
        return raw
    return raw if date.month is None else date.year_text


@lru_cache(maxsize=8192)
def format_date(raw: str, language: Language | None) -> str:
    """The date as people write it; without a language in the form of the files."""
    if language is None:
        return raw
    try:
        date = _parse(raw)
    except ValueError:
        return raw
    style = _STYLES[language]
    number = date.year_text.removesuffix(" BCE").replace(",", style.thousands)
    return "".join(
        [
            style.estimated if date.estimated else "",
            style.day.format(date.day) if date.day else "",
            style.month.format(style.months[date.month - 1]) if date.month else "",
            number,
            style.bce if date.year < 0 else "",
        ]
    )


def parse_date(text: str, language: Language) -> str:
    """The date in the form of the files, or the text itself if it is none."""
    style = _STYLES[language]
    day = re.escape(style.day).replace(r"\{\}", r"([1-9]\d?)")
    month = re.escape(style.month).replace(r"\{\}", f"({'|'.join(style.months)})")
    m = re.fullmatch(
        rf"({re.escape(style.estimated)})?(?:(?:{day})?{month})?"
        rf"(\d[\d{re.escape(style.thousands)}]*)({re.escape(style.bce)})?",
        text,
    )
    if m is None:
        return text
    name = _MONTHS[style.months.index(m[3])] + " " if m[3] else ""
    raw = "".join(
        [
            "c. " if m[1] else "",
            f"{m[2]} " if m[2] else "",
            name,
            m[4].replace(style.thousands, ","),
            " BCE" if m[5] else "",
        ]
    )
    return raw if _is_date(raw) else text


def _is_date(raw: str) -> bool:
    try:
        _parse(raw)
    except ValueError:
        return False
    return True


def _certain(date: _Date) -> _Date:
    """An estimated day or month proves nothing about the order in a year."""
    if not date.estimated:
        return date
    month = None if date.day is None else date.month
    return replace(date, month=month, day=None)


def is_before(first: str, second: str) -> bool:
    a, b = _certain(_parse(first)), _certain(_parse(second))
    for x, y in ((a.year, b.year), (a.month, b.month), (a.day, b.day)):
        if x is None or y is None:
            return False
        if x != y:
            return x < y
    return False
