"""Landmark feature encoding shared by training and inference.

Training and serving MUST use this same function. The predecessor project stored raw
MediaPipe coordinates at training time but called an undefined normalizer at inference,
which is part of why its saved model was unusable.
"""

import numpy as np

NUM_LANDMARKS = 21
FEATURE_DIM = NUM_LANDMARKS * 3
WRIST = 0


def normalize_landmarks(landmarks, mirror: bool = False) -> np.ndarray:
    """Turn 21 (x, y, z) MediaPipe points into a translation- and scale-invariant 63-d vector.

    `mirror` reflects the hand left-right. The training set is ~95% right hands, and a left hand
    scores 0/14 against it while reporting high confidence, so left hands must be mirrored into
    the right-handed frame before classification.
    """
    points = np.asarray(landmarks, dtype=np.float32).reshape(NUM_LANDMARKS, 3)
    points = points - points[WRIST]
    if mirror:
        points[:, 0] = -points[:, 0]
    scale = np.abs(points).max()
    if scale > 0:
        points = points / scale
    return points.reshape(FEATURE_DIM)
