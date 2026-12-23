"""Build or verify the downloadable extension against the sibling Workers source."""
import argparse
from io import BytesIO
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

root = Path(__file__).resolve().parents[1]
source = root.parent / "xander-lab-backend/workers/browser-extension"
output = root / "public/downloads/lyraora-platform-connector.zip"
parser = argparse.ArgumentParser()
parser.add_argument("--check", action="store_true")
args = parser.parse_args()
files = [source / name for name in (
    "manifest.json", "background.js", "config.js", "content-bridge.js",
    "popup.html", "popup.js", "popup.css", "board.js", "wechat-profile.js",
)]
for pattern in ("adapters/*.js", "icons/*.png", "icons/platforms/*.svg"):
    files.extend(source.glob(pattern))

archive = BytesIO()
with ZipFile(archive, "w") as package:
    for path in sorted(files):
        data = path.read_bytes()
        if path.suffix != ".png":
            data = data.replace(b"\r\n", b"\n")
        package.writestr(ZipInfo(path.relative_to(source).as_posix()), data, ZIP_DEFLATED)
if args.check:
    if archive.getvalue() != output.read_bytes():
        raise SystemExit("Connector package is stale. Run python scripts/package-connector.py")
else:
    output.write_bytes(archive.getvalue())
