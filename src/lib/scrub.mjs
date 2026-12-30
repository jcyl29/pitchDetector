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
 * Lets a mouse drag `target` up or down to change a number. Touch and pen are ignored, so
 * scrolling and native phone controls are unaffected. Hold Shift for fine steps.
 *
 * @param {EventTarget & {setPointerCapture?: Function}} target
 * @param {object} options
 * @param {() => boolean} [options.enabled] checked on each mouse press; false leaves the press alone
 * @param {() => number} options.read the current value, read when a drag starts
 * @param {(start: number) => {min: number, max: number, step: number}} options.bounds
 *   the allowed values for this drag, fixed when it starts
 * @param {(value: number) => void} options.write called each time the dragged value changes
 * @param {(moved: boolean) => void} [options.onEnd] called when the mouse is released;
 *   `moved` is false for a plain click
 */
export function attachScrub(
  target,
  { enabled = () => true, read, bounds, write, onEnd = () => {} },
) {
  let drag = null;
  let mousePress = false;

  target.addEventListener("pointerdown", (event) => {
    mousePress = event.pointerType === "mouse" && event.button === 0 && enabled();
    if (!mousePress) return;
    target.setPointerCapture?.(event.pointerId);
    const start = read();
    drag = {
      y: event.clientY,
      start,
      last: start,
      fine: event.shiftKey,
      moved: false,
      bounds: bounds(start),
    };
  });

  // Stops the browser focusing the element, opening a menu or selecting text during a drag.
  // Touch presses are never prevented, so native phone controls keep working.
  target.addEventListener("mousedown", (event) => {
    if (mousePress) event.preventDefault();
  });

  target.addEventListener("pointermove", (event) => {
    if (!drag) return;
    if (event.shiftKey !== drag.fine) {
      // Re-base when Shift is pressed or released so the value does not jump.
      Object.assign(drag, { y: event.clientY, start: drag.last, fine: event.shiftKey });
    }
    const pixels = drag.y - event.clientY;
    if (Math.abs(pixels) >= DRAG_THRESHOLD_PIXELS) drag.moved = true;

    const next = scrubbedValue({ start: drag.start, pixels, ...drag.bounds, fine: drag.fine });
    if (next === drag.last) return;
    drag.last = next;
    write(next);
  });

  target.addEventListener("pointerup", () => {
    if (!drag) return;
    const { moved } = drag;
    drag = null;
    onEnd(moved);
  });

  target.addEventListener("pointercancel", () => {
    if (!drag) return;
    drag = null;
    onEnd(true);
  });
}

/**
 * Drag-to-adjust for a number input, like a field in Photoshop or Logic. A plain click focuses
 * the field with its value selected for typing, and while it is focused the mouse edits text as
 * usual. Changes are reported through the input's normal "change" event.
 */
export function scrubNumberInput(input) {
  attachScrub(input, {
    enabled: () => document.activeElement !== input,
    read: () => (Number.isFinite(input.valueAsNumber) ? input.valueAsNumber : Number(input.min)),
    bounds: () => ({ min: Number(input.min), max: Number(input.max), step: Number(input.step) }),
    write: (value) => {
      input.value = value;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    },
    onEnd: (moved) => {
      if (moved) return;
      input.focus();
      input.select();
    },
  });
}
