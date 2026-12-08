import { api } from "./api.js";
import { clearAuthCache, requireLogin } from "./auth.js";
import {
  el,
  emptyState,
  formatDate,
  formatPrice,
  handleImageError,
  imageAlt,
  imageUrl,
  showLoader,
  showToast,
  taxonomyName,
} from "./ui.js";

const STATUS_LABELS = {
  pending: "Gözləyir",
  paid: "Ödənilib",
  cancelled: "Ləğv edilib",
  failed: "Uğursuz",
};

const TABS = {
  profile: { button: null, panel: null, loaded: false },
  favorites: { button: null, panel: null, loaded: false },
  bookings: { button: null, panel: null, loaded: false },
  reviews: { button: null, panel: null, loaded: false },
};

const favoritesList = document.getElementById("favorites-list");
const bookingsList = document.getElementById("bookings-list");
const reviewsList = document.getElementById("reviews-list");

const profileForm = document.getElementById("profile-form");
const profileError = document.getElementById("profile-error");
const profileMeta = document.getElementById("profile-meta");
const passwordForm = document.getElementById("password-form");
const passwordError = document.getElementById("password-error");

let currentUser = null;

function starString(value) {
  const rounded = Math.round(Number(value) || 0);
  return `${"★".repeat(rounded)}${"☆".repeat(Math.max(0, 5 - rounded))}`;
}

function statusBadge(status) {
  const tone = status === "paid" ? "badge-accent" : status === "cancelled" || status === "failed" ? "badge-danger" : "badge";
  return el("span", { class: tone, text: STATUS_LABELS[status] || status });
}

function canCancel(booking) {
  if (booking.status === "cancelled") {
    return false;
  }
  if (booking.status === "pending") {
    return true;
  }
  const visit = new Date(booking.visitDate);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return visit >= today;
}

function setError(node, message) {
  node.textContent = message;
  node.hidden = false;
}

function clearError(node) {
  node.hidden = true;
}

function confirmDialog({ title, message, confirmText = "Təsdiqlə", danger = true }) {
  return new Promise((resolve) => {
    let settled = false;

    const finish = (value) => {
      if (settled) {
        return;
      }
      settled = true;
      document.removeEventListener("keydown", onKey);
      backdrop.remove();
      resolve(value);
    };

    function onKey(event) {
      if (event.key === "Escape") {
        finish(false);
      }
    }

    const cancelButton = el("button", {
      class: "btn btn-ghost",
      type: "button",
      text: "Ləğv et",
      onclick: () => finish(false),
    });
    const confirmButton = el("button", {
      class: danger ? "btn btn-danger" : "btn btn-primary",
      type: "button",
      text: confirmText,
      onclick: () => finish(true),
    });

    const backdrop = el(
      "div",
      { class: "modal-backdrop", role: "dialog", "aria-modal": "true", "aria-labelledby": "confirm-title" },
      [
        el("div", { class: "modal" }, [
          el("div", { class: "modal-head" }, [
            el("h2", { id: "confirm-title", text: title }),
            el("button", {
              class: "modal-close",
              type: "button",
              "aria-label": "Bağla",
              text: "×",
              onclick: () => finish(false),
            }),
          ]),
          el("p", { text: message }),
          el("div", { class: "row", style: { justifyContent: "flex-end", marginTop: "1rem" } }, [
            cancelButton,
            confirmButton,
          ]),
        ]),
      ]
    );

    backdrop.addEventListener("click", (event) => {
      if (event.target === backdrop) {
        finish(false);
      }
    });
    document.addEventListener("keydown", onKey);
    document.body.appendChild(backdrop);
    confirmButton.focus();
  });
}

/* Tabs -------------------------------------------------------------------- */

function activateTab(name) {
  for (const [key, tab] of Object.entries(TABS)) {
    const active = key === name;
    tab.button.setAttribute("aria-selected", String(active));
    tab.button.classList.toggle("is-active", active);
    tab.panel.hidden = !active;
  }

  const tab = TABS[name];
  if (!tab.loaded) {
    tab.loaded = true;
    loadTab(name);
  }
}

function loadTab(name) {
  if (name === "profile") {
    return loadProfile();
  }
  if (name === "favorites") {
    return loadFavorites();
  }
  if (name === "bookings") {
    return loadBookings();
  }
  return loadReviews();
}

