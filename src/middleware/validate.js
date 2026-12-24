import { badRequest } from '../http/errors.js';
import { parseBody } from '../validation/schemas.js';

export function validate(schema) {
  return (req, _res, next) => {
    const parsed = parseBody(schema, req.body);
    if (!parsed.ok) {
      return next(badRequest(parsed.error, { fields: parsed.fields }));
    }
    req.validated = parsed.data;
    return next();
  };
}
