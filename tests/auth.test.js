
import { describe, it, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import argon2 from "argon2";

import app from "../src/app.js";
import { prisma } from "../src/config/prisma.js";
import { hashRefreshToken } from "../src/modules/auth/auth.token.js";

const testData = {
  organizationName: `Auth Test Org ${Date.now()}`,
  name: "Test Owner",
  email: `owner-${Date.now()}@example.com`,
  password: "StrongPassword123!",
};

let organizationId;
let userId;

const loginAndGetRefreshCookie = async () => {
  const response = await request(app)
    .post("/api/v1/auth/login")
    .send({
      email: testData.email,
      password: testData.password,
    });

  assert.equal(response.status, 200);

  const cookies = response.headers["set-cookie"] || [];

  const refreshCookie = cookies.find((cookie) =>
    cookie.startsWith("refreshToken=")
  );

  assert.ok(refreshCookie);

  return refreshCookie.split(";")[0];
};

describe("Authentication API", () => {
  after(async () => {
    if (organizationId) {
      await prisma.organization.delete({
        where: { id: organizationId },
      });
    }

    await prisma.$disconnect();
  });

  describe("Owner Registration", () => {
    it("should register an organization and OWNER account", async () => {
      const response = await request(app)
        .post("/api/v1/auth/register")
        .send(testData);

      assert.equal(response.status, 201);
      assert.equal(response.body.success, true);

      assert.equal(
        response.body.data.organization.name,
        testData.organizationName
      );

      assert.equal(response.body.data.user.email, testData.email);
      assert.equal(response.body.data.user.role, "OWNER");
      assert.equal(response.body.data.user.status, "ACTIVE");

      assert.ok(response.body.data.organization.id);
      assert.ok(response.body.data.user.id);

      assert.equal(response.body.data.user.passwordHash, undefined);

      organizationId = response.body.data.organization.id;
      userId = response.body.data.user.id;

      const savedUser = await prisma.user.findUnique({
        where: { id: userId },
      });

      assert.ok(savedUser);
      assert.notEqual(savedUser.passwordHash, testData.password);

      assert.equal(
        await argon2.verify(savedUser.passwordHash, testData.password),
        true
      );
    });

    it("should reject duplicate email registration", async () => {
      const response = await request(app)
        .post("/api/v1/auth/register")
        .send(testData);

      assert.equal(response.status, 409);
      assert.equal(response.body.success, false);
    });

    it("should reject invalid email", async () => {
      const response = await request(app)
        .post("/api/v1/auth/register")
        .send({
          ...testData,
          email: "invalid-email",
        });

      assert.equal(response.status, 400);
      assert.equal(response.body.success, false);
    });

    it("should reject weak passwords", async () => {
      const response = await request(app)
        .post("/api/v1/auth/register")
        .send({
          ...testData,
          email: `weak-${Date.now()}@example.com`,
          password: "weak",
        });

      assert.equal(response.status, 400);
      assert.equal(response.body.success, false);
    });

    it("should reject client-supplied roles", async () => {
      const response = await request(app)
        .post("/api/v1/auth/register")
        .send({
          ...testData,
          email: `admin-${Date.now()}@example.com`,
          role: "ADMIN",
        });

      assert.equal(response.status, 400);
      assert.equal(response.body.success, false);
    });

    it("should reject missing registration fields", async () => {
      const response = await request(app)
        .post("/api/v1/auth/register")
        .send({
          name: "Test Owner",
          email: "missing@example.com",
        });

      assert.equal(response.status, 400);
      assert.equal(response.body.success, false);
    });
  });

  describe("Login", () => {
    it("should login with valid credentials", async () => {
      const response = await request(app)
        .post("/api/v1/auth/login")
        .send({
          email: testData.email,
          password: testData.password,
        });

      assert.equal(response.status, 200);
      assert.equal(response.body.success, true);

      assert.ok(response.body.data.accessToken);
      assert.equal(response.body.data.user.email, testData.email);
      assert.equal(response.body.data.user.role, "OWNER");

      assert.equal(response.body.data.user.passwordHash, undefined);
    });

    it("should reject an incorrect password", async () => {
      const response = await request(app)
        .post("/api/v1/auth/login")
        .send({
          email: testData.email,
          password: "WrongPassword123!",
        });

      assert.equal(response.status, 401);
      assert.equal(response.body.success, false);
    });

    it("should reject an unknown email", async () => {
      const response = await request(app)
        .post("/api/v1/auth/login")
        .send({
          email: "unknown-user@example.com",
          password: "StrongPassword123!",
        });

      assert.equal(response.status, 401);
      assert.equal(response.body.success, false);
    });

    it("should reject an inactive user", async () => {
      await prisma.user.update({
        where: { id: userId },
        data: { status: "INACTIVE" },
      });

      try {
        const response = await request(app)
          .post("/api/v1/auth/login")
          .send({
            email: testData.email,
            password: testData.password,
          });

        assert.equal(response.status, 401);
        assert.equal(response.body.success, false);
      } finally {
        await prisma.user.update({
          where: { id: userId },
          data: { status: "ACTIVE" },
        });
      }
    });

    it("should reject login when organization is inactive", async () => {
      await prisma.organization.update({
        where: { id: organizationId },
        data: { status: "INACTIVE" },
      });

      try {
        const response = await request(app)
          .post("/api/v1/auth/login")
          .send({
            email: testData.email,
            password: testData.password,
          });

        assert.equal(response.status, 401);
        assert.equal(response.body.success, false);
      } finally {
        await prisma.organization.update({
          where: { id: organizationId },
          data: { status: "ACTIVE" },
        });
      }
    });

    it("should send refresh token in an HttpOnly cookie", async () => {
      const response = await request(app)
        .post("/api/v1/auth/login")
        .send({
          email: testData.email,
          password: testData.password,
        });

      assert.equal(response.status, 200);

      const cookies = response.headers["set-cookie"] || [];

      const refreshCookie = cookies.find((cookie) =>
        cookie.startsWith("refreshToken=")
      );

      assert.ok(refreshCookie);
      assert.match(refreshCookie, /HttpOnly/i);
    });

    it("should not expose refresh token in JSON response", async () => {
      const response = await request(app)
        .post("/api/v1/auth/login")
        .send({
          email: testData.email,
          password: testData.password,
        });

      assert.equal(response.status, 200);
      assert.equal(response.body.data.refreshToken, undefined);
    });

    it("should reject invalid login request body", async () => {
      const response = await request(app)
        .post("/api/v1/auth/login")
        .send({
          email: "invalid-email",
          password: "",
        });

      assert.equal(response.status, 400);
      assert.equal(response.body.success, false);
    });
  });

  describe("Refresh Token", () => {
    it("should refresh access token and rotate refresh token", async () => {
      const oldCookie = await loginAndGetRefreshCookie();

      const oldToken = decodeURIComponent(
        oldCookie.split("=")[1]
      );

      const oldTokenHash = hashRefreshToken(oldToken);

      const response = await request(app)
        .post("/api/v1/auth/refresh")
        .set("Cookie", oldCookie);

      assert.equal(response.status, 200);
      assert.equal(response.body.success, true);

      assert.ok(response.body.data.accessToken);
      assert.equal(response.body.data.user.email, testData.email);
      assert.equal(response.body.data.refreshToken, undefined);

      const cookies = response.headers["set-cookie"] || [];

      const newCookie = cookies.find((cookie) =>
        cookie.startsWith("refreshToken=")
      );

      assert.ok(newCookie);
      assert.notEqual(newCookie.split(";")[0], oldCookie);

      const oldTokenRecord = await prisma.refreshToken.findUnique({
        where: { tokenHash: oldTokenHash },
      });

      assert.ok(oldTokenRecord);
      assert.ok(oldTokenRecord.revokedAt);
    });

    it("should reject refresh without cookie", async () => {
      const response = await request(app)
        .post("/api/v1/auth/refresh");

      assert.equal(response.status, 401);
      assert.equal(response.body.success, false);
    });

    it("should reject expired refresh token", async () => {
      const cookie = await loginAndGetRefreshCookie();

      const token = decodeURIComponent(cookie.split("=")[1]);

      await prisma.refreshToken.update({
        where: {
          tokenHash: hashRefreshToken(token),
        },
        data: {
          expiresAt: new Date(Date.now() - 1000),
        },
      });

      const response = await request(app)
        .post("/api/v1/auth/refresh")
        .set("Cookie", cookie);

      assert.equal(response.status, 401);
      assert.equal(response.body.success, false);
    });

    it("should revoke token family when a revoked token is reused", async () => {
      const oldCookie = await loginAndGetRefreshCookie();

      const oldToken = decodeURIComponent(
        oldCookie.split("=")[1]
      );

      const oldTokenHash = hashRefreshToken(oldToken);

      // First refresh: rotate the old refresh token.
      const firstResponse = await request(app)
        .post("/api/v1/auth/refresh")
        .set("Cookie", oldCookie);

      assert.equal(firstResponse.status, 200);

      const cookies = firstResponse.headers["set-cookie"] || [];

      const newCookie = cookies.find((cookie) =>
        cookie.startsWith("refreshToken=")
      );

      assert.ok(newCookie, "New refresh cookie should exist");

      const newToken = decodeURIComponent(
        newCookie.split(";")[0].split("=")[1]
      );

      const newTokenHash = hashRefreshToken(newToken);

      // Verify replacement token before reuse.
      const newTokenBeforeReuse = await prisma.refreshToken.findUnique({
        where: {
          tokenHash: newTokenHash,
        },
      });

      console.log("NEW TOKEN HASH:", newTokenHash);
      console.log("NEW TOKEN BEFORE REUSE:", newTokenBeforeReuse);

      assert.ok(
        newTokenBeforeReuse,
        "Replacement refresh token should exist in database"
      );

      assert.equal(newTokenBeforeReuse.revokedAt, null);

      // Reuse the old revoked token.
      const reuseResponse = await request(app)
        .post("/api/v1/auth/refresh")
        .set("Cookie", oldCookie);

      assert.equal(reuseResponse.status, 401);

      // Check both tokens after family revocation.
      const [oldTokenRecord, newTokenRecord, familyRecords] =
        await Promise.all([
          prisma.refreshToken.findUnique({
            where: { tokenHash: oldTokenHash },
          }),

          prisma.refreshToken.findUnique({
            where: { tokenHash: newTokenHash },
          }),

          prisma.refreshToken.findMany({
            where: {
              familyId: newTokenBeforeReuse.familyId,
            },
          }),
        ]);

      console.log("OLD TOKEN AFTER REUSE:", oldTokenRecord);
      console.log("NEW TOKEN AFTER REUSE:", newTokenRecord);
      console.log("TOKEN FAMILY AFTER REUSE:", familyRecords);

      assert.ok(oldTokenRecord, "Old token should exist");
      assert.ok(newTokenRecord, "New token should exist");

      assert.ok(
        oldTokenRecord.revokedAt,
        "Old token should be revoked"
      );

      assert.ok(
        newTokenRecord.revokedAt,
        "Replacement token should also be revoked"
      );

      assert.ok(
        familyRecords.every((token) => token.revokedAt !== null),
        "Every token in the family should be revoked"
      );
    });
  });

  describe("Logout", () => {
    it("should logout and revoke refresh token", async () => {
      const cookie = await loginAndGetRefreshCookie();

      const token = decodeURIComponent(cookie.split("=")[1]);
      const tokenHash = hashRefreshToken(token);

      const response = await request(app)
        .post("/api/v1/auth/logout")
        .set("Cookie", cookie);

      assert.equal(response.status, 200);
      assert.equal(response.body.success, true);

      const tokenRecord = await prisma.refreshToken.findUnique({
        where: { tokenHash },
      });

      assert.ok(tokenRecord);
      assert.ok(tokenRecord.revokedAt);

      const refreshResponse = await request(app)
        .post("/api/v1/auth/refresh")
        .set("Cookie", cookie);

      assert.equal(refreshResponse.status, 401);
    });

    it("should logout successfully without refresh cookie", async () => {
      const response = await request(app)
        .post("/api/v1/auth/logout");

      assert.equal(response.status, 200);
      assert.equal(response.body.success, true);
    });
  });
});
