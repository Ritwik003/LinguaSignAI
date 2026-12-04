"use client";

import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import { useState } from "react";

import { useCalibration } from "@/hooks/use-calibration";
import { useSignRecognition } from "@/hooks/use-sign-recognition";
import { HANDSHAPE_TIPS, LETTERS, handshapeSrc } from "@/lib/asl";
import { cn } from "@/lib/utils";

import { ConfidenceMeter } from "./confidence-meter";
import { SignCamera } from "./sign-camera";
import { Button } from "./ui/button";
import { Card, CardContent } from "./ui/card";

const SAMPLES_PER_LETTER = 15;
const SAMPLE_GAP_MS = 140;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function CalibrateMode({
  recognition,
}: {
  recognition: ReturnType<typeof useSignRecognition>;
}) {
  const { counts, active, error, addSample, clear } = useCalibration();
  const [target, setTarget] = useState("A");
  const [recording, setRecording] = useState(false);
  const [progress, setProgress] = useState(0);
  const [captured, setCaptured] = useState(0);

  const record = async () => {
    setRecording(true);
    setProgress(0);
    let saved = 0;
    for (let i = 0; i < SAMPLES_PER_LETTER; i++) {
      const frame = recognition.latestFrame.current;
      if (frame) {
        await addSample(target, frame.landmarks, frame.handedness);
        saved += 1;
      }
      setProgress((i + 1) / SAMPLES_PER_LETTER);
      await sleep(SAMPLE_GAP_MS);
    }
    setCaptured(saved);
    setRecording(false);
    setProgress(0);
  };

  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  return (
    <div className="grid gap-5 lg:grid-cols-[1.35fr_1fr]">
      <div className="space-y-4">
        <SignCamera {...recognition} />

        <Card className="glass">
          <CardContent className="space-y-3 pt-6">
            <div className="flex items-center justify-between">
              <span className="text-xs uppercase tracking-widest text-muted-foreground">
                Your letters
              </span>
              <span className="text-xs text-muted-foreground">
                {Object.keys(counts).length} calibrated · {total} samples
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {LETTERS.map((letter) => {
                const count = counts[letter] ?? 0;
                return (
                  <button
                    key={letter}
                    onClick={() => setTarget(letter)}
                    disabled={recording}
                    className={cn(
                      "relative size-9 rounded-md border font-mono text-sm transition-colors disabled:opacity-40",
                      letter === target
                        ? "border-transparent bg-gradient-to-br from-brand-violet to-brand-cyan text-white"
                        : count > 0
                          ? "border-brand-cyan/50 bg-brand-cyan/10 text-foreground"
                          : "border-border text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {letter}
                    {count > 0 && (
                      <span className="absolute -right-1 -top-1 rounded-full bg-brand-cyan px-1 text-[9px] font-semibold text-black">
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {total > 0 && (
              <Button variant="secondary" size="sm" onClick={() => clear()} disabled={recording}>
                Reset all calibration
              </Button>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="glass">
        <CardContent className="space-y-5 pt-6">
          <div>
            <span className="text-xs uppercase tracking-widest text-muted-foreground">
              Teach it your
            </span>
            <div className="mt-2 flex items-center gap-4">
              <AnimatePresence mode="popLayout">
                <motion.span
                  key={target}
                  initial={{ opacity: 0, scale: 0.6 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.6 }}
                  className="brand-text text-6xl font-bold leading-none"
                >
                  {target}
                </motion.span>
              </AnimatePresence>
              <Image
                src={handshapeSrc(target)}
                alt={`Reference handshape for ${target}`}
                width={96}
                height={96}
                className="size-24 rounded-xl border border-border object-cover"
              />
            </div>
          </div>

          <p className="text-sm text-muted-foreground">{HANDSHAPE_TIPS[target]}</p>

          <p className="rounded-lg bg-brand-violet/10 px-3 py-2 text-xs text-muted-foreground">
            Hold the sign steady, then record. Move your hand slightly and vary the angle between
            takes — a little variety makes recognition far more robust than repeating one pose.
          </p>

          {error && (
            <p className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-300">{error}</p>
          )}

          {recording ? (
            <ConfidenceMeter value={progress} label={`Recording ${target}…`} />
          ) : (
            captured > 0 && (
              <p className="text-xs text-emerald-400">
                Saved {captured} samples. Record again from a different angle to improve it.
              </p>
            )
          )}

          <div className="flex gap-2">
            <Button
              className="flex-1"
              onClick={record}
              disabled={recording || !recognition.handVisible}
            >
              {recording
                ? "Recording…"
                : recognition.handVisible
                  ? `Record ${SAMPLES_PER_LETTER} samples`
                  : "Show your hand first"}
            </Button>
            {(counts[target] ?? 0) > 0 && (
              <Button variant="secondary" onClick={() => clear(target)} disabled={recording}>
                Clear {target}
              </Button>
            )}
          </div>

          <p className="text-xs text-muted-foreground">
            {active ? (
              <>
                <span className="text-brand-cyan">Personalised model is live.</span> Letters you
                taught use your own samples; everything else still uses the general model, so
                calibrating a few letters never breaks the rest.
              </>
            ) : (
              <>Record one letter to start. Each letter you teach gets more accurate for you.</>
            )}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
