import type { Response } from "express";
import type { AppErrorItem } from "./AppError";

type TResponse<T> = {
  statusCode: number;
  success: boolean;
  message: string;
  data?: T;
  errors?: AppErrorItem[];
};

const sendResponse = <T>(res: Response, payload: TResponse<T>) => {
  const body: {
    success: boolean;
    message: string;
    data?: T;
    errors?: AppErrorItem[];
  } = {
    success: payload.success,
    message: payload.message,
  };

  if (payload.data !== undefined) {
    body.data = payload.data;
  }
  if (payload.errors !== undefined) {
    body.errors = payload.errors;
  }

  res.status(payload.statusCode).json(body);
};

export default sendResponse;
