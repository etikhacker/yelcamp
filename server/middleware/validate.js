const { validationResult } = require("express-validator");
const { fail } = require("../utils/response");

function validate(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return fail(res, 400, errors.array()[0].msg);
  }
  return next();
}

module.exports = validate;
