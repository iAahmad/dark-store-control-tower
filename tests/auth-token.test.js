
import test from "node:test";
import assert from "node:assert/strict";

import {
  generateAccessToken,
  verifyAccessToken,
} from "../src/modules/auth/auth.token.js";

const testUser = {
  id: "550e8400-e29b-41d4-a716-446655440000",
  organizationId: "550e8400-e29b-41d4-a716-446655440001",
  role: "OWNER",
};

test("should generate and verify an access token", async () => {
  const token = await generateAccessToken(testUser);

  assert.equal(typeof token, "string");

  const payload = await verifyAccessToken(token);

  assert.equal(payload.sub, testUser.id);
  assert.equal(payload.organizationId, testUser.organizationId);
  assert.equal(payload.role, testUser.role);
});

test("should reject an invalid access token", async () => {
  await assert.rejects(
    verifyAccessToken("invalid.jwt.token")
  );
});

test("should reject a modified access token", async () => {
  const token = await generateAccessToken(testUser);
  const modifiedToken = `${token.slice(0, -2)}ab`;

  await assert.rejects(
    verifyAccessToken(modifiedToken)
  );
});
