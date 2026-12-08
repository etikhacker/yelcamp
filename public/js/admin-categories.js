import { api } from "./api.js";
import { isAdmin, requireLogin } from "./auth.js";
import { el, showLoader, showToast } from "./ui.js";

const TAB_KEYS = ["categories", "regions"];
const LABELS = { categories: "Kateqoriya", regions: "Region" };

const state = {
  active: "categories",
  data: { categories: [], regions: [] },
  editing: null,
};

const alertBox = document.getElementById("admin-alert");
const modalBackdrop = document.getElementById("modal-backdrop");
const modalTitle = document.getElementById("modal-title");
const form = document.getElementById("taxonomy-form");
const modalError = document.getElementById("modal-error");
const iconField = document.getElementById("icon-field");

const tables = {
  categories: document.getElementById("categories-table"),
  regions: document.getElementById("regions-table"),
};
const counts = {
  categories: document.getElementById("categories-count"),
  regions: document.getElementById("regions-count"),
};
const panels = {
  categories: document.getElementById("panel-categories"),
  regions: document.getElementById("panel-regions"),
};
const tabs = {
  categories: document.getElementById("tab-categories"),
  regions: document.getElementById("tab-regions"),
};

function showError(message) {
  alertBox.hidden = false;
  alertBox.className = "form-error";
  alertBox.textContent = message;
}

function clearError() {
  alertBox.hidden = true;
}

function setModalError(message) {
  modalError.textContent = message;
  modalError.hidden = false;
}

function switchTab(key) {
  state.active = key;
  for (const tabKey of TAB_KEYS) {
    const active = tabKey === key;
    tabs[tabKey].classList.toggle("is-active", active);
    tabs[tabKey].setAttribute("aria-selected", String(active));
    panels[tabKey].hidden = !active;
  }
}

async function loadAll() {
  showLoader();
  try {
    const [categoryData, regionData] = await Promise.all([
      api.get("/admin/categories"),
      api.get("/admin/regions"),
    ]);
    state.data.categories = categoryData.items || [];
    state.data.regions = regionData.items || [];
    render("categories");
    render("regions");
    clearError();
  } catch (error) {
    showError(error.message);
    showToast(error.message, "error");
  } finally {
    showLoader(false);
  }
}

function render(kind) {
  const items = state.data[kind];
  const tbody = tables[kind];
  counts[kind].textContent = `${items.length} ${LABELS[kind].toLowerCase()}`;
  tbody.replaceChildren();

  if (!items.length) {
    tbody.appendChild(
      el("tr", {}, [
        el("td", { colspan: kind === "categories" ? "7" : "6", class: "muted", text: "Hələ heç nə əlavə edilməyib." }),
      ])
    );
    return;
  }

  items.forEach((item, index) => {
    const cells = [
      el("td", { text: String(index + 1) }),
      el("td", { text: item.name }),
      el("td", { text: item.slug }),
    ];
    if (kind === "categories") {
      cells.push(el("td", { text: item.icon || "—" }));
    }
    cells.push(el("td", { text: String(item.placeCount || 0) }));
    cells.push(
      el("td", {}, [
        el("span", { class: item.isActive ? "badge" : "badge badge-accent", text: item.isActive ? "Aktiv" : "Deaktiv" }),
      ])
    );

    const actions = el("td", { class: "table-actions" }, [
      el("button", { class: "btn btn-ghost btn-sm", type: "button", text: "↑", "aria-label": "Yuxarı" }),
      el("button", { class: "btn btn-ghost btn-sm", type: "button", text: "↓", "aria-label": "Aşağı" }),
      el("button", { class: "btn btn-ghost btn-sm", type: "button", text: "Redaktə" }),
      el("button", { class: "btn btn-danger btn-sm", type: "button", text: "Sil" }),
    ]);
    cells.push(actions);

    const tr = el("tr", {}, cells);
    tbody.appendChild(tr);

    const [upBtn, downBtn, editBtn, deleteBtn] = actions.querySelectorAll("button");
    upBtn.disabled = index === 0;
    downBtn.disabled = index === items.length - 1;

    upBtn.addEventListener("click", () => reorder(kind, item, "up"));
    downBtn.addEventListener("click", () => reorder(kind, item, "down"));
    editBtn.addEventListener("click", () => openModal(kind, item));
    deleteBtn.addEventListener("click", () => removeItem(kind, item));
  });
}

