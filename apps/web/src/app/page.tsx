"use client";

import { motion } from "motion/react";
import { useState } from "react";

import { CalibrateMode } from "@/components/calibrate-mode";
import { FingerspellMode } from "@/components/fingerspell-mode";
import { LearnMode } from "@/components/learn-mode";
import { TranslateMode } from "@/components/translate-mode";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useSignRecognition } from "@/hooks/use-sign-recognition";
import { cn } from "@/lib/utils";

export default function Home() {
  const [tab, setTab] = useState("learn");
  const recognition = useSignRecognition(tab !== "fingerspell");

  return (
    <main className="relative flex-1 overflow-hidden">
      <div className="pointer-events-none absolute inset-0 grid-bg" />
      <Orb className="left-[-10%] top-[-15%] bg-brand-violet/25" delay={0} />
      <Orb className="right-[-12%] top-[10%] bg-brand-cyan/20" delay={3} />

      <div className="relative mx-auto w-full max-w-6xl px-5 py-10">
        <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="brand-text text-4xl font-bold tracking-tight sm:text-5xl">
              SignScribe
            </h1>
            <p className="mt-2 max-w-xl text-sm text-muted-foreground">
              Learn and read the ASL manual alphabet in real time. Hand tracking runs entirely in
              your browser — your camera feed never leaves this device.
            </p>
          </div>
          <ConnectionBadge status={recognition.status} modelMissing={recognition.modelMissing} />
        </header>

        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="mb-6">
            <TabsTrigger value="learn">Learn</TabsTrigger>
            <TabsTrigger value="translate">Translate</TabsTrigger>
            <TabsTrigger value="fingerspell">Text → Sign</TabsTrigger>
            <TabsTrigger value="calibrate">Calibrate</TabsTrigger>
          </TabsList>

          <TabsContent value="learn">
            <LearnMode recognition={recognition} />
          </TabsContent>
          <TabsContent value="translate">
            <TranslateMode recognition={recognition} />
          </TabsContent>
          <TabsContent value="fingerspell">
            <FingerspellMode />
          </TabsContent>
          <TabsContent value="calibrate">
            <CalibrateMode recognition={recognition} />
          </TabsContent>
        </Tabs>

        <footer className="mt-10 border-t border-border pt-5 text-xs leading-relaxed text-muted-foreground">
          SignScribe recognises the ASL <strong>manual alphabet</strong> (fingerspelling). That is
          one part of ASL, not the whole language — real ASL has its own grammar, motion-based
          signs, and meaning carried by facial expression. This tool is built for practising
          fingerspelling, not for interpreting conversations.
        </footer>
      </div>
    </main>
  );
}

function ConnectionBadge({
  status,
  modelMissing,
}: {
  status: string;
  modelMissing: boolean;
}) {
  const offline = status !== "open";
  const label = offline
    ? "Backend offline"
    : modelMissing
      ? "No model loaded"
      : "Model connected";
  const tone = offline || modelMissing ? "bg-amber-400" : "bg-emerald-400";

  return (
    <Badge variant="secondary" className="gap-2 py-1.5">
      <span className={cn("size-1.5 rounded-full", tone)} />
      {label}
    </Badge>
  );
}

function Orb({ className, delay }: { className: string; delay: number }) {
  return (
    <motion.div
      aria-hidden
      className={cn("pointer-events-none absolute size-[36rem] rounded-full blur-[120px]", className)}
      animate={{ x: [0, 40, -20, 0], y: [0, -30, 20, 0] }}
      transition={{ duration: 22, delay, repeat: Infinity, ease: "easeInOut" }}
    />
  );
}
