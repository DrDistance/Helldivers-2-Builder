#!/usr/bin/env python3
"""
Build, test, and package the Helldivers 2 Builder static site into release/hd2-builder-v{version}.zip.
"""

from __future__ import annotations

import json
import subprocess
import sys
import zipfile
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PKG_PATH = ROOT / "package.json"
CATALOG_PATH = ROOT / "src" / "data" / "catalog.json"
DIST_DIR = ROOT / "dist"
RELEASE_DIR = ROOT / "release"


def run_step(cmd: str) -> None:
    print(f">>> {cmd}")
    res = subprocess.run(cmd, cwd=ROOT, shell=True)
    if res.returncode != 0:
        sys.exit(res.returncode)


def main() -> int:
    pkg = json.loads(PKG_PATH.read_text(encoding="utf-8"))
    catalog = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    version = pkg["version"]
    data_version = (catalog.get("meta") or {}).get("dataVersion", "")

    run_step("pnpm exec tsc --noEmit")
    run_step("pnpm test")
    run_step("pnpm run build")

    version_json = DIST_DIR / "version.json"
    if not version_json.exists():
        version_json.write_text(
            json.dumps(
                {
                    "appVersion": version,
                    "dataVersion": data_version,
                    "builtAt": datetime.now(timezone.utc).isoformat(),
                },
                indent=2,
            ),
            encoding="utf-8",
        )

    RELEASE_DIR.mkdir(parents=True, exist_ok=True)
    zip_path = RELEASE_DIR / f"hd2-builder-v{version}.zip"
    file_count = 0
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        for file_path in sorted(DIST_DIR.rglob("*")):
            if file_path.is_file():
                zf.write(file_path, file_path.relative_to(DIST_DIR))
                file_count += 1

    size_mb = zip_path.stat().st_size / (1024 * 1024)
    print(f"Release packaged: {zip_path.relative_to(ROOT)} ({file_count} files, {size_mb:.2f} MB)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
