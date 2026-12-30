# pitchDetector
Pitch detector app. built with Claude

https://jcyl29.github.io/pitchDetector/

## Code quality

Install the development tools with `pnpm install`.

- `pnpm format` formats the HTML, CSS, and JavaScript files with Oxfmt.
- `pnpm format:check` checks formatting without changing files.
- `pnpm lint` runs Oxlint for JavaScript, html-validate for HTML, and Stylelint for CSS.

Git runs `pnpm format:check` before each commit. To enable the tracked hook in a fresh clone, run `git config core.hooksPath .githooks`.

## Running locally

`pnpm serve` (or `python3 -m http.server 8000 --bind localhost`), then open http://localhost:8000. The server is bound to `localhost`, which browsers treat as a secure context, so the microphone prompt works.

## Recording notes

Start the mic and hum. The bar under the meter fills while your pitch is steady; when it is full, the note is recorded into the next of the 8 slots. A repeat of the same note is recorded after you pause briefly or re-articulate it ("mm-mm"). `pnpm test` runs the segmentation tests; tuning values are in the Settings panel on the page, and their defaults live in `settings.mjs`.
