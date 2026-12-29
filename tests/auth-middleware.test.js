
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { prisma } from "../src/config/prisma.js";
import { authenticate } from "../src/middlewares/authenticate.js";
import { generateAccessToken } from "../src/modules/auth/auth.token.js";

const testData = {
  organizationName: `Middleware Test Org ${Date.now()}`,
  slug: `middleware-test-${Date.now()}`,
  name: "Middleware Test User",
  email: `middleware-${Date.now()}@example.com`,
};

let organization;
let user;

const invokeMiddleware = async (authorization) => {
  const req = {
    headers: authorization ? { authorization } : {},
  };

  let nextError;

  await authenticate(req, {}, (error) => {
    nextError = error;
  });

  return { req, nextError };
};

describe("Authentication Middleware", () => {
  before(async () => {
    organization = await prisma.organization.create({
      data: {
        name: testData.organizationName,
        slug: testData.slug,
      },
    });

    user = await prisma.user.create({
      data: {
        organizationId: organization.id,
        name: testData.name,
        email: testData.email,
        passwordHash: "middleware-test-hash",
        role: "OWNER",
        status: "ACTIVE",
      },
    });
  });

  after(async () => {
    if (organization) {
      await prisma.organization.delete({
        where: { id: organization.id },
      });
    }

    await prisma.$disconnect();
  });

  it("should reject request without authorization header", async () => {
    const { nextError } = await invokeMiddleware();

    assert.equal(nextError.statusCode, 401);
    assert.equal(nextError.message, "Authentication required");
  });

  it("should reject invalid access token", async () => {
    const { nextError } = await invokeMiddleware(
      "Bearer invalid.jwt.token"
    );

    assert.equal(nextError.statusCode, 401);
  });

  it("should authenticate an active user", async () => {
    const token = await generateAccessToken(user);

    const { req, nextError } = await invokeMiddleware(
      `Bearer ${token}`
    );

    assert.equal(nextError, undefined);
    assert.equal(req.user.id, user.id);
    assert.equal(req.user.organizationId, organization.id);
    assert.equal(req.user.role, "OWNER");
    assert.equal(req.user.email, testData.email);
  });

  it("should reject an inactive user", async () => {
    await prisma.user.update({
      where: { id: user.id },
      data: { status: "INACTIVE" },
    });

    const token = await generateAccessToken(user);

    const { nextError } = await invokeMiddleware(
      `Bearer ${token}`
    );

    assert.equal(nextError.statusCode, 401);

    await prisma.user.update({
      where: { id: user.id },
      data: { status: "ACTIVE" },
    });
  });

  it("should reject a user from a suspended organization", async () => {
    await prisma.organization.update({
      where: { id: organization.id },
      data: { status: "INACTIVE" },
    });

    const token = await generateAccessToken(user);

    const { nextError } = await invokeMiddleware(
      `Bearer ${token}`
    );

    assert.equal(nextError.statusCode, 401);

    await prisma.organization.update({
      where: { id: organization.id },
      data: { status: "ACTIVE" },
    });
  });

  it("should use the latest role from the database", async () => {
    await prisma.user.update({
      where: { id: user.id },
      data: { role: "MANAGER" },
    });

    const token = await generateAccessToken({
      ...user,
      role: "STAFF",
    });

    const { req, nextError } = await invokeMiddleware(
      `Bearer ${token}`
    );

    assert.equal(nextError, undefined);
    assert.equal(req.user.role, "MANAGER");

    await prisma.user.update({
      where: { id: user.id },
      data: { role: "OWNER" },
    });
  });

  it("should reject a user from an inactive organization", async () => {
    const token = await generateAccessToken({
      ...user,
      organizationId: randomUUID(),
    });

    const { nextError } = await invokeMiddleware(
      `Bearer ${token}`
    );

    assert.equal(nextError.statusCode, 401);
  });
});
