import { api } from "./api.js";
import { isAdmin, requireLogin } from "./auth.js";
import { el, formatPrice, formatDate, showLoader, showToast } from "./ui.js";

const STATUS_LABELS = { pending: "Gözləyir", paid: "Ödənilib", failed: "Uğursuz", cancelled: "Ləğv edilib" };

const tableBody = document.getElementById("bookings-table");
const countNode = document.getElementById("bookings-count");
const paginationNode = document.getElementById("pagination");
const alertBox = document.getElementById("admin-alert");
const searchInput = document.getElementById("search-input");
const searchForm = document.getElementById("search-form");
const statusFilter = document.getElementById("status-filter");

let currentPage = 1;
let currentQuery = "";
let currentStatus = "";

function showError(message) { alertBox.hidden = false; alertBox.className = "form-error"; alertBox.textContent = message; }
function clearError() { alertBox.hidden = true; }

function pageButton(label, page, { disabled = false, current = false } = {}) {
  return el("button", { type: "button", text: label, disabled, ...(current ? { "aria-current": "true" } : {}), onclick: () => { currentPage = page; load(); } });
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

async function load() {
  clearError();
  showLoader();
  try {
    const query = new URLSearchParams();
    query.set("page", String(currentPage));
    query.set("limit", "15");
    if (currentQuery) query.set("q", currentQuery);
    if (currentStatus) query.set("status", currentStatus);

    const data = await api.get(`/admin/bookings?${query.toString()}`);
    tableBody.replaceChildren();
    countNode.textContent = `${data.total} rezervasiya`;

    if (!data.items.length) {
      tableBody.appendChild(el("tr", {}, [el("td", { colspan: "7", class: "muted", text: "Nəticə tapılmadı." })]));
      renderPagination(data.page, data.pages);
      return;
    }

    data.items.forEach((b) => {
      const statusSelect = el("select", { class: "select" }, [
        el("option", { value: "pending", text: "Gözləyir", ...(b.status === "pending" ? { selected: true } : {}) }),
        el("option", { value: "paid", text: "Ödənilib", ...(b.status === "paid" ? { selected: true } : {}) }),
        el("option", { value: "failed", text: "Uğursuz", ...(b.status === "failed" ? { selected: true } : {}) }),
        el("option", { value: "cancelled", text: "Ləğv edilib", ...(b.status === "cancelled" ? { selected: true } : {}) }),
      ]);
      statusSelect.addEventListener("change", async () => {
        statusSelect.disabled = true;
        try {
          await api.patch(`/admin/bookings/${b._id}/status`, { status: statusSelect.value });
          showToast("Status yeniləndi.", "success");
        } catch (error) {
          showToast(error.message, "error");
          statusSelect.value = b.status;
        } finally {
          statusSelect.disabled = false;
        }
      });

      tableBody.appendChild(el("tr", {}, [
        el("td", { text: b.user ? b.user.name : "—" }),
        el("td", { text: b.place ? b.place.title : b.tour ? `Tur: ${b.tour.title}` : "—" }),
        el("td", { text: formatDate(b.visitDate) }),
        el("td", { text: String(b.peopleCount) }),
        el("td", { text: formatPrice(b.totalPrice) }),
        el("td", {}, [statusSelect]),
        el("td", { text: STATUS_LABELS[b.status] || b.status }),
      ]));
    });
    renderPagination(data.page, data.pages);
  } catch (error) {
    showError(error.message);
    showToast(error.message, "error");
  } finally {
    showLoader(false);
  }
}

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

(async function init() {
  const user = await requireLogin();
  if (!user) return;
  if (!isAdmin(user)) { window.location.replace("/pages/dashboard.html"); return; }
  await load();
})();
