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
    "An account with this email already exists.",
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
