import assert from "node:assert/strict";
import test from "node:test";
import {
  fromPersistedAuctionStep,
  toPersistedAuctionStep,
} from "../src/lib/auctionDraftStep.js";

test("serializes every zero-based auction draft step as one-based", () => {
  assert.deepEqual([0, 1, 2, 3, 4].map(toPersistedAuctionStep), [1, 2, 3, 4, 5]);
});

test("restores one-based draft steps to the matching form step", () => {
  assert.deepEqual([1, 2, 3, 4, 5].map((step) => fromPersistedAuctionStep(step)), [0, 1, 2, 3, 4]);
});

test("restoration defaults missing or invalid steps and clamps out-of-range values", () => {
  assert.equal(fromPersistedAuctionStep(undefined), 0);
  assert.equal(fromPersistedAuctionStep(0), 0);
  assert.equal(fromPersistedAuctionStep(99), 4);
});
