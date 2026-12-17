import hashlib
import os
from pathlib import Path
import zipfile


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT.parent / f"{ROOT.name}.zip"
MANIFEST = ROOT / "SHA256_MANIFEST.txt"
IGNORED = {"__pycache__", ".pytest_cache"}


def project_files(include_manifest=False):
    files = []
    for path in ROOT.rglob("*"):
        if not path.is_file() or (path == MANIFEST and not include_manifest):
            continue
        if any(part in IGNORED for part in path.relative_to(ROOT).parts):
            continue
        if path.suffix.lower() in {".pyc", ".pyo"}:
            continue
        files.append(path)
    return sorted(files, key=lambda item: item.relative_to(ROOT).as_posix().casefold())


def sha256(path):
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def package():
    files = project_files()
    entries = [f"{sha256(path)}  {path.relative_to(ROOT).as_posix()}" for path in files]
    MANIFEST.write_text("\n".join(entries) + "\n", encoding="utf-8", newline="\n")
    files = project_files(include_manifest=True)
    temporary = OUTPUT.with_suffix(".zip.tmp")
    if temporary.exists():
        temporary.unlink()
    try:
        with zipfile.ZipFile(temporary, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
            for path in files:
                archive.write(path, f"{ROOT.name}/{path.relative_to(ROOT).as_posix()}")
        with zipfile.ZipFile(temporary, "r") as archive:
            damaged = archive.testzip()
            if damaged:
                raise RuntimeError(f"Archive integrity check failed at {damaged}")
            names = archive.namelist()
            if len(names) != len(files) or any(not name.startswith(ROOT.name + "/") for name in names):
                raise RuntimeError("Archive entry set is incomplete or escapes the project folder")
            if f"{ROOT.name}/{MANIFEST.name}" not in names:
                raise RuntimeError("Archive does not contain its SHA-256 manifest")
        os.replace(temporary, OUTPUT)
    except BaseException:
        if temporary.exists():
            temporary.unlink()
        raise
    print(f"Files: {len(files)}")
    print(f"Archive: {OUTPUT}")
    print(f"Archive SHA-256: {sha256(OUTPUT)}")


if __name__ == "__main__":
    package()
