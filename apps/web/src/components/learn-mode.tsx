"use client";

import confetti from "canvas-confetti";
import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";

import { useSignRecognition } from "@/hooks/use-sign-recognition";
import { CONFUSABLE, HANDSHAPE_TIPS, LETTERS, MOTION_LETTERS, handshapeSrc } from "@/lib/asl";

import { ConfidenceMeter } from "./confidence-meter";
import { SignCamera } from "./sign-camera";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Card, CardContent } from "./ui/card";

const HOLD_FRAMES = 8;
const THRESHOLD = 0.85;

/** J and Z are traced in the air, so a static-handshape model cannot grade them. */
const POOL = LETTERS.filter((l) => !MOTION_LETTERS.has(l));

const pickNext = (current: string) => {
  const options = POOL.filter((l) => l !== current);
  return options[Math.floor(Math.random() * options.length)];
};

export function LearnMode({ recognition }: { recognition: ReturnType<typeof useSignRecognition> }) {
  const { prediction } = recognition;
  const [target, setTarget] = useState("A");
  const [streak, setStreak] = useState(0);
  const [solved, setSolved] = useState(false);
  const [hold, setHold] = useState(0);
  const holdRef = useRef(0);

  const advance = useCallback(() => {
    holdRef.current = 0;
    setHold(0);
    setSolved(false);
    setTarget((t) => pickNext(t));
  }, []);

  useEffect(() => {
    if (solved) return;
    if (prediction.letter === target && prediction.confidence >= THRESHOLD) {
      holdRef.current += 1;
    } else {
      holdRef.current = 0;
    }
    setHold(holdRef.current / HOLD_FRAMES);

    if (holdRef.current >= HOLD_FRAMES) {
      setSolved(true);
      setStreak((s) => s + 1);
      confetti({
        particleCount: 80,
        spread: 72,
        origin: { y: 0.7 },
        colors: ["#a855f7", "#22d3ee", "#ffffff"],
      });
      setTimeout(advance, 1400);
    }
  }, [prediction, target, solved, advance]);

  return (
    <div className="grid gap-5 lg:grid-cols-[1.35fr_1fr]">
      <SignCamera {...recognition} />

      <Card className="glass">
        <CardContent className="space-y-5 pt-6">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase tracking-widest text-muted-foreground">
              Sign this letter
            </span>
            <Badge variant="secondary" className="font-mono">
              streak {streak}
            </Badge>
          </div>

          <div className="flex items-center gap-5">
            <AnimatePresence mode="popLayout">
              <motion.div
                key={target}
                initial={{ opacity: 0, scale: 0.6, rotate: -8 }}
                animate={{ opacity: 1, scale: 1, rotate: 0 }}
                exit={{ opacity: 0, scale: 0.6 }}
                className="brand-text text-7xl font-bold leading-none"
              >
                {target}
              </motion.div>
            </AnimatePresence>

            <Image
              src={handshapeSrc(target)}
              alt={`Reference handshape for ${target}`}
              width={112}
              height={112}
              className="size-28 rounded-xl border border-border object-cover"
            />
          </div>

          <p className="text-sm text-muted-foreground">{HANDSHAPE_TIPS[target]}</p>

          {CONFUSABLE.has(target) && (
            <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
              This one is a closed fist that differs only by thumb position — the model finds
              these hardest, so hold it clearly.
            </p>
          )}

          <div className="space-y-3">
            <ConfidenceMeter
              value={hold}
              label={solved ? "Correct" : `Hold ${target} steady`}
            />
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                Seeing:{" "}
                <span className="font-mono text-foreground">{prediction.letter ?? "—"}</span>
              </span>
              <span className="font-mono">{Math.round(prediction.confidence * 100)}%</span>
            </div>
          </div>

          <Button variant="secondary" className="w-full" onClick={advance}>
            Skip letter
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
