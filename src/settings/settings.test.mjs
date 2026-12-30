import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { DEFAULT_SETTINGS, SETTINGS, loadSettings, saveSettings } from "./settings.mjs";

const STORAGE_KEY = "pitchDetector.settings";

function stubStorage(initial = {}) {
  const store = new Map(Object.entries(initial));
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => store.set(key, String(value)),
    },
  });
  return store;
}

afterEach(() => {
  delete globalThis.localStorage;
});

test("every setting has a unique key and a default inside its own limits", () => {
  const keys = SETTINGS.map(({ key }) => key);
  assert.equal(new Set(keys).size, keys.length);
  for (const { key, min, max, value } of SETTINGS) {
    assert.ok(min < max, `${key} min < max`);
    assert.ok(value >= min && value <= max, `${key} default within range`);
  }
  assert.deepEqual(Object.keys(DEFAULT_SETTINGS), keys);
});

test("the tempo defaults to 80 BPM", () => {
  assert.equal(DEFAULT_SETTINGS.bpm, 80);
});

test("loads defaults when nothing is saved", () => {
  stubStorage();
  assert.deepEqual(loadSettings(), DEFAULT_SETTINGS);
});

test("saved values override defaults; unknown, non-numeric and corrupt data are ignored", () => {
  stubStorage({ [STORAGE_KEY]: JSON.stringify({ holdMs: 90, bogus: 5, gapMs: "x", bpm: null }) });
  assert.deepEqual(loadSettings(), { ...DEFAULT_SETTINGS, holdMs: 90 });

  stubStorage({ [STORAGE_KEY]: "{not json" });
  assert.deepEqual(loadSettings(), DEFAULT_SETTINGS);
});

test("settings saved by an older version pick up defaults for new keys", () => {
  stubStorage({ [STORAGE_KEY]: JSON.stringify({ holdMs: 150 }) });
  assert.equal(loadSettings().editOctaves, DEFAULT_SETTINGS.editOctaves);
});

test("saveSettings round-trips through loadSettings", () => {
  stubStorage();
  saveSettings({ ...DEFAULT_SETTINGS, holdMs: 120, noteCount: 5 });
  assert.equal(loadSettings().holdMs, 120);
  assert.equal(loadSettings().noteCount, 5);
});

test("works when storage is unavailable", () => {
  assert.deepEqual(loadSettings(), DEFAULT_SETTINGS);
  assert.doesNotThrow(() => saveSettings(DEFAULT_SETTINGS));
});
