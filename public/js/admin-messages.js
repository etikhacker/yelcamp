import { api } from "./api.js";
import { isAdmin, requireLogin } from "./auth.js";
import { el, formatDate, showLoader, showToast } from "./ui.js";

const TABS = ["all", "unread", "read", "replied"];

const tableBody = document.getElementById("messages-table");
const countNode = document.getElementById("messages-count");
const paginationNode = document.getElementById("pagination");
const alertBox = document.getElementById("admin-alert");
const searchForm = document.getElementById("search-form");
const searchInput = document.getElementById("search-input");

const tabs = {
  all: document.getElementById("tab-all"),
  unread: document.getElementById("tab-unread"),
  read: document.getElementById("tab-read"),
  replied: document.getElementById("tab-replied"),
};

const modalBackdrop = document.getElementById("modal-backdrop");
const modalError = document.getElementById("modal-error");
const senderNode = document.getElementById("message-sender");
const emailNode = document.getElementById("message-email");
const dateNode = document.getElementById("message-date");
const bodyNode = document.getElementById("message-body");
const replyNode = document.getElementById("message-reply");
const modalReplied = document.getElementById("modal-replied");

const state = {
  page: 1,
  status: "all",
  q: "",
  active: null,
};

function showError(message) {
  alertBox.hidden = false;
  alertBox.className = "form-error";
  alertBox.textContent = message;
}

function setTab(key) {
  state.status = key;
  state.page = 1;
  for (const name of TABS) {
    const active = name === key;
    tabs[name].classList.toggle("is-active", active);
    tabs[name].setAttribute("aria-selected", String(active));
  }
  load();
}

function pageButton(label, page, { disabled = false, current = false } = {}) {
  return el("button", {
    type: "button",
    text: label,
    disabled,
    ...(current ? { "aria-current": "true" } : {}),
    onclick: () => {
      state.page = page;
      load();
    },
  });
}

function renderPagination(page, pages) {
  paginationNode.replaceChildren();
  if (pages <= 1) {
    return;
  }
  paginationNode.appendChild(pageButton("‹", page - 1, { disabled: page === 1 }));
  for (let index = 1; index <= pages; index += 1) {
    if (pages > 7 && Math.abs(index - page) > 2 && index !== 1 && index !== pages) {
      continue;
    }
    paginationNode.appendChild(pageButton(String(index), index, { current: index === page }));
  }
  paginationNode.appendChild(pageButton("›", page + 1, { disabled: page === pages }));
}

function statusBadges(item) {
  const badges = [];
  badges.push(
    el("span", {
      class: item.isRead ? "badge badge-muted" : "badge",
      text: item.isRead ? "Oxunmuş" : "Yeni",
    })
  );
  if (item.isReplied) {
    badges.push(el("span", { class: "badge badge-accent", text: "Cavab verildi" }));
  }
  return el("div", { class: "row", style: { gap: "0.35rem" } }, badges);
}

function truncate(text, length = 70) {
  const value = String(text || "");
  return value.length > length ? `${value.slice(0, length).trim()}…` : value;
}

async function patch(id, action, payload) {
  try {
    await api.patch(`/admin/messages/${id}/${action}`, payload);
    await load();
    return true;
  } catch (error) {
    showToast(error.message, "error");
    return false;
  }
}

function openMessage(item) {
  state.active = item;
  senderNode.textContent = item.name;
  emailNode.textContent = item.email;
  emailNode.href = `mailto:${item.email}`;
  dateNode.textContent = formatDate(item.createdAt);
  bodyNode.textContent = item.message;
  modalError.hidden = true;

  const subject = encodeURIComponent(`Re: ${item.subject}`);
  replyNode.href = `mailto:${item.email}?subject=${subject}`;
  modalReplied.textContent = item.isReplied ? "Cavabı geri al" : "Cavab verildi";
  modalBackdrop.hidden = false;

  if (!item.isRead) {
    patch(item._id, "read", { isRead: true }).then(() => {
      item.isRead = true;
    });
  }
}

