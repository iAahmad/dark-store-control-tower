
import argon2 from "argon2";
import { randomBytes } from "node:crypto";
import { Prisma } from "../../../generated/prisma/client.ts";

import { prisma } from "../../config/prisma.js";
import AppError from "../../utils/AppError.js";

import {
  generateAccessToken,
  generateRefreshToken,
  generateRefreshTokenFamilyId,
  hashRefreshToken,
} from "./auth.token.js";

import { env } from "../../config/env.js";

const createOrganizationSlug = (name) => {
  const baseSlug = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 65);

  const suffix = randomBytes(4).toString("hex");

  return `${baseSlug || "organization"}-${suffix}`;
};

export const registerOwner = async (data) => {
  const passwordHash = await argon2.hash(data.password, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 4,
  });

  const slug = createOrganizationSlug(data.organizationName);

  try {
    const result = await prisma.$transaction(async (tx) => {
      const existingUser = await tx.user.findUnique({
        where: {
          email: data.email,
        },
        select: {
          id: true,
        },
      });

      if (existingUser) {
        throw new AppError(
          "An account with this email already exists",
          409
        );
      }

      const organization = await tx.organization.create({
        data: {
          name: data.organizationName,
          slug,
        },
      });

      const user = await tx.user.create({
        data: {
          organizationId: organization.id,
          name: data.name,
          email: data.email,
          passwordHash,
          role: "OWNER",
          status: "ACTIVE",
        },
        select: {
          id: true,
          organizationId: true,
          name: true,
          email: true,
          role: true,
          status: true,
          createdAt: true,
        },
      });

      return {
        organization,
        user,
      };
    });

    return result;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const target = error.meta?.target;

      if (
        Array.isArray(target) &&
        target.includes("email")
      ) {
        throw new AppError(
          "An account with this email already exists",
          409
        );
      }

      throw new AppError(
        "Unable to create the organization. Please try again.",
        409
      );
    }

    throw error;
  }
};

export const loginUser = async ({ email, password }) => {
  const user = await prisma.user.findUnique({
    where: { email },
    include: {
      organization: {
        select: {
          id: true,
          name: true,
          slug: true,
          status: true,
        },
      },
    },
  });

  if (!user || user.status !== "ACTIVE") {
    throw new AppError("Invalid email or password", 401);
  }

  if (user.organization.status !== "ACTIVE") {
    throw new AppError("Invalid email or password", 401);
  }

  const isPasswordValid = await argon2.verify(
    user.passwordHash,
    password
  );

  if (!isPasswordValid) {
    throw new AppError("Invalid email or password", 401);
  }

  const accessToken = await generateAccessToken(user);
  const refreshToken = generateRefreshToken();
  const familyId = generateRefreshTokenFamilyId();

  const expiresAt = new Date(
    Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000
  );

  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: hashRefreshToken(refreshToken),
      familyId,
      expiresAt,
    },
  });

  return {
    accessToken,
    refreshToken,
    user: {
      id: user.id,
      organizationId: user.organizationId,
      organization: user.organization,
      name: user.name,
      email: user.email,
      role: user.role,
      status: user.status,
    },
  };
};

// Refresh token rotation
export const refreshUserSession = async (rawRefreshToken) => {
  if (
    typeof rawRefreshToken !== "string" ||
    rawRefreshToken.length === 0
  ) {
    throw new AppError("Refresh token is required", 401);
  }

  const tokenHash = hashRefreshToken(rawRefreshToken);
  const now = new Date();

  const result = await prisma.$transaction(async (tx) => {
    // Lock the token row to prevent concurrent rotations.
    const lockedRows = await tx.$queryRaw`
      SELECT id
      FROM refresh_tokens
      WHERE token_hash = ${tokenHash}
      FOR UPDATE
    `;

    if (lockedRows.length === 0) {
      return { status: "INVALID" };
    }

    const storedToken = await tx.refreshToken.findUnique({
      where: { tokenHash },
      include: {
        user: {
          include: {
            organization: {
              select: {
                id: true,
                name: true,
                slug: true,
                status: true,
              },
            },
          },
        },
      },
    });

    if (!storedToken) {
      return { status: "INVALID" };
    }

    // Detect reuse of an already revoked token.
    if (storedToken.revokedAt) {
      await tx.refreshToken.updateMany({
        where: {
          familyId: storedToken.familyId,
          revokedAt: null,
        },
        data: {
          revokedAt: now,
        },
      });

      return { status: "REUSED" };
    }

    if (storedToken.expiresAt <= now) {
      return { status: "EXPIRED" };
    }

    const user = storedToken.user;

    if (
      user.status !== "ACTIVE" ||
      user.organization.status !== "ACTIVE"
    ) {
      await tx.refreshToken.updateMany({
        where: {
          familyId: storedToken.familyId,
          revokedAt: null,
        },
        data: {
          revokedAt: now,
        },
      });

      return { status: "INACTIVE" };
    }

    const newRefreshToken = generateRefreshToken();
    const newAccessToken = await generateAccessToken(user);

    const newExpiresAt = new Date(
      Date.now() +
        env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000
    );

    // Revoke the old token.
    await tx.refreshToken.update({
      where: {
        id: storedToken.id,
      },
      data: {
        revokedAt: now,
      },
    });

    // Create the replacement token in the same transaction.
    await tx.refreshToken.create({
      data: {
        userId: storedToken.userId,
        tokenHash: hashRefreshToken(newRefreshToken),
        familyId: storedToken.familyId,
        expiresAt: newExpiresAt,
      },
    });

    return {
      status: "SUCCESS",
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
      user: {
        id: user.id,
        organizationId: user.organizationId,
        organization: user.organization,
        name: user.name,
        email: user.email,
        role: user.role,
        status: user.status,
      },
    };
  });

  if (result.status === "REUSED") {
    throw new AppError(
      "Refresh token reuse detected. Please login again.",
      401
    );
  }

  if (result.status === "EXPIRED") {
    throw new AppError("Refresh token has expired", 401);
  }

  if (
    result.status === "INVALID" ||
    result.status === "INACTIVE"
  ) {
    throw new AppError("Invalid refresh token", 401);
  }

  return {
    accessToken: result.accessToken,
    refreshToken: result.refreshToken,
    user: result.user,
  };
};

// Logout and revoke current refresh token.
export const logoutUser = async (rawRefreshToken) => {
  if (
    typeof rawRefreshToken !== "string" ||
    rawRefreshToken.length === 0
  ) {
    return;
  }

  const tokenHash = hashRefreshToken(rawRefreshToken);

  await prisma.refreshToken.updateMany({
    where: {
      tokenHash,
      revokedAt: null,
    },
    data: {
      revokedAt: new Date(),
    },
  });
};
