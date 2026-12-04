"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { useHandLandmarks } from "./use-hand-landmarks";
import { useSignSocket } from "./use-sign-socket";

export type CameraState = "idle" | "requesting" | "ready" | "error";

function describeCameraError(error: unknown): string {
  if (!(error instanceof DOMException)) {
    return error instanceof Error ? error.message : "Could not open the camera.";
  }
  switch (error.name) {
    case "NotAllowedError":
      return "Camera permission is blocked. Allow it via the camera icon in the address bar, then press Retry.";
    case "NotFoundError":
      return "No camera was found on this device.";
    case "NotReadableError":
      return "Another app is holding the camera (Zoom, Teams, OBS…). Close it and press Retry.";
    default:
      return `${error.name}: ${error.message}`;
  }
}

/** Wires the webcam, in-browser hand tracking and the classifier socket into one surface. */
export function useSignRecognition(enabled: boolean) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [handVisible, setHandVisible] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [useCalibrated, setUseCalibrated] = useState(true);
  const socket = useSignSocket();

  // Read inside the 18fps frame callback, so it must not be a stale closure value.
  const useCalibratedRef = useRef(useCalibrated);
  useEffect(() => {
    useCalibratedRef.current = useCalibrated;
  }, [useCalibrated]);

  useEffect(() => {
    if (!enabled) return;

    let disposed = false;
    let opened: MediaStream | null = null;

    (async () => {
      // Absent on insecure origins, so a LAN IP like 172.x:3000 reports clearly instead of throwing.
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          "This page has no camera API. Open it on http://localhost:3000 or over HTTPS — a plain LAN IP is not a secure context."
        );
        return;
      }
      try {
        const media = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" },
        });
        if (disposed) {
          media.getTracks().forEach((t) => t.stop());
          return;
        }
        opened = media;
        setStream(media);
      } catch (error) {
        if (!disposed) setCameraError(describeCameraError(error));
      }
    })();

    return () => {
      disposed = true;
      opened?.getTracks().forEach((t) => t.stop());
      setStream(null);
    };
  }, [enabled, attempt]);

  const retryCamera = useCallback(() => {
    setCameraError(null);
    setAttempt((a) => a + 1);
  }, []);

  // Held in a ref so Calibrate can grab the current frame without re-rendering at 18fps.
  const latestFrame = useRef<{ landmarks: number[]; handedness: string | null } | null>(null);
  const visibleRef = useRef(false);

  const { send } = socket;
  const onFrame = useCallback(
    (flat: number[] | null, handedness: string | null) => {
      const visible = flat !== null;
      // This runs 18x/second; only touch React state when the value actually flips.
      if (visibleRef.current !== visible) {
        visibleRef.current = visible;
        setHandVisible(visible);
      }
      latestFrame.current = flat ? { landmarks: flat, handedness } : null;
      send({ landmarks: flat, handedness, useCalibration: useCalibratedRef.current });
    },
    [send]
  );

  const tracker = useHandLandmarks({ videoRef, canvasRef, enabled, onFrame });

  const cameraState: CameraState = !enabled
    ? "idle"
    : cameraError
      ? "error"
      : stream
        ? "ready"
        : "requesting";

  return {
    videoRef,
    canvasRef,
    latestFrame,
    stream,
    cameraState,
    cameraError,
    retryCamera,
    handVisible,
    useCalibrated,
    setUseCalibrated,
    trackerReady: tracker.ready,
    trackerError: tracker.error,
    trackerStats: tracker.stats,
    ...socket,
  };
}
