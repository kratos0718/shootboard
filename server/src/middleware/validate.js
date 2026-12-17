import { HttpError } from '../lib/httpError.js';

// Checks req.body, req.query or req.params against a zod schema.
// On success the cleaned data is stored on req.valid; on failure the request
// stops with 400 and a list of { field, message } the form can show.
export function validate(schema, source = 'body') {
  return (req, res, next) => {
    const result = schema.safeParse(req[source] ?? {});
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join('.') || null,
        message: issue.message,
      }));
      return next(new HttpError(400, 'Some fields need fixing', details));
    }
    req.valid = { ...req.valid, [source]: result.data };
    return next();
  };
}
