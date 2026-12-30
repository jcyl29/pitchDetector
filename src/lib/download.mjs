import { element } from "./dom.mjs";

/** Offers `data` to the user as a file download. */
export function downloadFile(filename, data, type) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  element("a", { href: url, download: filename }).click();
  // Give the browser a moment to start the download before releasing the blob.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
