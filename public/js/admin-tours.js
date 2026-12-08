import { api } from "./api.js";
import { isAdmin, requireLogin } from "./auth.js";
import { el, formatDate, formatPrice, showLoader, showToast, taxonomyName } from "./ui.js";

const tableBody = document.getElementById("tours-table");
const countNode = document.getElementById("tours-count");
const paginationNode = document.getElementById("pagination");
const alertBox = document.getElementById("admin-alert");
const searchInput = document.getElementById("search-input");
const searchForm = document.getElementById("search-form");

const modalBackdrop = document.getElementById("modal-backdrop");
const modalTitle = document.getElementById("modal-title");
const form = document.getElementById("tour-form");
const modalError = document.getElementById("modal-error");
const imagePreview = document.getElementById("image-preview");
const categorySelect = document.getElementById("t-category");
const placesSelect = document.getElementById("t-places");
const itineraryList = document.getElementById("itinerary-list");
const departureList = document.getElementById("departure-list");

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

function dateInputValue(date) {
  if (!date) {
    return "";
  }
  const value = new Date(date);
  if (Number.isNaN(value.getTime())) {
    return "";
  }
  return value.toISOString().slice(0, 10);
}

async function loadReference() {
  const [categoryData, placeData] = await Promise.all([
    api.get("/admin/categories"),
    api.get("/admin/places?limit=50&page=1"),
  ]);

  categorySelect.replaceChildren(
    el("option", { value: "", text: "Seçin" }),
    ...(categoryData.items || []).map((item) => el("option", { value: item._id, text: item.name }))
  );

  placesSelect.replaceChildren(
    ...(placeData.items || []).map((place) =>
      el("option", {
        value: place._id,
        text: `${place.title}${place.region ? ` — ${taxonomyName(place.region)}` : ""}`,
      })
    )
  );
}

function addItineraryRow(values = {}) {
  const dayInput = el("input", {
    class: "input",
    type: "number",
    min: "1",
    "data-field": "day",
    value: String(values.day || itineraryList.children.length + 1),
  });
  const titleInput = el("input", {
    class: "input",
    type: "text",
    "data-field": "title",
    placeholder: "Başlıq (məs. Bakı — Qobustan)",
    value: values.title || "",
  });
  const descriptionInput = el("input", {
    class: "input",
    type: "text",
    "data-field": "description",
    placeholder: "Qısa təsvir",
    value: values.description || "",
  });
  const removeButton = el("button", {
    class: "btn btn-danger btn-sm",
    type: "button",
    text: "×",
    "aria-label": "Günü sil",
  });

  const row = el("div", { class: "repeat-row itinerary-row" }, [
    dayInput,
    titleInput,
    descriptionInput,
    removeButton,
  ]);

  removeButton.addEventListener("click", () => row.remove());
  itineraryList.appendChild(row);
}

function addDepartureRow(values = {}) {
  const dateInput = el("input", {
    class: "input",
    type: "date",
    "data-field": "date",
    value: dateInputValue(values.date),
  });
  const totalInput = el("input", {
    class: "input",
    type: "number",
    min: "1",
    "data-field": "seatsTotal",
    placeholder: "Yer sayı",
    value: values.seatsTotal != null ? String(values.seatsTotal) : "20",
  });
  const bookedInput = el("input", {
    class: "input",
    type: "number",
    min: "0",
    "data-field": "seatsBooked",
    placeholder: "Bron",
    value: values.seatsBooked != null ? String(values.seatsBooked) : "0",
  });
  const removeButton = el("button", {
    class: "btn btn-danger btn-sm",
    type: "button",
    text: "×",
    "aria-label": "Tarixi sil",
  });

  const row = el("div", { class: "repeat-row departure-row" }, [
    dateInput,
    totalInput,
    bookedInput,
    removeButton,
  ]);

  removeButton.addEventListener("click", () => row.remove());
  departureList.appendChild(row);
}

function resetForm() {
  form.reset();
  clearModalError();
  imagePreview.replaceChildren();
  itineraryList.replaceChildren();
  departureList.replaceChildren();
  [...placesSelect.options].forEach((option) => {
    option.selected = false;
  });
}

