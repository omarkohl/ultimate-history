import re

_DATE = re.compile(r"(c\. )?([1-9]\d{0,2}(?:,\d{3})+|[1-9]\d*)( BCE)?")


def year_of(raw: str) -> int | None:
    if raw == "":
        return None
    m = _DATE.fullmatch(raw)
    if m is None:
        raise ValueError(f"invalid date: {raw!r}")
    year = int(m.group(2).replace(",", ""))
    return -year if m.group(3) else year
