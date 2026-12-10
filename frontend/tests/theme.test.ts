import { test } from "node:test";
import assert from "node:assert/strict";
import { applyTheme, readTheme } from "../src/theme.ts";

test("theme defaults safely when storage is missing or unreadable", () => {
  for (const value of [null, "system", "unknown"]) {
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: { getItem: () => value },
    });
    assert.equal(readTheme(), "system");
  }
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    get() {
      throw Error("blocked storage");
    },
  });
  assert.equal(readTheme(), "system");
  Reflect.deleteProperty(globalThis, "localStorage");
});

test("explicit preferences override the device and system follows device changes", () => {
  let deviceDark = true;
  const dataset: Record<string, string> = {};
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: { documentElement: { dataset } },
  });
  Object.defineProperty(globalThis, "matchMedia", {
    configurable: true,
    value: () => ({ matches: deviceDark }),
  });
  try {
    applyTheme("light");
    assert.equal(dataset.theme, "light");
    applyTheme("system");
    assert.equal(dataset.theme, "dark");
    deviceDark = false;
    applyTheme("system");
    assert.equal(dataset.theme, "light");
    applyTheme("dark");
    assert.equal(dataset.theme, "dark");
  } finally {
    Reflect.deleteProperty(globalThis, "document");
    Reflect.deleteProperty(globalThis, "matchMedia");
  }
});
