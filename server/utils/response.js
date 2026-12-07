function ok(res, data = null, message = "OK", status = 200) {
  return res.status(status).json({ success: true, data, message });
}

function fail(res, status, message, data = null) {
  return res.status(status).json({ success: false, data, message });
}

module.exports = { ok, fail };
