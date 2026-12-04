"""Extract MediaPipe hand landmarks from an ASL alphabet dataset into a CSV.

Accepts either a directory of class subfolders or the Kaggle archive.zip directly — reading
from the zip avoids unpacking 87k small files, which Windows does very slowly.

Uses the same hand_landmarker.task the browser loads, so the features seen at training time
match the ones produced at inference time.

Stores RAW landmark coordinates; normalization happens in ml/train.py via shared.landmarks so
the encoding can change without repeating this slow step.
"""

import argparse
import csv
import random
import sys
from collections import defaultdict
from pathlib import Path
from zipfile import ZipFile

import cv2
import mediapipe as mp
import numpy as np
from mediapipe.tasks.python import BaseOptions
from mediapipe.tasks.python.vision import HandLandmarker, HandLandmarkerOptions, RunningMode

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from shared.landmarks import NUM_LANDMARKS  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_MODEL = ROOT / "apps" / "web" / "public" / "models" / "hand_landmarker.task"
IMAGE_SUFFIXES = {".jpg", ".jpeg", ".png"}


def parse_args():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--src", required=True, help="Class-subfolder directory, or a .zip")
    parser.add_argument("--out", default="ml/data/landmarks.csv")
    parser.add_argument("--per-class", type=int, default=500)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--model", default=str(DEFAULT_MODEL))
    parser.add_argument(
        "--subdir",
        default="asl_alphabet_train",
        help="Only zip entries whose path contains this are used (keeps the test split out)",
    )
    return parser.parse_args()


def main():
    args = parse_args()
    src = Path(args.src)
    model_path = Path(args.model)
    if not model_path.exists():
        raise SystemExit(
            f"Hand landmarker model not found at {model_path}.\n"
            "Run: cd apps/web && npm run setup:assets"
        )

    rng = random.Random(args.seed)
    archive: ZipFile | None = None

    if src.suffix.lower() == ".zip":
        archive = ZipFile(src)
        grouped: dict[str, list] = defaultdict(list)
        for info in archive.infolist():
            if info.is_dir():
                continue
            entry = Path(info.filename)
            if entry.suffix.lower() not in IMAGE_SUFFIXES:
                continue
            if args.subdir and args.subdir not in info.filename:
                continue
            grouped[entry.parent.name].append(info.filename)
        groups = dict(grouped)

        def read_bgr(key):
            buffer = np.frombuffer(archive.read(key), np.uint8)
            return cv2.imdecode(buffer, cv2.IMREAD_COLOR)

    elif src.is_dir():
        groups = {
            d.name: [p for p in d.iterdir() if p.suffix.lower() in IMAGE_SUFFIXES]
            for d in sorted(src.iterdir())
            if d.is_dir()
        }

        def read_bgr(key):
            return cv2.imread(str(key))

    else:
        raise SystemExit(f"--src must be a directory or a .zip file: {src}")

    groups = {k: v for k, v in groups.items() if v}
    if not groups:
        raise SystemExit(f"No images found under {src}")

    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)

    landmarker = HandLandmarker.create_from_options(
        HandLandmarkerOptions(
            base_options=BaseOptions(model_asset_path=str(model_path)),
            running_mode=RunningMode.IMAGE,
            num_hands=1,
            min_hand_detection_confidence=0.5,
        )
    )

    header = ["label"] + [f"lm_{i}_{a}" for i in range(NUM_LANDMARKS) for a in ("x", "y", "z")]
    stats: list[tuple[str, int, int]] = []
    written = 0

    print(f"{len(groups)} classes found; sampling up to {args.per_class} images each\n")

    with out.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.writer(handle)
        writer.writerow(header)

        for label in sorted(groups):
            keys = list(groups[label])
            rng.shuffle(keys)
            keys = keys[: args.per_class]

            detected = 0
            for key in keys:
                image = read_bgr(key)
                if image is None:
                    continue
                rgb = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
                result = landmarker.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb))
                if not result.hand_landmarks:
                    continue
                row = [label]
                for point in result.hand_landmarks[0]:
                    row.extend([point.x, point.y, point.z])
                writer.writerow(row)
                detected += 1

            written += detected
            stats.append((label, detected, len(keys)))
            rate = detected / len(keys) if keys else 0
            print(f"{label:>8}: {detected:4d}/{len(keys):4d} hands detected ({rate:5.1%})")

    landmarker.close()
    if archive:
        archive.close()

    print(f"\nWrote {written} rows to {out}")
    weak = [(n, d, t) for n, d, t in stats if t and d / t < 0.5]
    if weak:
        print("\nLow detection rate — these classes will be weak or unusable:")
        for name, d, t in weak:
            print(f"  {name:>8}: {d}/{t}")
        print("\n'nothing' scoring ~0 is expected: those images contain no hand.")


if __name__ == "__main__":
    main()
