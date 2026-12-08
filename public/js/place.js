import { api } from "./api.js";
import { getCurrentUser } from "./auth.js";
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

const slug = new URLSearchParams(window.location.search).get("slug");
const detail = document.getElementById("place-detail");
const reviewsSection = document.getElementById("reviews-section");
const reviewsList = document.getElementById("reviews-list");
const averageRating = document.getElementById("average-rating");
const reviewFormWrap = document.getElementById("review-form-wrap");
const reviewForm = document.getElementById("review-form");
const reviewError = document.getElementById("review-error");

let currentUser = null;

function starString(value) {
  const rounded = Math.round(Number(value) || 0);
  return `${"★".repeat(rounded)}${"☆".repeat(Math.max(0, 5 - rounded))}`;
}

function loginHref() {
  const next = encodeURIComponent(window.location.pathname + window.location.search);
  return `/pages/login.html?next=${next}`;
}

function reviewCard(review) {
  return el("article", { class: "review" }, [
    el("div", { class: "review-head" }, [
      el("div", {}, [
        el("span", { class: "review-author", text: review.user ? review.user.name : "İstifadəçi" }),
        el("span", { class: "muted", style: { marginLeft: "0.5rem", fontSize: "0.82rem" }, text: formatDate(review.createdAt) }),
      ]),
      el("span", { class: "stars", "aria-label": `${review.rating} ulduz`, text: starString(review.rating) }),
    ]),
    el("p", { text: review.comment }),
  ]);
}

function renderReviews(reviews, average) {
  reviewsSection.hidden = false;
  averageRating.textContent = `${starString(average)} ${Number(average || 0).toFixed(1)}`;

  reviewsList.replaceChildren();
  if (!reviews.length) {
    reviewsList.appendChild(emptyState("Hələ rəy yoxdur", "İlk rəyi siz yazın."));
  } else {
    reviews.forEach((review) => reviewsList.appendChild(reviewCard(review)));
  }

  const ownReview = currentUser
    ? reviews.find((review) => review.user && review.user._id === currentUser.id)
    : null;
  reviewFormWrap.hidden = !currentUser || Boolean(ownReview);
}

function initMap(place) {
  const node = document.getElementById("place-map");
  if (!node) {
    return;
  }

  const lat = place.location ? Number(place.location.lat) : NaN;
  const lng = place.location ? Number(place.location.lng) : NaN;

  if (!window.L || !Number.isFinite(lat) || !Number.isFinite(lng)) {
    node.replaceWith(el("div", { class: "empty", text: "Xəritə məlumatı mövcud deyil." }));
    return;
  }

  const map = window.L.map(node, { scrollWheelZoom: false }).setView([lat, lng], 12);
  window.L
    .tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
    })
    .addTo(map);

  window.L
    .circleMarker([lat, lng], {
      radius: 10,
      color: "#1f6f4a",
      weight: 2,
      fillColor: "#1f6f4a",
      fillOpacity: 0.85,
    })
    .addTo(map)
    .bindPopup(el("span", { text: place.title }));
}

function renderGallery(place) {
  const images = (place.images || []).filter((image) => image && image.url);
  const primary = images[0] || null;
  const main = el("img", {
    src: imageUrl(primary),
    alt: imageAlt(primary, place.title),
    loading: "lazy",
    onerror: handleImageError,
  });

  const wrapper = el("div", {}, [el("div", { class: "detail-media" }, [main])]);

  if (images.length > 1) {
    const thumbs = el("div", { class: "gallery" });
    images.forEach((image, index) => {
      const button = el(
        "button",
        {
          type: "button",
          "aria-label": `${place.title} — şəkil ${index + 1}`,
          "aria-current": index === 0 ? "true" : "false",
        },
        [
          el("img", {
            src: image.url,
            alt: imageAlt(image, `${place.title} — şəkil ${index + 1}`),
            loading: "lazy",
            onerror: handleImageError,
          }),
        ]
      );

      button.addEventListener("click", () => {
        main.src = image.url;
        thumbs.querySelectorAll("button").forEach((node) => node.setAttribute("aria-current", "false"));
        button.setAttribute("aria-current", "true");
      });

      thumbs.appendChild(button);
    });
    wrapper.appendChild(thumbs);
  }

  return wrapper;
}

