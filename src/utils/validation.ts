import { AppError, type AppErrorItem } from "./AppError";

export const isNonEmptyString = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;

export const parsePositiveInt = (value: unknown): number | null => {
  if (typeof value === "number") {
    return Number.isInteger(value) && value > 0 ? value : null;
  }
  if (typeof value === "string" && /^\d+$/.test(value.trim())) {
    const parsed = Number(value.trim());
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
  }
  return null;
};

export const parseIdParam = (value: unknown): number => {
  const id = parsePositiveInt(value);
  if (id === null) {
    throw new AppError(400, "Invalid id");
  }
  return id;
};

export const isValidDateValue = (
  value: unknown,
): value is string | number | Date => {
  if (value instanceof Date) {
    return !Number.isNaN(value.getTime());
  }
  if (typeof value !== "string" && typeof value !== "number") {
    return false;
  }
  if (typeof value === "string" && value.trim() === "") {
    return false;
  }
  return !Number.isNaN(new Date(value).getTime());
};

export const throwValidationError = (errors: AppErrorItem[]): never => {
  throw new AppError(400, "Validation Error", errors);
};

export const asRecord = (payload: unknown): Record<string, unknown> => {
  if (payload !== null && typeof payload === "object" && !Array.isArray(payload)) {
    return payload as Record<string, unknown>;
  }
  return {};
};
