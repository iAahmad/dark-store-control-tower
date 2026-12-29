
import * as authService from "./auth.service.js";
import { env } from "../../config/env.js";

const isProduction = env.NODE_ENV === "production";

const refreshCookieOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: "lax",
  path: "/api/v1/auth",
};

const refreshCookieMaxAge =
  env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000;

const setRefreshTokenCookie = (res, refreshToken) => {
  res.cookie("refreshToken", refreshToken, {
    ...refreshCookieOptions,
    maxAge: refreshCookieMaxAge,
  });
};

const clearRefreshTokenCookie = (res) => {
  res.clearCookie("refreshToken", refreshCookieOptions);
};

export const register = async (req, res) => {
  const result = await authService.registerOwner(req.body);

  res.status(201).json({
    success: true,
    message: "Organization and owner account created successfully",
    data: result,
  });
};

export const login = async (req, res) => {
  const result = await authService.loginUser(req.body);

  setRefreshTokenCookie(res, result.refreshToken);

  res.status(200).json({
    success: true,
    message: "Login successful",
    data: {
      accessToken: result.accessToken,
      user: result.user,
    },
  });
};

// Refresh access token and rotate refresh token.
export const refresh = async (req, res) => {
  const refreshToken = req.cookies?.refreshToken;

  const result = await authService.refreshUserSession(refreshToken);

  setRefreshTokenCookie(res, result.refreshToken);

  res.status(200).json({
    success: true,
    message: "Session refreshed successfully",
    data: {
      accessToken: result.accessToken,
      user: result.user,
    },
  });
};

// Logout and revoke the current refresh token.
export const logout = async (req, res) => {
  const refreshToken = req.cookies?.refreshToken;

  await authService.logoutUser(refreshToken);

  clearRefreshTokenCookie(res);

  res.status(200).json({
    success: true,
    message: "Logout successful",
  });
};