function closeModal() {
  modalBackdrop.hidden = true;
  state.active = null;
}

async function removeMessage(item) {
  if (!window.confirm(`"${item.subject}" mesajı silinsin?`)) {
    return;
  }
  try {
    await api.delete(`/admin/messages/${item._id}`);
    showToast("Mesaj silindi.", "success");
    closeModal();
    await load();
  } catch (error) {
    showToast(error.message, "error");
  }
}

async function load() {
  alertBox.hidden = true;
  showLoader();
  try {
    const query = new URLSearchParams();
    query.set("page", String(state.page));
    query.set("limit", "15");
    if (state.status !== "all") {
      query.set("status", state.status);
    }
    if (state.q) {
      query.set("q", state.q);
    }

    const [data, counts] = await Promise.all([
      api.get(`/admin/messages?${query.toString()}`),
      api.get("/admin/messages/counts"),
    ]);

    countNode.textContent = `${data.total} mesaj · ${counts.unread} oxunmamış`;
    tableBody.replaceChildren();

    if (!data.items.length) {
      tableBody.appendChild(
        el("tr", {}, [el("td", { colspan: "6", class: "muted", text: "Nəticə tapılmadı." })])
      );
      renderPagination(data.page, data.pages);
      return;
    }

    data.items.forEach((item) => {
      const viewBtn = el("button", {
        class: "btn btn-ghost btn-sm",
        type: "button",
        text: "Bax",
        onclick: () => openMessage(item),
      });
      const readBtn = el("button", {
        class: "btn btn-ghost btn-sm",
        type: "button",
        text: item.isRead ? "Oxunmamış et" : "Oxundu et",
        onclick: () => patch(item._id, "read", { isRead: !item.isRead }),
      });
      const repliedBtn = el("button", {
        class: "btn btn-ghost btn-sm",
        type: "button",
        text: item.isReplied ? "Cavabı geri al" : "Cavablandı",
        onclick: () => patch(item._id, "replied", { isReplied: !item.isReplied }),
      });
      const deleteBtn = el("button", {
        class: "btn btn-danger btn-sm",
        type: "button",
        text: "Sil",
        onclick: () => removeMessage(item),
      });

      tableBody.appendChild(
        el("tr", { class: item.isRead ? "" : "is-unread" }, [
          el(
            "td",
            {},
            [
              el("strong", { text: item.name }),
              el("div", { class: "muted", style: { fontSize: "0.82rem" }, text: item.email }),
            ]
          ),
          el("td", { text: item.subject }),
          el("td", { class: "muted", text: truncate(item.message) }),
          el("td", { text: formatDate(item.createdAt) }),
          el("td", {}, [statusBadges(item)]),
          el("td", { class: "table-actions" }, [viewBtn, readBtn, repliedBtn, deleteBtn]),
        ])
      );
    });

    renderPagination(data.page, data.pages);
  } catch (error) {
    showError(error.message);
    showToast(error.message, "error");
  } finally {
    showLoader(false);
  }
}

for (const name of TABS) {
  tabs[name].addEventListener("click", () => setTab(name));
}

searchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  state.q = searchInput.value.trim();
  state.page = 1;
  load();
});

document.getElementById("modal-close").addEventListener("click", closeModal);
document.getElementById("modal-cancel").addEventListener("click", closeModal);

modalBackdrop.addEventListener("click", (event) => {
  if (event.target === modalBackdrop) {
    closeModal();
  }
});

modalReplied.addEventListener("click", async () => {
  if (!state.active) {
    return;
  }
  const item = state.active;
  const done = await patch(item._id, "replied", { isReplied: !item.isReplied });
  if (done) {
    item.isReplied = !item.isReplied;
    modalReplied.textContent = item.isReplied ? "Cavabı geri al" : "Cavab verildi";
  }
});

(async function init() {
  const user = await requireLogin();
  if (!user) {
    return;
  }
  if (!isAdmin(user)) {
    window.location.replace("/pages/dashboard.html");
    return;
  }
  await load();
})();
