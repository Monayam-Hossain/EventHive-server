import type { NextFunction, Request, Response } from "express";
import jwt, { type JwtPayload } from "jsonwebtoken";
import config from "../config";
import { AppError } from "../utils/AppError";
import type { Role } from "../types";

const auth = (...roles: Role[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      const header = req.headers.authorization;
      if (!header) {
        throw new AppError(401, "Unauthorized access");
      }

      let token = header.trim();
      if (token.toLowerCase().startsWith("bearer ")) {
        token = token.slice(7).trim();
      }
      if (!token) {
        throw new AppError(401, "Unauthorized access");
      }

      let decoded: JwtPayload;
      try {
        decoded = jwt.verify(token, config.jwtSecret) as JwtPayload;
      } catch {
        throw new AppError(401, "Invalid or expired token");
      }

      if (
        typeof decoded !== "object" ||
        decoded === null ||
        typeof decoded.id !== "number" ||
        (decoded.role !== "attendee" && decoded.role !== "organizer")
      ) {
        throw new AppError(401, "Invalid token payload");
      }

      const user = { id: decoded.id, role: decoded.role as Role };

      if (roles.length > 0 && !roles.includes(user.role)) {
        throw new AppError(403, "Forbidden: insufficient permissions");
      }

      req.user = user;
      next();
    } catch (error) {
      next(error);
    }
  };
};

export default auth;
