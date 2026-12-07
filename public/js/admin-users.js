import { api } from "./api.js";
import { isAdmin, requireLogin, getCurrentUser } from "./auth.js";
import { el, formatDate, showLoader, showToast } from "./ui.js";

const tableBody = document.getElementById("users-table");
const countNode = document.getElementById("users-count");
const paginationNode = document.getElementById("pagination");
const alertBox = document.getElementById("admin-alert");
const searchInput = document.getElementById("search-input");
const searchForm = document.getElementById("search-form");
const roleFilter = document.getElementById("role-filter");

let currentPage = 1;
let currentQuery = "";
let currentRole = "";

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
    if (currentRole) query.set("role", currentRole);

    const data = await api.get(`/admin/users?${query.toString()}`);
    tableBody.replaceChildren();
    countNode.textContent = `${data.total} istifadəçi`;

    if (!data.items.length) {
      tableBody.appendChild(el("tr", {}, [el("td", { colspan: "6", class: "muted", text: "Nəticə tapılmadı." })]));
      renderPagination(data.page, data.pages);
      return;
    }

    const currentUser = await getCurrentUser();
    data.items.forEach((u) => {
      const isSelf = currentUser && currentUser.id === u.id;
      const roleSelect = el("select", { class: "select" }, [
        el("option", { value: "customer", text: "Müştəri", ...(u.role === "customer" ? { selected: true } : {}) }),
        el("option", { value: "admin", text: "Admin", ...(u.role === "admin" ? { selected: true } : {}) }),
      ]);
      roleSelect.addEventListener("change", async () => {
        roleSelect.disabled = true;
        try {
          await api.patch(`/admin/users/${u.id}/role`, { role: roleSelect.value });
          showToast("Rol yeniləndi.", "success");
        } catch (error) {
          showToast(error.message, "error");
          roleSelect.value = u.role;
        } finally {
          roleSelect.disabled = false;
        }
      });

      const blockBtn = el("button", {
        class: u.isBlocked ? "btn btn-danger btn-sm" : "btn btn-ghost btn-sm",
        type: "button",
        text: u.isBlocked ? "Blokdan çıxar" : "Blokla",
        disabled: isSelf,
      });
      blockBtn.addEventListener("click", async () => {
        blockBtn.disabled = true;
        try {
          await api.patch(`/admin/users/${u.id}/block`, { isBlocked: !u.isBlocked });
          showToast("Status yeniləndi.", "success");
          await load();
        } catch (error) {
          showToast(error.message, "error");
          blockBtn.disabled = false;
        }
      });

      tableBody.appendChild(el("tr", {}, [
        el("td", { text: u.name }),
        el("td", { text: u.email }),
        el("td", {}, [roleSelect]),
        el("td", {}, [el("span", { class: u.isBlocked ? "badge badge-danger" : "badge", text: u.isBlocked ? "Bloklu" : "Aktiv" })]),
        el("td", { text: formatDate(u.createdAt) }),
        el("td", { class: "table-actions" }, [blockBtn]),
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
  currentRole = roleFilter.value;
  currentPage = 1;
  load();
});

roleFilter.addEventListener("change", () => {
  currentRole = roleFilter.value;
  currentPage = 1;
  load();
});

(async function init() {
  const user = await requireLogin();
  if (!user) return;
  if (!isAdmin(user)) { window.location.replace("/pages/dashboard.html"); return; }
  await load();
})();
