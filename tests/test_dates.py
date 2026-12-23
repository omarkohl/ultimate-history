import pytest

from uh.dates import is_before, short_date, year_of


@pytest.mark.parametrize(
    ("raw", "year"),
    [
        ("1815", 1815),
        ("165", 165),
        ("44", 44),
        ("44 BCE", -44),
        ("c. 1760", 1760),
        ("c. 1,700,000 BCE", -1700000),
        ("18 June 1815", 1815),
        ("June 1815", 1815),
        ("15 March 44 BCE", -44),
        ("29 February 1700", 1700),
        ("c. June 1815", 1815),
        ("c. 18 June 1815", 1815),
        ("c. 15 March 44 BCE", -44),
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
        "31 June 1815",
        "0 June 1815",
        "018 June 1815",
        "18 june 1815",
        "June 18, 1815",
        "18 1815",
        "c. 31 June 1815",
        "June c. 1815",
        "1450 or 1451",
        "1815-06-18",
        "28-Jun-14",
    ],
)
def test_year_of_rejects_other_formats(raw: str) -> None:
    with pytest.raises(ValueError, match="date"):
        year_of(raw)


@pytest.mark.parametrize(
    ("raw", "short"),
    [
        ("18 June 1815", "1815"),
        ("June 1815", "1815"),
        ("15 March 44 BCE", "44 BCE"),
        ("c. 1,700,000 BCE", "c. 1,700,000 BCE"),
        ("c. 18 June 1815", "1815"),
        ("c. June 1815", "1815"),
        ("", ""),
        ("not a date", "not a date"),
    ],
)
def test_short_date_keeps_only_the_year(raw: str, short: str) -> None:
    assert short_date(raw) == short


@pytest.mark.parametrize(
    ("first", "second", "expected"),
    [
        ("1814", "1815", True),
        ("17 June 1815", "18 June 1815", True),
        ("18 June 1815", "17 June 1815", False),
        ("July 1815", "18 June 1815", False),
        ("18 June 1815", "1815", False),
        ("1815", "18 June 1815", False),
        ("June 1815", "18 June 1815", False),
        ("44 BCE", "43 BCE", True),
        ("14 March 44 BCE", "15 March 44 BCE", True),
        ("c. 17 June 1815", "18 June 1815", False),
        ("c. 17 May 1815", "18 June 1815", True),
        ("17 June 1815", "c. 18 June 1815", False),
        ("c. May 1815", "18 June 1815", False),
        ("c. May 1814", "18 June 1815", True),
    ],
)
def test_is_before_compares_the_common_precision(
    first: str, second: str, expected: bool
) -> None:
    assert is_before(first, second) is expected
