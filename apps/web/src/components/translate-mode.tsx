"use client";

import { AnimatePresence, motion } from "motion/react";

import { useSignRecognition } from "@/hooks/use-sign-recognition";
import { cn } from "@/lib/utils";

import { ConfidenceMeter } from "./confidence-meter";
import { SignCamera } from "./sign-camera";
import { Button } from "./ui/button";
import { Card, CardContent } from "./ui/card";

export function TranslateMode({
  recognition,
}: {
  recognition: ReturnType<typeof useSignRecognition>;
}) {
  const {
    prediction,
    text,
    suggestions,
    clear,
    backspace,
    accept,
    space,
    useCalibrated,
    setUseCalibrated,
  } = recognition;

  return (
    <div className="grid gap-5 lg:grid-cols-[1.35fr_1fr]">
      <SignCamera {...recognition} />

      <Card className="glass">
        <CardContent className="flex h-full flex-col gap-5 pt-6">
          <div className="flex items-center gap-1 rounded-lg border border-border p-1">
            {[
              { id: true, label: "My calibration" },
              { id: false, label: "Base model" },
            ].map((option) => (
              <button
                key={String(option.id)}
                onClick={() => setUseCalibrated(option.id)}
                className={cn(
                  "flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                  useCalibrated === option.id
                    ? "bg-gradient-to-r from-brand-violet to-brand-cyan text-white"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {option.label}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs uppercase tracking-widest text-muted-foreground">
              Transcription
            </span>
            <AnimatePresence>
              {prediction.committed && (
                <motion.span
                  key={`${prediction.committed}-${text.length}`}
                  initial={{ opacity: 0, scale: 0.4, y: 6 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.8 }}
                  className="rounded-md bg-brand-violet/20 px-2 py-0.5 font-mono text-sm text-brand-cyan"
                >
                  +{prediction.committed}
                </motion.span>
              )}
            </AnimatePresence>
          </div>

          <div className="min-h-32 flex-1 rounded-xl border border-border bg-background/40 p-4">
            <p className="break-words font-mono text-2xl leading-relaxed">
              {text || <span className="text-muted-foreground">Start signing…</span>}
              <motion.span
                animate={{ opacity: [1, 0] }}
                transition={{ repeat: Infinity, duration: 0.9, ease: "linear" }}
                className="ml-0.5 inline-block w-2.5 border-b-2 border-brand-cyan align-baseline"
              />
            </p>
          </div>

          <AnimatePresence>
            {suggestions.length > 0 && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="space-y-1.5 overflow-hidden"
              >
                <span className="text-xs uppercase tracking-widest text-muted-foreground">
                  Did you mean
                </span>
                <div className="flex flex-wrap gap-2">
                  {suggestions.map((word) => (
                    <button
                      key={word}
                      onClick={() => accept(word)}
                      className="rounded-full border border-brand-violet/50 bg-brand-violet/10 px-3 py-1 font-mono text-sm transition-colors hover:bg-brand-violet/25"
                    >
                      {word}
                    </button>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <ConfidenceMeter value={prediction.progress} label="Holding steady" />

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs uppercase tracking-widest text-muted-foreground">
                Best guesses
              </span>
              {prediction.source === "calibrated" && (
                <span className="rounded-full bg-brand-cyan/15 px-2 py-0.5 text-[10px] font-medium text-brand-cyan">
                  personalised
                </span>
              )}
            </div>
            <div className="flex gap-2">
              {prediction.top.length === 0 ? (
                <span className="text-sm text-muted-foreground">—</span>
              ) : (
                prediction.top.map((candidate, i) => (
                  <div
                    key={candidate.letter}
                    className={cn(
                      "flex flex-1 flex-col items-center rounded-lg border px-2 py-1.5",
                      i === 0 && candidate.confidence >= prediction.threshold
                        ? "border-brand-cyan/60 bg-brand-cyan/10"
                        : "border-border"
                    )}
                  >
                    <span className="font-mono text-lg">{candidate.letter}</span>
                    <span className="text-[11px] tabular-nums text-muted-foreground">
                      {Math.round(candidate.confidence * 100)}%
                    </span>
                  </div>
                ))
              )}
            </div>
            <p className="text-[11px] text-muted-foreground">
              A letter commits above {Math.round(prediction.threshold * 100)}% held steady.
            </p>
          </div>

          <div className="flex items-center justify-end gap-2">
            <Button size="sm" onClick={space}>
              Add space
            </Button>
            <Button variant="secondary" size="sm" onClick={backspace}>
              Delete
            </Button>
            <Button variant="secondary" size="sm" onClick={clear}>
              Clear
            </Button>
          </div>

          <p className="text-xs leading-relaxed text-muted-foreground">
            Short pause between letters — that gap is what lets a doubled letter register.
            <br />
            Drop your hand out of frame for ~1.5s to end a word, or press Add space.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
