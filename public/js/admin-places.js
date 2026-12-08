import { api } from "./api.js";
import { isAdmin, requireLogin } from "./auth.js";
import { el, formatDate, formatPrice, showLoader, showToast, taxonomyName } from "./ui.js";

const STATUS_LABELS = { draft: "Qaralama", published: "Dərc olunub", archived: "Arxiv" };
const STATUS_CLASSES = {
  draft: "badge badge-muted",
  published: "badge",
  archived: "badge badge-accent",
};
const IMAGE_LIMIT = 8;

const tableBody = document.getElementById("places-table");
const countNode = document.getElementById("places-count");
const paginationNode = document.getElementById("pagination");
const alertBox = document.getElementById("admin-alert");
const searchInput = document.getElementById("search-input");
const searchForm = document.getElementById("search-form");
const statusFilter = document.getElementById("status-filter");
const bulkBar = document.getElementById("bulk-bar");
const selectedCount = document.getElementById("selected-count");
const bulkCategory = document.getElementById("bulk-category");
const selectAll = document.getElementById("select-all");
const trashToggle = document.getElementById("trash-toggle");
const pagesTitle = document.getElementById("pages-title");

const modalBackdrop = document.getElementById("modal-backdrop");
const modalTitle = document.getElementById("modal-title");
const placeForm = document.getElementById("place-form");
const modalError = document.getElementById("modal-error");
const categorySelect = document.getElementById("p-category");
const regionSelect = document.getElementById("p-region");
const imageManager = document.getElementById("image-manager");
const imageEmpty = document.getElementById("image-empty");
const imageCount = document.getElementById("image-count");
const imageHint = document.getElementById("image-hint");
const imageInput = document.getElementById("p-images");
const newImagePreview = document.getElementById("new-image-preview");

let currentPage = 1;
let currentQuery = "";
let currentStatus = "";
let trashMode = false;
let editingId = null;
let categories = [];
let regions = [];
let items = [];
const selectedIds = new Set();

let managedImages = [];
let draggedFilename = null;

let map = null;
let mapMarker = null;

/* Helpers ---------------------------------------------------------------- */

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

function fillSelect(select, collection, placeholder) {
  select.replaceChildren(
    el("option", { value: "", text: placeholder }),
    ...collection.map((item) => el("option", { value: item._id, text: item.name }))
  );
}

function imageCountLabel() {
  return `${managedImages.length}/${IMAGE_LIMIT}`;
}

/* Taxonomy --------------------------------------------------------------- */

async function loadTaxonomy() {
  const [categoryData, regionData] = await Promise.all([
    api.get("/admin/categories"),
    api.get("/admin/regions"),
  ]);
  categories = categoryData.items || [];
  regions = regionData.items || [];
  fillSelect(categorySelect, categories, "Seçin");
  fillSelect(regionSelect, regions, "Seçin");
  bulkCategory.replaceChildren(
    el("option", { value: "", text: "Kateqoriya…" }),
    ...categories.map((item) => el("option", { value: item._id, text: item.name }))
  );
}

/* Map picker ------------------------------------------------------------- */

function placeMarker(lat, lng) {
  if (!window.L || !map) {
    return;
  }

  if (!mapMarker) {
    mapMarker = window.L.circleMarker([lat, lng], {
      radius: 9,
      color: "#1f6f4a",
      weight: 2,
      fillColor: "#1f6f4a",
      fillOpacity: 0.85,
    }).addTo(map);
  } else {
    mapMarker.setLatLng([lat, lng]);
  }
}

function setCoords(lat, lng, { pan = false } = {}) {
  if (Number.isFinite(lat)) placeForm.elements.lat.value = Number(lat).toFixed(5);
  if (Number.isFinite(lng)) placeForm.elements.lng.value = Number(lng).toFixed(5);
  placeMarker(lat, lng);
  if (pan && map) {
    map.setView([lat, lng], Math.max(map.getZoom(), 11));
  }
}

function initMapPicker() {
  if (map || !window.L) {
    return;
  }

  const node = document.getElementById("place-map-picker");
  map = window.L.map(node, { scrollWheelZoom: false }).setView([40.4093, 49.8671], 8);
  window.L
    .tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
    })
    .addTo(map);

  map.on("click", (event) => {
    setCoords(event.latlng.lat, event.latlng.lng);
  });
}

function refreshMarkerFromInputs() {
  const lat = Number(placeForm.elements.lat.value);
  const lng = Number(placeForm.elements.lng.value);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return;
  }
  placeMarker(lat, lng);
}

