"""Run all checks of `web/` or `site/`; install packages only if they changed."""

import sys
from pathlib import Path

from uh.app import ensure_dependencies, run_npm


def check_web(web: Path) -> None:
    ensure_dependencies(web)
    run_npm(web, "run", "check")


if __name__ == "__main__":
    check_web(Path(__file__).resolve().parent.parent / sys.argv[1])
