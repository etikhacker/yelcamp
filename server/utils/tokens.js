const crypto = require("crypto");

// Password-reset and e-mail-verification tokens are random 32-byte values.
// Only their SHA-256 hash is stored in the database.
function createToken() {
  return crypto.randomBytes(32).toString("hex");
}

function hashToken(token) {
  return crypto.createHash("sha256").update(String(token)).digest("hex");
}

const TOKEN_PATTERN = /^[a-f0-9]{64}$/i;

function isTokenFormat(token) {
  return TOKEN_PATTERN.test(String(token || "").trim());
}

// Absolute origin used inside e-mailed links.
function appBaseUrl(req) {
  const configured = String(process.env.APP_URL || "").trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }
  return `${req.protocol}://${req.get("host")}`;
}

module.exports = { createToken, hashToken, isTokenFormat, appBaseUrl };
