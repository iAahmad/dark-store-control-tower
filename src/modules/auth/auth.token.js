
import { SignJWT, jwtVerify } from "jose";
import { createHash, randomBytes, randomUUID } from "node:crypto";

import { env } from "../../config/env.js";

const secret = Buffer.from(env.ACCESS_TOKEN_SECRET, "hex");

const ISSUER = "dark-store-control-tower";
const AUDIENCE = "dark-store-control-tower-api";


export const generateAccessToken = async (user) => {
  return new SignJWT({
    organizationId: user.organizationId,
    role: user.role,
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(user.id)
    .setJti(randomUUID())
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(env.ACCESS_TOKEN_TTL)
    .sign(secret);
};


export const verifyAccessToken = async (token) => {
  const { payload } = await jwtVerify(token, secret, {
    algorithms: ["HS256"],
    issuer: ISSUER,
    audience: AUDIENCE,
  });

  return payload;
};


export const generateRefreshToken = () => {
  return randomBytes(64).toString("base64url");
};


export const hashRefreshToken = (token) => {
  return createHash("sha256").update(token).digest("hex");
};


export const generateRefreshTokenFamilyId = () => {
  return randomUUID();
};
