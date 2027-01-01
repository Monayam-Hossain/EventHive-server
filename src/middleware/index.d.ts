import type { JwtPayload } from "jsonwebtoken";
import type { Role } from "../types";

interface AuthTokenPayload extends JwtPayload {
  id: number;
  role: Role;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthTokenPayload;
    }
  }
}

export {};