function fillForm(tour) {
  form.elements.title.value = tour.title || "";
  form.elements.description.value = tour.description || "";
  form.elements.durationDays.value = tour.durationDays ?? "";
  form.elements.price.value = tour.price ?? "";
  form.elements.capacity.value = tour.capacity ?? "";
  form.elements.difficulty.value = tour.difficulty || "orta";
  form.elements.isActive.value = tour.isActive ? "true" : "false";
  form.elements.isFeatured.checked = Boolean(tour.isFeatured);
  form.elements.includes.value = (tour.includes || []).join("\n");
  form.elements.excludes.value = (tour.excludes || []).join("\n");

  categorySelect.value = tour.category && tour.category._id ? tour.category._id : tour.category || "";

  const placeIds = (tour.places || []).map((place) => String(place && place._id ? place._id : place));
  [...placesSelect.options].forEach((option) => {
    option.selected = placeIds.includes(option.value);
  });

  (tour.itinerary || []).forEach((item) => addItineraryRow(item));
  (tour.departures || []).forEach((item) => addDepartureRow(item));

  if (tour.images && tour.images.length) {
    tour.images.forEach((image) => imagePreview.appendChild(el("img", { src: image.url, alt: "" })));
  }
}

async function openModal(tour = null) {
  editingId = tour ? tour._id : null;
  modalTitle.textContent = tour ? "Turu redaktə et" : "Yeni tur";
  resetForm();

  if (tour) {
    try {
      const data = await api.get(`/admin/tours/${tour._id}`);
      fillForm(data.tour);
    } catch (error) {
      showToast(error.message, "error");
      return;
    }
  } else {
    addItineraryRow({ day: 1 });
    addDepartureRow({});
  }

  modalBackdrop.hidden = false;
  form.elements.title.focus();
}

function closeModal() {
  modalBackdrop.hidden = true;
  editingId = null;
}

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
  if (pages <= 1) return;
  paginationNode.appendChild(pageButton("‹", page - 1, { disabled: page === 1 }));
  for (let index = 1; index <= pages; index += 1) {
    if (pages > 7 && Math.abs(index - page) > 2 && index !== 1 && index !== pages) continue;
    paginationNode.appendChild(pageButton(String(index), index, { current: index === page }));
  }
  paginationNode.appendChild(pageButton("›", page + 1, { disabled: page === pages }));
}

function nextDeparture(tour) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return (tour.departures || [])
    .filter((departure) => departure.date && new Date(departure.date) >= today)
    .sort((a, b) => new Date(a.date) - new Date(b.date))[0];
}

function tourRow(tour) {
  const upcoming = nextDeparture(tour);

  const featureButton = el("button", {
    class: "btn btn-ghost btn-sm",
    type: "button",
    text: tour.isFeatured ? "★" : "☆",
    title: tour.isFeatured ? "Önə çıxarılmayıb" : "Önə çıxar",
    "aria-label": tour.isFeatured ? "Önə çıxarmağı ləğv et" : "Önə çıxar",
  });

  const statusButton = el("button", {
    class: tour.isActive ? "btn btn-ghost btn-sm" : "btn btn-danger btn-sm",
    type: "button",
    text: tour.isActive ? "Deaktiv et" : "Aktiv et",
  });

  const editButton = el("button", { class: "btn btn-ghost btn-sm", type: "button", text: "Redaktə" });
  const deleteButton = el("button", { class: "btn btn-danger btn-sm", type: "button", text: "Sil" });

  const actions = el("td", { class: "table-actions" }, [featureButton, statusButton, editButton, deleteButton]);

  const row = el("tr", {}, [
    el("td", {}, [
      el("a", { href: `/pages/tour.html?slug=${encodeURIComponent(tour.slug)}`, text: tour.title }),
      tour.isFeatured ? el("span", { class: "badge badge-accent", text: "Önə çıxan", style: { marginLeft: "0.4rem" } }) : null,
    ]),
    el("td", { text: taxonomyName(tour.category) || "—" }),
    el("td", { text: `${tour.durationDays} gün` }),
    el("td", { text: formatPrice(tour.price) }),
    el("td", { text: upcoming ? formatDate(upcoming.date) : "—" }),
    el("td", {}, [
      el("span", { class: tour.isActive ? "badge" : "badge badge-accent", text: tour.isActive ? "Aktiv" : "Deaktiv" }),
    ]),
    actions,
  ]);

  featureButton.addEventListener("click", async () => {
    featureButton.disabled = true;
    try {
      await api.patch(`/admin/tours/${tour._id}/feature`, { isFeatured: !tour.isFeatured });
      showToast(tour.isFeatured ? "Önə çıxarma ləğv edildi." : "Tur önə çıxarıldı.", "success");
      await load();
    } catch (error) {
      showToast(error.message, "error");
      featureButton.disabled = false;
    }
  });

  statusButton.addEventListener("click", async () => {
    statusButton.disabled = true;
    try {
      await api.patch(`/admin/tours/${tour._id}/status`, { isActive: !tour.isActive });
      showToast(tour.isActive ? "Tur deaktiv edildi." : "Tur aktiv edildi.", "success");
      await load();
    } catch (error) {
      showToast(error.message, "error");
      statusButton.disabled = false;
    }
  });

  editButton.addEventListener("click", () => openModal(tour));

  deleteButton.addEventListener("click", async () => {
    if (!window.confirm(`"${tour.title}" silinsin?`)) {
      return;
    }
    deleteButton.disabled = true;
    try {
      await api.delete(`/admin/tours/${tour._id}`);
      showToast("Tur silindi.", "success");
      await load();
    } catch (error) {
      showToast(error.message, "error");
      deleteButton.disabled = false;
    }
  });

  return row;
}

