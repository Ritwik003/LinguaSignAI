"""Turns noisy per-frame predictions into committed characters."""

from collections import Counter, deque


class Stabilizer:
    """Commits a label only once it wins a majority of recent frames.

    Raw per-frame argmax flickers badly on a live camera. A letter is committed only when it
    holds a confident majority of the window, and not again until the hand visibly resets to
    idle or the cooldown lapses -- otherwise holding one handshape emits it dozens of times.
    """

    def __init__(
        self,
        window: int = 8,
        min_agreement: int = 6,
        min_confidence: float = 0.80,
        cooldown: int = 10,
        idle_label: str = "nothing",
    ):
        self._votes: deque = deque(maxlen=window)
        self._min_agreement = min_agreement
        self._min_confidence = min_confidence
        self._cooldown = cooldown
        self._idle_label = idle_label
        self._frames_since_commit = cooldown
        self._last: str | None = None

    def push(self, label: str | None, confidence: float) -> str | None:
        """Feed one frame. Returns a committed label, or None."""
        self._frames_since_commit += 1
        self._votes.append(label if confidence >= self._min_confidence else None)

        # A full window with no confident frame means the hand left or relaxed. That idle gap is
        # what makes a doubled letter (the "LL" in HELLO) expressible; without it the repeat
        # guard below would block the second one forever.
        if len(self._votes) == self._votes.maxlen and not any(self._votes):
            self._last = None
            return None

        winner = self._winner()
        if winner is None:
            return None

        if winner == self._idle_label:
            self._last = None
            return None

        if winner == self._last or self._frames_since_commit < self._cooldown:
            return None

        self._votes.clear()
        self._frames_since_commit = 0
        self._last = winner
        return winner

    @property
    def progress(self) -> float:
        """How close the leading label is to being committed, 0..1 — drives the UI bar."""
        confident = [v for v in self._votes if v is not None]
        if not confident:
            return 0.0
        _, count = Counter(confident).most_common(1)[0]
        return min(count / self._min_agreement, 1.0)

    def reset(self) -> None:
        self._votes.clear()
        self._last = None
        self._frames_since_commit = self._cooldown

    def _winner(self) -> str | None:
        confident = [v for v in self._votes if v is not None]
        if not confident:
            return None
        label, count = Counter(confident).most_common(1)[0]
        return label if count >= self._min_agreement else None