async function reorder(kind, item, direction) {
  try {
    await api.patch(`/admin/${kind}/${item._id}/order`, { direction });
    await loadAll();
  } catch (error) {
    showToast(error.message, "error");
  }
}

async function removeItem(kind, item) {
  const confirmed = window.confirm(`"${item.name}" silinsin?`);
  if (!confirmed) {
    return;
  }

  try {
    await api.delete(`/admin/${kind}/${item._id}`);
    showToast(`${LABELS[kind]} silindi.`, "success");
    await loadAll();
    return;
  } catch (error) {
    if (error.status !== 409) {
      showToast(error.message, "error");
      return;
    }
  }

  const options = state.data[kind].filter((doc) => doc._id !== item._id);
  if (!options.length) {
    showToast("Yerləri köçürmək üçün başqa seçim yoxdur.", "error");
    return;
  }

  const choice = window.prompt(
    `"${item.name}" istifadə olunur. Yerləri hansı ${LABELS[kind].toLowerCase()}ya köçürək?\n` +
      options.map((doc, index) => `${index + 1}) ${doc.name}`).join("\n"),
    "1"
  );
  if (!choice) {
    return;
  }

  const target = options[Number(choice) - 1];
  if (!target) {
    showToast("Düzgün seçim edin.", "error");
    return;
  }

  try {
    await api.delete(`/admin/${kind}/${item._id}`, { body: { moveToId: target._id } });
    showToast(`${LABELS[kind]} silindi və yerlər köçürüldü.`, "success");
    await loadAll();
  } catch (error) {
    showToast(error.message, "error");
  }
}

function openModal(kind, item = null) {
  state.editing = item ? { kind, item } : { kind, item: null };
  modalTitle.textContent = item
    ? `${LABELS[kind]} redaktə et`
    : `Yeni ${LABELS[kind].toLowerCase()}`;
  form.reset();
  modalError.hidden = true;
  iconField.hidden = kind !== "categories";

  if (item) {
    form.elements.name.value = item.name || "";
    form.elements.slug.value = item.slug || "";
    form.elements.order.value = item.order ?? "";
    form.elements.isActive.value = item.isActive ? "true" : "false";
    if (kind === "categories") {
      form.elements.icon.value = item.icon || "";
    }
  }

  modalBackdrop.hidden = false;
  form.elements.name.focus();
}

function closeModal() {
  modalBackdrop.hidden = true;
  state.editing = null;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!state.editing) {
    return;
  }
  const { kind, item } = state.editing;
  modalError.hidden = true;

  const payload = {
    name: form.elements.name.value.trim(),
    isActive: form.elements.isActive.value === "true",
  };
  if (form.elements.slug.value.trim()) {
    payload.slug = form.elements.slug.value.trim();
  }
  if (form.elements.order.value !== "") {
    payload.order = Number(form.elements.order.value);
  }
  if (kind === "categories") {
    payload.icon = form.elements.icon.value.trim();
  }

  const submit = form.querySelector("button[type=submit]");
  submit.disabled = true;
  try {
    if (item) {
      await api.put(`/admin/${kind}/${item._id}`, payload);
    } else {
      await api.post(`/admin/${kind}`, payload);
    }
    showToast(item ? "Yeniləndi." : "Əlavə edildi.", "success");
    closeModal();
    await loadAll();
  } catch (error) {
    setModalError(error.message);
  } finally {
    submit.disabled = false;
  }
});

tabs.categories.addEventListener("click", () => switchTab("categories"));
tabs.regions.addEventListener("click", () => switchTab("regions"));
document.getElementById("add-item").addEventListener("click", () => openModal(state.active));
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
  await loadAll();
})();
