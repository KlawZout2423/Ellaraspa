import test from "node:test";
import assert from "node:assert/strict";
import { STAFF_KEY_ERROR, staffAccountError } from "../src/lib/format.ts";

test("a made-up service key points the owner at the key setting", () => {
  assert.equal(staffAccountError({ status: 401, message: "Invalid API key" }), STAFF_KEY_ERROR);
});

test("the anon key used as the service key points the owner at the key setting", () => {
  assert.equal(
    staffAccountError({ status: 401, code: "no_authorization", message: "This endpoint requires a valid Bearer token" }),
    STAFF_KEY_ERROR,
  );
});

test("an email already in use says so", () => {
  assert.equal(
    staffAccountError({
      status: 422,
      code: "email_exists",
      message: "A user with this email address has already been registered",
    }),
    "An account with this email already exists. If they're on the staff list as Deactivated, choose Reactivate instead.",
  );
});

test("a password Supabase refuses shows Supabase's reason", () => {
  assert.equal(
    staffAccountError({
      status: 422,
      code: "weak_password",
      message: "Password should contain at least one number.",
    }),
    "Password should contain at least one number.",
  );
});

test("a network failure asks the owner to try again", () => {
  assert.equal(
    staffAccountError({ status: 0, message: "fetch failed" }),
    "Network hiccup reaching the server. Please try again in a moment.",
  );
});

test("anything else keeps the general message", () => {
  assert.equal(
    staffAccountError({ status: 500, message: "Database error creating new user" }),
    "Could not create the account. Please try again.",
  );
});

test("therapist errors read as plain sentences", async () => {
  const { friendlyError } = await import("../src/lib/format.ts");
  const cases = [
    ["THERAPIST_BUSY", "That therapist already has a guest at this time."],
    ["THERAPIST_REQUIRED", "Choose the therapist first."],
    ["THERAPIST_INACTIVE", "That therapist has been switched off."],
    ["THERAPIST_LOCKED", "Only the owner can change the therapist on a finished session."],
    ["THERAPIST_NAME_INVALID", "Enter the therapist's name (2 to 100 characters)."],
    [
      "THERAPIST_SWITCHED_OFF",
      "A therapist with that name has been switched off. The owner can switch them back on under Staff.",
    ],
    ["CHECKIN_NOT_ALLOWED", "Only confirmed bookings can be checked in."],
    ["SESSION_LOCKED", "Only the owner can reopen a finished session."],
    [
      'duplicate key value violates unique constraint "therapists_name_uniq"',
      "There's already a therapist with that name.",
    ],
  ];
  for (const [message, expected] of cases) {
    assert.equal(friendlyError({ message }), expected, message);
  }
});
