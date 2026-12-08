import { api } from "./api.js";
import { isAdmin, requireLogin } from "./auth.js";
import { el, formatPrice, formatDate, showLoader, showToast } from "./ui.js";

const statsGrid = document.getElementById("stats-grid");
const recentTable = document.getElementById("recent-bookings");
const alertBox = document.getElementById("admin-alert");

function showError(message) {
  alertBox.hidden = false;
  alertBox.className = "form-error";
  alertBox.textContent = message;
}

const STATUS_LABELS = { pending: "Gözləyir", paid: "Ödənilib", failed: "Uğursuz", cancelled: "Ləğv edilib" };

(async function init() {
  showLoader();
  const user = await requireLogin();
  if (!user) return;
  if (!isAdmin(user)) { window.location.replace("/pages/dashboard.html"); return; }

  try {
    const data = await api.get("/admin/stats");
    const stats = data;
    statsGrid.replaceChildren(
      el("div", { class: "stat-card" }, [el("span", { text: "İstifadəçilər" }), el("strong", { text: String(stats.users) })]),
      el("div", { class: "stat-card" }, [el("span", { text: "Yerlər" }), el("strong", { text: String(stats.places) })]),
      el("div", { class: "stat-card" }, [el("span", { text: "Rezervasiyalar" }), el("strong", { text: String(stats.bookings) })]),
      el("div", { class: "stat-card" }, [el("span", { text: "Gəlir" }), el("strong", { text: formatPrice(stats.revenue) })])
    );

    recentTable.replaceChildren();
    if (!stats.recentBookings.length) {
      recentTable.appendChild(el("tr", {}, [el("td", { colspan: "5", class: "muted", text: "Rezervasiya yoxdur." })]));
      return;
    }
    stats.recentBookings.forEach((b) => {
      recentTable.appendChild(el("tr", {}, [
        el("td", { text: b.user ? b.user.name : "—" }),
        el("td", { text: b.place ? b.place.title : b.tour ? `Tur: ${b.tour.title}` : "—" }),
        el("td", { text: formatDate(b.visitDate) }),
        el("td", { text: formatPrice(b.totalPrice) }),
        el("td", { text: STATUS_LABELS[b.status] || b.status }),
      ]));
    });
  } catch (error) {
    showError(error.message);
    showToast(error.message, "error");
  } finally {
    showLoader(false);
  }
})();
