import { api } from "./api.js";
import { showToast } from "./ui.js";

const form = document.getElementById("contact-form");
const errorBox = document.getElementById("contact-error");
const noticeBox = document.getElementById("contact-notice");

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function showError(message) {
  noticeBox.hidden = true;
  errorBox.textContent = message;
  errorBox.hidden = false;
}

function showNotice(message) {
  errorBox.hidden = true;
  noticeBox.textContent = message;
  noticeBox.hidden = false;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  errorBox.hidden = true;

  const payload = {
    name: form.elements.name.value.trim(),
    email: form.elements.email.value.trim(),
    subject: form.elements.subject.value.trim(),
    message: form.elements.message.value.trim(),
    website: form.elements.website.value,
  };

  if (payload.name.length < 2) {
    showError("Adınızı daxil edin.");
    return;
  }
  if (!EMAIL_PATTERN.test(payload.email)) {
    showError("Düzgün e-poçt ünvanı daxil edin.");
    return;
  }
  if (payload.subject.length < 2) {
    showError("Mövzu daxil edin.");
    return;
  }
  if (payload.message.length < 10) {
    showError("Mesaj ən azı 10 simvol olmalıdır.");
    return;
  }

  const button = form.querySelector("button[type=submit]");
  button.disabled = true;

  try {
    await api.post("/contact", payload);
    form.reset();
    showNotice("Mesajınız göndərildi. Tezliklə cavab verəcəyik.");
    showToast("Mesajınız göndərildi.", "success");
  } catch (error) {
    showError(error.message);
  } finally {
    button.disabled = false;
  }
});
