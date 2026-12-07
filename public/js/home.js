import { api } from "./api.js";
import { el, emptyState, formatPrice, showLoader, showToast } from "./ui.js";

const CATEGORY_LABELS = {
  təbiət: "Təbiət",
  tarix: "Tarix",
  dini: "Dini",
  şəhər: "Şəhər",
  istirahət: "İstirahət",
};

const grid = document.getElementById("popular-grid");

function placeCard(place) {
  const image = place.images && place.images[0] ? place.images[0].url : null;
  const href = `/pages/place.html?slug=${encodeURIComponent(place.slug)}`;

  return el("article", { class: "card" }, [
    el("a", { href, "aria-label": place.title }, [
      el("div", { class: "card-media" }, [
        image
          ? el("img", { src: image, alt: place.title, loading: "lazy" })
          : el("div", { class: "empty", text: "Şəkil yoxdur" }),
      ]),
    ]),
    el("div", { class: "card-body" }, [
      el("div", { class: "card-meta" }, [
        el("span", { class: "badge", text: CATEGORY_LABELS[place.category] || place.category }),
        el("span", { text: place.region }),
      ]),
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
