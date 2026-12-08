import { api } from "./api.js";

const status = document.getElementById("verify-status");
const errorBox = document.getElementById("form-error");
const noticeBox = document.getElementById("form-notice");

function showError(message) {
  if (status) {
    status.hidden = true;
  }
  if (errorBox) {
    errorBox.textContent = message;
    errorBox.hidden = false;
  }
}

function showNotice(message) {
  if (status) {
    status.hidden = true;
  }
  if (noticeBox) {
    noticeBox.textContent = message;
    noticeBox.hidden = false;
  }
}

const token = new URLSearchParams(window.location.search).get("token") || "";

if (!/^[a-f0-9]{64}$/i.test(token)) {
  showError("Təsdiq linki etibarsızdır. Hesabınızdan yeni link tələb edin.");
} else {
  api
    .post(`/auth/verify-email/${encodeURIComponent(token)}`)
    .then(() => showNotice("E-poçt ünvanınız təsdiqləndi. Təşəkkür edirik!"))
    .catch((error) => showError(error.message));
}
