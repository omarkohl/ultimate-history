import re
from dataclasses import dataclass, replace
from functools import lru_cache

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
