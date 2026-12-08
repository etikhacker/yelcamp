import { api } from "./api.js";
import { isAdmin, requireLogin } from "./auth.js";
import { el, showLoader, showToast } from "./ui.js";

const tableBody = document.getElementById("faqs-table");
const countNode = document.getElementById("faqs-count");
const alertBox = document.getElementById("admin-alert");
const modalBackdrop = document.getElementById("modal-backdrop");
const modalTitle = document.getElementById("modal-title");
const modalError = document.getElementById("modal-error");
const form = document.getElementById("faq-form");

const state = { items: [], editing: null };

function showError(message) {
  alertBox.hidden = false;
  alertBox.className = "form-error";
  alertBox.textContent = message;
}

function setModalError(message) {
  modalError.textContent = message;
  modalError.hidden = false;
}

function truncate(text, length = 90) {
  const value = String(text || "");
  return value.length > length ? `${value.slice(0, length).trim()}…` : value;
}

async function load() {
  alertBox.hidden = true;
  showLoader();
  try {
    const data = await api.get("/admin/faqs");
    state.items = data.items || [];
    countNode.textContent = `${state.items.length} sual`;
    tableBody.replaceChildren();

    if (!state.items.length) {
      tableBody.appendChild(
        el("tr", {}, [el("td", { colspan: "5", class: "muted", text: "Hələ sual əlavə edilməyib." })])
      );
      return;
    }

    state.items.forEach((item, index) => {
      const upBtn = el("button", { class: "btn btn-ghost btn-sm", type: "button", text: "↑", "aria-label": "Yuxarı" });
      const downBtn = el("button", { class: "btn btn-ghost btn-sm", type: "button", text: "↓", "aria-label": "Aşağı" });
      const editBtn = el("button", { class: "btn btn-ghost btn-sm", type: "button", text: "Redaktə" });
      const deleteBtn = el("button", { class: "btn btn-danger btn-sm", type: "button", text: "Sil" });

      upBtn.disabled = index === 0;
      downBtn.disabled = index === state.items.length - 1;
      upBtn.addEventListener("click", () => reorder(item, "up"));
      downBtn.addEventListener("click", () => reorder(item, "down"));
      editBtn.addEventListener("click", () => openModal(item));
      deleteBtn.addEventListener("click", () => removeItem(item));

      tableBody.appendChild(
        el("tr", {}, [
          el("td", { text: String(index + 1) }),
          el("td", { text: item.question }),
          el("td", { class: "muted", text: truncate(item.answer) }),
          el("td", {}, [
            el("span", {
              class: item.isActive ? "badge" : "badge badge-accent",
              text: item.isActive ? "Aktiv" : "Deaktiv",
            }),
          ]),
          el("td", { class: "table-actions" }, [upBtn, downBtn, editBtn, deleteBtn]),
        ])
      );
    });
  } catch (error) {
    showError(error.message);
    showToast(error.message, "error");
  } finally {
    showLoader(false);
  }
}

async function reorder(item, direction) {
  try {
    await api.patch(`/admin/faqs/${item._id}/order`, { direction });
    await load();
  } catch (error) {
    showToast(error.message, "error");
  }
}

async function removeItem(item) {
  if (!window.confirm(`"${item.question}" silinsin?`)) {
    return;
  }
  try {
    await api.delete(`/admin/faqs/${item._id}`);
    showToast("Sual silindi.", "success");
    await load();
  } catch (error) {
    showToast(error.message, "error");
  }
}

function openModal(item = null) {
  state.editing = item;
  modalTitle.textContent = item ? "Sualı redaktə et" : "Yeni sual";
  form.reset();
  modalError.hidden = true;

  if (item) {
    form.elements.question.value = item.question || "";
    form.elements.answer.value = item.answer || "";
    form.elements.order.value = item.order ?? "";
    form.elements.isActive.value = item.isActive ? "true" : "false";
  }

  modalBackdrop.hidden = false;
  form.elements.question.focus();
}

function closeModal() {
  modalBackdrop.hidden = true;
  state.editing = null;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  modalError.hidden = true;

  const payload = {
    question: form.elements.question.value.trim(),
    answer: form.elements.answer.value.trim(),
    isActive: form.elements.isActive.value === "true",
  };
  if (form.elements.order.value !== "") {
    payload.order = Number(form.elements.order.value);
  }

  const submit = form.querySelector("button[type=submit]");
  submit.disabled = true;
  try {
    if (state.editing) {
      await api.put(`/admin/faqs/${state.editing._id}`, payload);
    } else {
      await api.post("/admin/faqs", payload);
    }
    showToast(state.editing ? "Yeniləndi." : "Əlavə edildi.", "success");
    closeModal();
    await load();
  } catch (error) {
    setModalError(error.message);
  } finally {
    submit.disabled = false;
  }
});

document.getElementById("add-faq").addEventListener("click", () => openModal());
document.getElementById("modal-close").addEventListener("click", closeModal);
document.getElementById("modal-cancel").addEventListener("click", closeModal);
modalBackdrop.addEventListener("click", (event) => {
  if (event.target === modalBackdrop) {
    closeModal();
  }
});

(async function init() {
  const user = await requireLogin();
  if (!user) {
    return;
  }
  if (!isAdmin(user)) {
    window.location.replace("/pages/dashboard.html");
    return;
  }
  await load();
})();
