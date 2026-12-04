const AppError = require('../utils/AppError');

function validate(schema, source = 'body') {
  return (req, _res, next) => {
    const parsed = schema.safeParse(req[source]);
    if (!parsed.success) {
      return next(
        new AppError('Request validation failed', 400, 'VALIDATION_ERROR', parsed.error.issues)
      );
    }
    req[source] = parsed.data;
    return next();
  };
}

module.exports = validate;
