import { api } from "./api.js";
import { el, emptyState, formatDate, formatPrice, showLoader, showToast, taxonomyName } from "./ui.js";

const form = document.getElementById("tour-filters");
const grid = document.getElementById("tours-grid");
const meta = document.getElementById("tour-results-meta");
const pagination = document.getElementById("tour-pagination");
const categorySelect = document.getElementById("tourCategory");

const params = new URLSearchParams(window.location.search);
let currentPage = Number(params.get("page")) || 1;

const fields = {
  q: document.getElementById("tourSearch"),
  category: categorySelect,
  duration: document.getElementById("tourDuration"),
  minPrice: document.getElementById("tourMinPrice"),
  maxPrice: document.getElementById("tourMaxPrice"),
  sort: document.getElementById("tourSort"),
};

const DURATION_RANGES = {
  "1-3": { minDays: "1", maxDays: "3" },
  "4-7": { minDays: "4", maxDays: "7" },
  "8-14": { minDays: "8", maxDays: "14" },
  "15-60": { minDays: "15", maxDays: "60" },
};

const DIFFICULTY_LABELS = { asan: "Asan", orta: "Orta", cetin: "Çətin" };

for (const key of Object.keys(fields)) {
  if (params.get(key)) {
    fields[key].value = params.get(key);
  }
}

async function loadCategories() {
  try {
    const data = await api.get("/categories");
    data.items.forEach((item) => {
      categorySelect.appendChild(el("option", { value: item.slug, text: item.name }));
    });
    if (params.get("category")) {
      categorySelect.value = params.get("category");
    }
  } catch (error) {
    showToast(error.message, "error");
  }
}

function tourCard(tour) {
  const image = tour.images && tour.images[0] ? tour.images[0].url : null;
  const href = `/pages/tour.html?slug=${encodeURIComponent(tour.slug)}`;
  const next = tour.nextDeparture;

  return el("article", { class: "card" }, [
    el("a", { href, "aria-label": tour.title }, [
      el("div", { class: "card-media" }, [
        image
          ? el("img", { src: image, alt: tour.title, loading: "lazy" })
          : el("div", { class: "empty", text: "Şəkil yoxdur" }),
      ]),
    ]),
    el("div", { class: "card-body" }, [
      el("div", { class: "card-meta" }, [
        el("span", { class: "badge", text: taxonomyName(tour.category) }),
        el("span", { text: `${tour.durationDays} gün` }),
        tour.isFeatured ? el("span", { class: "badge badge-accent", text: "Önə çıxan" }) : null,
      ]),
      el("h3", { class: "card-title" }, [el("a", { href, text: tour.title })]),
      el("p", { class: "card-description", text: tour.description }),
      el("p", {
        class: "muted",
        text: next
          ? `Növbəti tarix: ${formatDate(next.date)} · ${Math.max(
              0,
              Number(next.seatsTotal) - Number(next.seatsBooked)
            )} yer`
          : "Aktiv tarix yoxdur",
      }),
    ]),
    el("div", { class: "card-footer" }, [
      el("span", { class: "price", text: formatPrice(tour.price) }),
      el("span", { class: "muted", text: DIFFICULTY_LABELS[tour.difficulty] || "—" }),
    ]),
  ]);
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
  pagination.replaceChildren();
  if (pages <= 1) {
    return;
  }
  pagination.appendChild(pageButton("‹", page - 1, { disabled: page === 1 }));
  for (let index = 1; index <= pages; index += 1) {
    if (pages > 7 && Math.abs(index - page) > 2 && index !== 1 && index !== pages) {
      continue;
    }
    pagination.appendChild(pageButton(String(index), index, { current: index === page }));
  }
  pagination.appendChild(pageButton("›", page + 1, { disabled: page === pages }));
}

function syncUrl() {
  const next = new URLSearchParams();
  for (const [key, node] of Object.entries(fields)) {
    if (node.value) {
      next.set(key, node.value);
    }
  }
  if (currentPage > 1) {
    next.set("page", String(currentPage));
  }
  const query = next.toString();
  window.history.replaceState({}, "", query ? `?${query}` : window.location.pathname);
}

function buildQuery() {
  const query = new URLSearchParams();
  if (fields.q.value.trim()) query.set("q", fields.q.value.trim());
  if (fields.category.value) query.set("category", fields.category.value);
  if (fields.minPrice.value !== "") query.set("minPrice", fields.minPrice.value);
  if (fields.maxPrice.value !== "") query.set("maxPrice", fields.maxPrice.value);
  if (fields.sort.value) query.set("sort", fields.sort.value);

  const range = DURATION_RANGES[fields.duration.value];
  if (range) {
    query.set("minDays", range.minDays);
    query.set("maxDays", range.maxDays);
  }

  query.set("page", String(currentPage));
  query.set("limit", "12");
  return query;
}

async function load() {
  showLoader();
  syncUrl();

  try {
    const data = await api.get(`/tours?${buildQuery().toString()}`);
    grid.replaceChildren();
    meta.textContent = data.total
      ? `${data.total} tur · səhifə ${data.page}/${data.pages || 1}`
      : "Nəticə tapılmadı";

    if (!data.items.length) {
      grid.appendChild(emptyState("Tur tapılmadı", "Filtrləri dəyişərək yenidən cəhd edin."));
    } else {
      data.items.forEach((tour) => grid.appendChild(tourCard(tour)));
    }
    renderPagination(data.page, data.pages);
  } catch (error) {
    grid.replaceChildren(emptyState("Yüklənmə alınmadı", error.message));
    showToast(error.message, "error");
  } finally {
    showLoader(false);
  }
}

let debounceTimer = null;

form.addEventListener("submit", (event) => {
  event.preventDefault();
  currentPage = 1;
  load();
});

fields.q.addEventListener("input", () => {
  window.clearTimeout(debounceTimer);
  debounceTimer = window.setTimeout(() => {
    currentPage = 1;
    load();
  }, 350);
});

for (const key of ["category", "duration", "sort", "minPrice", "maxPrice"]) {
  fields[key].addEventListener("change", () => {
    currentPage = 1;
    load();
  });
}

(async function init() {
  await loadCategories();
  await load();
})();
