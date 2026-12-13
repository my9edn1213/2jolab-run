#!/usr/bin/env python3
"""Generate Part 2 MP3 audio for the original question packs with edge-tts.

Reads public/content/part2-sample.json and, for every item whose audioUrl ends in
.mp3, speaks the item in Part 2 order:

    question -> pause -> "A." choice -> pause -> "B." choice -> pause -> "C." choice

The question and the responses use two different en-US voices, like the
original WAV items. The spoken words come straight from the manifest, so the
audio always matches the transcript and choices shown in the app.

Usage:
    pip install edge-tts   # ffmpeg must be on PATH
    python scripts/generate-audio-edge.py            # only missing files
    python scripts/generate-audio-edge.py --force    # regenerate every MP3 item
"""
import argparse
import asyncio
import json
import subprocess
import tempfile
from pathlib import Path

import edge_tts

ROOT = Path(__file__).resolve().parent.parent
MANIFEST = ROOT / "public" / "content" / "part2-sample.json"
PROMPT_VOICE = "en-US-GuyNeural"
RESPONSE_VOICE = "en-US-JennyNeural"
SAMPLE_RATE = 24000
PAUSE_AFTER_PROMPT = 0.9
PAUSE_AFTER_LABEL = 0.35
PAUSE_BETWEEN_CHOICES = 0.7


async def speak(text: str, voice: str, out: Path, attempts: int = 5) -> None:
    for attempt in range(1, attempts + 1):
        try:
            await edge_tts.Communicate(text, voice, rate="-5%").save(str(out))
            return
        except Exception:
            if attempt == attempts:
                raise
            await asyncio.sleep(2 * attempt)


def to_wav(src: Path, dst: Path) -> None:
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-i", str(src), "-ac", "1", "-ar", str(SAMPLE_RATE), str(dst)],
        check=True,
    )


def silence(seconds: float, dst: Path) -> None:
    subprocess.run(
        [
            "ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi",
            "-i", f"anullsrc=r={SAMPLE_RATE}:cl=mono", "-t", str(seconds), str(dst),
        ],
        check=True,
    )


async def build_item(item: dict, out_path: Path) -> None:
    with tempfile.TemporaryDirectory() as tmp_name:
        tmp = Path(tmp_name)
        parts = [(item["transcript"], PROMPT_VOICE, PAUSE_AFTER_PROMPT)]
        for i, label in enumerate("ABC"):
            parts.append((f"{label}.", RESPONSE_VOICE, PAUSE_AFTER_LABEL))
            parts.append((item["choices"][label], RESPONSE_VOICE, PAUSE_BETWEEN_CHOICES if i < 2 else 0))
        wavs = []
        for index, (text, voice, pause) in enumerate(parts):
            mp3 = tmp / f"{index}.mp3"
            wav = tmp / f"{index}.wav"
            await speak(text, voice, mp3)
            to_wav(mp3, wav)
            wavs.append(wav)
            if pause > 0:
                gap = tmp / f"{index}-gap.wav"
                silence(pause, gap)
                wavs.append(gap)
        listing = tmp / "list.txt"
        listing.write_text("".join(f"file '{w.as_posix()}'\n" for w in wavs), encoding="utf-8")
        out_path.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(
            [
                "ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(listing),
                "-ac", "1", "-ar", str(SAMPLE_RATE), "-codec:a", "libmp3lame", "-b:a", "48k", str(out_path),
            ],
            check=True,
        )


async def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--force", action="store_true", help="regenerate files that already exist")
    args = parser.parse_args()
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    for item in manifest["items"]:
        url = item["audioUrl"]
        if not url.endswith(".mp3"):
            continue
        out_path = ROOT / "public" / url.lstrip("/")
        if out_path.exists() and not args.force:
            continue
        await build_item(item, out_path)
        print(f"wrote {out_path.relative_to(ROOT)} ({out_path.stat().st_size} bytes)")


if __name__ == "__main__":
    asyncio.run(main())
