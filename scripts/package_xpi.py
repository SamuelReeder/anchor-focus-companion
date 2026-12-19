"""
Package Anchor into a clean .xpi / .zip bundle ready for Zen / Firefox installation.
"""
import os
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "dist")
INCLUDE_PATHS = ["manifest.json", "icons", "src"]


def package():
    os.makedirs(OUT_DIR, exist_ok=True)
    xpi_path = os.path.join(OUT_DIR, "anchor-zen-firefox.xpi")
    with zipfile.ZipFile(xpi_path, "w", zipfile.ZIP_DEFLATED) as zf:
        for rel in INCLUDE_PATHS:
            full = os.path.join(ROOT, rel)
            if os.path.isfile(full):
                zf.write(full, rel)
            elif os.path.isdir(full):
                for dirpath, _, filenames in os.walk(full):
                    for fn in filenames:
                        fp = os.path.join(dirpath, fn)
                        arcname = os.path.relpath(fp, ROOT).replace("\\", "/")
                        zf.write(fp, arcname)
    print(f"Packaged: {xpi_path}")


if __name__ == "__main__":
    package()
