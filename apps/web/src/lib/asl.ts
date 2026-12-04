export const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

/** J and Z are drawn in the air. A static-handshape model cannot judge them, so the UI says so. */
export const MOTION_LETTERS = new Set(["J", "Z"]);

/** Near-identical closed fists that differ only by thumb placement — the model's weak spot. */
export const CONFUSABLE = new Set(["A", "M", "N", "S", "T", "E"]);

export const HANDSHAPE_TIPS: Record<string, string> = {
  A: "Closed fist, thumb resting alongside the index finger — not tucked in.",
  B: "Flat palm, fingers straight and together, thumb folded across the palm.",
  C: "Curve your whole hand into the shape of a C.",
  D: "Index finger straight up, the other fingertips meet the thumb.",
  E: "Fingers curled down so the fingertips rest on the thumb.",
  F: "Index and thumb touch to make a circle, other three fingers straight up.",
  G: "Index finger and thumb extended, pointing sideways.",
  H: "Index and middle finger extended together, pointing sideways.",
  I: "Pinky straight up, the rest of the hand in a fist.",
  J: "Pinky up, then draw the letter J in the air.",
  K: "Index and middle up in a V, thumb tucked between them.",
  L: "Index straight up, thumb out sideways — a clean L.",
  M: "Thumb tucked under your first three fingers.",
  N: "Thumb tucked under your first two fingers.",
  O: "All fingertips meet the thumb to form a round O.",
  P: "The K shape, rotated to point downward.",
  Q: "The G shape, rotated to point downward.",
  R: "Index and middle finger crossed over each other.",
  S: "Fist with the thumb crossing over the front of the fingers.",
  T: "Thumb poked up between the index and middle finger.",
  U: "Index and middle finger straight up, held together.",
  V: "Index and middle finger straight up, spread apart.",
  W: "Index, middle and ring finger up, spread apart.",
  X: "Index finger bent into a hook, rest of the hand closed.",
  Y: "Thumb and pinky extended, middle three fingers closed.",
  Z: "Index finger extended, drawing the letter Z in the air.",
};

export const handshapeSrc = (character: string) => `/handshapes/${character}.jpg`;

/** Splits text into the tokens the fingerspelling player can actually show. */
export function toFingerspellTokens(text: string): string[] {
  return text
    .toUpperCase()
    .split("")
    .filter((c) => c === " " || (c >= "A" && c <= "Z"));
}
