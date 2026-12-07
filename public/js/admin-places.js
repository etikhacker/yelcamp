import { api } from "./api.js";
import { isAdmin, requireLogin } from "./auth.js";
import { el, formatPrice, showLoader, showToast } from "./ui.js";

const CATEGORIES = ["təbiət", "tarix", "dini", "şəhər", "istirahət"];
const CATEGORY_LABELS = { təbiət: "Təbiət", tarix: "Tarix", dini: "Dini", şəhər: "Şəhər", istirahət: "İstirahət" };

const tableBody = document.getElementById("places-table");
const countNode = document.getElementById("places-count");
const paginationNode = document.getElementById("pagination");
const alertBox = document.getElementById("admin-alert");
const searchInput = document.getElementById("search-input");
const searchForm = document.getElementById("search-form");

const modalBackdrop = document.getElementById("modal-backdrop");
const modalTitle = document.getElementById("modal-title");
const placeForm = document.getElementById("place-form");
const modalError = document.getElementById("modal-error");
const imagePreview = document.getElementById("image-preview");
const categorySelect = document.getElementById("p-category");

let currentPage = 1;
let currentQuery = "";
let editingId = null;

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

function clearModalError() {
  modalError.hidden = true;
}

function openModal(place = null) {
  editingId = place ? place._id : null;
  modalTitle.textContent = place ? "Yeri redaktə et" : "Yeni yer";
  placeForm.reset();
  clearModalError();
  imagePreview.replaceChildren();

  if (place) {
    placeForm.elements.title.value = place.title || "";
    placeForm.elements.region.value = place.region || "";
    placeForm.elements.category.value = place.category || "";
    placeForm.elements.ticketPrice.value = place.ticketPrice ?? "";
    placeForm.elements.description.value = place.description || "";
    placeForm.elements.address.value = place.address || "";
    placeForm.elements.lat.value = place.location && place.location.lat != null ? place.location.lat : "";
    placeForm.elements.lng.value = place.location && place.location.lng != null ? place.location.lng : "";
    placeForm.elements.isActive.value = place.isActive ? "true" : "false";
    if (place.images && place.images.length) {
      place.images.forEach((img) => {
        imagePreview.appendChild(el("img", { src: img.url, alt: "" }));
      });
    }
  }

  modalBackdrop.hidden = false;
}

function closeModal() {
  modalBackdrop.hidden = true;
  editingId = null;
}

// Populate category select
CATEGORIES.forEach((c) => {
  categorySelect.appendChild(el("option", { value: c, text: CATEGORY_LABELS[c] }));
});

function pageButton(label, page, { disabled = false, current = false } = {}) {
  return el("button", {
    type: "button",
    text: label,
    disabled,
    ...(current ? { "aria-current": "true" } : {}),
    onclick: () => { currentPage = page; load(); },
  });
}

function renderPagination(page, pages) {
  paginationNode.replaceChildren();
  if (pages <= 1) return;
  paginationNode.appendChild(pageButton("‹", page - 1, { disabled: page === 1 }));
  for (let i = 1; i <= pages; i++) {
    if (pages > 7 && Math.abs(i - page) > 2 && i !== 1 && i !== pages) continue;
    paginationNode.appendChild(pageButton(String(i), i, { current: i === page }));
  }
  paginationNode.appendChild(pageButton("›", page + 1, { disabled: page === pages }));
}

function placeRow(place) {
  const tr = el("tr", {}, [
    el("td", {}, [el("a", { href: `/pages/place.html?slug=${encodeURIComponent(place.slug)}`, text: place.title })]),
    el("td", { text: place.region }),
    el("td", { text: CATEGORY_LABELS[place.category] || place.category }),
    el("td", { text: formatPrice(place.ticketPrice) }),
    el("td", {}, [el("span", { class: place.isActive ? "badge" : "badge badge-accent", text: place.isActive ? "Aktiv" : "Deaktiv" })]),
    el("td", { class: "table-actions" }, [
      el("button", { class: "btn btn-ghost btn-sm", type: "button", text: "Redaktə" }),
      el("button", { class: "btn btn-danger btn-sm", type: "button", text: "Sil" }),
    ]),
  ]);

  const [editBtn, deleteBtn] = tr.querySelectorAll("td:last-child button");

  editBtn.addEventListener("click", () => openModal(place));

  deleteBtn.addEventListener("click", async () => {
    const confirmed = window.confirm(`"${place.title}" silinsin?`);
    if (!confirmed) return;
    deleteBtn.disabled = true;
    try {
      await api.delete(`/admin/places/${place._id}`);
      showToast("Yer silindi.", "success");
      await load();
    } catch (error) {
      showToast(error.message, "error");
      deleteBtn.disabled = false;
    }
  });

  return tr;
}

async function load() {
  clearError();
  showLoader();
  try {
    const query = new URLSearchParams();
    query.set("page", String(currentPage));
    query.set("limit", "10");
    if (currentQuery) query.set("q", currentQuery);

    const data = await api.get(`/admin/places?${query.toString()}`);
    tableBody.replaceChildren();
    countNode.textContent = `${data.total} yer`;

    if (!data.items.length) {
      tableBody.appendChild(el("tr", {}, [el("td", { colspan: "6", class: "muted", text: "Nəticə tapılmadı." })]));
    } else {
      data.items.forEach((place) => tableBody.appendChild(placeRow(place)));
    }
    renderPagination(data.page, data.pages);
  } catch (error) {
    showError(error.message);
    showToast(error.message, "error");
  } finally {
    showLoader(false);
  }
}

// Image preview on file select
placeForm.elements.images.addEventListener("change", (event) => {
  imagePreview.replaceChildren();
  const files = Array.from(event.target.files || []).slice(0, 5);
  files.forEach((file) => {
    const url = URL.createObjectURL(file);
    imagePreview.appendChild(el("img", { src: url, alt: file.name }));
  });
});

placeForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearModalError();

  const formData = new FormData(placeForm);
  // Convert images input to FormData files (already in form). Remove empty file entries? multer handles.
  // Ensure isActive boolean string kept.

  const submit = placeForm.querySelector("button[type=submit]");
  submit.disabled = true;

  // Use fetch directly for multipart
  try {
    const url = editingId ? `/api/admin/places/${editingId}` : "/api/admin/places";
    const method = editingId ? "PUT" : "POST";
    const response = await fetch(url, {
      method,
      credentials: "same-origin",
      headers: { Accept: "application/json", "X-Requested-With": "XMLHttpRequest" },
      body: formData,
    });
    const payload = await response.json();
    if (!response.ok || !payload.success) {
      throw new Error((payload && payload.message) || "Xəta baş verdi.");
    }
    showToast(editingId ? "Yer yeniləndi." : "Yer əlavə edildi.", "success");
    closeModal();
    await load();
  } catch (error) {
    setModalError(error.message);
  } finally {
    submit.disabled = false;
  }
});

// Search
searchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  currentQuery = searchInput.value.trim();
  currentPage = 1;
  load();
});

// Modal controls
document.getElementById("add-place").addEventListener("click", () => openModal());
document.getElementById("modal-close").addEventListener("click", closeModal);
document.getElementById("modal-cancel").addEventListener("click", closeModal);
modalBackdrop.addEventListener("click", (event) => {
  if (event.target === modalBackdrop) closeModal();
});

(async function init() {
  const user = await requireLogin();
  if (!user) return;
  if (!isAdmin(user)) { window.location.replace("/pages/dashboard.html"); return; }
  await load();
})();