async function load() {
  clearError();
  showLoader();
  try {
    const query = new URLSearchParams();
    query.set("page", String(currentPage));
    query.set("limit", "10");
    if (currentQuery) query.set("q", currentQuery);

    const data = await api.get(`/admin/tours?${query.toString()}`);
    tableBody.replaceChildren();
    countNode.textContent = `${data.total} tur`;

    if (!data.items.length) {
      tableBody.appendChild(
        el("tr", {}, [el("td", { colspan: "7", class: "muted", text: "Nəticə tapılmadı." })])
      );
    } else {
      data.items.forEach((tour) => tableBody.appendChild(tourRow(tour)));
    }
    renderPagination(data.page, data.pages);
  } catch (error) {
    showError(error.message);
    showToast(error.message, "error");
  } finally {
    showLoader(false);
  }
}

form.elements.images.addEventListener("change", (event) => {
  imagePreview.replaceChildren();
  Array.from(event.target.files || [])
    .slice(0, 8)
    .forEach((file) => {
      imagePreview.appendChild(el("img", { src: URL.createObjectURL(file), alt: file.name }));
    });
});

document.getElementById("add-itinerary").addEventListener("click", () => addItineraryRow({}));
document.getElementById("add-departure").addEventListener("click", () => addDepartureRow({}));

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearModalError();

  const itinerary = [...itineraryList.querySelectorAll(".itinerary-row")]
    .map((row, index) => ({
      day: Number(row.querySelector('[data-field="day"]').value) || index + 1,
      title: row.querySelector('[data-field="title"]').value.trim(),
      description: row.querySelector('[data-field="description"]').value.trim(),
    }))
    .filter((item) => item.title || item.description);

  const departures = [...departureList.querySelectorAll(".departure-row")]
    .map((row) => ({
      date: row.querySelector('[data-field="date"]').value,
      seatsTotal: Number(row.querySelector('[data-field="seatsTotal"]').value),
      seatsBooked: Number(row.querySelector('[data-field="seatsBooked"]').value) || 0,
    }))
    .filter((item) => item.date);

  const data = new FormData();
  data.set("title", form.elements.title.value.trim());
  data.set("description", form.elements.description.value.trim());
  data.set("category", categorySelect.value);
  data.set("durationDays", form.elements.durationDays.value);
  data.set("price", form.elements.price.value);
  data.set("capacity", form.elements.capacity.value || "20");
  data.set("difficulty", form.elements.difficulty.value);
  data.set("places", JSON.stringify([...placesSelect.selectedOptions].map((option) => option.value)));
  data.set(
    "includes",
    JSON.stringify(
      form.elements.includes.value
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
    )
  );
  data.set(
    "excludes",
    JSON.stringify(
      form.elements.excludes.value
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
    )
  );
  data.set("itinerary", JSON.stringify(itinerary));
  data.set("departures", JSON.stringify(departures));
  data.set("isActive", form.elements.isActive.value);
  data.set("isFeatured", String(form.elements.isFeatured.checked));
  Array.from(form.elements.images.files || []).forEach((file) => data.append("images", file));

  const submit = form.querySelector("button[type=submit]");
  submit.disabled = true;

  try {
    const url = editingId ? `/api/admin/tours/${editingId}` : "/api/admin/tours";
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
    showToast(editingId ? "Tur yeniləndi." : "Tur əlavə edildi.", "success");
    closeModal();
    await load();
  } catch (error) {
    setModalError(error.message);
  } finally {
    submit.disabled = false;
  }
});

searchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  currentQuery = searchInput.value.trim();
  currentPage = 1;
  load();
});

document.getElementById("add-tour").addEventListener("click", () => openModal());
document.getElementById("modal-close").addEventListener("click", closeModal);
document.getElementById("modal-cancel").addEventListener("click", closeModal);
modalBackdrop.addEventListener("click", (event) => {
  if (event.target === modalBackdrop) closeModal();
});

(async function init() {
  const user = await requireLogin();
  if (!user) return;
  if (!isAdmin(user)) {
    window.location.replace("/pages/dashboard.html");
    return;
  }
  try {
    await loadReference();
    await load();
  } catch (error) {
    showError(error.message);
    showToast(error.message, "error");
  }
})();
