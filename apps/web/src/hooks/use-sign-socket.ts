"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const DEFAULT_URL = process.env.NEXT_PUBLIC_API_WS ?? "ws://localhost:8000/ws/predict";

/** UI refresh rate. The socket delivers ~18 msg/s; driving React that fast overflows its
 *  update depth, so messages land in a ref and a timer flushes them at this interval. */
const FLUSH_MS = 100;

export type SocketStatus = "connecting" | "open" | "offline";

export type Candidate = { letter: string; confidence: number };

export type Prediction = {
  letter: string | null;
  confidence: number;
  committed: string | null;
  /** Top 3 candidates, most likely first — shown so the UI is never a black box. */
  top: Candidate[];
  /** How close the current handshape is to being committed, 0..1. */
  progress: number;
  threshold: number;
  /** "calibrated" when the user's own recorded samples produced this, else "base". */
  source: "base" | "calibrated" | "cascade";
};

const EMPTY: Prediction = {
  letter: null,
  confidence: 0,
  committed: null,
  top: [],
  progress: 0,
  threshold: 0.6,
  source: "base",
};

type Snapshot = {
  prediction: Prediction;
  text: string;
  suggestions: string[];
  modelMissing: boolean;
};

const sameWords = (a: string[], b: string[]) =>
  a.length === b.length && a.every((word, i) => word === b[i]);

function samePrediction(a: Prediction, b: Prediction) {
  return (
    a.letter === b.letter &&
    a.confidence === b.confidence &&
    a.committed === b.committed &&
    a.progress === b.progress &&
    a.source === b.source &&
    a.threshold === b.threshold &&
    a.top.length === b.top.length &&
    a.top.every((c, i) => c.letter === b.top[i].letter && c.confidence === b.top[i].confidence)
  );
}

/** Talks to the FastAPI classifier. Reconnects on its own so the UI stays usable while the
 *  backend is down — you can still explore the app and the camera before the model exists. */
export function useSignSocket(url: string = DEFAULT_URL) {
  const [status, setStatus] = useState<SocketStatus>("connecting");
  const [prediction, setPrediction] = useState<Prediction>(EMPTY);
  const [text, setText] = useState("");
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [modelMissing, setModelMissing] = useState(false);
  const socketRef = useRef<WebSocket | null>(null);
  const latest = useRef<Snapshot>({
    prediction: EMPTY,
    text: "",
    suggestions: [],
    modelMissing: false,
  });

  useEffect(() => {
    let disposed = false;
    let retry: ReturnType<typeof setTimeout>;
    let attempt = 0;

    const connect = () => {
      if (disposed) return;
      const socket = new WebSocket(url);
      socketRef.current = socket;

      socket.onopen = () => {
        attempt = 0;
        setStatus("open");
      };

      // Writes to a ref only — never setState here, or React drowns at 18 messages a second.
      socket.onmessage = (event) => {
        const data = JSON.parse(event.data);
        const previous = latest.current;

        if (data.error === "model_not_loaded") {
          latest.current = { ...previous, modelMissing: true };
          return;
        }

        latest.current = {
          modelMissing: false,
          text: typeof data.text === "string" ? data.text : previous.text,
          suggestions: Array.isArray(data.suggestions) ? data.suggestions : previous.suggestions,
          prediction: {
            letter: data.letter ?? null,
            confidence: data.confidence ?? 0,
            committed: data.committed ?? null,
            top: data.top ?? [],
            progress: data.progress ?? 0,
            threshold: data.threshold ?? previous.prediction.threshold,
            source: data.source ?? previous.prediction.source,
          },
        };
      };

      socket.onclose = () => {
        if (disposed) return;
        setStatus("offline");
        latest.current = { ...latest.current, prediction: EMPTY };
        attempt += 1;
        retry = setTimeout(connect, Math.min(1000 * 2 ** attempt, 8000));
      };
    };

    connect();
    return () => {
      disposed = true;
      clearTimeout(retry);
      socketRef.current?.close();
    };
  }, [url]);

  useEffect(() => {
    const timer = setInterval(() => {
      const snapshot = latest.current;
      setModelMissing((prev) => (prev === snapshot.modelMissing ? prev : snapshot.modelMissing));
      setPrediction((prev) => (samePrediction(prev, snapshot.prediction) ? prev : snapshot.prediction));
      setText((prev) => (prev === snapshot.text ? prev : snapshot.text));
      setSuggestions((prev) => (sameWords(prev, snapshot.suggestions) ? prev : snapshot.suggestions));
    }, FLUSH_MS);
    return () => clearInterval(timer);
  }, []);

  const send = useCallback((payload: Record<string, unknown>) => {
    const socket = socketRef.current;
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(payload));
  }, []);

  const clear = useCallback(() => send({ action: "clear" }), [send]);
  const backspace = useCallback(() => send({ action: "backspace" }), [send]);
  const accept = useCallback((word: string) => send({ action: "accept", word }), [send]);
  const space = useCallback(() => send({ action: "space" }), [send]);

  return {
    status,
    prediction,
    text,
    suggestions,
    modelMissing,
    send,
    clear,
    backspace,
    accept,
    space,
  };
}
