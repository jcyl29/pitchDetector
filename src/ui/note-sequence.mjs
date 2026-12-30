import { element } from "../lib/dom.mjs";
import { formatMidi, midiRange } from "../music/notes.mjs";

const DELETE = "delete";

// Offers every semitone within `octaves` of `midi`, then a separator and a delete option.
function fillNoteOptions(select, midi, octaves) {
  const notes = midiRange(midi, octaves).map(
    (value) => new Option(formatMidi(value), value, false, value === midi),
  );
  // <hr> is a native separator inside a <select>.
  select.replaceChildren(...notes, element("hr"), new Option("Delete note", DELETE));
}

/** The row of note slots. Recorded notes are native <select>s so they can be edited in place. */
export class NoteSequence {
  #list;
  #onEdit = null;
  #onDelete = null;

  constructor(list) {
    this.#list = list;
  }

  onEdit(handler) {
    this.#onEdit = handler;
  }

  onDelete(handler) {
    this.#onDelete = handler;
  }

  render(notes, capacity, octaves) {
    const slots = Array.from({ length: capacity }, (_, index) => {
      const midi = notes[index]?.midi;
      const slot =
        midi === undefined
          ? element("li", { textContent: "–" })
          : element("li", {}, this.#select(index, midi, octaves));
      slot.dataset.filled = midi !== undefined;
      slot.dataset.next = index === notes.length;
      return slot;
    });
    this.#list.replaceChildren(...slots);
  }

  /** Marks the slot being played; pass null to clear. */
  highlight(index) {
    [...this.#list.children].forEach((slot, i) => {
      slot.dataset.playing = i === index;
    });
  }

  // A <select> styled as the slot, so clicking the note opens the menu directly.
  #select(index, midi, octaves) {
    const select = element("select", { ariaLabel: `Note ${index + 1}` });
    fillNoteOptions(select, midi, octaves);
    select.addEventListener("change", () => {
      if (select.value === DELETE) {
        this.#onDelete?.(index);
        return;
      }
      const edited = Number(select.value);
      this.#onEdit?.(index, edited);
      // Re-centre the choices on the new note; keeps focus because the element is reused.
      fillNoteOptions(select, edited, octaves);
    });
    return select;
  }
}
