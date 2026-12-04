# SignScribe — ASL Fingerspelling Tutor & Translator

Real-time recognition of the **ASL manual alphabet** from a webcam, plus a text→fingerspelling
player. Hand tracking runs in the browser; the video feed never leaves the machine.

> **Scope, stated honestly:** this recognises fingerspelling — the 26-letter manual alphabet.
> That is one component of ASL, not the language. Real ASL has its own grammar, motion-based
> signs, and meaning carried by facial expression. This is a tool for practising fingerspelling,
> not for interpreting conversations.

---

## Requirements

| | |
|---|---|
| **Python** | 3.10 – 3.12 (TensorFlow has no 3.13/3.14 wheels) |
| **Node.js** | 20 or newer |
| **Browser** | Chrome, Edge or Brave, with a webcam |

---

## Setup

```bash
# 1. Backend
python -m venv .venv
.venv\Scripts\activate            # Windows
# source .venv/bin/activate       # macOS / Linux
pip install -r apps/api/requirements.txt

# 2. Frontend
cd apps/web
npm install
cd ../..
```

The MediaPipe model and WASM runtime ship inside the archive, so no extra download is needed.
If `apps/web/public/wasm/` or `apps/web/public/models/` is ever missing, restore them with:

```bash
cd apps/web && npm run setup:assets
```

---

## Running

Two terminals, both from the repository root.

```bash
# Terminal 1 — API on :8000
.venv\Scripts\activate
python -m uvicorn apps.api.main:app --port 8000
```

```bash
# Terminal 2 — web on :3000
cd apps/web
npm run dev
```

Open **http://localhost:3000** and allow camera access.

The header badge should read **Model connected**. If it says *Backend offline*, terminal 1 is
not running. The API does **not** hot-reload — restart it after changing any Python file.

---

## Using it

| Tab | What it does |
|---|---|
| **Learn** | Shows a target letter and grades your handshape live. |
| **Translate** | Transcribes fingerspelling to text, with word suggestions. |
| **Text → Sign** | Plays any text back as a fingerspelling animation. |
| **Calibrate** | Records samples of *your* hand to personalise recognition. |

**Spaces in Translate:** drop your hand out of frame for ~1.5 s to end a word, or press
*Add space*. A shorter pause (~0.4 s) is what lets a doubled letter register, e.g. the `LL`
in `HELLO`.

**Calibrate is the single biggest accuracy win.** The base model was trained on one person's
hand in one room, so it transfers poorly to a different camera and hand. Recording ~15 samples
of a letter makes that letter dramatically more reliable for you. Hold *only* that letter while
recording — samples captured while changing handshape poison the class. Letters you have not
taught keep using the base model, so partial calibration is safe.

---

## How it works

```
webcam → MediaPipe Hands (in browser) → 21 landmarks (63 floats)
       → WebSocket → FastAPI
       → handedness mirroring → MLP → cascade specialist → your calibration
       → temporal stabiliser → text
```

Only 63 floats per frame cross the network — never video.

Four layers sit between landmarks and a letter:

1. **Handedness mirroring** — the training set is ~95% right hands; an unmirrored left hand
   scored 0/14 before this.
2. **Base MLP** — 63 inputs → 26 letters, 98% on a held-out split.
3. **Cascade specialists** — dedicated models re-score the pairs the base model confuses
   (C/F, P/Q, M/N, R/U). M/N improved 90.6% → 93.8%.
4. **Calibration** — KNN over your own recorded samples; abstains when nothing you taught
   resembles the current hand, so the base model still answers for untaught letters.

A **temporal stabiliser** then requires a letter to hold a confident majority of recent frames
before committing it, which is what stops the output flickering.

---

## Retraining (optional)

Only needed to change the model. Requires the
[Kaggle ASL Alphabet dataset](https://www.kaggle.com/datasets/grassknoted/asl-alphabet) (~1 GB).

```bash
pip install -r ml/requirements.txt
python ml/prepare_dataset.py --src archive.zip --per-class 500   # reads the zip directly
python ml/train.py
python ml/train_specialists.py
```

`ml/data/landmarks.csv` is included in the archive, so `train.py` and `train_specialists.py`
can be re-run **without** downloading the dataset. Only `prepare_dataset.py` needs it.

---

## Known limitations

- **`space` and `del` are not trained.** The model has 26 letters. Spaces come from the pause
  gesture or the button.
- **`J` and `Z` are traced in the air.** A static-handshape model cannot judge them, so they
  are excluded from graded practice.
- **Reported accuracy overstates real use.** 98% is on held-out images from the same recording
  session as training — same hand, same room, same camera. Expect noticeably lower on a live
  webcam until you calibrate.
- **Closed-fist letters are hardest.** A, M, N, S and T differ only by thumb position.

---

## Layout

```
apps/api/     FastAPI service — classifier, stabiliser, calibration store
apps/web/     Next.js frontend
shared/       landmark encoding used by BOTH training and inference
ml/           dataset extraction and training scripts
models/       trained model + labels.json  (required — ships with the archive)
```

`shared/landmarks.py` is deliberately shared: the predecessor project stored raw coordinates at
training time but normalised differently at inference, which silently ruined its model.

---

## Credits

Built on top of [rhkrohan/LinguaSignAI](https://github.com/rhkrohan/LinguaSignAI) by Muhammad Rohan Khan,
whose original notebooks (`hand_landmark_model/`, `transfer_learning_model/`) are kept in this repository's history.
The full-stack app (`apps/`), shared landmark encoding (`shared/`), training pipeline (`ml/`), cascade specialists,
calibration and temporal stabiliser were added by [Ritwik Kumar](https://github.com/Ritwik003).
Training data: [Kaggle ASL Alphabet dataset](https://www.kaggle.com/datasets/grassknoted/asl-alphabet).
