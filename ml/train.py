"""Train the landmark MLP and export it alongside its label mapping.

Writes models/asl_landmark_mlp.keras and models/labels.json together. The label file is not
optional -- a saved model whose class order is unknown is worthless.
"""

import argparse
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import tensorflow as tf
from sklearn.metrics import classification_report
from sklearn.model_selection import train_test_split

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from shared.landmarks import FEATURE_DIM, normalize_landmarks  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]


def parse_args():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--csv", default="ml/data/landmarks.csv")
    parser.add_argument("--out-dir", default="models")
    parser.add_argument("--epochs", type=int, default=120)
    parser.add_argument("--batch-size", type=int, default=64)
    parser.add_argument("--min-samples", type=int, default=20)
    return parser.parse_args()


def build_model(n_classes: int) -> tf.keras.Model:
    return tf.keras.Sequential(
        [
            tf.keras.layers.Input(shape=(FEATURE_DIM,)),
            tf.keras.layers.Dense(256, activation="relu"),
            tf.keras.layers.Dropout(0.3),
            tf.keras.layers.Dense(128, activation="relu"),
            tf.keras.layers.Dropout(0.3),
            tf.keras.layers.Dense(64, activation="relu"),
            tf.keras.layers.Dense(n_classes, activation="softmax"),
        ]
    )


def main():
    args = parse_args()
    csv_path = Path(args.csv)
    if not csv_path.exists():
        raise SystemExit(f"No landmark CSV at {csv_path}. Run ml/prepare_dataset.py first.")

    df = pd.read_csv(csv_path).dropna()
    if df.empty:
        raise SystemExit(f"{csv_path} has no usable rows.")

    counts = df["label"].value_counts()
    too_few = counts[counts < args.min_samples]
    if not too_few.empty:
        print(f"Dropping classes with <{args.min_samples} samples: {list(too_few.index)}")
        df = df[~df["label"].isin(too_few.index)]

    labels = sorted(df["label"].unique())
    label_to_index = {label: i for i, label in enumerate(labels)}

    raw = df.drop(columns=["label"]).to_numpy(dtype=np.float32)
    X = np.stack([normalize_landmarks(row) for row in raw])
    y = df["label"].map(label_to_index).to_numpy()

    print(f"{len(X)} samples across {len(labels)} classes: {labels}")

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y
    )

    model = build_model(len(labels))
    model.compile(
        optimizer=tf.keras.optimizers.Adam(1e-3),
        loss="sparse_categorical_crossentropy",
        metrics=["accuracy"],
    )
    model.fit(
        X_train,
        y_train,
        validation_data=(X_test, y_test),
        epochs=args.epochs,
        batch_size=args.batch_size,
        callbacks=[
            tf.keras.callbacks.EarlyStopping(
                monitor="val_accuracy", patience=15, restore_best_weights=True
            ),
            tf.keras.callbacks.ReduceLROnPlateau(monitor="val_loss", factor=0.5, patience=6),
        ],
        verbose=2,
    )

    preds = np.argmax(model.predict(X_test, verbose=0), axis=1)
    print("\n" + classification_report(y_test, preds, target_names=labels, zero_division=0))

    out_dir = ROOT / args.out_dir
    out_dir.mkdir(parents=True, exist_ok=True)
    model.save(out_dir / "asl_landmark_mlp.keras")
    (out_dir / "labels.json").write_text(json.dumps(labels, indent=2))
    print(f"Saved model and labels.json to {out_dir}")


if __name__ == "__main__":
    main()
