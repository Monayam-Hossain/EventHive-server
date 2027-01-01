import bcrypt from "bcryptjs";
import jwt, { type SignOptions } from "jsonwebtoken";
import { pool } from "../../db";
import config from "../../config";
import type { Role } from "../../types";
import { AppError } from "../../utils/AppError";
import {
  asRecord,
  isNonEmptyString,
  throwValidationError,
} from "../../utils/validation";
import type { AppErrorItem } from "../../utils/AppError";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const signupUserIntoDB = async (payload: unknown) => {
  const body = asRecord(payload);
  const errors: AppErrorItem[] = [];

  if (!isNonEmptyString(body.name)) {
    errors.push({ field: "name", message: "Name is required" });
  }
  if (
    !isNonEmptyString(body.email) ||
    !emailPattern.test(body.email.trim())
  ) {
    errors.push({ field: "email", message: "Valid email is required" });
  }
  if (!isNonEmptyString(body.password)) {
    errors.push({ field: "password", message: "Password is required" });
  }

  let role: Role = "attendee";
  if (body.role !== undefined) {
    if (body.role !== "attendee" && body.role !== "organizer") {
      errors.push({
        field: "role",
        message: "Role must be either attendee or organizer",
      });
    } else {
      role = body.role;
    }
  }

  if (errors.length > 0) {
    throwValidationError(errors);
  }

  const name = (body.name as string).trim();
  const email = (body.email as string).trim();
  const password = body.password as string;

  const existing = await pool.query(`SELECT id FROM users WHERE email = $1`, [
    email,
  ]);
  if ((existing.rowCount ?? 0) > 0) {
    throw new AppError(409, "Email already registered");
  }

  const hashedPassword = await bcrypt.hash(password, 10);

  try {
    const result = await pool.query(
      `
      INSERT INTO users (name, email, password, role)
      VALUES ($1, $2, $3, $4)
      RETURNING id, name, email, role, created_at, updated_at
      `,
      [name, email, hashedPassword, role],
    );

    const user = result.rows[0];
    if (!user) {
      throw new Error("Failed to create user");
    }
    return user;
  } catch (error) {
    if ((error as { code?: string }).code === "23505") {
      throw new AppError(409, "Email already registered");
    }
    throw error;
  }
};

const loginUserFromDB = async (payload: unknown) => {
  const body = asRecord(payload);
  const errors: AppErrorItem[] = [];

  if (!isNonEmptyString(body.email)) {
    errors.push({ field: "email", message: "Email is required" });
  }
  if (!isNonEmptyString(body.password)) {
    errors.push({ field: "password", message: "Password is required" });
  }

  if (errors.length > 0) {
    throwValidationError(errors);
  }

  const email = (body.email as string).trim();
  const password = body.password as string;

  const result = await pool.query(
    `SELECT id, name, email, password, role FROM users WHERE email = $1`,
    [email],
  );
  const user = result.rows[0];

  if (!user) {
    throw new AppError(401, "Invalid email or password");
  }

  const passwordMatches = await bcrypt.compare(password, user.password);
  if (!passwordMatches) {
    throw new AppError(401, "Invalid email or password");
  }

  const token = jwt.sign(
    { id: user.id, role: user.role },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn as NonNullable<SignOptions["expiresIn"]> },
  );

  return {
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    },
  };
};

export const authService = {
  signupUserIntoDB,
  loginUserFromDB,
};
