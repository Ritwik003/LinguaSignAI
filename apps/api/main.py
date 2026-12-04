"""FastAPI service that classifies MediaPipe hand landmarks into ASL fingerspelling letters.

Landmark extraction happens in the browser, so this service never receives video frames --
only 21 (x, y, z) points per frame.
"""

import json
import os
from contextlib import asynccontextmanager
from pathlib import Path

import numpy as np
from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from apps.api.calibration import CalibrationStore
from apps.api.stabilizer import Stabilizer
from apps.api.suggestions import suggest
from shared.landmarks import FEATURE_DIM, normalize_landmarks

MODEL_DIR = Path(__file__).resolve().parents[2] / "models"
MODEL_PATH = MODEL_DIR / "asl_landmark_mlp.keras"
LABELS_PATH = MODEL_DIR / "labels.json"

calibration = CalibrationStore(MODEL_DIR / "calibration.json")

state: dict = {"model": None, "labels": [], "specialists": {}}

# Real webcam confidence sits well below what the Kaggle test split suggests, so this is tunable
# without a code change: set SIGNSCRIBE_MIN_CONFIDENCE to trade false commits against misses.
MIN_CONFIDENCE = float(os.environ.get("SIGNSCRIBE_MIN_CONFIDENCE", "0.60"))


@asynccontextmanager
async def lifespan(_: FastAPI):
    if MODEL_PATH.exists() and LABELS_PATH.exists():
        import tensorflow as tf

        state["model"] = tf.keras.models.load_model(MODEL_PATH)
        state["labels"] = json.loads(LABELS_PATH.read_text())
        outputs = state["model"].output_shape[-1]
        if outputs != len(state["labels"]):
            raise RuntimeError(
                f"Model has {outputs} outputs but labels.json lists {len(state['labels'])}."
            )
        print(f"Loaded model with {outputs} classes: {state['labels']}")

        manifest = MODEL_DIR / "specialists.json"
        if manifest.exists():
            for entry in json.loads(manifest.read_text()):
                specialist = tf.keras.models.load_model(
                    MODEL_DIR / "specialists" / f"{entry['name']}.keras"
                )
                for letter in entry["letters"]:
                    state["specialists"][letter] = (specialist, entry["letters"])
            print(f"Loaded specialists for: {sorted(state['specialists'])}")
    else:
        print(f"No model at {MODEL_PATH} yet - run ml/train.py. Serving in degraded mode.")
    yield