/* Profile ----------------------------------------------------------------- */

async function loadProfile() {
  showLoader();
  try {
    const data = await api.get("/account/profile");
    currentUser = data.user;
    profileForm.elements.name.value = data.user.name;
    profileForm.elements.email.value = data.user.email;
    profileMeta.textContent = `Qeydiyyat tarixi: ${formatDate(data.user.createdAt)} · ${
      data.user.role === "admin" ? "Admin" : "Müştəri"
    }`;
  } catch (error) {
    setError(profileError, error.message);
  } finally {
    showLoader(false);
  }
}

profileForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearError(profileError);

  const name = profileForm.elements.name.value.trim();
  const email = profileForm.elements.email.value.trim();

  if (name.length < 2) {
    setError(profileError, "Ad ən azı 2 simvol olmalıdır.");
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    setError(profileError, "Düzgün e-poçt ünvanı daxil edin.");
    return;
  }

  const button = profileForm.querySelector("button[type=submit]");
  button.disabled = true;
  try {
    const data = await api.put("/account/profile", { name, email });
    clearAuthCache();
    profileForm.elements.email.value = data.user.email;
    profileForm.elements.name.value = data.user.name;
    showToast("Profil yeniləndi.", "success");
  } catch (error) {
    setError(profileError, error.message);
  } finally {
    button.disabled = false;
  }
});

passwordForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearError(passwordError);

  const currentPassword = passwordForm.currentPassword.value;
  const newPassword = passwordForm.newPassword.value;
  const confirmPassword = passwordForm.confirmPassword.value;

  if (!currentPassword) {
    setError(passwordError, "Köhnə parolu daxil edin.");
    return;
  }
  if (newPassword.length < 8) {
    setError(passwordError, "Yeni parol ən azı 8 simvol olmalıdır.");
    return;
  }
  if (newPassword !== confirmPassword) {
    setError(passwordError, "Yeni parollar uyğun gəlmir.");
    return;
  }

  const button = passwordForm.querySelector("button[type=submit]");
  button.disabled = true;
  try {
    await api.put("/account/password", { currentPassword, newPassword });
    passwordForm.reset();
    showToast("Parol dəyişdirildi.", "success");
  } catch (error) {
    setError(passwordError, error.message);
  } finally {
    button.disabled = false;
  }
});

document.getElementById("delete-account").addEventListener("click", async () => {
  const confirmed = await confirmDialog({
    title: "Hesabı silmək istəyirsiniz?",
    message:
      "Rəyləriniz, sevimli yerləriniz və rezervasiyalarınız da silinəcək. Bu əməliyyat geri qaytarıla bilməz.",
    confirmText: "Hesabı sil",
  });
  if (!confirmed) {
    return;
  }

  try {
    await api.delete("/account", { redirectOn401: false });
    clearAuthCache();
    window.location.replace("/index.html");
  } catch (error) {
    showToast(error.message, "error");
  }
});

/* Favorites --------------------------------------------------------------- */

function favoriteCard(favorite) {
  const place = favorite.place;
  const image = place.images && place.images[0] ? place.images[0] : null;
  const href = `/pages/place.html?slug=${encodeURIComponent(place.slug)}`;
  const regionName = taxonomyName(place.region);

  const card = el("article", { class: "card" }, [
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
      regionName ? el("span", { class: "muted", text: regionName }) : null,
      el("h3", { class: "card-title" }, [el("a", { href, text: place.title })]),
    ]),
    el("div", { class: "card-footer" }, [
      el("span", {
        class: "price",
        text: Number(place.ticketPrice) === 0 ? "Pulsuz" : formatPrice(place.ticketPrice),
      }),
      el("button", { class: "btn btn-ghost btn-sm", type: "button", text: "Çıxar" }),
    ]),
  ]);

  card.querySelector("button").addEventListener("click", async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      await api.delete(`/favorites/${place._id}`);
      card.remove();
      showToast("Sevimlilərdən çıxarıldı.", "success");
      if (!favoritesList.children.length) {
        favoritesList.appendChild(emptyState("Sevimli yer yoxdur", "Yerlər səhifəsindən məkan əlavə edin."));
      }
    } catch (error) {
      showToast(error.message, "error");
      button.disabled = false;
    }
  });

  return card;
}

