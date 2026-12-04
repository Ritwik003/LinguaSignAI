"use client";

import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useState, type RefObject } from "react";

import type { TrackerStats } from "@/hooks/use-hand-landmarks";
import type { CameraState } from "@/hooks/use-sign-recognition";
import { cn } from "@/lib/utils";

import { Button } from "./ui/button";

type Props = {
  videoRef: RefObject<HTMLVideoElement | null>;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  stream: MediaStream | null;
  cameraState: CameraState;
  cameraError: string | null;
  retryCamera: () => void;
  trackerError: string | null;
  trackerReady: boolean;
  trackerStats: TrackerStats;
  handVisible: boolean;
};

export function SignCamera({
  videoRef,
  canvasRef,
  stream,
  cameraState,
  cameraError,
  retryCamera,
  trackerError,
  trackerReady,
  trackerStats,
  handVisible,
}: Props) {
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [attached, setAttached] = useState(false);

  // Learn/Translate/Calibrate each render their own SignCamera and share one ref. When tabs
  // swap, the unmounting instance would otherwise null out the ref the new one just claimed,
  // leaving the render loop pointed at nothing. Only ever store a real element.
  const attachVideo = useCallback(
    (element: HTMLVideoElement | null) => {
      if (element) {
        videoRef.current = element;
        setAttached(true);
      }
    },
    [videoRef]
  );

  const attachCanvas = useCallback(
    (element: HTMLCanvasElement | null) => {
      if (element) canvasRef.current = element;
    },
    [canvasRef]
  );

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !stream || !attached) return;
    video.srcObject = stream;
    video
      .play()
      .then(() => setAutoplayBlocked(false))
      .catch(() => setAutoplayBlocked(true));
  }, [stream, videoRef, attached]);

  const startManually = () => {
    videoRef.current?.play().then(() => setAutoplayBlocked(false)).catch(() => {});
  };

  const error = cameraError ?? trackerError;
  const detectionDead = trackerReady && trackerStats.ticks > 40 && trackerStats.handsPerSecond === 0;

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-black brand-border">
      <video
        ref={attachVideo}
        autoPlay
        playsInline
        muted
        className="h-full w-full -scale-x-100 object-cover"
      />
      <canvas
        ref={attachCanvas}
        className="pointer-events-none absolute inset-0 h-full w-full object-cover"
      />

      {detectionDead && (
        <div className="pointer-events-none absolute left-3 top-3 rounded-lg bg-black/80 px-3 py-2 text-left font-mono text-[11px] leading-relaxed text-amber-200 backdrop-blur">
          <div>no hand detected right now</div>
          <div>
            ticks {trackerStats.ticks} · detects {trackerStats.detects} · hands total{" "}
            {trackerStats.hands}
          </div>
          <div>
            video readyState {trackerStats.readyState} · {trackerStats.size}
          </div>
          {trackerStats.lastError && <div>error: {trackerStats.lastError}</div>}
        </div>
      )}

      <AnimatePresence mode="wait">
        {error ? (
          <Overlay key="error">
            <p className="max-w-sm text-sm text-red-300">{error}</p>
            <Button size="sm" variant="secondary" onClick={retryCamera}>
              Retry camera
            </Button>
          </Overlay>
        ) : autoplayBlocked ? (
          <Overlay key="blocked">
            <p className="max-w-sm text-sm text-white/80">Your browser blocked video autoplay.</p>
            <Button size="sm" onClick={startManually}>
              Start camera
            </Button>
          </Overlay>
        ) : cameraState === "requesting" ? (
          <Overlay key="requesting">
            <p className="text-sm text-white/70">Waiting for camera permission…</p>
          </Overlay>
        ) : !trackerReady ? (
          <Overlay key="tracker">
            <p className="text-sm text-white/70">Loading hand tracker…</p>
            <p className="max-w-xs text-xs text-white/50">
              First load fetches ~19 MB of model and WASM.
            </p>
          </Overlay>
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {cameraState === "ready" && trackerReady && !handVisible && !detectionDead && (
          <motion.p
            key="show-hand"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            className="pointer-events-none absolute inset-x-0 bottom-4 mx-auto w-fit rounded-full bg-black/70 px-3 py-1.5 text-xs text-white/80 backdrop-blur"
          >
            Hold your hand up to the camera
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}

function Overlay({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/80 p-6 text-center"
    >
      {children}
    </motion.div>
  );
}

export function StatusPill({ active, label }: { active: boolean; label: string }) {
  return (
    <span className="flex items-center gap-1.5 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-medium text-white/90 backdrop-blur">
      <span className={cn("size-1.5 rounded-full", active ? "bg-emerald-400" : "bg-white/40")} />
      {label}
    </span>
  );
}
