/** A controlled API error. The error handler maps it to `{ error: code }`. */
export class ApiError extends Error {
  constructor(
    readonly status: 400 | 401 | 403 | 404 | 405 | 409 | 413 | 429 | 500 | 503,
    readonly code: string,
    readonly headers?: Record<string, string>,
  ) {
    super(code);
    this.name = "ApiError";
  }
}
