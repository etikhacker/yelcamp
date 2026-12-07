const mongoose = require("mongoose");
const { createApp } = require("../server/app");

async function connectTestDb() {
  const uri = process.env.MONGO_TEST_URI || "mongodb://127.0.0.1:27017/yellcamp_test";
  process.env.MONGO_URI = uri;
  process.env.SESSION_SECRET = "test-secret";
  process.env.NODE_ENV = "test";
  await mongoose.connect(uri);
  // Clean database
  await mongoose.connection.db.dropDatabase();
}

async function disconnectTestDb() {
  await mongoose.disconnect();
}

function getApp() {
  return createApp();
}

const ORIGIN = "http://127.0.0.1:3000";

function csrfHeaders() {
  return {
    "X-Requested-With": "XMLHttpRequest",
  };
}

module.exports = { connectTestDb, disconnectTestDb, getApp, csrfHeaders, ORIGIN };
