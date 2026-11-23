import { test } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { SITE_READ_LIMIT_MS, withinLimit } from "../src/lib/site-read.ts";

/** A real Supabase client whose network is replaced by `fetch`. */
const clientWith = (fetch) => createClient("https://example.supabase.co", "anon-key", { global: { fetch } });

/**
 * Like a real fetch, it stops the moment the request is cancelled, and until then its connection
 * keeps the process running (Node won't wait on the time limit's timer alone).
 */
function cancellable(init, keepGoing) {
  return new Promise((resolve, reject) => {
    const signal = init?.signal;
    if (signal?.aborted) return reject(signal.reason);
    const connection = setInterval(() => {}, 1000);
    const finish = (settle) => (value) => {
      clearInterval(connection);
      settle(value);
    };
    signal?.addEventListener("abort", () => finish(reject)(signal.reason));
    keepGoing(finish(resolve), finish(reject));
  });
}

const dropsEveryTime = (_url, init) => cancellable(init, (_ok, fail) => fail(new TypeError("fetch failed")));
const neverAnswers = (_url, init) => cancellable(init, () => {});

test("Site lookups - give up within the limit when the connection keeps dropping", { timeout: 5000 }, async () => {
  const started = Date.now();
  const { data, error } = await withinLimit(
    clientWith(dropsEveryTime).from("spa_settings").select("*").eq("id", 1),
    200,
  ).maybeSingle();
  const took = Date.now() - started;
  assert.equal(data, null);
  assert.ok(error, "the page should get an error it can fall back from");
  assert.ok(took < 1500, `took ${took}ms: the client's own retries ran past the limit`);
});

test("Site lookups - give up within the limit when the database never answers", { timeout: 5000 }, async () => {
  const started = Date.now();
  const { data, error } = await withinLimit(clientWith(neverAnswers).from("services").select("*"), 200);
  assert.equal(data, null);
  assert.ok(error);
  assert.ok(Date.now() - started < 1500);
});

test("Site lookups - a healthy lookup still returns its rows", { timeout: 5000 }, async () => {
  const healthy = () => Promise.resolve(Response.json([{ id: 1, spa_name: "Elara" }]));
  const { data, error } = await withinLimit(clientWith(healthy).from("spa_settings").select("*"));
  assert.equal(error, null);
  assert.deepEqual(data, [{ id: 1, spa_name: "Elara" }]);
});

test("Site lookups - the limit ends well before Next.js stops waiting for a saved copy (50 s)", () => {
  assert.ok(SITE_READ_LIMIT_MS <= 20_000);
});
