"use client";

import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import { useEffect, useState } from "react";

import { MOTION_LETTERS, handshapeSrc, toFingerspellTokens } from "@/lib/asl";
import { cn } from "@/lib/utils";

import { Button } from "./ui/button";
import { Card, CardContent } from "./ui/card";

const SPEEDS = [
  { label: "Slow", ms: 950 },
  { label: "Normal", ms: 580 },
  { label: "Fast", ms: 330 },
];

export function FingerspellMode() {
  const [input, setInput] = useState("Hello world");
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(SPEEDS[1].ms);

  const tokens = toFingerspellTokens(input);
  const current = tokens[index];

  const changeInput = (value: string) => {
    setInput(value);
    setIndex(0);
    setPlaying(false);
  };

  useEffect(() => {
    if (!playing || tokens.length === 0) return;
    const timer = setTimeout(() => {
      setIndex((i) => {
        if (i + 1 >= tokens.length) {
          setPlaying(false);
          return i;
        }
        return i + 1;
      });
    }, speed);
    return () => clearTimeout(timer);
  }, [playing, index, speed, tokens.length]);

  const play = () => {
    if (tokens.length === 0) return;
    setIndex(index >= tokens.length - 1 ? 0 : index);
    setPlaying(true);
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_1.1fr]">
      <Card className="glass">
        <CardContent className="space-y-4 pt-6">
          <label className="text-xs uppercase tracking-widest text-muted-foreground">
            Text to fingerspell
          </label>
          <textarea
            value={input}
            onChange={(e) => changeInput(e.target.value)}
            rows={4}
            className="w-full resize-none rounded-xl border border-border bg-background/50 p-3 font-mono text-sm outline-none focus:ring-2 focus:ring-ring"
            placeholder="Type anything…"
          />

          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={playing ? () => setPlaying(false) : play} className="min-w-24">
              {playing ? "Pause" : "Play"}
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setPlaying(false);
                setIndex(0);
              }}
            >
              Restart
            </Button>
            <div className="ml-auto flex gap-1">
              {SPEEDS.map((s) => (
                <Button
                  key={s.label}
                  size="sm"
                  variant={speed === s.ms ? "default" : "secondary"}
                  onClick={() => setSpeed(s.ms)}
                >
                  {s.label}
                </Button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {tokens.map((t, i) => (
              <button
                key={`${t}-${i}`}
                onClick={() => {
                  setPlaying(false);
                  setIndex(i);
                }}
                className={cn(
                  "size-8 rounded-md border font-mono text-sm transition-colors",
                  i === index
                    ? "border-transparent bg-gradient-to-br from-brand-violet to-brand-cyan text-white"
                    : "border-border text-muted-foreground hover:text-foreground"
                )}
              >
                {t === " " ? "␣" : t}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card className="glass">
        <CardContent className="flex min-h-96 flex-col items-center justify-center gap-4 pt-6">
          <AnimatePresence mode="wait">
            {current === undefined ? (
              <motion.p key="empty" className="text-sm text-muted-foreground">
                Type something to see it fingerspelled.
              </motion.p>
            ) : current === " " ? (
              <motion.div
                key={`space-${index}`}
                initial={{ opacity: 0, scale: 0.85 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.85 }}
                className="grid size-56 place-items-center rounded-2xl border border-dashed border-border text-sm text-muted-foreground"
              >
                word break
              </motion.div>
            ) : (
              <motion.div
                key={`${current}-${index}`}
                initial={{ opacity: 0, scale: 0.85, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.9, y: -12 }}
                className="flex flex-col items-center gap-3"
              >
                <Image
                  src={handshapeSrc(current)}
                  alt={`ASL handshape for ${current}`}
                  width={224}
                  height={224}
                  className="size-56 rounded-2xl border border-border object-cover"
                  priority
                />
                <span className="brand-text text-5xl font-bold">{current}</span>
              </motion.div>
            )}
          </AnimatePresence>

          {current && MOTION_LETTERS.has(current) && (
            <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-center text-xs text-amber-300">
              {current} is traced in the air — the still image only shows the starting shape.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
