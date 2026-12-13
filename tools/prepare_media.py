"""Turn the raw shots in ../Shots into web-ready media for the frontend.

Usage:  python tools/prepare_media.py
Output: frontend/public/media/{photos,video}/ + frontend/src/data/media-manifest.json

- Photos become WebP at two widths (1600 and 800).
- "Still frames" triptychs (3 stacked 2.4:1 frames) are split into separate frames.
- Videos are re-encoded to muted H.264 with faststart and get a poster frame.
"""
from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
SHOTS = ROOT / "Shots"
OUT = ROOT / "frontend" / "public" / "media"
MANIFEST = ROOT / "frontend" / "src" / "data" / "media-manifest.json"

LARGE, SMALL, QUALITY = 1600, 800, 78

# source filename stem -> list of output ids (one id, or three for a triptych)
PHOTOS: dict[str, list[str]] = {
    "For ever and ever 🕊(JPG).jpg": ["ridge-walker"],
    "For ever and ever 🕊(JPG)_1.jpg": ["hill-para"],
    "For ever and ever 🕊(JPG)_2.jpg": ["canopy-window"],
    "For ever and ever 🕊(JPG)_4.jpg": ["cloud-sea"],
    "Middle of nowhere(JPG).jpg": ["char-machang"],
    "Middle of nowhere(JPG)_1.jpg": ["char-buffalo"],
    "Middle of nowhere(JPG)_2.jpg": ["char-herder"],
    "Middle of nowhere(JPG)_3.jpg": ["char-golden-edge"],
    "Real life straw hat...__He is my friend Lal Cross__Eyes__Keny(JPG).jpg": ["straw-hat"],
    "Real life straw hat...__He is my friend Lal Cross__Eyes__Keny(JPG)_1.jpg": ["hill-elder"],
    "Real life straw hat...__He is my friend Lal Cross__Eyes__Keny(JPG)_2.jpg": ["para-girl"],
    "Real life straw hat...__He is my friend Lal Cross__Eyes__Keny(JPG)_3.jpg": ["para-boy"],
    "Still frames from my video clips(JPG).jpg": ["dusk-1", "dusk-2", "dusk-3"],
    "Still frames from my video clips(JPG)_1.jpg": ["mudflat-1", "mudflat-2", "mudflat-3"],
    "Still frames from my video clips(JPG)_2.jpg": ["boats-1", "boats-2", "boats-3"],
    "Still frames from my video clips(JPG)_3.jpg": ["boatmen-1", "boatmen-2", "boatmen-3"],
    "Still frames from my video clips(JPG)_4.jpg": ["launch-1", "launch-2", "launch-3"],
    "Still frames from my video clips(JPG)_5.jpg": ["kids-1", "kids-2", "kids-3"],
    "Still frames from my video clips(JPG)_6.jpg": ["night-train-1", "night-train-2", "night-train-3"],
}

VIDEOS = {
    "Travel through the earth and observe how He began creation___cinematic _bandarban(MP4).mp4": ("bandarban-falls", 3.0),
    "Life is so unpredictable(MP4).mp4": ("night-trail", 9.0),
}


def save_webp(img: Image.Image, base: Path) -> tuple[int, int]:
    """Save LARGE and SMALL WebP variants; return the large size."""
    big = img.copy()
    big.thumbnail((LARGE, LARGE * 2))
    big.save(base.with_suffix(".webp"), "WEBP", quality=QUALITY, method=6)
    small = img.copy()
    small.thumbnail((SMALL, SMALL * 2))
    small.save(base.parent / f"{base.name}-sm.webp", "WEBP", quality=QUALITY, method=6)
    return big.size


def split_triptych(img: Image.Image) -> list[Image.Image]:
    w, h = img.size
    step = h / 3
    return [img.crop((0, round(i * step) + 2, w, round((i + 1) * step) - 2)) for i in range(3)]


def process_photos() -> list[dict]:
    out_dir = OUT / "photos"
    out_dir.mkdir(parents=True, exist_ok=True)
    entries = []
    for stem, ids in PHOTOS.items():
        src = SHOTS / f"{stem}.jpeg"
        if not src.exists():
            sys.exit(f"missing source photo: {src.name}")
        img = ImageOps.exif_transpose(Image.open(src)).convert("RGB")
        parts = split_triptych(img) if len(ids) == 3 else [img]
        for pid, part in zip(ids, parts):
            w, h = save_webp(part, out_dir / pid)
            entries.append({
                "id": pid,
                "kind": "photo",
                "src": f"/media/photos/{pid}.webp",
                "srcSmall": f"/media/photos/{pid}-sm.webp",
                "w": w,
                "h": h,
            })
    return entries


def run(cmd: list[str]) -> None:
    result = subprocess.run(cmd, capture_output=True, text=True)
    if result.returncode != 0:
        sys.exit(f"ffmpeg failed: {result.stderr[-400:]}")


def process_videos() -> list[dict]:
    out_dir = OUT / "video"
    out_dir.mkdir(parents=True, exist_ok=True)
    entries = []
    for name, (vid, poster_at) in VIDEOS.items():
        src = SHOTS / name
        mp4 = out_dir / f"{vid}.mp4"
        poster = out_dir / f"{vid}-poster.jpg"
        run(["ffmpeg", "-v", "error", "-y", "-i", str(src), "-an",
             "-vf", "scale=1280:-2", "-c:v", "libx264", "-crf", "27", "-preset", "slow",
             "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(mp4)])
        run(["ffmpeg", "-v", "error", "-y", "-ss", str(poster_at), "-i", str(src),
             "-frames:v", "1", "-q:v", "4", str(poster)])
        entries.append({
            "id": vid,
            "kind": "video",
            "src": f"/media/video/{vid}.mp4",
            "srcSmall": f"/media/video/{vid}-poster.jpg",
            "w": 1280,
            "h": 720,
        })
    return entries


def main() -> None:
    entries = process_photos() + process_videos()
    MANIFEST.parent.mkdir(parents=True, exist_ok=True)
    MANIFEST.write_text(json.dumps(entries, indent=2), encoding="utf-8")
    print(f"wrote {len(entries)} media entries -> {MANIFEST.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
