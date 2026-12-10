import { test } from "node:test";
import assert from "node:assert/strict";
import { portraitLayout, portraitBodyHeight } from "../src/islands/portrait.ts";
test("different decoration and padding preserve the same small body, centre and feet without cropping", () => {
  for (const [w, h, b] of [
    [91, 104, { x: 41, y: 41, width: 26, height: 31 }],
    [174, 161, { x: 87, y: 126, width: 26, height: 31 }],
    [500, 900, { x: 420, y: 800, width: 40, height: 55 }],
    [56, 84, { x: 15, y: 48, width: 26, height: 31 }],
  ] as const) {
    const p = portraitLayout(w, h, b),
      scale = p.height / h;
    assert.ok(Math.abs(b.height * scale - portraitBodyHeight) < 1e-8);
    assert.ok(Math.abs(p.left + (b.x + b.width / 2) * scale - 40) < 1e-8);
    assert.ok(Math.abs(p.top + (b.y + b.height) * scale - 80) < 1e-8);
    assert.ok(Math.abs(p.width / p.height - w / h) < 1e-8);
    assert.equal(p.width, w * scale);
    assert.equal(p.height, h * scale);
  }
  const fallback = portraitLayout(80, 100, {
    x: 0,
    y: 0,
    width: 80,
    height: NaN,
  });
  assert.ok(Object.values(fallback).every(Number.isFinite));
  assert.equal(fallback.height, portraitBodyHeight);
});
