import pytest

from uh.dates import year_of


@pytest.mark.parametrize(
    ("raw", "year"),
    [
        ("1815", 1815),
        ("165", 165),
        ("44", 44),
        ("44 BCE", -44),
        ("c. 1760", 1760),
        ("c. 1,700,000 BCE", -1700000),
        ("", None),
    ],
)
def test_year_of_accepts_known_formats(raw: str, year: int | None) -> None:
    assert year_of(raw) == year


@pytest.mark.parametrize(
    "raw",
    [
        "abc",
        "1815-1820",
        "44 bce",
        "c.1760",
        "1,7",
        " 1815",
        "0 BCE",
        "0",
        "0815",
        "1815 ",
        "0 ",
    ],
)
def test_year_of_rejects_other_formats(raw: str) -> None:
    with pytest.raises(ValueError, match="date"):
        year_of(raw)
