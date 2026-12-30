import { clamp } from "./math.mjs";

const PIXELS_PER_STEP = 6;
const FINE_DIVISOR = 4;
const DRAG_THRESHOLD_PIXELS = 3;

const decimalsOf = (number) => (String(number).split(".")[1] ?? "").length;

/**
 * The value reached by dragging `pixels` upward (negative = downward) from `start`.
 * Moves in whole steps, stays on the input's step grid (counted from `min`) and within range.
 */
export function scrubbedValue({ start, pixels, min, max, step, fine = false }) {
  const pixelsPerStep = PIXELS_PER_STEP * (fine ? FINE_DIVISOR : 1);
  const lastIndex = Math.floor((max - min) / step + 1e-9);
  const startIndex = Math.round((start - min) / step);
  const index = clamp(startIndex + Math.round(pixels / pixelsPerStep), 0, lastIndex);
  // toFixed removes floating-point noise such as 0.35000000000000003.
  return Number((min + index * step).toFixed(Math.max(decimalsOf(min), decimalsOf(step))));
}

/**
 * Lets a mouse drag a number `input` up or down to change it, like a field in Photoshop or Logic.
 * A plain click focuses the field for typing, and while it is focused the mouse edits text as
 * usual. Touch and pen are ignored, so scrolling and the phone's native number keypad are
 * unaffected. Hold Shift for fine steps. Changes are reported by dispatching the input's
 * normal "change" event.
 */
export function attachScrub(input) {
  let drag = null;

  const isFocused = () => document.activeElement === input;
  const valueOrMin = () =>
    Number.isFinite(input.valueAsNumber) ? input.valueAsNumber : Number(input.min);
  const isMouseDown = (event) => event.pointerType === "mouse" && event.button === 0;

  // Stops the browser focusing the field and starting a text selection while dragging.
  input.addEventListener("mousedown", (event) => {
    if (event.button === 0 && !isFocused()) event.preventDefault();
  });

  input.addEventListener("pointerdown", (event) => {
    if (!isMouseDown(event) || isFocused()) return;
    input.setPointerCapture(event.pointerId);
    drag = { y: event.clientY, start: valueOrMin(), fine: event.shiftKey, moved: false };
  });

  input.addEventListener("pointermove", (event) => {
    if (!drag) return;
    if (event.shiftKey !== drag.fine) {
      // Re-base when Shift is pressed or released so the value does not jump.
      Object.assign(drag, { y: event.clientY, start: valueOrMin(), fine: event.shiftKey });
    }
    const pixels = drag.y - event.clientY;
    if (Math.abs(pixels) >= DRAG_THRESHOLD_PIXELS) drag.moved = true;

    const next = scrubbedValue({
      start: drag.start,
      pixels,
      min: Number(input.min),
      max: Number(input.max),
      step: Number(input.step),
      fine: drag.fine,
    });
    if (next === input.valueAsNumber) return;
    input.value = next;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });

  input.addEventListener("pointerup", () => {
    // A click without a drag switches to typing, with the whole value selected.
    if (drag && !drag.moved) {
      input.focus();
      input.select();
    }
    drag = null;
  });
  input.addEventListener("pointercancel", () => {
    drag = null;
  });
}
