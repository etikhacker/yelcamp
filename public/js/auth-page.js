import { api } from "./api.js";
import { getCurrentUser } from "./auth.js";
import { showToast } from "./ui.js";

const loginForm = document.getElementById("login-form");
const registerForm = document.getElementById("register-form");
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function safeNext(user) {
  const next = new URLSearchParams(window.location.search).get("next");
  const isSafe =
    next &&
    next.startsWith("/") &&
    !next.startsWith("//") &&
    !next.startsWith("/pages/login") &&
    !next.startsWith("/pages/register");
  return isSafe ? next : user.role === "admin" ? "/admin" : "/pages/account.html";
}

function errorBox(form) {
  return form.querySelector(".form-error");
}

function showError(form, message) {
  const box = errorBox(form);
  if (box) {
    box.textContent = message;
    box.hidden = false;
  }
}

function clearError(form) {
  const box = errorBox(form);
  if (box) {
    box.hidden = true;
  }
}

function validateLogin(values) {
  if (!EMAIL_PATTERN.test(values.email)) {
    return "Düzgün e-poçt ünvanı daxil edin.";
  }
  if (!values.password) {
    return "Şifrə tələb olunur.";
  }
  return null;
}

function validateRegister(values) {
  if (values.name.trim().length < 2) {
    return "Ad ən azı 2 simvol olmalıdır.";
  }
  if (!EMAIL_PATTERN.test(values.email)) {
    return "Düzgün e-poçt ünvanı daxil edin.";
  }
  if (values.password.length < 8) {
    return "Şifrə ən azı 8 simvol olmalıdır.";
  }
  return null;
}

async function submit(form, path, values, validate) {
  clearError(form);

  const clientError = validate(values);
  if (clientError) {
    showError(form, clientError);
    return;
  }

  const button = form.querySelector("button[type=submit]");
  button.disabled = true;

  try {
    const data = await api.post(path, values);
    showToast("Xoş gəldiniz!", "success");
    window.location.href = safeNext(data.user);
  } catch (error) {
    showError(form, error.message);
  } finally {
    button.disabled = false;
  }
}

if (loginForm) {
  loginForm.addEventListener("submit", (event) => {
    event.preventDefault();
    submit(
      loginForm,
      "/auth/login",
      { email: loginForm.elements.email.value.trim(), password: loginForm.elements.password.value },
      validateLogin
    );
  });
}

if (registerForm) {
  registerForm.addEventListener("submit", (event) => {
    event.preventDefault();
    submit(
      registerForm,
      "/auth/register",
      {
        name: registerForm.elements.name.value.trim(),
        email: registerForm.elements.email.value.trim(),
        password: registerForm.elements.password.value,
      },
      validateRegister
    );
  });
}

(async function init() {
  const user = await getCurrentUser();
  if (user) {
    window.location.href = safeNext(user);
  }
})();
