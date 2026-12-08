import { api } from "./api.js";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const forgotForm = document.getElementById("forgot-form");
const resetForm = document.getElementById("reset-form");

function showError(form, message) {
  const box = form ? form.querySelector(".form-error") : document.getElementById("form-error");
  if (box) {
    box.textContent = message;
    box.hidden = false;
  }
}

function showNotice(message) {
  const box = document.getElementById("form-notice");
  if (box) {
    box.textContent = message;
    box.hidden = false;
  }
}

function clearMessages(form) {
  if (form) {
    const error = form.querySelector(".form-error");
    if (error) {
      error.hidden = true;
    }
  }
  const notice = document.getElementById("form-notice");
  if (notice) {
    notice.hidden = true;
  }
}

if (forgotForm) {
  forgotForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearMessages(forgotForm);

    const email = forgotForm.elements.email.value.trim();
    if (!EMAIL_PATTERN.test(email)) {
      showError(forgotForm, "Düzgün e-poçt ünvanı daxil edin.");
      return;
    }

    const button = forgotForm.querySelector("button[type=submit]");
    button.disabled = true;

    try {
      const data = await api.post("/auth/forgot-password", { email });
      // The server returns the same message whether or not the account exists.
      forgotForm.hidden = true;
      showNotice(
        (data && data.message) ||
          "Əgər bu e-poçt ünvanı ilə hesab varsa, şifrə bərpası linki göndərildi."
      );
    } catch (error) {
      showError(forgotForm, error.message);
    } finally {
      button.disabled = false;
    }
  });
}

if (resetForm) {
  const token = new URLSearchParams(window.location.search).get("token") || "";

  if (!/^[a-f0-9]{64}$/i.test(token)) {
    resetForm.hidden = true;
    showError(resetForm, "Link etibarsızdır. Yeni bərpa linki tələb edin.");
  }

  resetForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearMessages(resetForm);

    const password = resetForm.elements.password.value;
    const passwordConfirm = resetForm.elements.passwordConfirm.value;

    if (password.length < 8) {
      showError(resetForm, "Şifrə ən azı 8 simvol olmalıdır.");
      return;
    }
    if (password !== passwordConfirm) {
      showError(resetForm, "Şifrələr bir-biri ilə uyğun deyil.");
      return;
    }

    const button = resetForm.querySelector("button[type=submit]");
    button.disabled = true;

    try {
      await api.post(`/auth/reset-password/${encodeURIComponent(token)}`, { password });
      resetForm.hidden = true;
      showNotice("Şifrəniz yeniləndi. İndi yeni şifrə ilə daxil ola bilərsiniz.");
    } catch (error) {
      showError(resetForm, error.message);
    } finally {
      button.disabled = false;
    }
  });
}
