const session = require("express-session");
const { MongoStore } = require("connect-mongo");

const SESSION_MAX_AGE = 1000 * 60 * 60 * 24 * 7;

function createSessionMiddleware() {
  return session({
    name: "yellcamp.sid",
    secret: process.env.SESSION_SECRET || "yellcamp-development-secret",
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({
      mongoUrl: process.env.MONGO_URI || "mongodb://127.0.0.1:27017/yellcamp",
      collectionName: "sessions",
    }),
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: SESSION_MAX_AGE,
    },
  });
}

module.exports = { createSessionMiddleware };
