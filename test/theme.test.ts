// Theme resolution: stored choice wins, otherwise OS preference.
import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveTheme, nextTheme, THEME_STORAGE_KEY } from "../web/theme.ts";

test("resolveTheme: explicit stored choice overrides OS", () => {
  assert.equal(resolveTheme("dark", false), "dark");
  assert.equal(resolveTheme("light", true), "light");
});

test("resolveTheme: no/invalid stored value follows prefers-color-scheme", () => {
  assert.equal(resolveTheme(null, true), "dark");
  assert.equal(resolveTheme(null, false), "light");
  assert.equal(resolveTheme(undefined, true), "dark");
  assert.equal(resolveTheme("sepia", false), "light");
  assert.equal(resolveTheme("", true), "dark");
});

test("nextTheme toggles and storage key is stable", () => {
  assert.equal(nextTheme("dark"), "light");
  assert.equal(nextTheme("light"), "dark");
  assert.equal(THEME_STORAGE_KEY, "agentleak-theme");
});