function openBooking(place) {
  if (!currentUser) {
    window.location.href = loginHref();
    return;
  }

  const today = new Date().toISOString().slice(0, 10);
  const errorBox = el("p", { class: "form-error", hidden: true });

  const form = el("form", { class: "form" }, [
    el("div", { class: "field" }, [
      el("label", { for: "bookingDate", text: "Ziyarət tarixi" }),
      el("input", { id: "bookingDate", class: "input", type: "date", name: "visitDate", required: true, min: today }),
    ]),
    el("div", { class: "field" }, [
      el("label", { for: "bookingPeople", text: "Qonaq sayı" }),
      el("input", {
        id: "bookingPeople",
        class: "input",
        type: "number",
        name: "peopleCount",
        min: "1",
        max: "20",
        value: "1",
        required: true,
      }),
    ]),
    el("p", { class: "muted" }, [
      el("span", { text: "Təxmini məbləğ: " }),
      el("strong", { id: "bookingTotal", text: formatPrice(place.ticketPrice) }),
    ]),
    errorBox,
    el("button", { class: "btn btn-primary btn-block", type: "submit", text: "Rezervasiyanı təsdiqlə" }),
  ]);

  const backdrop = el("div", { class: "modal-backdrop", role: "dialog", "aria-modal": "true", "aria-labelledby": "booking-title" }, [
    el("div", { class: "modal" }, [
      el("div", { class: "modal-head" }, [
        el("h2", { id: "booking-title", text: "Rezervasiya" }),
        el("button", { class: "modal-close", type: "button", "aria-label": "Bağla", text: "×" }),
      ]),
      el("p", { class: "muted", text: place.title }),
      form,
    ]),
  ]);

  function close() {
    backdrop.remove();
    document.removeEventListener("keydown", onKey);
  }

  function onKey(event) {
    if (event.key === "Escape") {
      close();
    }
  }

  backdrop.querySelector(".modal-close").addEventListener("click", close);
  backdrop.addEventListener("click", (event) => {
    if (event.target === backdrop) {
      close();
    }
  });
  document.addEventListener("keydown", onKey);

  const peopleInput = form.querySelector("[name=peopleCount]");
  const totalNode = form.querySelector("#bookingTotal");
  peopleInput.addEventListener("input", () => {
    const count = Math.max(1, Number(peopleInput.value) || 1);
    totalNode.textContent = formatPrice(place.ticketPrice * count);
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    errorBox.hidden = true;
    const submit = form.querySelector("button[type=submit]");
    submit.disabled = true;

    try {
      await api.post("/bookings", {
        placeId: place._id,
        visitDate: form.visitDate.value,
        peopleCount: Number(peopleInput.value),
      });
      close();
      showToast("Rezervasiya yaradıldı. Təşəkkür edirik!", "success");
    } catch (error) {
      errorBox.textContent = error.message;
      errorBox.hidden = false;
    } finally {
      submit.disabled = false;
    }
  });

  document.body.appendChild(backdrop);
  form.querySelector("input").focus();
}