function syncMapToPlace(place) {
  initMapPicker();
  if (!map) {
    return;
  }

  map.invalidateSize();

  const lat = place && place.location ? Number(place.location.lat) : NaN;
  const lng = place && place.location ? Number(place.location.lng) : NaN;

  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    map.setView([lat, lng], 12);
    placeMarker(lat, lng);
  } else {
    if (mapMarker) {
      mapMarker.remove();
      mapMarker = null;
    }
    map.setView([40.4093, 49.8671], 8);
  }
}

/* Image manager ---------------------------------------------------------- */

function renderImageManager() {
  imageManager.replaceChildren();
  imageCount.textContent = `(${imageCountLabel()})`;
  imageEmpty.hidden = managedImages.length > 0;
  imageHint.hidden = managedImages.length === 0 || Boolean(editingId);
  imageInput.disabled = managedImages.length >= IMAGE_LIMIT;

  managedImages.forEach((image) => {
    const isPrimary = Boolean(image.isPrimary);
    const controlsDisabled = !editingId;

    const primaryButton = el("button", {
      class: "btn btn-ghost btn-sm",
      type: "button",
      text: isPrimary ? "★ Əsas" : "☆ Əsas et",
      disabled: isPrimary || controlsDisabled,
      title: "Əsas şəkil",
    });
    primaryButton.addEventListener("click", () => setPrimaryImage(image.filename));

    const deleteButton = el("button", {
      class: isPrimary ? "btn btn-ghost btn-sm" : "btn btn-danger btn-sm",
      type: "button",
      text: "Sil",
      disabled: controlsDisabled,
    });
    deleteButton.addEventListener("click", () => deleteImage(image.filename));

    const tile = el(
      "div",
      {
        class: `image-tile${isPrimary ? " is-primary" : ""}`,
        draggable: controlsDisabled ? "false" : "true",
        "data-filename": image.filename,
      },
      [
        el("img", { src: image.url, alt: "", loading: "lazy", draggable: "false" }),
        el("span", { class: "image-handle", text: "⠿", title: "Sürüşdürərək sırala" }),
        el("div", { class: "image-tile-actions" }, [primaryButton, deleteButton]),
      ]
    );

    if (!controlsDisabled) {
      tile.addEventListener("dragstart", (event) => {
        draggedFilename = image.filename;
        tile.classList.add("is-dragging");
        if (event.dataTransfer) {
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("text/plain", image.filename);
        }
      });
      tile.addEventListener("dragend", () => {
        draggedFilename = null;
        tile.classList.remove("is-dragging");
        imageManager.querySelectorAll(".is-drop-target").forEach((node) => node.classList.remove("is-drop-target"));
      });
      tile.addEventListener("dragover", (event) => {
        event.preventDefault();
        tile.classList.add("is-drop-target");
      });
      tile.addEventListener("dragleave", () => tile.classList.remove("is-drop-target"));
      tile.addEventListener("drop", async (event) => {
        event.preventDefault();
        tile.classList.remove("is-drop-target");
        const from = draggedFilename || (event.dataTransfer && event.dataTransfer.getData("text/plain"));
        await reorderImage(from, image.filename);
      });
    }

    imageManager.appendChild(tile);
  });
}

async function setPrimaryImage(filename) {
  if (!editingId) {
    return;
  }
  try {
    const data = await api.put(
      `/admin/places/${editingId}/images/${encodeURIComponent(filename)}/primary`
    );
    managedImages = data.images || [];
    renderImageManager();
    showToast("Əsas şəkil dəyişdirildi.", "success");
  } catch (error) {
    showToast(error.message, "error");
  }
}

async function deleteImage(filename) {
  if (!editingId) {
    return;
  }
  if (!window.confirm("Bu şəkil silinsin? Fayl diskdən də silinəcək.")) {
    return;
  }

  try {
    const data = await api.delete(
      `/admin/places/${editingId}/images/${encodeURIComponent(filename)}`
    );
    managedImages = data.images || [];
    renderImageManager();
    showToast("Şəkil silindi.", "success");
  } catch (error) {
    showToast(error.message, "error");
  }
}

async function reorderImage(from, to) {
  if (!editingId || !from || !to || from === to) {
    return;
  }

  const order = managedImages.map((image) => image.filename);
  const fromIndex = order.indexOf(from);
  const toIndex = order.indexOf(to);
  if (fromIndex === -1 || toIndex === -1) {
    return;
  }

  order.splice(toIndex, 0, order.splice(fromIndex, 1)[0]);

  try {
    const data = await api.put(`/admin/places/${editingId}/images/order`, { order });
    managedImages = data.images || [];
    renderImageManager();
    showToast("Şəkillərin sırası yeniləndi.", "success");
  } catch (error) {
    renderImageManager();
    showToast(error.message, "error");
  }
}

