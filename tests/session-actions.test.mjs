import test from "node:test";
import assert from "node:assert/strict";
import { sessionActions } from "../src/lib/session-actions.ts";

const STATUSES = ["confirmed", "arrived", "completed", "cancelled", "no_show"];

test("no-show - only a confirmed guest whose time has come can be marked no-show", () => {
  assert.equal(sessionActions("confirmed", { started: true, isOwner: false }).markNoShow, true);
  assert.equal(sessionActions("confirmed", { started: false, isOwner: false }).markNoShow, false);
  for (const status of ["arrived", "completed", "cancelled", "no_show"]) {
    assert.equal(sessionActions(status, { started: true, isOwner: true }).markNoShow, false, status);
  }
});

test("no-show - the owner can undo one", () => {
  const a = sessionActions("no_show", { started: true, isOwner: true });
  assert.equal(a.undoNoShow, true);
  assert.equal(a.noShowNote, null);
});

test("no-show - reception is told only the owner can undo it", () => {
  const a = sessionActions("no_show", { started: true, isOwner: false });
  assert.equal(a.undoNoShow, false);
  assert.match(a.noShowNote ?? "", /owner/i);
});

test("no-show - nothing to undo on other bookings", () => {
  for (const status of STATUSES.filter((s) => s !== "no_show")) {
    const a = sessionActions(status, { started: true, isOwner: true });
    assert.equal(a.undoNoShow, false, status);
    assert.equal(a.noShowNote, null, status);
  }
});

test("reschedule - a confirmed booking can be moved, even once its time has started", () => {
  assert.equal(sessionActions("confirmed", { started: false, isOwner: false }).reschedule, true);
  assert.equal(sessionActions("confirmed", { started: true, isOwner: false }).reschedule, true);
  for (const status of ["arrived", "completed", "cancelled", "no_show"]) {
    assert.equal(sessionActions(status, { started: false, isOwner: true }).reschedule, false, status);
  }
});
