import { api } from "./api.js";
import { isAdmin, requireLogin } from "./auth.js";
import { el, formatPrice, showLoader, showToast } from "./ui.js";

const statsGrid = document.getElementById("stats-grid");
const placesTable = document.getElementById("places-table");
const placesCount = document.getElementById("places-count");
const alertBox = document.getElementById("admin-alert");

const CATEGORY_LABELS = {
  təbiət: "Təbiət",
  tarix: "Tarix",
  dini: "Dini",
  şəhər: "Şəhər",
  istirahət: "İstirahət",
};

function showError(message) {
  alertBox.hidden = false;
  alertBox.className = "form-error";
  alertBox.textContent = message;
}

function renderStats(stats) {
  const items = [
    ["Yerlər", stats.places],
    ["Rezervasiyalar", stats.bookings],
    ["İstifadəçilər", stats.users],
    ["Gəlir", formatPrice(stats.revenue)],
  ];

  statsGrid.replaceChildren(
    ...items.map(([label, value]) =>
      el("div", { class: "stat-card" }, [
        el("span", { text: label }),
        el("strong", { text: String(value) }),
      ])
    )
  );
}

function renderPlaces(places) {
  placesTable.replaceChildren();
  placesCount.textContent = `${places.length} yer`;

  if (!places.length) {
    placesTable.appendChild(
      el("tr", {}, [
        el("td", { colspan: "5", class: "muted", text: "Hələ yer əlavə edilməyib." }),
      ])
    );
    return;
  }

  places.forEach((place) => {
    placesTable.appendChild(
      el("tr", {}, [
        el("td", {}, [el("a", { href: `/pages/place.html?slug=${encodeURIComponent(place.slug)}`, text: place.title })]),
        el("td", { text: place.region }),
        el("td", { text: CATEGORY_LABELS[place.category] || place.category }),
        el("td", { text: formatPrice(place.ticketPrice) }),
        el("td", {}, [
          el("span", {
            class: place.isActive ? "badge" : "badge badge-accent",
            text: place.isActive ? "Aktiv" : "Deaktiv",
          }),
        ]),
      ])
    );
  });
}

(async function init() {
  showLoader();
  const user = await requireLogin();
  if (!user) {
    return;
  }
  if (!isAdmin(user)) {
    window.location.replace("/pages/dashboard.html");
    return;
  }

  try {
    const [stats, placesData] = await Promise.all([api.get("/admin/stats"), api.get("/admin/places")]);
    renderStats(stats);
    renderPlaces(placesData.places || []);
  } catch (error) {
    showError(error.message);
    showToast(error.message, "error");
  } finally {
    showLoader(false);
  }
})();
