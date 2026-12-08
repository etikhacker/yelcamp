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

const grid = document.getElementById("popular-grid");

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
      el("span", {
        class: "price",
        text: Number(place.ticketPrice) === 0 ? "Pulsuz" : formatPrice(place.ticketPrice),
      }),
      el("span", { class: "rating", text: `★ ${place.averageRating || 0}` }),
    ]),
  ]);
}

async function load() {
  showLoader();
  try {
    const data = await api.get("/places?limit=6&sort=rating");
    grid.replaceChildren();
    if (!data.items.length) {
      grid.appendChild(emptyState("Hələ yer əlavə edilməyib", "Yerlər siyahısı tezliklə dolacaq."));
      return;
    }
    data.items.forEach((place) => grid.appendChild(placeCard(place)));
  } catch (error) {
    grid.replaceChildren(emptyState("Yüklənmə alınmadı", error.message));
    showToast(error.message, "error");
  } finally {
    showLoader(false);
  }
}

load();
