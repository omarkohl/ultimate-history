from uh.references import Reference, format_reference, parse_reference


def test_parse_name_dates_description() -> None:
    assert parse_reference("Test Person A (1769–1821): Rival of B") == Reference(
        "Test Person A", "1769", "1821", "Rival of B"
    )


def test_parse_single_date() -> None:
    assert parse_reference("Test Event (1815): Battle") == Reference(
        "Test Event", "1815", None, "Battle"
    )


def test_parse_name_with_parentheses() -> None:
    assert parse_reference("Unification (Risorgimento) (1848–1871): x") == Reference(
        "Unification (Risorgimento)", "1848", "1871", "x"
    )


def test_parse_parentheses_without_digits_stay_in_name() -> None:
    assert parse_reference("Test (Thing): x") == Reference(
        "Test (Thing)", None, None, "x"
    )


def test_parse_empty_description() -> None:
    assert parse_reference("Test Person A (1769–1821)") == Reference(
        "Test Person A", "1769", "1821", None
    )
    assert parse_reference("Test Person A (1769–1821):") == Reference(
        "Test Person A", "1769", "1821", None
    )


def test_parse_blank() -> None:
    assert parse_reference("  ") == Reference("", None, None, None)


def test_parse_too_many_dashes_is_unparseable() -> None:
    assert parse_reference("A (1-2-3): x") == Reference(
        "A (1-2-3): x", None, None, None
    )


def test_format_round_trip() -> None:
    for text in (
        "Test Person A (1769–1821): Rival of B",
        "Test Event (1815): Battle",
        "Test Person A (1769–1821)",
        "Test (Thing)",
    ):
        r = parse_reference(text)
        assert format_reference(r) == text


def test_parse_keeps_colons_in_description() -> None:
    assert parse_reference("A (1800): Note: x") == Reference(
        "A", "1800", None, "Note: x"
    )


def test_parse_colon_in_name() -> None:
    assert parse_reference("Foo: Bar (1800): x") == Reference(
        "Foo: Bar", "1800", None, "x"
    )


def test_parse_dash_separator() -> None:
    assert parse_reference("A (1800) – desc") == Reference("A", "1800", None, "desc")


def test_parse_spaces_around_date_dash() -> None:
    assert parse_reference("A (1769 – 1821): x") == Reference("A", "1769", "1821", "x")


def test_format_normalises_hyphen_in_dates() -> None:
    assert format_reference(parse_reference("A (1769-1821): x")) == "A (1769–1821): x"
