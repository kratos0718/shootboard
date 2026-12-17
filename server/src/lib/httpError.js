// An error that already knows which HTTP status it should become.
// Route handlers throw it, and the error handler turns it into JSON.
export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}
