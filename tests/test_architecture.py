import ast
from dataclasses import dataclass
from pathlib import Path

UH = Path(__file__).resolve().parent.parent / "uh"

DOMAIN_FORBIDDEN = {
    "os": "the domain does no I/O",
    "pathlib": "the domain does no I/O",
    "io": "the domain does no I/O",
    "subprocess": "the domain does no I/O",
    "sqlite3": "the domain does no I/O",
    "random": "the domain reads no randomness; app passes the GUID generator in",
    "time": "the domain reads no clock",
    "datetime": "the domain reads no clock",
    "fastapi": "HTTP belongs to the api adapter",
    "uvicorn": "HTTP belongs to the api adapter",
    "shutil": "the domain does no I/O",
    "tempfile": "the domain does no I/O",
    "socket": "the domain does no I/O",
    "urllib": "the domain does no I/O",
    "http": "the domain does no I/O",
    "importlib": "the domain does no I/O",
    "secrets": "the domain reads no randomness; app passes the GUID generator in",
    "uuid": "the domain reads no randomness; app passes the GUID generator in",
}


@dataclass(frozen=True)
class Layer:
    name: str
    modules: tuple[str, ...]


# Lowest layer first. A module may import its own layer and lower ones (design 4).
LAYERS = (
    Layer(
        "domain",
        (
            "model",
            "dates",
            "references",
            "codec",
            "validation",
            "changeset",
            "draft",
            "translations",
            "localize",
            "cards",
            "anki_edits",
        ),
    ),
    Layer("index", ("index",)),
    Layer("store", ("store", "note_models", "languages")),
    Layer("crowdanki", ("crowdanki",)),
    Layer(
        "sync", ("sync", "history", "publish", "feedback", "drafts", "mail", "digest")
    ),
    Layer("api", ("api", "auth", "middleware")),
    Layer("adapters", ("cli", "health")),
    Layer("root", ("app",)),
)


@dataclass(frozen=True)
class Violation:
    module: str
    rule: str
    reason: str


def imports_of(source: str) -> set[str]:
    found: set[str] = set()
    for node in ast.walk(ast.parse(source)):
        if isinstance(node, ast.Import):
            found.update(a.name for a in node.names)
        elif isinstance(node, ast.ImportFrom):
            module = node.module or ""
            if node.level > 0:
                module = f"uh.{module}" if module else "uh"
            found.add(module)
            if module == "uh":
                found.update(f"uh.{a.name}" for a in node.names)
    return found


def check(sources: dict[str, str], layers: tuple[Layer, ...]) -> list[Violation]:
    rank = {m: i for i, layer in enumerate(layers) for m in layer.modules}
    graph: dict[str, set[str]] = {}
    out: list[Violation] = []
    for module, source in sources.items():
        if module not in rank:
            out.append(
                Violation(module, "unlisted module", "add it to LAYERS in this test")
            )
            continue
        graph[module] = set()
        for imp in imports_of(source):
            top = imp.split(".")[0]
            if rank[module] == 0 and top in DOMAIN_FORBIDDEN:
                out.append(
                    Violation(module, f"domain imports {top}", DOMAIN_FORBIDDEN[top])
                )
            if top == "uh" and "." in imp:
                target = imp.split(".")[1]
                graph[module].add(target)
                if target in rank and rank[target] > rank[module]:
                    reason = "dependencies point inward only"
                    out.append(
                        Violation(
                            module, f"{module} imports higher layer {target}", reason
                        )
                    )
    for module in sorted(rank):
        if module not in sources:
            out.append(
                Violation(module, "listed module has no file", "remove it from LAYERS")
            )
    out += cycles(graph)
    return out


def cycles(graph: dict[str, set[str]]) -> list[Violation]:
    out: list[Violation] = []

    def walk(node: str, path: list[str]) -> None:
        if node in path:
            ring = " -> ".join([*path[path.index(node) :], node])
            out.append(
                Violation(node, f"import cycle {ring}", "no import cycles inside uh")
            )
            return
        for nxt in sorted(graph.get(node, ())):
            walk(nxt, [*path, node])

    for start in sorted(graph):
        walk(start, [])
    return out[:1]


def read_tree() -> dict[str, str]:
    return {p.stem: p.read_text() for p in UH.glob("*.py") if p.stem != "__init__"}


def test_uh_follows_the_layer_table() -> None:
    violations = check(read_tree(), LAYERS)
    assert not violations, "\n".join(
        f"{v.module}: {v.rule} ({v.reason})" for v in violations
    )


SAMPLE = (Layer("domain", ("a", "b")), Layer("adapters", ("store",)))


def test_domain_may_not_import_io() -> None:
    (v,) = check({"a": "import pathlib", "b": "", "store": ""}, SAMPLE)
    assert v.rule == "domain imports pathlib"
    assert "no I/O" in v.reason


def test_domain_may_not_import_adapters() -> None:
    (v,) = check({"a": "from uh.store import X", "b": "", "store": ""}, SAMPLE)
    assert v.rule == "a imports higher layer store"


def test_from_package_import_is_checked_too() -> None:
    (v,) = check({"a": "from uh import store", "b": "", "store": ""}, SAMPLE)
    assert v.rule == "a imports higher layer store"


def test_adapters_may_import_domain() -> None:
    assert check({"a": "", "b": "", "store": "from uh.a import X"}, SAMPLE) == []


def test_import_cycles_are_rejected() -> None:
    (v,) = check({"a": "import uh.b", "b": "import uh.a", "store": ""}, SAMPLE)
    assert v.rule.startswith("import cycle")


def test_every_module_is_in_the_table() -> None:
    (v,) = check({"a": "", "b": "", "store": "", "new": ""}, SAMPLE)
    assert v.rule == "unlisted module"


def test_every_listed_module_has_a_file() -> None:
    (v,) = check({"a": "", "b": ""}, SAMPLE)
    assert v.rule == "listed module has no file"


def test_relative_imports_are_checked() -> None:
    (v,) = check({"a": "from . import store", "b": "", "store": ""}, SAMPLE)
    assert v.rule == "a imports higher layer store"
    (v,) = check({"a": "from .store import X", "b": "", "store": ""}, SAMPLE)
    assert v.rule == "a imports higher layer store"


def test_domain_may_not_import_other_io_modules() -> None:
    (v,) = check({"a": "import shutil", "b": "", "store": ""}, SAMPLE)
    assert v.rule == "domain imports shutil"
