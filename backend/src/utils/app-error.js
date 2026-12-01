export class AppError extends Error {
  constructor(status, message, code) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.expose = true;
    if (code) this.code = code;
  }
}
