export type AppErrorItem = { field?: string; message: string };

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly errors: AppErrorItem[] | undefined;

  constructor(statusCode: number, message: string, errors?: AppErrorItem[]) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.errors = errors;
    Object.setPrototypeOf(this, AppError.prototype);
  }
}
