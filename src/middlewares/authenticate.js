
import AppError from "../utils/AppError.js";
import { prisma } from "../config/prisma.js";
import { verifyAccessToken } from "../modules/auth/auth.token.js";

const allowedRoles = ["OWNER", "ADMIN", "MANAGER", "STAFF"];

export const authenticate = async (req, res, next) => {
  try {
    const authorization = req.headers.authorization;

    if (!authorization?.startsWith("Bearer ")) {
      throw new AppError("Authentication required", 401);
    }

    const token = authorization.slice(7).trim();

    if (!token) {
      throw new AppError("Authentication required", 401);
    }

    const payload = await verifyAccessToken(token);

    if (
      typeof payload.sub !== "string" ||
      typeof payload.organizationId !== "string" ||
      !allowedRoles.includes(payload.role)
    ) {
      throw new AppError("Invalid access token", 401);
    }

    const user = await prisma.user.findUnique({
      where: {
        id: payload.sub,
      },
      select: {
        id: true,
        organizationId: true,
        name: true,
        email: true,
        role: true,
        status: true,
        organization: {
          select: {
            id: true,
            status: true,
          },
        },
      },
    });

    if (
      !user ||
      user.status !== "ACTIVE" ||
      user.organization.status !== "ACTIVE" ||
      user.organizationId !== payload.organizationId
    ) {
      throw new AppError("Invalid or inactive account", 401);
    }

    req.user = {
      id: user.id,
      organizationId: user.organizationId,
      name: user.name,
      email: user.email,
      role: user.role,
    };

    next();
  } catch (error) {
    if (error instanceof AppError) {
      return next(error);
    }

    return next(new AppError("Invalid or expired access token", 401));
  }
};