/* Modal ------------------------------------------------------------------ */

function openModal(place = null) {
  editingId = place ? place._id : null;
  modalTitle.textContent = place ? "Yeri redaktə et" : "Yeni yer";
  placeForm.reset();
  clearModalError();
  imageManager.replaceChildren();
  newImagePreview.replaceChildren();
  managedImages = place && place.images ? [...place.images] : [];

  if (place) {
    placeForm.elements.title.value = place.title || "";
    placeForm.elements.slug.value = place.slug || "";
    placeForm.elements.region.value =
      place.region && place.region._id ? place.region._id : place.region || "";
    placeForm.elements.category.value =
      place.category && place.category._id ? place.category._id : place.category || "";
    placeForm.elements.ticketPrice.value = place.ticketPrice ?? "";
    placeForm.elements.description.value = place.description || "";
    placeForm.elements.address.value = place.address || "";
    placeForm.elements.lat.value =
      place.location && place.location.lat != null ? place.location.lat : "";
    placeForm.elements.lng.value =
      place.location && place.location.lng != null ? place.location.lng : "";
    placeForm.elements.status.value = place.status || "published";
    placeForm.elements.isFeatured.checked = Boolean(place.isFeatured);
  } else {
    placeForm.elements.status.value = "published";
    placeForm.elements.isFeatured.checked = false;
  }

  renderImageManager();
  modalBackdrop.hidden = false;

  window.setTimeout(() => syncMapToPlace(place), 40);
  placeForm.elements.title.focus();
}

function closeModal() {
  modalBackdrop.hidden = true;
  editingId = null;
  managedImages = [];
  newImagePreview.replaceChildren();
}

/* List ------------------------------------------------------------------- */

function pageButton(label, page, { disabled = false, current = false } = {}) {
  return el("button", {
    type: "button",
    text: label,
    disabled,
    ...(current ? { "aria-current": "true" } : {}),
    onclick: () => {
      currentPage = page;
      load();
    },
  });
}

function renderPagination(page, pages) {
  paginationNode.replaceChildren();
  if (pages <= 1) {
    return;
  }
  paginationNode.appendChild(pageButton("‹", page - 1, { disabled: page === 1 }));
  for (let index = 1; index <= pages; index += 1) {
    if (pages > 7 && Math.abs(index - page) > 2 && index !== 1 && index !== pages) {
      continue;
    }
    paginationNode.appendChild(pageButton(String(index), index, { current: index === page }));
  }
  paginationNode.appendChild(pageButton("›", page + 1, { disabled: page === pages }));
}

function renderBulkBar() {
  bulkBar.hidden = selectedIds.size === 0;
  selectedCount.textContent = `${selectedIds.size} seçildi`;

  bulkBar.querySelectorAll(".bulk-action").forEach((button) => {
    const action = button.dataset.action;
    if (action === "restore") {
      button.hidden = !trashMode;
    } else {
      button.hidden = trashMode;
    }
  });
  bulkBar.querySelector("#bulk-category").hidden = trashMode;
  document.getElementById("bulk-category-apply").hidden = trashMode;
}

