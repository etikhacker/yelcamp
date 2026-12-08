import { api } from "./api.js";
import { getCurrentUser } from "./auth.js";
import { el, emptyState, formatDate, formatPrice, showLoader, showToast, taxonomyName } from "./ui.js";

const slug = new URLSearchParams(window.location.search).get("slug");
const detail = document.getElementById("tour-detail");

const DIFFICULTY_LABELS = { asan: "Asan", orta: "Orta", cetin: "Çətin" };

let tour = null;
let departures = [];
let currentUser = null;
let selectedDepartureId = null;

function loginHref() {
  const next = encodeURIComponent(window.location.pathname + window.location.search);
  return `/pages/login.html?next=${next}`;
}

function renderGallery(target) {
  const images = (target.images || []).filter((image) => image && image.url);

  if (!images.length) {
    return el("div", { class: "detail-media" }, [el("div", { class: "empty", text: "Şəkil yoxdur" })]);
  }

  const main = el("img", { src: images[0].url, alt: target.title });
  const wrapper = el("div", {}, [el("div", { class: "detail-media" }, [main])]);

  if (images.length > 1) {
    const thumbs = el("div", { class: "gallery" });
    images.forEach((image, index) => {
      const button = el(
        "button",
        {
          type: "button",
          "aria-label": `${target.title} — şəkil ${index + 1}`,
          "aria-current": index === 0 ? "true" : "false",
        },
        [el("img", { src: image.url, alt: "", loading: "lazy" })]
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

function renderItinerary(target) {
  const items = target.itinerary || [];
  if (!items.length) {
    return el("p", { class: "muted", text: "Proqram hələ əlavə edilməyib." });
  }

  return el(
    "ol",
    { class: "itinerary" },
    items.map((item) =>
      el("li", { class: "itinerary-item" }, [
        el("h3", {}, [
          el("span", { class: "badge", text: `${item.day}-ci gün` }),
          el("span", { text: item.title, style: { marginLeft: "0.5rem" } }),
        ]),
        item.description ? el("p", { class: "muted", text: item.description }) : null,
      ])
    )
  );
}

function renderList(title, items, emptyText) {
  return el("div", {}, [
    el("h2", { text: title }),
    items && items.length
      ? el("ul", { class: "stack", style: { gap: "0.35rem" } }, items.map((item) => el("li", { text: item })))
      : el("p", { class: "muted", text: emptyText }),
  ]);
}

function renderPlaces(target) {
  const places = (target.places || []).filter((place) => place && place.slug);
  if (!places.length) {
    return null;
  }

  return el("div", {}, [
    el("h2", { text: "Marşrutdakı yerlər" }),
    el(
      "div",
      { class: "chip-list" },
      places.map((place) =>
        el("a", { class: "chip", href: `/pages/place.html?slug=${encodeURIComponent(place.slug)}`, text: place.title })
      )
    ),
  ]);
}

function renderDepartures() {
  const list = document.getElementById("departure-list");
  if (!list) {
    return;
  }
  list.replaceChildren();

  if (!departures.length) {
    list.appendChild(el("p", { class: "muted", text: "Aktiv hərəkət tarixi yoxdur." }));
    return;
  }

  if (!selectedDepartureId) {
    const firstOpen = departures.find((departure) => departure.seatsAvailable > 0);
    selectedDepartureId = firstOpen ? firstOpen._id : null;
  }

  departures.forEach((departure) => {
    const disabled = departure.seatsAvailable < 1;
    const option = el(
      "label",
      {
        class: `departure-option${disabled ? " is-disabled" : ""}${
          selectedDepartureId === departure._id ? " is-selected" : ""
        }`,
      },
      [
        el("input", {
          type: "radio",
          name: "departure",
          value: departure._id,
          disabled,
          ...(selectedDepartureId === departure._id ? { checked: true } : {}),
        }),
        el("span", { text: formatDate(departure.date) }),
        el("span", {
          class: "muted",
          text: disabled ? "Yer qalmadı" : `${departure.seatsAvailable} yer`,
        }),
      ]
    );

    option.querySelector("input").addEventListener("change", () => {
      selectedDepartureId = departure._id;
      renderDepartures();
      updateBookingForm();
    });

    list.appendChild(option);
  });
}

function selectedDeparture() {
  return departures.find((departure) => departure._id === selectedDepartureId) || null;
}

function updateBookingForm() {
  const peopleInput = document.getElementById("tour-people");
  const totalNode = document.getElementById("tour-total");
  const reserveButton = document.getElementById("tour-reserve");
  if (!peopleInput || !tour) {
    return;
  }

  const departure = selectedDeparture();
  const maxPeople = Math.min(20, Number(tour.capacity) || 20, departure ? departure.seatsAvailable : 20);
  peopleInput.max = String(Math.max(1, maxPeople));

  let people = Number(peopleInput.value) || 1;
  if (people > maxPeople) {
    people = Math.max(1, maxPeople);
    peopleInput.value = String(people);
  }
  if (people < 1) {
    people = 1;
    peopleInput.value = "1";
  }

  totalNode.textContent = formatPrice(Number(tour.price) * people);
  reserveButton.disabled = !departure || maxPeople < 1;
}

async function reserve() {
  const errorBox = document.getElementById("tour-booking-error");
  errorBox.hidden = true;

  if (!currentUser) {
    window.location.href = loginHref();
    return;
  }

  const departure = selectedDeparture();
  if (!departure) {
    errorBox.textContent = "Tur tarixi seçin.";
    errorBox.hidden = false;
    return;
  }

  const peopleInput = document.getElementById("tour-people");
  const peopleCount = Number(peopleInput.value);
  const reserveButton = document.getElementById("tour-reserve");

  reserveButton.disabled = true;
  try {
    const data = await api.post("/bookings", {
      tourId: tour._id,
      departureId: departure._id,
      peopleCount,
    });
    showToast("Rezervasiya yaradıldı.", "success");
    window.location.href = `/pages/payment.html?id=${encodeURIComponent(data.booking._id)}`;
  } catch (error) {
    errorBox.textContent = error.message;
    errorBox.hidden = false;
    reserveButton.disabled = false;
  }
}

function renderBookingPanel() {
  return el("aside", { class: "detail-list" }, [
    el("div", {}, [el("dt", { text: "Qiymət" }), el("dd", { text: formatPrice(tour.price) })]),
    el("div", {}, [el("dt", { text: "Müddət" }), el("dd", { text: `${tour.durationDays} gün` })]),
    el("div", {}, [el("dt", { text: "Çətinlik" }), el("dd", { text: DIFFICULTY_LABELS[tour.difficulty] || "—" })]),
    el("div", {}, [el("dt", { text: "Kateqoriya" }), el("dd", { text: taxonomyName(tour.category) })]),
    el("div", {}, [el("dt", { text: "Kapasitə" }), el("dd", { text: `${tour.capacity} nəfər` })]),
    el("h2", { text: "Hərəkət tarixi" }),
    el("div", { id: "departure-list", class: "departure-list" }),
    el("div", { class: "field" }, [
      el("label", { for: "tour-people", text: "Qonaq sayı" }),
      el("input", {
        id: "tour-people",
        class: "input",
        type: "number",
        min: "1",
        max: "20",
        value: "1",
      }),
    ]),
    el("p", { class: "muted" }, [
      el("span", { text: "Təxmini məbləğ: " }),
      el("strong", { id: "tour-total", text: formatPrice(tour.price) }),
    ]),
    el("p", { id: "tour-booking-error", class: "form-error", hidden: true }),
    el("button", {
      id: "tour-reserve",
      class: "btn btn-primary btn-block",
      type: "button",
      text: "Rezerv et",
    }),
  ]);
}

function renderDetail() {
  const info = renderBookingPanel();

  detail.replaceChildren(
    el("div", { class: "detail" }, [
      el("div", {}, [
        renderGallery(tour),
        el("div", { class: "detail-body" }, [
          el("div", { class: "card-meta" }, [
            el("span", { class: "badge", text: taxonomyName(tour.category) }),
            el("span", { text: `${tour.durationDays} gün` }),
            tour.isFeatured ? el("span", { class: "badge badge-accent", text: "Önə çıxan" }) : null,
          ]),
          el("h1", { text: tour.title }),
          el("p", { class: "detail-text", text: tour.description }),
          el("h2", { text: "Gün-gün proqram" }),
          renderItinerary(tour),
          el("div", { class: "split-list" }, [
            renderList("Daxildir", tour.includes, "Məlumat verilməyib."),
            renderList("Daxil deyil", tour.excludes, "Məlumat verilməyib."),
          ]),
          renderPlaces(tour),
        ]),
      ]),
      info,
    ])
  );

  renderDepartures();
  document.getElementById("tour-people").addEventListener("input", updateBookingForm);
  document.getElementById("tour-reserve").addEventListener("click", reserve);
  updateBookingForm();
}

async function load() {
  if (!slug) {
    detail.replaceChildren(emptyState("Tur seçilməyib", "Tur paketləri siyahısından birini seçin."));
    return;
  }

  showLoader();
  if (!currentUser) {
    currentUser = await getCurrentUser();
  }

  try {
    const data = await api.get(`/tours/${encodeURIComponent(slug)}`);
    tour = data.tour;
    departures = data.upcomingDepartures || [];
    document.title = `${tour.title} — YellCamp`;
    renderDetail();
  } catch (error) {
    detail.replaceChildren(
      emptyState("Tur tapılmadı", error.message),
      el("p", { class: "text-center" }, [
        el("a", { class: "btn btn-primary", href: "/pages/tours.html", text: "Tur paketlərinə qayıt" }),
      ])
    );
  } finally {
    showLoader(false);
  }
}

load();
