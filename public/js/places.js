import { api } from "./api.js";
import {
  el,
  emptyState,
  formatPrice,
  handleImageError,
  imageAlt,
  imageUrl,
  showLoader,
  showToast,
} from "./ui.js";

const form = document.getElementById("filters");
const grid = document.getElementById("places-grid");
const meta = document.getElementById("resultsMeta");
const pagination = document.getElementById("pagination");
const categorySelect = document.getElementById("categorySelect");
const regionSelect = document.getElementById("regionSelect");

const params = new URLSearchParams(window.location.search);
let currentPage = Number(params.get("page")) || 1;

const fields = {
  q: document.getElementById("searchInput"),
  region: regionSelect,
  category: categorySelect,
  sort: document.getElementById("sortSelect"),
};

for (const key of Object.keys(fields)) {
  if (params.get(key)) {
    fields[key].value = params.get(key);
  }
}

async function loadTaxonomy() {
  try {
    const [categories, regions] = await Promise.all([
      api.get("/categories"),
      api.get("/regions"),
    ]);

    categories.items.forEach((item) => {
      categorySelect.appendChild(el("option", { value: item.slug, text: item.name }));
    });
    regions.items.forEach((item) => {
      regionSelect.appendChild(el("option", { value: item.slug, text: item.name }));
    });

    // Re-apply the URL selection now that the options exist.
    if (params.get("category")) {
      categorySelect.value = params.get("category");
    }
    if (params.get("region")) {
      regionSelect.value = params.get("region");
    }
  } catch (error) {
    showToast(error.message, "error");
  }
}

function placeCard(place) {
  const image = place.images && place.images[0] ? place.images[0] : null;
  const href = `/pages/place.html?slug=${encodeURIComponent(place.slug)}`;
  const categoryName = place.category && place.category.name ? place.category.name : "";
  const regionName = place.region && place.region.name ? place.region.name : "";
  const metaItems = [
    categoryName ? el("span", { class: "badge", text: categoryName }) : null,
    regionName ? el("span", { text: regionName }) : null,
  ].filter(Boolean);

  return el("article", { class: "card" }, [
    el("a", { href, "aria-label": place.title }, [
      el("div", { class: "card-media" }, [
        el("img", {
          src: imageUrl(image),
          alt: imageAlt(image, place.title),
          loading: "lazy",
          onerror: handleImageError,
        }),
      ]),
    ]),
    el("div", { class: "card-body" }, [
      metaItems.length ? el("div", { class: "card-meta" }, metaItems) : null,
      el("h3", { class: "card-title" }, [el("a", { href, text: place.title })]),
      el("p", { class: "card-description", text: place.description }),
    ]),
    el("div", { class: "card-footer" }, [
      el("span", { class: "price", text: Number(place.ticketPrice) === 0 ? "Pulsuz" : formatPrice(place.ticketPrice) }),
      el("span", { class: "rating", text: `★ ${place.averageRating || 0}` }),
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

async function load() {
  showLoader();
  syncUrl();

  const query = new URLSearchParams();
  for (const [key, node] of Object.entries(fields)) {
    if (node.value) {
      query.set(key, node.value);
    }
  }
  query.set("page", String(currentPage));
  query.set("limit", "12");

  try {
    const data = await api.get(`/places?${query.toString()}`);
    grid.replaceChildren();
    meta.textContent = data.total
      ? `${data.total} nəticə · səhifə ${data.page}/${data.pages || 1}`
      : "Nəticə tapılmadı";

    if (!data.items.length) {
      grid.appendChild(emptyState("Nəticə tapılmadı", "Filtrləri dəyişərək yenidən cəhd edin."));
    } else {
      data.items.forEach((place) => grid.appendChild(placeCard(place)));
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

function debouncedSearch() {
  window.clearTimeout(debounceTimer);
  debounceTimer = window.setTimeout(() => {
    currentPage = 1;
    load();
  }, 350);
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  currentPage = 1;
  load();
});

fields.q.addEventListener("input", debouncedSearch);

fields.region.addEventListener("change", () => {
  currentPage = 1;
  load();
});

fields.category.addEventListener("change", () => {
  currentPage = 1;
  load();
});

fields.sort.addEventListener("change", () => {
  currentPage = 1;
  load();
});

(async function init() {
  await loadTaxonomy();
  await load();
})();