function placeRow(place) {
  const status = place.status || "published";

  const checkbox = el("input", {
    type: "checkbox",
    "aria-label": `${place.title} seç`,
    ...(selectedIds.has(place._id) ? { checked: true } : {}),
  });
  checkbox.addEventListener("change", () => {
    if (checkbox.checked) {
      selectedIds.add(place._id);
    } else {
      selectedIds.delete(place._id);
    }
    renderBulkBar();
  });

  const titleCell = el("td", {}, [
    trashMode
      ? el("span", { text: place.title })
      : el("a", {
          href: `/pages/place.html?slug=${encodeURIComponent(place.slug)}`,
          text: place.title,
        }),
    place.isFeatured ? el("span", { class: "badge badge-accent", text: "★ Önə çıxan", style: { marginLeft: "0.4rem" } }) : null,
    el("div", { class: "muted", text: `/${place.slug}` }),
  ]);

  const statusSelect = el(
    "select",
    { class: "select select-sm", "aria-label": `${place.title} statusu`, disabled: trashMode },
    Object.entries(STATUS_LABELS).map(([value, label]) =>
      el("option", { value, text: label, ...(value === status ? { selected: true } : {}) })
    )
  );
  statusSelect.addEventListener("change", async () => {
    statusSelect.disabled = true;
    try {
      await api.patch(`/admin/places/${place._id}/status`, { status: statusSelect.value });
      showToast("Status yeniləndi.", "success");
      await load();
    } catch (error) {
      showToast(error.message, "error");
      statusSelect.value = status;
      statusSelect.disabled = false;
    }
  });

  const editorName = place.updatedBy ? place.updatedBy.name : "—";
  const editorDate = formatDate(place.updatedAt || place.createdAt);

  const actions = el("td", { class: "table-actions" });
  const editButton = el("button", { class: "btn btn-ghost btn-sm", type: "button", text: "Redaktə" });
  editButton.addEventListener("click", () => openModal(place));

  const featureButton = el("button", {
    class: "btn btn-ghost btn-sm",
    type: "button",
    text: place.isFeatured ? "★" : "☆",
    title: place.isFeatured ? "Önə çıxarmağı ləğv et" : "Önə çıxar",
    "aria-label": place.isFeatured ? "Önə çıxarmağı ləğv et" : "Önə çıxar",
    disabled: trashMode,
  });
  featureButton.addEventListener("click", async () => {
    featureButton.disabled = true;
    try {
      await api.patch(`/admin/places/${place._id}/status`, {
        status: place.status || "published",
        isFeatured: !place.isFeatured,
      });
      showToast(place.isFeatured ? "Önə çıxarma ləğv edildi." : "Yer önə çıxarıldı.", "success");
      await load();
    } catch (error) {
      showToast(error.message, "error");
      featureButton.disabled = false;
    }
  });

  const removeButton = el("button", {
    class: trashMode ? "btn btn-primary btn-sm" : "btn btn-danger btn-sm",
    type: "button",
    text: trashMode ? "Bərpa et" : "Sil",
  });
  removeButton.addEventListener("click", async () => {
    if (!trashMode && !window.confirm(`"${place.title}" zibil qutusuna köçürülsün?`)) {
      return;
    }
    removeButton.disabled = true;
    try {
      if (trashMode) {
        await api.patch(`/admin/places/${place._id}/restore`, {});
        showToast("Yer bərpa edildi.", "success");
      } else {
        await api.delete(`/admin/places/${place._id}`);
        showToast("Yer zibil qutusuna köçürüldü.", "success");
      }
      await load();
    } catch (error) {
      showToast(error.message, "error");
      removeButton.disabled = false;
    }
  });

  if (!trashMode) {
    actions.appendChild(featureButton);
  }
  actions.appendChild(editButton);
  actions.appendChild(removeButton);

  return el("tr", {}, [
    el("td", {}, [checkbox]),
    titleCell,
    el("td", { text: taxonomyName(place.region) || "—" }),
    el("td", { text: taxonomyName(place.category) || "—" }),
    el("td", { text: formatPrice(place.ticketPrice) }),
    el("td", {}, [statusSelect]),
    el("td", {}, [
      el("div", { text: editorName }),
      el("div", { class: "muted", style: { fontSize: "0.8rem" }, text: editorDate }),
    ]),
    actions,
  ]);
}

async function load() {
  clearError();
  showLoader();
  try {
    const query = new URLSearchParams();
    query.set("page", String(currentPage));
    query.set("limit", "10");
    if (currentQuery) query.set("q", currentQuery);
    if (currentStatus) query.set("status", currentStatus);
    if (trashMode) query.set("deleted", "true");

    const data = await api.get(`/admin/places?${query.toString()}`);
    items = data.items || [];
    tableBody.replaceChildren();
    countNode.textContent = `${data.total} yer`;
    selectAll.checked = false;
    selectAll.indeterminate = false;

    if (!items.length) {
      tableBody.appendChild(
        el("tr", {}, [
          el("td", {
            colspan: "8",
            class: "muted",
            text: trashMode ? "Zibil qutusu boşdur." : "Nəticə tapılmadı.",
          }),
        ])
      );
    } else {
      items.forEach((place) => tableBody.appendChild(placeRow(place)));
    }

    // Drop selected ids that are not on the current result set.
    const visibleIds = new Set(items.map((place) => place._id));
    [...selectedIds].forEach((id) => {
      if (!visibleIds.has(id)) selectedIds.delete(id);
    });
    renderBulkBar();
    renderPagination(data.page, data.pages);
  } catch (error) {
    showError(error.message);
    showToast(error.message, "error");
  } finally {
    showLoader(false);
  }
}

/* Bulk ------------------------------------------------------------------- */

