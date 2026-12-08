import assert from "node:assert/strict";
import test from "node:test";
import { toSignupPayload } from "../src/lib/signupPayload.js";

test("maps the signup form fullName to the backend fullname field", () => {
  const payload = toSignupPayload({
    fullName: "Alex Johnson",
    username: "alexj",
    email: "alex@example.com",
    password: "securepass",
  });

  assert.deepEqual(payload, {
    username: "alexj",
    fullname: "Alex Johnson",
    email: "alex@example.com",
    password: "securepass",
  });
  assert.equal("fullName" in payload, false);
});