app = FastAPI(title="SignScribe API", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class SampleIn(BaseModel):
    letter: str
    landmarks: list[float]
    handedness: str | None = None


@app.get("/health")
def health():
    return {
        "status": "ok",
        "model_loaded": state["model"] is not None,
        "labels": state["labels"],
        "calibration": calibration.counts(),
        "calibrated": calibration.active,
    }


@app.get("/calibration")
def read_calibration():
    return {"counts": calibration.counts(), "active": calibration.active}


@app.post("/calibration/sample")
def add_calibration_sample(body: SampleIn):
    if len(body.landmarks) != FEATURE_DIM:
        raise HTTPException(400, f"expected {FEATURE_DIM} landmark values")
    features = normalize_landmarks(body.landmarks, mirror=body.handedness == "Left")
    calibration.add(body.letter.upper(), features)
    return {"counts": calibration.counts(), "active": calibration.active}


@app.delete("/calibration")
def clear_calibration(letter: str | None = None):
    calibration.clear(letter.upper() if letter else None)
    return {"counts": calibration.counts(), "active": calibration.active}


def classify(
    landmarks, handedness: str | None, allow_calibration: bool = True
) -> tuple[list[dict], str]:
    """Returns the top 3 candidates (most likely first) and which model produced them."""
    # The training set is ~95% right hands; an unmirrored left hand scores 0/14 on it.
    features = normalize_landmarks(landmarks, mirror=handedness == "Left")

    # Samples recorded on this user's own hand beat the generic model outright, so they win.
    if allow_calibration and calibration.active:
        personalised = calibration.predict(features)
        if personalised:
            return personalised, "calibrated"

    # Calling the model directly avoids the large per-call overhead of .predict() on one sample.
    probs = state["model"](features[None, :], training=False).numpy()[0]
    labels = state["labels"]
    source = "base"

    # Second stage: one model spread over 26 letters under-weights the thumb differences that
    # separate M from N, so a specialist re-scores just that group when it is in play.
    entry = state["specialists"].get(labels[int(np.argmax(probs))])
    if entry:
        specialist, members = entry
        refined = specialist(features[None, :], training=False).numpy()[0]
        position = {label: i for i, label in enumerate(labels)}
        # Redistribute the group's existing probability mass so overall calibration survives.
        mass = sum(float(probs[position[m]]) for m in members)
        probs = probs.copy()
        for k, member in enumerate(members):
            probs[position[member]] = mass * float(refined[k])
        source = "cascade"

    order = np.argsort(probs)[::-1][:3]
    return [{"letter": labels[i], "confidence": float(probs[i])} for i in order], source


def build_payload(text: str, **extra) -> dict:
    trailing_word = text.split(" ")[-1] if text else ""
    return {
        "text": text,
        "suggestions": suggest(trailing_word),
        "threshold": MIN_CONFIDENCE,
        **extra,
    }


IDLE = {"letter": None, "confidence": 0.0, "top": [], "progress": 0.0, "committed": None}

# ~1.5s at 18fps. Long enough that the short gap used to separate a doubled letter (a full
# 8-frame stabiliser window, ~0.4s) never trips it, so dropping your hand between words is
# what ends a word — the same rhythm a person fingerspelling actually uses.
IDLE_FRAMES_FOR_SPACE = 27


@app.websocket("/ws/predict")
async def predict(ws: WebSocket):
    await ws.accept()
    stabilizer = Stabilizer(min_confidence=MIN_CONFIDENCE)
    text = ""
    idle_frames = 0

    try:
        while True:
            message = await ws.receive_json()

            action = message.get("action")
            if action == "clear":
                text = ""
                stabilizer.reset()
                await ws.send_json(build_payload(text, **IDLE))
                continue
            if action == "backspace":
                text = text[:-1]
                await ws.send_json(build_payload(text, **IDLE))
                continue
            if action == "space":
                if text and not text.endswith(" "):
                    text += " "
                stabilizer.reset()
                await ws.send_json(build_payload(text, **IDLE))
                continue
            if action == "accept":
                chosen = str(message.get("word", "")).strip().upper()
                if chosen:
                    words = text.split(" ")
                    words[-1] = chosen
                    text = " ".join(words) + " "
                    stabilizer.reset()
                await ws.send_json(build_payload(text, **IDLE))
                continue

            if state["model"] is None:
                await ws.send_json({"error": "model_not_loaded"})
                continue

            landmarks = message.get("landmarks")
            if not landmarks or len(landmarks) != FEATURE_DIM:
                stabilizer.push(None, 0.0)
                idle_frames += 1
                # Fires once on crossing the threshold, not every frame the hand stays away.
                if idle_frames == IDLE_FRAMES_FOR_SPACE and text and not text.endswith(" "):
                    text += " "
                await ws.send_json(build_payload(text, **IDLE))
                continue

            idle_frames = 0

            top, source = classify(
                landmarks,
                message.get("handedness"),
                allow_calibration=message.get("useCalibration", True),
            )
            label, confidence = top[0]["letter"], top[0]["confidence"]
            committed = stabilizer.push(label, confidence)

            if committed == "space":
                text += " "
            elif committed == "del":
                text = text[:-1]
            elif committed is not None:
                text += committed

            await ws.send_json(
                build_payload(
                    text,
                    letter=label,
                    confidence=confidence,
                    committed=committed,
                    top=top,
                    progress=stabilizer.progress,
                    source=source,
                )
            )
    except WebSocketDisconnect:
        pass
