"""Run with Python, Pillow, Playwright and Chrome. Use --check to compare decoded pixels."""
import argparse
from io import BytesIO
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

PUBLIC = Path(__file__).resolve().parents[1] / "public"
SIZES = {
    48: ["favicon-48x48"],
    96: ["favicon-96x96"],
    144: ["android-chrome-144x144", "android-chrome-dqai-144x144",
          "android-chrome-ring-144x144", "dinqorai-logo-144", "dinqorai-logo-144x144",
          "logo-dqai-air-144", "logo-dqai-glass-144", "logo-dqai-stack-144"],
    180: ["apple-touch-icon"],
    192: ["android-chrome-192x192", "assets/workspace/workspace-logo"],
    512: ["android-chrome-512x512", "favicon", "logo-512"],
    1024: ["og-image", "twitter-image"],
}
ICO = [(16, 16), (32, 32), (48, 48)]


def render(source):
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome")
        page = browser.new_page(viewport={"width": 2048, "height": 2048})
        page.set_content('<body style="margin:0">' + source.decode())
        master = Image.open(BytesIO(page.screenshot(omit_background=True))).convert("RGBA")
        browser.close()
    return {n: master.resize((n, n), Image.Resampling.LANCZOS)
            for n in set(SIZES) | {w for w, _ in ICO}}


def verify(image, expected, name):
    if image.size != expected.size or image.convert("RGBA").tobytes() != expected.tobytes():
        raise ValueError(f"{name} differs from lyraora-logo.svg at {expected.size}")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    check = parser.parse_args().check
    source = (PUBLIC / "lyraora-logo.svg").read_bytes()
    images = render(source)
    for name in ["workspace-logo.svg", "sidebar-icons/dinqorai.svg", "sidebar-icons/dinqorai-active.svg"]:
        path = PUBLIC / "assets/workspace" / name
        if not check:
            path.write_bytes(source)
        if path.read_text() != (PUBLIC / "lyraora-logo.svg").read_text():
            raise ValueError(name)
    for size, names in SIZES.items():
        for name in names:
            path = PUBLIC / (name + ".png")
            if not check:
                images[size].save(path)
            with Image.open(path) as image:
                verify(image, images[size], name)
    path = PUBLIC / "favicon.ico"
    if not check:
        images[48].save(path, sizes=ICO, append_images=[images[16], images[32]])
    with Image.open(path) as icon:
        if icon.ico.sizes() != set(ICO):
            raise ValueError("Unexpected favicon.ico sizes")
        for size in ICO:
            verify(icon.ico.getimage(size), images[size[0]], path)
    print("All brand icons match lyraora-logo.svg")


if __name__ == "__main__":
    main()
