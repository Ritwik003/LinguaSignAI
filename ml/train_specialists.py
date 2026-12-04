"""Train second-stage classifiers for the letter groups the base model actually confuses.

A single model spreads its capacity over all 26 letters and under-weights the small thumb
differences that separate M/N/S/T. A specialist that only ever sees one confusable group can
devote everything to that distinction.

Groups are derived from this model's own confusion matrix rather than copied from another
project, since which letters collide depends on the features being used.
"""

import argparse
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import tensorflow as tf
from sklearn.metrics import confusion_matrix
from sklearn.model_selection import train_test_split

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from shared.landmarks import FEATURE_DIM, normalize_landmarks  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
MODELS = ROOT / "models"


def parse_args():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--csv", default="ml/data/landmarks.csv")
    parser.add_argument("--min-confusions", type=int, default=3)
    parser.add_argument("--max-group", type=int, default=5)
    parser.add_argument("--epochs", type=int, default=150)
    return parser.parse_args()


def connected_groups(pairs: set[frozenset], max_size: int) -> list[list[str]]:
    """Merge confused pairs into clusters, dropping any that grow unwieldy."""
    clusters: list[set[str]] = []
    for pair in pairs:
        merged = set(pair)
        rest = []
        for cluster in clusters:
            if cluster & merged:
                merged |= cluster
            else:
                rest.append(cluster)
        rest.append(merged)
        clusters = rest
    return [sorted(c) for c in clusters if 2 <= len(c) <= max_size]


def build(n_classes: int) -> tf.keras.Model:
    return tf.keras.Sequential(
        [
            tf.keras.layers.Input(shape=(FEATURE_DIM,)),
            tf.keras.layers.Dense(256, activation="relu"),
            tf.keras.layers.Dropout(0.2),
            tf.keras.layers.Dense(128, activation="relu"),
            tf.keras.layers.Dense(n_classes, activation="softmax"),
        ]
    )


def main():
    args = parse_args()
    df = pd.read_csv(ROOT / args.csv).dropna()
    labels = json.loads((MODELS / "labels.json").read_text())
    index = {label: i for i, label in enumerate(labels)}
    df = df[df["label"].isin(index)]

    raw = df.drop(columns=["label"]).to_numpy(dtype=np.float32)
    X = np.stack([normalize_landmarks(row) for row in raw])
    y = df["label"].map(index).to_numpy()

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y
    )

    base = tf.keras.models.load_model(MODELS / "asl_landmark_mlp.keras")
    predicted = np.argmax(base.predict(X_test, verbose=0), axis=1)
    matrix = confusion_matrix(y_test, predicted, labels=range(len(labels)))

    pairs: set[frozenset] = set()
    print("Confusions above threshold:")
    for i in range(len(labels)):
        for j in range(len(labels)):
            if i == j:
                continue
            both = matrix[i][j] + matrix[j][i]
            if both >= args.min_confusions and i < j:
                print(f"  {labels[i]} <-> {labels[j]}: {both}")
                pairs.add(frozenset((labels[i], labels[j])))

    groups = connected_groups(pairs, args.max_group)
    if not groups:
        print("\nNo groups met the threshold — base model is already well separated.")
        (MODELS / "specialists.json").write_text(json.dumps([]))
        return

    print(f"\nDerived groups: {groups}\n")
    out_dir = MODELS / "specialists"
    out_dir.mkdir(parents=True, exist_ok=True)
    manifest = []

    for group in groups:
        members = [index[g] for g in group]
        mask_train = np.isin(y_train, members)
        mask_test = np.isin(y_test, members)
        local = {global_i: k for k, global_i in enumerate(members)}

        Xg, yg = X_train[mask_train], np.array([local[v] for v in y_train[mask_train]])
        Xv, yv = X_test[mask_test], np.array([local[v] for v in y_test[mask_test]])

        model = build(len(group))
        model.compile(
            optimizer=tf.keras.optimizers.Adam(1e-3),
            loss="sparse_categorical_crossentropy",
            metrics=["accuracy"],
        )
        model.fit(
            Xg,
            yg,
            validation_data=(Xv, yv),
            epochs=args.epochs,
            batch_size=32,
            verbose=0,
            callbacks=[
                tf.keras.callbacks.EarlyStopping(
                    monitor="val_accuracy", patience=20, restore_best_weights=True
                )
            ],
        )

        base_acc = (predicted[mask_test] == y_test[mask_test]).mean()
        spec_acc = (np.argmax(model.predict(Xv, verbose=0), axis=1) == yv).mean()
        name = "".join(group)
        model.save(out_dir / f"{name}.keras")
        manifest.append({"name": name, "letters": group})
        print(f"{name:>8}: base {base_acc:.1%} -> specialist {spec_acc:.1%} on {mask_test.sum()} samples")

    (MODELS / "specialists.json").write_text(json.dumps(manifest, indent=2))
    print(f"\nSaved {len(manifest)} specialists to {out_dir}")


if __name__ == "__main__":
    main()
