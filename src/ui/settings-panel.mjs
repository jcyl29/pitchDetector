import { element } from "../lib/dom.mjs";
import { scrubNumberInput } from "../lib/scrub.mjs";
import { DEFAULT_SETTINGS, SETTINGS } from "../settings/settings.mjs";

/** Number inputs generated from the SETTINGS list, using native HTML constraint validation. */
export class SettingsPanel {
  #container;
  #onChange = null;
  #onRestoreDefaults = null;

  constructor(container, restoreButton) {
    this.#container = container;
    restoreButton.addEventListener("click", () => this.#onRestoreDefaults?.());
  }

  onChange(handler) {
    this.#onChange = handler;
  }

  onRestoreDefaults(handler) {
    this.#onRestoreDefaults = handler;
  }

  render(values) {
    // Re-rendering on every change must not collapse an open Advanced section.
    const wasOpen = this.#container.querySelector(".advanced")?.open ?? false;
    const rows = (advanced) =>
      SETTINGS.filter((setting) => Boolean(setting.advanced) === advanced).map((setting) =>
        this.#row(setting, values),
      );

    this.#container.replaceChildren(
      ...rows(false),
      element(
        "details",
        { className: "advanced", open: wasOpen },
        element("summary", { textContent: "Advanced" }),
        element("div", { className: "settings-grid" }, ...rows(true)),
      ),
    );
  }

  #row({ key, label, unit, min, max, step, hint }, values) {
    const input = element("input", {
      type: "number",
      name: key,
      min,
      max,
      step,
      value: values[key],
      placeholder: DEFAULT_SETTINGS[key],
      required: true,
      autocomplete: "off",
      inputMode: Number.isInteger(step) ? "numeric" : "decimal",
    });
    // The browser's own constraint validation (min, max, step, required) decides validity.
    input.addEventListener("change", () => {
      if (input.reportValidity()) this.#onChange?.(key, input.valueAsNumber);
    });
    // With a mouse the number can be dragged; touch devices use the native number keypad.
    scrubNumberInput(input);
    return element(
      "label",
      {
        title: `${hint} Drag the number up or down with a mouse; click it to type; hold Shift for fine steps.`,
      },
      element("span", { textContent: unit ? `${label} (${unit})` : label }),
      input,
    );
  }
}