function renderDetail(place, reviews, average) {
  const infoRows = [
    ["Bilet qiyməti", Number(place.ticketPrice) === 0 ? "Pulsuz" : formatPrice(place.ticketPrice)],
    ["Region", taxonomyName(place.region) || "—"],
    ["Kateqoriya", taxonomyName(place.category) || "—"],
    ["Ünvan", place.address || "—"],
  ];

  detail.replaceChildren(
    el("div", { class: "detail" }, [
      el("div", {}, [
        renderGallery(place),
        el("div", { class: "detail-body" }, [
          el(
            "div",
            { class: "card-meta" },
            [
              place.category && place.category.name
                ? el("span", { class: "badge", text: place.category.name })
                : null,
              place.region && place.region.name
                ? el("span", { class: "badge badge-accent", text: place.region.name })
                : null,
            ].filter(Boolean)
          ),
          el("h1", { text: place.title }),
          el("p", { class: "rating", text: `${starString(average)} ${Number(average || 0).toFixed(1)} (${reviews.length} rəy)` }),
          el("p", { class: "detail-text", text: place.description }),
          el("h2", { text: "Xəritə" }),
          el("div", { id: "place-map", class: "place-map", role: "region", "aria-label": `${place.title} xəritədə` }),
        ]),
      ]),
      el("aside", { class: "detail-list" }, [
        infoRows.map(([label, value]) =>
          el("div", {}, [el("dt", { text: label }), el("dd", { text: value })])
        ),
        el("div", { class: "stack" }, [
          el("button", { class: "btn btn-primary btn-block", type: "button", text: "Rezerv et" }),
          el("div", { id: "favorite-slot" }, [
            el("button", { class: "btn btn-ghost btn-block", type: "button", disabled: true, text: "Yüklənir…" }),
          ]),
        ]),
      ]),
    ])
  );

  detail.querySelector(".btn-primary.btn-block").addEventListener("click", () => {
    if (!currentUser) {
      window.location.href = loginHref();
      return;
    }
    window.location.href = `/pages/booking.html?place=${encodeURIComponent(place.slug)}`;
  });
  initMap(place);
  renderReviews(reviews, average);
  setupFavorite(place);
}

async function setupFavorite(place) {
  const slot = document.getElementById("favorite-slot");
  if (!currentUser) {
    slot.replaceChildren(
      el("a", { class: "btn btn-ghost btn-block", href: loginHref(), text: "Sevimlilərə əlavə et" })
    );
    return;
  }

  let isFavorite = false;
  try {
    const data = await api.get("/favorites");
    isFavorite = data.items.some((favorite) => favorite.place && favorite.place._id === place._id);
  } catch (error) {
    isFavorite = false;
  }

  const button = el("button", {
    class: isFavorite ? "btn btn-danger btn-block" : "btn btn-ghost btn-block",
    type: "button",
    text: isFavorite ? "Sevimlilərdən çıxar" : "Sevimlilərə əlavə et",
  });

  button.addEventListener("click", async () => {
    button.disabled = true;
    try {
      if (isFavorite) {
        await api.delete(`/favorites/${place._id}`);
        isFavorite = false;
        button.textContent = "Sevimlilərə əlavə et";
        button.className = "btn btn-ghost btn-block";
        showToast("Sevimlilərdən çıxarıldı.", "success");
      } else {
        await api.post(`/favorites/${place._id}`);
        isFavorite = true;
        button.textContent = "Sevimlilərdən çıxar";
        button.className = "btn btn-danger btn-block";
        showToast("Sevimlilərə əlavə edildi.", "success");
      }
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      button.disabled = false;
    }
  });

  slot.replaceChildren(button);
}

async function load() {
  if (!slug) {
    detail.replaceChildren(emptyState("Yer seçilməyib", "Yerlər siyahısından bir məkan seçin."));
    return;
  }

  showLoader();
  if (!currentUser) {
    currentUser = await getCurrentUser();
  }

  try {
    const data = await api.get(`/places/${encodeURIComponent(slug)}`);
    document.title = `${data.place.title} — YellCamp`;
    renderDetail(data.place, data.reviews, data.place.averageRating);
  } catch (error) {
    detail.replaceChildren(
      emptyState("Yer tapılmadı", error.message),
      el("p", { class: "text-center" }, [
        el("a", { class: "btn btn-primary", href: "/pages/places.html", text: "Yerlərə qayıt" }),
      ])
    );
  } finally {
    showLoader(false);
  }
}

reviewForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  reviewError.hidden = true;

  if (!reviewForm.comment.value.trim()) {
    reviewError.textContent = "Rəy mətni boş ola bilməz.";
    reviewError.hidden = false;
    return;
  }

  const submit = reviewForm.querySelector("button[type=submit]");
  submit.disabled = true;

  try {
    await api.post(`/places/${encodeURIComponent(slug)}/reviews`, {
      rating: Number(reviewForm.rating.value),
      comment: reviewForm.comment.value,
    });
    showToast("Rəyiniz əlavə edildi.", "success");
    reviewForm.reset();
    reviewsSection.hidden = true;
    await load();
  } catch (error) {
    reviewError.textContent = error.message;
    reviewError.hidden = false;
  } finally {
    submit.disabled = false;
  }
});

load();
