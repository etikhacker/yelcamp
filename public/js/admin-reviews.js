import { api } from "./api.js";
import { isAdmin, requireLogin } from "./auth.js";
import { el, formatDate, showLoader, showToast } from "./ui.js";

const tableBody = document.getElementById("reviews-table");
const countNode = document.getElementById("reviews-count");
const paginationNode = document.getElementById("pagination");
const alertBox = document.getElementById("admin-alert");
const searchInput = document.getElementById("search-input");
const searchForm = document.getElementById("search-form");

let currentPage = 1;
let currentQuery = "";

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

function starString(value) {
  const r = Math.round(Number(value) || 0);
  return "★".repeat(r) + "☆".repeat(Math.max(0, 5 - r));
}

async function load() {
  clearError();
  showLoader();
  try {
    const query = new URLSearchParams();
    query.set("page", String(currentPage));
    query.set("limit", "15");
    if (currentQuery) query.set("q", currentQuery);

    const data = await api.get(`/admin/reviews?${query.toString()}`);
    tableBody.replaceChildren();
    countNode.textContent = `${data.total} rəy`;

    if (!data.items.length) {
      tableBody.appendChild(el("tr", {}, [el("td", { colspan: "6", class: "muted", text: "Nəticə tapılmadı." })]));
      renderPagination(data.page, data.pages);
      return;
    }

    data.items.forEach((r) => {
      const deleteBtn = el("button", { class: "btn btn-danger btn-sm", type: "button", text: "Sil" });
      deleteBtn.addEventListener("click", async () => {
        if (!window.confirm("Rəy silinsin?")) return;
        deleteBtn.disabled = true;
        try {
          await api.delete(`/admin/reviews/${r._id}`);
          showToast("Rəy silindi.", "success");
          await load();
        } catch (error) {
          showToast(error.message, "error");
          deleteBtn.disabled = false;
        }
      });

      tableBody.appendChild(el("tr", {}, [
        el("td", { text: r.user ? r.user.name : "—" }),
        el("td", { text: r.place ? r.place.title : "—" }),
        el("td", { text: starString(r.rating) }),
        el("td", { text: r.comment }),
        el("td", { text: formatDate(r.createdAt) }),
        el("td", { class: "table-actions" }, [deleteBtn]),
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
  currentPage = 1;
  load();
});

(async function init() {
  const user = await requireLogin();
  if (!user) return;
  if (!isAdmin(user)) { window.location.replace("/pages/dashboard.html"); return; }
  await load();
})();
