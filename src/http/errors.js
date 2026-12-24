export class AppError extends Error {
  constructor(status, message, extras = {}) {
    super(message);
    this.status = status;
    this.extras = extras;
  }
}

export function badRequest(message, extras) {
  return new AppError(400, message, extras);
}

export function unauthorized(message = 'Authentication required.') {
  return new AppError(401, message);
}

export function forbidden(message = 'You do not have access to this resource.') {
  return new AppError(403, message);
}

export function conflict(message) {
  return new AppError(409, message);
}

export function tooMany(message = 'Too many requests. Please try again later.') {
  return new AppError(429, message);
}