async function loadFavorites() {
  showLoader();
  try {
    const data = await api.get("/favorites");
    favoritesList.replaceChildren();
    if (!data.items.length) {
      favoritesList.appendChild(emptyState("Sevimli yer yoxdur", "Yerlər səhifəsindən məkan əlavə edin."));
      return;
    }
    data.items.forEach((favorite) => favoritesList.appendChild(favoriteCard(favorite)));
  } catch (error) {
    favoritesList.replaceChildren(emptyState("Yüklənmə alınmadı", error.message));
  } finally {
    showLoader(false);
  }
}

/* Bookings ---------------------------------------------------------------- */

function bookingCard(booking) {
  const place = booking.place;
  const tour = booking.tour;
  const target = place || tour;
  const href = place
    ? `/pages/place.html?slug=${encodeURIComponent(place.slug)}`
    : tour
      ? `/pages/tour.html?slug=${encodeURIComponent(tour.slug)}`
      : null;

  const title = target
    ? el("a", { href, text: target.title })
    : el("span", { text: "Rezervasiya mövcud deyil" });

  const card = el("article", { class: "review" }, [
    el("div", { class: "review-head" }, [
      el("div", {}, [el("h3", {}, [title])]),
      statusBadge(booking.status),
    ]),
    el("p", {
      class: "muted",
      text: `${formatDate(booking.visitDate)} · ${booking.peopleCount} nəfər · ${formatPrice(booking.totalPrice)}`,
    }),
  ]);

  const actions = [];

  if (booking.status === "pending" || booking.status === "failed") {
    const payButton = el("a", {
      class: "btn btn-primary btn-sm",
      href: `/pages/payment.html?id=${encodeURIComponent(booking._id)}`,
      text: "Ödəniş et",
    });
    actions.push(payButton);
  }

  if (booking.status === "paid") {
    const receiptButton = el("a", {
      class: "btn btn-ghost btn-sm",
      href: `/pages/receipt.html?id=${encodeURIComponent(booking._id)}`,
      text: "Qəbz",
    });
    actions.push(receiptButton);
  }

  if (canCancel(booking)) {
    const cancelButton = el("button", {
      class: "btn btn-ghost btn-sm",
      type: "button",
      text: "Rezervasiyanı ləğv et",
    });
    cancelButton.addEventListener("click", async () => {
      const confirmed = await confirmDialog({
        title: "Rezervasiya ləğv edilsin?",
        message: `${target ? target.title : "Rezervasiya"} — ${formatDate(booking.visitDate)}. Ləğv etmək istədiyinizə əminsiniz?`,
        confirmText: "Ləğv et",
      });
      if (!confirmed) {
        return;
      }
      cancelButton.disabled = true;
      try {
        await api.put(`/bookings/${booking._id}/cancel`);
        showToast("Rezervasiya ləğv edildi.", "success");
        await loadBookings();
      } catch (error) {
        showToast(error.message, "error");
        cancelButton.disabled = false;
      }
    });
    actions.push(cancelButton);
  }

  if (actions.length) {
    card.appendChild(el("div", { class: "row" }, actions));
  }

  return card;
}

async function loadBookings() {
  showLoader();
  try {
    const data = await api.get("/account/bookings");
    bookingsList.replaceChildren();
    if (!data.bookings.length) {
      bookingsList.appendChild(
        emptyState("Rezervasiya yoxdur", "Yerlər səhifəsindən bir məkan seçib rezerv edin.")
      );
      return;
    }
    data.bookings.forEach((booking) => bookingsList.appendChild(bookingCard(booking)));
  } catch (error) {
    bookingsList.replaceChildren(emptyState("Yüklənmə alınmadı", error.message));
  } finally {
    showLoader(false);
  }
}

/* Reviews ----------------------------------------------------------------- */

