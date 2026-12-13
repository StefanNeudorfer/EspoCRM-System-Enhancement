#!/usr/bin/env python3
"""Build the installable EspoCRM Extension Package (database-manager-<version>.zip)."""

from __future__ import annotations

import json
import os
import shutil
import zipfile
from pathlib import Path


def main() -> None:
    project_dir = Path(__file__).resolve().parent
    src_dir = project_dir / "src"
    manifest_path = src_dir / "manifest.json"

    if not manifest_path.is_file():
        raise FileNotFoundError(f"Missing manifest.json at {manifest_path}")

    with manifest_path.open("r", encoding="utf-8") as f:
        manifest = json.load(f)

    version = str(manifest["version"])
    package_name = f"database-manager-{version}.zip"

    dist_dir = project_dir / "dist"
    dist_dir.mkdir(parents=True, exist_ok=True)
    dist_zip = dist_dir / package_name
    root_zip = project_dir / package_name

    # Remove older built database-manager-*.zip versions in dist/ and project root.
    for old_dir in (dist_dir, project_dir):
        for old_zip in old_dir.glob("database-manager-*.zip"):
            old_zip.unlink()

    # Validate every JSON file inside src/ before packaging.
    for json_file in sorted(src_dir.rglob("*.json")):
        with json_file.open("r", encoding="utf-8") as jf:
            json.load(jf)

    file_count = 0
    with zipfile.ZipFile(dist_zip, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for path in sorted(src_dir.rglob("*")):
            rel = path.relative_to(src_dir).as_posix()
            if rel.startswith(".") or "/." in rel:
                continue

            if path.is_dir():
                info = zipfile.ZipInfo(rel.rstrip("/") + "/")
                info.external_attr = (0o755 << 16) | 0x10
                zf.writestr(info, b"")
            elif path.is_file():
                data = path.read_bytes()
                info = zipfile.ZipInfo(rel)
                info.compress_type = zipfile.ZIP_DEFLATED
                info.external_attr = (0o644 << 16)
                zf.writestr(info, data)
                file_count += 1

    shutil.copy2(dist_zip, root_zip)
    size_bytes = os.path.getsize(dist_zip)
    print(f"Built {package_name}: {file_count} files, {size_bytes} bytes")
    print(f"  -> {dist_zip}")
    print(f"  -> {root_zip}")


if __name__ == "__main__":
    main()
