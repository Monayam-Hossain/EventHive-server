import type { NextFunction, Request, Response } from "express";
import { AppError } from "../utils/AppError";

const globalErrorHandler = (
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
) => {
  if (err instanceof AppError) {
    const body: {
      success: boolean;
      message: string;
      errors?: { field?: string; message: string }[];
    } = {
      success: false,
      message: err.message,
    };
    if (err.errors !== undefined) {
      body.errors = err.errors;
    }
    res.status(err.statusCode).json(body);
    return;
  }

  const error = err as {
    status?: number;
    type?: string;
    code?: string;
  };

  if (error?.status === 400 && error?.type === "entity.parse.failed") {
    res.status(400).json({
      success: false,
      message: "Invalid JSON payload",
    });
    return;
  }

  if (error?.code === "23505") {
    res.status(409).json({
      success: false,
      message: "Duplicate value violates unique constraint",
    });
    return;
  }

  if (error?.code === "23514" || error?.code === "22P02") {
    res.status(400).json({
      success: false,
      message: "Invalid input",
    });
    return;
  }

  if (error?.code === "23503") {
    res.status(400).json({
      success: false,
      message: "Referenced resource does not exist",
    });
    return;
  }

  console.error(err);
  res.status(500).json({
    success: false,
    message: "Internal Server Error",
  });
};

export default globalErrorHandler;
