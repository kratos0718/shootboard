import { HttpError } from '../lib/httpError.js';

export function notFound(req, res, next) {
  next(new HttpError(404, `No route for ${req.method} ${req.originalUrl}`));
}

// Every error ends up here, so all error responses have the same shape:
// { error: { message, details? } }
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  let status = 500;
  let message = 'Something went wrong on our side';
  let details;

  if (err instanceof HttpError) {
    ({ status, message, details } = err);
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'The request body is not valid JSON';
  } else if (err.name === 'CastError') {
    status = 400;
    message = 'Not a valid id';
  } else if (err.name === 'ValidationError') {
    status = 400;
    message = 'Some fields need fixing';
    details = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
  } else if (err.code === 11000) {
    // MongoDB duplicate key, for example a second account with the same email
    status = 409;
    const field = Object.keys(err.keyValue ?? {})[0];
    message = field ? `That ${field} is already in use` : 'That record already exists';
  }

  if (status === 500 && process.env.NODE_ENV !== 'test') {
    console.error(err);
  }

  res.status(status).json({ error: details ? { message, details } : { message } });
}