async function runBulk(action, extra = {}) {
  if (!selectedIds.size) {
    return;
  }

  const count = selectedIds.size;
  if (action === "delete" && !window.confirm(`${count} yer zibil qutusuna köçürülsün?`)) {
    return;
  }

  try {
    await api.post("/admin/places/bulk", { ids: [...selectedIds], action, ...extra });
    showToast(`${count} yer yeniləndi.`, "success");
    selectedIds.clear();
    await load();
  } catch (error) {
    showToast(error.message, "error");
  }
}

bulkBar.querySelectorAll(".bulk-action").forEach((button) => {
  button.addEventListener("click", () => runBulk(button.dataset.action));
});

document.getElementById("bulk-category-apply").addEventListener("click", () => {
  if (!bulkCategory.value) {
    showToast("Kateqoriya seçin.", "error");
    return;
  }
  runBulk("category", { categoryId: bulkCategory.value });
});

selectAll.addEventListener("change", () => {
  items.forEach((place) => {
    if (selectAll.checked) {
      selectedIds.add(place._id);
    } else {
      selectedIds.delete(place._id);
    }
  });
  tableBody.querySelectorAll('input[type="checkbox"]').forEach((box) => {
    box.checked = selectAll.checked;
  });
  renderBulkBar();
});

trashToggle.addEventListener("click", () => {
  trashMode = !trashMode;
  currentPage = 1;
  selectedIds.clear();
  pagesTitle.textContent = trashMode ? "Zibil qutusu" : "Yerlər";
  trashToggle.textContent = trashMode ? "Yerlərə qayıt" : "Zibil qutusu";
  statusFilter.disabled = trashMode;
  document.getElementById("add-place").hidden = trashMode;
  load();
});

/* Form ------------------------------------------------------------------- */

imageInput.addEventListener("change", () => {
  newImagePreview.replaceChildren();
  const available = Math.max(0, IMAGE_LIMIT - managedImages.length);
  const files = Array.from(imageInput.files || []);
  if (files.length > available) {
    showToast(`Yalnız ${available} şəkil əlavə etmək olar (maksimum ${IMAGE_LIMIT}).`, "error");
  }
  files.slice(0, available).forEach((file) => {
    newImagePreview.appendChild(el("img", { src: URL.createObjectURL(file), alt: file.name }));
  });
});

placeForm.elements.lat.addEventListener("change", refreshMarkerFromInputs);
placeForm.elements.lng.addEventListener("change", refreshMarkerFromInputs);

placeForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearModalError();

  const available = Math.max(0, IMAGE_LIMIT - managedImages.length);
  const files = Array.from(imageInput.files || []).slice(0, available);

  const data = new FormData();
  data.set("title", placeForm.elements.title.value.trim());
  data.set("slug", placeForm.elements.slug.value.trim());
  data.set("description", placeForm.elements.description.value.trim());
  data.set("category", categorySelect.value);
  data.set("region", regionSelect.value);
  data.set("ticketPrice", placeForm.elements.ticketPrice.value || "0");
  data.set("address", placeForm.elements.address.value.trim());
  data.set("status", placeForm.elements.status.value);
  data.set("isFeatured", String(placeForm.elements.isFeatured.checked));

  const lat = placeForm.elements.lat.value.trim();
  const lng = placeForm.elements.lng.value.trim();
  if (lat !== "") data.set("lat", lat);
  if (lng !== "") data.set("lng", lng);

  files.forEach((file) => data.append("images", file));

  const submit = placeForm.querySelector("button[type=submit]");
  submit.disabled = true;

  try {
    const url = editingId ? `/api/admin/places/${editingId}` : "/api/admin/places";
    const response = await fetch(url, {
      method: editingId ? "PUT" : "POST",
      credentials: "same-origin",
      headers: { Accept: "application/json", "X-Requested-With": "XMLHttpRequest" },
      body: data,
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

/* Wiring ----------------------------------------------------------------- */

searchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  currentQuery = searchInput.value.trim();
  currentStatus = statusFilter.value;
  currentPage = 1;
  load();
});

statusFilter.addEventListener("change", () => {
  currentStatus = statusFilter.value;
  currentPage = 1;
  load();
});

document.getElementById("add-place").addEventListener("click", () => openModal());
document.getElementById("modal-close").addEventListener("click", closeModal);
document.getElementById("modal-cancel").addEventListener("click", closeModal);
modalBackdrop.addEventListener("click", (event) => {
  if (event.target === modalBackdrop) closeModal();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !modalBackdrop.hidden) closeModal();
});

(async function init() {
  const user = await requireLogin();
  if (!user) return;
  if (!isAdmin(user)) {
    window.location.replace("/pages/dashboard.html");
    return;
  }
  try {
    await loadTaxonomy();
    await load();
  } catch (error) {
    showError(error.message);
    showToast(error.message, "error");
  }
})();
