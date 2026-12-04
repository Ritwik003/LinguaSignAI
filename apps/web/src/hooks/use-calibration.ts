"use client";

import { useCallback, useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

type CalibrationState = { counts: Record<string, number>; active: boolean };

export function useCalibration() {
  const [state, setState] = useState<CalibrationState>({ counts: {}, active: false });
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch(`${API}/calibration`);
      if (response.ok) setState(await response.json());
    } catch {
      // Backend down; the badge in the header already communicates that.
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch(`${API}/calibration`);
        if (!cancelled && response.ok) setState(await response.json());
      } catch {
        // Backend down; the header badge already says so.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const addSample = useCallback(
    async (letter: string, landmarks: number[], handedness: string | null) => {
      try {
        const response = await fetch(`${API}/calibration/sample`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ letter, landmarks, handedness }),
        });
        if (!response.ok) {
          setError(`Server rejected the sample (${response.status})`);
          return;
        }
        setError(null);
        setState(await response.json());
      } catch {
        setError("Could not reach the backend on port 8000.");
      }
    },
    []
  );

  const clear = useCallback(async (letter?: string) => {
    const url = letter ? `${API}/calibration?letter=${letter}` : `${API}/calibration`;
    const response = await fetch(url, { method: "DELETE" });
    if (response.ok) setState(await response.json());
  }, []);

  return { ...state, error, refresh, addSample, clear };
}
