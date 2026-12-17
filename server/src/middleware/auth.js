import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { HttpError } from '../lib/httpError.js';

export function signToken(user) {
  return jwt.sign({ sub: user._id.toString(), name: user.name }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
  });
}

function readToken(req) {
  const header = req.get('authorization') ?? '';
  const [scheme, token] = header.split(' ');
  return scheme === 'Bearer' && token ? token : null;
}

function verify(token) {
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    return { id: payload.sub, name: payload.name };
  } catch {
    throw new HttpError(401, 'Your session has expired. Please sign in again.');
  }
}

// Blocks the request unless it carries a valid token.
export function requireAuth(req, res, next) {
  const token = readToken(req);
  if (!token) return next(new HttpError(401, 'Please sign in'));
  req.user = verify(token);
  return next();
}

// Reads the token if there is one, but lets the request through either way.
export function optionalAuth(req, res, next) {
  const token = readToken(req);
  if (token) req.user = verify(token);
  return next();
}
