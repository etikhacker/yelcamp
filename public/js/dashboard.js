import { api } from "./api.js";
import { requireLogin } from "./auth.js";
import { el, emptyState, formatDate, formatPrice, showLoader, showToast } from "./ui.js";

const profileCard = document.getElementById("profile-card");
const favoritesList = document.getElementById("favorites-list");

function renderProfile(user) {
  profileCard.replaceChildren(
    el("div", { class: "stack" }, [
      el("div", { class: "row", style: { justifyContent: "space-between" } }, [
        el("div", {}, [
          el("h2", { text: user.name }),
          el("p", { class: "muted", text: user.email }),
        ]),
        el("span", { class: "badge", text: user.role === "admin" ? "Admin" : "Müştəri" }),
      ]),
      el("p", { class: "muted", text: `Qeydiyyat tarixi: ${formatDate(user.createdAt)}` }),
    ])
  );
}

function favoriteCard(favorite) {
  const place = favorite.place;
  const image = place.images && place.images[0] ? place.images[0].url : null;
  const href = `/pages/place.html?slug=${encodeURIComponent(place.slug)}`;

  const card = el("article", { class: "card" }, [
    el("a", { href, "aria-label": place.title }, [
      el("div", { class: "card-media" }, [
        image ? el("img", { src: image, alt: place.title, loading: "lazy" }) : null,
      ]),
    ]),
    el("div", { class: "card-body" }, [
      el("div", { class: "card-meta" }, [el("span", { text: place.region })]),
      el("h3", { class: "card-title" }, [el("a", { href, text: place.title })]),
    ]),
    el("div", { class: "card-footer" }, [
      el("span", { class: "price", text: Number(place.ticketPrice) === 0 ? "Pulsuz" : formatPrice(place.ticketPrice) }),
      el("button", { class: "btn btn-ghost btn-sm", type: "button", text: "Çıxar" }),
    ]),
  ]);

  card.querySelector("button").addEventListener("click", async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      await api.delete(`/favorites/${place._id}`);
      card.remove();
      showToast("Seçilmişlərdən çıxarıldı.", "success");
      if (!favoritesList.children.length) {
        favoritesList.appendChild(emptyState("Seçilmiş yer yoxdur", "Yerlər səhifəsindən məkan əlavə edin."));
      }
    } catch (error) {
      showToast(error.message, "error");
      button.disabled = false;
    }
  });

  return card;
}

async function loadFavorites() {
  try {
    const data = await api.get("/favorites");
    favoritesList.replaceChildren();
    if (!data.items.length) {
      favoritesList.appendChild(emptyState("Seçilmiş yer yoxdur", "Yerlər səhifəsindən məkan əlavə edin."));
      return;
    }
    data.items.forEach((favorite) => favoritesList.appendChild(favoriteCard(favorite)));
  } catch (error) {
    favoritesList.replaceChildren(emptyState("Yüklənmə alınmadı", error.message));
  }
}

(async function init() {
  showLoader();
  const user = await requireLogin();
  if (!user) {
    return;
  }
  renderProfile(user);
  await loadFavorites();
  showLoader(false);
})();
