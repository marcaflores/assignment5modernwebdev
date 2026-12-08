// An error that carries an HTTP status code, so route handlers can `throw`
// and let the central error handler turn it into a JSON response.
export class HttpError extends Error {
  status: number;
  details?: unknown;

  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.details = details;
  }
}
