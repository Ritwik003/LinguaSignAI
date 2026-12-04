"use client";

import { FilesetResolver, HandLandmarker } from "@mediapipe/tasks-vision";
import { useEffect, useRef, useState } from "react";

const CONNECTIONS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

type Point = { x: number; y: number };

type Options = {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  enabled: boolean;
  fps?: number;
  /** Receives 63 raw floats plus which hand it is, or nulls when no hand is in frame. */
  onFrame: (flat: number[] | null, handedness: string | null) => void;
};

function drawSkeleton(canvas: HTMLCanvasElement, points: Point[]) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { width, height } = canvas;
  ctx.clearRect(0, 0, width, height);
  if (points.length === 0) return;

  // The preview is mirrored for a natural selfie view, so the overlay mirrors to match.
  const at = (p: Point): [number, number] => [(1 - p.x) * width, p.y * height];

  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(34, 211, 238, 0.9)";
  ctx.shadowColor = "rgba(34, 211, 238, 0.8)";
  ctx.shadowBlur = 14;
  ctx.beginPath();
  for (const [a, b] of CONNECTIONS) {
    const [ax, ay] = at(points[a]);
    const [bx, by] = at(points[b]);
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
  }
  ctx.stroke();

  ctx.shadowBlur = 0;
  ctx.fillStyle = "#ffffff";
  for (const p of points) {
    const [x, y] = at(p);
    ctx.beginPath();
    ctx.arc(x, y, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

export type TrackerStats = {
  ticks: number;
  detects: number;
  hands: number;
  /** Hands seen per second over the last flush window — a rolling signal, not a total. */
  handsPerSecond: number;
  readyState: number;
  size: string;
  lastError: string | null;
};

const EMPTY_STATS: TrackerStats = {
  ticks: 0,
  detects: 0,
  hands: 0,
  handsPerSecond: 0,
  readyState: 0,
  size: "-",
  lastError: null,
};

const FLUSH_MS = 500;

export function useHandLandmarks({ videoRef, canvasRef, enabled, fps = 18, onFrame }: Options) {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const landmarkerRef = useRef<HandLandmarker | null>(null);

  // Counters live in a ref and are flushed on a timer, so diagnostics never drive re-renders.
  const countersRef = useRef<TrackerStats>({ ...EMPTY_STATS });
  const [stats, setStats] = useState<TrackerStats>(EMPTY_STATS);

  useEffect(() => {
    let previousHands = 0;
    const timer = setInterval(() => {
      const counters = countersRef.current;
      const perSecond = ((counters.hands - previousHands) * 1000) / FLUSH_MS;
      previousHands = counters.hands;
      setStats({ ...counters, handsPerSecond: perSecond });
    }, FLUSH_MS);
    return () => clearInterval(timer);
  }, []);

  // Kept in a ref so a new callback identity each render doesn't tear down the render loop.
  const onFrameRef = useRef(onFrame);
  useEffect(() => {
    onFrameRef.current = onFrame;
  }, [onFrame]);

  useEffect(() => {
    let cancelled = false;

    const create = (vision: Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>, delegate: "GPU" | "CPU") =>
      HandLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: "/models/hand_landmarker.task", delegate },
        runningMode: "VIDEO",
        numHands: 1,
        // Defaults are 0.5 and drop the hand constantly on a live webcam — angled palms and
        // motion blur dip below it. Lower thresholds keep tracking through those dips; the
        // stabiliser downstream is what rejects noise, so recall matters more here.
        minHandDetectionConfidence: 0.3,
        minHandPresenceConfidence: 0.3,
        minTrackingConfidence: 0.3,
      });

    (async () => {
      try {
        const vision = await FilesetResolver.forVisionTasks("/wasm");
        let landmarker: HandLandmarker;
        try {
          landmarker = await create(vision, "GPU");
        } catch {
          // Browsers with hardware acceleration off or shields blocking WebGL land here.
          landmarker = await create(vision, "CPU");
        }
        if (cancelled) {
          landmarker.close();
          return;
        }
        landmarkerRef.current = landmarker;
        setReady(true);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not load the hand tracker");
      }
    })();

    return () => {
      cancelled = true;
      landmarkerRef.current?.close();
      landmarkerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!ready || !enabled) return;

    let frame = 0;
    let lastRun = 0;
    let lastVideoTime = -1;
    const minInterval = 1000 / fps;

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const counters = countersRef.current;
      counters.ticks += 1;

      const video = videoRef.current;
      const canvas = canvasRef.current;
      const landmarker = landmarkerRef.current;
      counters.readyState = video?.readyState ?? -1;
      counters.size = video ? `${video.videoWidth}x${video.videoHeight}` : "no video";
      if (!video || !canvas || !landmarker || video.readyState < 2) return;
      if (now - lastRun < minInterval) return;
      lastRun = now;
      if (video.currentTime === lastVideoTime) return;
      lastVideoTime = video.currentTime;

      if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
      }

      let result;
      try {
        result = landmarker.detectForVideo(video, now);
        counters.detects += 1;
      } catch (e) {
        counters.lastError = e instanceof Error ? e.message : String(e);
        return;
      }

      const hand = result.landmarks?.[0];
      if (!hand) {
        drawSkeleton(canvas, []);
        onFrameRef.current(null, null);
        return;
      }

      counters.hands += 1;
      drawSkeleton(canvas, hand);
      const flat: number[] = [];
      for (const p of hand) flat.push(p.x, p.y, p.z);
      onFrameRef.current(flat, result.handednesses?.[0]?.[0]?.categoryName ?? null);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [ready, enabled, fps, videoRef, canvasRef]);

  return { ready, error, stats };
}