function reviewCard(review) {
  const place = review.place;
  const href = place ? `/pages/place.html?slug=${encodeURIComponent(place.slug)}` : null;

  const card = el("article", { class: "review" }, [
    el("div", { class: "review-head" }, [
      el("div", {}, [
        place
          ? el("h3", {}, [el("a", { href, text: place.title })])
          : el("h3", { text: "Yer silinib" }),
        el("span", { class: "muted", style: { fontSize: "0.82rem" }, text: formatDate(review.createdAt) }),
      ]),
      el("span", { class: "stars", "aria-label": `${review.rating} ulduz`, text: starString(review.rating) }),
    ]),
    el("p", { text: review.comment }),
  ]);

  const actions = el("div", { class: "row" }, [
    el("button", { class: "btn btn-ghost btn-sm", type: "button", text: "Redaktə et" }),
    el("button", { class: "btn btn-danger btn-sm", type: "button", text: "Sil" }),
  ]);
  card.appendChild(actions);

  const [editButton, deleteButton] = actions.querySelectorAll("button");

  editButton.addEventListener("click", () => {
    const errorBox = el("p", { class: "form-error", hidden: true });
    const form = el("form", { class: "form" }, [
      el("div", { class: "field" }, [
        el("label", { text: "Reytinq" }, []),
        el("select", { class: "select", name: "rating" }, [
          [5, "5 — Əla"],
          [4, "4 — Yaxşı"],
          [3, "3 — Orta"],
          [2, "2 — Zəif"],
          [1, "1 — Pis"],
        ].map(([value, label]) =>
          el("option", { value: String(value), text: label, ...(Number(review.rating) === value ? { selected: true } : {}) })
        )),
      ]),
      el("div", { class: "field" }, [
        el("label", { text: "Rəy" }, []),
        el("textarea", { class: "textarea", name: "comment", required: true, maxlength: "1000", text: review.comment }),
      ]),
      errorBox,
      el("div", { class: "row" }, [
        el("button", { class: "btn btn-primary btn-sm", type: "submit", text: "Yadda saxla" }),
        el("button", { class: "btn btn-ghost btn-sm", type: "button", text: "İmtina" }),
      ]),
    ]);

    const actionsRow = card.querySelector(".row");
    actionsRow.replaceWith(form);

    form.querySelector("button[type=button]").addEventListener("click", () => form.replaceWith(actionsRow));

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      clearError(errorBox);

      const comment = form.comment.value.trim();
      if (comment.length < 2) {
        setError(errorBox, "Rəy ən azı 2 simvol olmalıdır.");
        return;
      }

      const submitButton = form.querySelector("button[type=submit]");
      submitButton.disabled = true;
      try {
        await api.put(`/reviews/${review._id}`, {
          rating: Number(form.rating.value),
          comment,
        });
        showToast("Rəy yeniləndi.", "success");
        reviewsList.replaceChildren();
        await loadReviews();
      } catch (error) {
        setError(errorBox, error.message);
        submitButton.disabled = false;
      }
    });
  });

  deleteButton.addEventListener("click", async () => {
    const confirmed = await confirmDialog({
      title: "Rəyi silmək istəyirsiniz?",
      message: "Rəyiniz birdəfəlik silinəcək.",
      confirmText: "Sil",
    });
    if (!confirmed) {
      return;
    }
    deleteButton.disabled = true;
    try {
      await api.delete(`/reviews/${review._id}`);
      card.remove();
      showToast("Rəy silindi.", "success");
      if (!reviewsList.children.length) {
        reviewsList.appendChild(emptyState("Rəy yoxdur", "Bəyəndiyiniz yerlərə rəy yazın."));
      }
    } catch (error) {
      showToast(error.message, "error");
      deleteButton.disabled = false;
    }
  });

  return card;
}

async function loadReviews() {
  showLoader();
  try {
    const data = await api.get("/reviews/mine");
    reviewsList.replaceChildren();
    if (!data.items.length) {
      reviewsList.appendChild(emptyState("Rəy yoxdur", "Bəyəndiyiniz yerlərə rəy yazın."));
      return;
    }
    data.items.forEach((review) => reviewsList.appendChild(reviewCard(review)));
  } catch (error) {
    reviewsList.replaceChildren(emptyState("Yüklənmə alınmadı", error.message));
  } finally {
    showLoader(false);
  }
}

/* Init -------------------------------------------------------------------- */

(async function init() {
  const user = await requireLogin();
  if (!user) {
    return;
  }
  currentUser = user;

  for (const [name, tab] of Object.entries(TABS)) {
    tab.button = document.getElementById(`tab-${name}`);
    tab.panel = document.getElementById(`panel-${name}`);
    tab.button.addEventListener("click", () => activateTab(name));
  }

  activateTab("profile");
})();
