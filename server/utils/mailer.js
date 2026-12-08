const nodemailer = require("nodemailer");

let cachedTransporter = null;

function smtpConfig() {
  const host = process.env.SMTP_HOST;
  if (!host) {
    return null;
  }

  const port = Number(process.env.SMTP_PORT) || 587;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  return {
    host,
    port,
    secure: process.env.SMTP_SECURE === "true" || port === 465,
    auth: user && pass ? { user, pass } : undefined,
  };
}

function getTransporter() {
  if (cachedTransporter) {
    return cachedTransporter;
  }

  const config = smtpConfig();
  if (!config) {
    return null;
  }

  cachedTransporter = nodemailer.createTransport(config);
  return cachedTransporter;
}

function isDevelopment() {
  return process.env.NODE_ENV !== "production";
}

function logToConsole({ to, subject, text }) {
  console.log(
    [
      "",
      "[mail][dev] SMTP istifadə olunmur — məktub konsola yazılır.",
      `Kimə: ${to}`,
      `Mövzu: ${subject}`,
      "",
      text || "(mətn yoxdur)",
      "---",
    ].join("\n")
  );
}

async function sendMail({ to, subject, html, text }) {
  const from = process.env.SMTP_FROM || "YellCamp <no-reply@yellcamp.az>";

  // Development never talks to an SMTP server; the message (including links)
  // is printed so the flow can be tested locally.
  if (isDevelopment()) {
    logToConsole({ to, subject, text });
    return { delivered: false, dev: true };
  }

  const transporter = getTransporter();
  if (!transporter) {
    console.warn(
      `[mail] SMTP konfiqurasiyası yoxdur — "${subject}" göndərilmədi (${to}). .env-də SMTP_HOST/SMTP_PORT/SMTP_USER/SMTP_PASS təyin edin.`
    );
    return { delivered: false, dev: false };
  }

  await transporter.sendMail({ from, to, subject, html, text });
  return { delivered: true, dev: false };
}

// Mail is a side effect: a failure must never break the request that caused it.
async function sendMailSafe(options) {
  try {
    return await sendMail(options);
  } catch (error) {
    console.error("[mail] Göndərmə xətası:", error.message);
    return { delivered: false, error: true };
  }
}

module.exports = { sendMail, sendMailSafe, isDevelopment };
