import assert from "node:assert/strict";
import test from "node:test";
import { getOperationScopes, isOperationBlocked } from "../src/lib/workspaceSyncPolicy.js";

test("a failed auction draft blocks dependent draft operations but not unrelated filters", () => {
  const blockedScopes = new Set(getOperationScopes("UPDATE_AUCTION_FORM", { auctionForm: { step: 0 } }));

  assert.equal(isOperationBlocked("CLEAR_AUCTION_FORM", { auctionForm: null }, blockedScopes), true);
  assert.equal(isOperationBlocked("UPDATE_FILTERS", { auctionListFilters: { page: 2 } }, blockedScopes), false);
});

test("a failed workspace clear blocks every later operation", () => {
  const blockedScopes = new Set(getOperationScopes("CLEAR_WORKSPACE", {}));

  assert.equal(isOperationBlocked("UPDATE_FILTERS", { auctionListFilters: { page: 2 } }, blockedScopes), true);
  assert.equal(isOperationBlocked("UPDATE_AUCTION_FORM", { auctionForm: { step: 1 } }, blockedScopes), true);
});

test("empty or unscoped failed operations block conservatively", () => {
  const blockedScopes = new Set(getOperationScopes("UNKNOWN_OPERATION", {}));

  assert.equal(isOperationBlocked("UPDATE_FILTERS", { auctionListFilters: { page: 2 } }, blockedScopes), true);
});
