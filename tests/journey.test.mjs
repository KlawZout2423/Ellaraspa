import test from "node:test";
import assert from "node:assert/strict";
import { clamp01, lineProgress, promiseFrame, ringFrame, scalePath } from "../src/lib/journey.ts";

const desktop = { width: 1440, height: 818, travel: 1200 };
const phone = { width: 390, height: 776, travel: 1200 };

test("clamp01 - keeps progress between 0 and 1", () => {
  assert.strictEqual(clamp01(-0.5), 0);
  assert.strictEqual(clamp01(0.25), 0.25);
  assert.strictEqual(clamp01(7), 1);
});

test("Ring - starts as a circle smaller than the screen", () => {
  const f = ringFrame({ ...desktop, scrolled: 0 });
  assert.ok(f.radius < desktop.height / 2, `radius ${f.radius} should sit inside the screen`);
  assert.strictEqual(f.cta, 0);
  assert.strictEqual(f.hint, 1);
});

test("Ring - fully covers every corner of the screen by the end", () => {
  for (const size of [desktop, phone]) {
    const f = ringFrame({ ...size, scrolled: size.travel });
    const corner = Math.hypot(size.width / 2, size.height / 2);
    assert.ok(f.radius >= corner, `radius ${f.radius} leaves a corner uncovered (${corner})`);
    assert.strictEqual(f.cta, 1);
    assert.strictEqual(f.hint, 0);
    assert.strictEqual(f.lineOpacity, 0);
  }
});

test("Ring - only grows as you scroll", () => {
  let last = 0;
  for (let scrolled = 0; scrolled <= desktop.travel; scrolled += 60) {
    const { radius } = ringFrame({ ...desktop, scrolled });
    assert.ok(radius >= last, `radius shrank at ${scrolled}`);
    last = radius;
  }
});

test("Ring - on a phone the portrait starts shifted so the face sits in the circle", () => {
  const start = ringFrame({ ...phone, scrolled: 0 });
  assert.ok(start.shift > 0);
  const end = ringFrame({ ...phone, scrolled: phone.travel });
  assert.strictEqual(end.shift, 0);
  assert.strictEqual(end.zoom, 1);
});

test("Ring - on a computer the wide photo is never shifted", () => {
  assert.strictEqual(ringFrame({ ...desktop, scrolled: 0 }).shift, 0);
});

test("Promise - the lines drift apart around the centre of the screen", () => {
  const before = promiseFrame({ top: 900, height: 900, viewport: 900 });
  const middle = promiseFrame({ top: 0, height: 900, viewport: 900 });
  const after = promiseFrame({ top: -900, height: 900, viewport: 900 });
  assert.ok(before.drift > 0);
  assert.strictEqual(middle.drift, 0);
  assert.ok(after.drift < 0);
});

test("Promise - the photos open up as the section arrives", () => {
  const before = promiseFrame({ top: 900, height: 900, viewport: 900 });
  const arrived = promiseFrame({ top: 100, height: 900, viewport: 900 });
  assert.ok(before.open < 1);
  assert.strictEqual(arrived.open, 1);
});

test("Gold line - scales the drawing to the real size of the page", () => {
  assert.strictEqual(scalePath("M-20 170 C 200 60", 2, 0.5), "M-40.0 85.0 C 400.0 30.0");
});

test("Gold line - keeps pace with reading and finishes at the dome", () => {
  const box = { top: 2000, height: 3000, gap: 100, viewport: 800 };
  assert.strictEqual(lineProgress(box), 0);
  assert.strictEqual(lineProgress({ ...box, top: -3000 }), 1);
  const halfway = lineProgress({ ...box, top: -1000 });
  assert.ok(halfway > 0.3 && halfway < 0.6, `halfway was ${halfway}`);
});
