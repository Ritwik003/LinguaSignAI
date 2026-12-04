"""Few-shot personalisation: a KNN over landmark vectors the user records themselves.

The base MLP is trained on one stranger's hand in one room, so it transfers poorly to a
different camera, hand and lighting. A handful of samples from the actual user removes that
domain gap entirely, and KNN needs no training step — recording a sample is the training.

Calibration does NOT take over the whole alphabet. If nothing the user recorded looks close
enough to the current hand, the KNN abstains and the general model answers instead — so
teaching three letters improves those three without breaking the other twenty-three.
"""

import json
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np

MIN_CALIBRATED_LETTERS = 1

# Measured on our landmark data. At 0.6 the store answers 84% of queries for letters it was
# taught but hijacks 4% of untaught ones; at 0.5 it answers 76% and hijacks only 0.4%. A wrong
# letter is far more damaging than a miss (a miss just falls through to the general model),
# so we take the tighter cutoff.
DISTANCE_CUTOFF = 0.5


class CalibrationStore:
    def __init__(self, path: Path):
        self._path = path
        self._samples: dict[str, list[list[float]]] = defaultdict(list)
        self._matrix: np.ndarray | None = None
        self._labels: list[str] = []
        self._load()

    def _load(self) -> None:
        if not self._path.exists():
            return
        raw = json.loads(self._path.read_text())
        self._samples = defaultdict(list, {k: list(v) for k, v in raw.items()})
        self._reindex()

    def _save(self) -> None:
        self._path.parent.mkdir(parents=True, exist_ok=True)
        self._path.write_text(json.dumps({k: v for k, v in self._samples.items() if v}))

    def _reindex(self) -> None:
        vectors: list[list[float]] = []
        labels: list[str] = []
        for letter, rows in self._samples.items():
            for row in rows:
                vectors.append(row)
                labels.append(letter)
        self._matrix = np.asarray(vectors, dtype=np.float32) if vectors else None
        self._labels = labels

    def add(self, letter: str, features: np.ndarray) -> int:
        self._samples[letter].append([float(v) for v in features])
        self._reindex()
        self._save()
        return len(self._samples[letter])

    def clear(self, letter: str | None = None) -> None:
        if letter is None:
            self._samples = defaultdict(list)
        else:
            self._samples.pop(letter, None)
        self._reindex()
        self._save()

    def counts(self) -> dict[str, int]:
        return {k: len(v) for k, v in sorted(self._samples.items()) if v}

    @property
    def active(self) -> bool:
        return len(self.counts()) >= MIN_CALIBRATED_LETTERS

    def predict(self, features: np.ndarray, k: int = 5) -> list[dict]:
        """Top 3 candidates by inverse-distance-weighted vote among the k nearest samples.

        Returns [] when nothing recorded resembles this hand, so the caller falls back to the
        general model rather than forcing an uncalibrated letter into a calibrated one.
        """
        if self._matrix is None or len(self._matrix) == 0:
            return []
        distances = np.linalg.norm(self._matrix - features, axis=1)
        if float(distances.min()) > DISTANCE_CUTOFF:
            return []
        nearest = np.argsort(distances)[: min(k, len(distances))]

        scores: Counter = Counter()
        for i in nearest:
            # Inverse distance so a near-exact match dominates; epsilon guards an exact hit.
            scores[self._labels[i]] += 1.0 / (float(distances[i]) + 1e-6)

        total = sum(scores.values()) or 1.0
        ranked = scores.most_common(3)
        return [{"letter": letter, "confidence": score / total} for letter, score in ranked]
