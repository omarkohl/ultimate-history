import json
import os
import sys
import urllib.request
from urllib.parse import urlparse


def main() -> int:
    host = urlparse(os.environ.get("UH_PUBLIC_URL", "")).netloc
    port = os.environ.get("UH_PORT") or "8765"
    request = urllib.request.Request(
        f"http://127.0.0.1:{port}/api/status", headers={"Host": host}
    )
    try:
        with urllib.request.urlopen(request, timeout=5) as response:
            return 0 if json.load(response)["files_valid"] else 1
    except (OSError, ValueError):
        return 1


if __name__ == "__main__":
    sys.exit(main())
