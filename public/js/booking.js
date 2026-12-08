import { api } from "./api.js";
import { requireLogin } from "./auth.js";
import { el, formatPrice, showLoader, showToast, taxonomyName } from "./ui.js";

const params = new URLSearchParams(window.location.search);
const placeParam = params.get("place");

const summaryNode = document.getElementById("booking-summary");
const form = document.getElementById("booking-form");
const errorBox = document.getElementById("booking-error");
const liveTotal = document.getElementById("live-total");
const dateInput = form.elements.visitDate;
const peopleInput = form.elements.peopleCount;

let place = null;

function tomorrowString() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
}

function updateTotal() {
  if (!place) {
    return;
  }
  const count = Math.max(1, Number(peopleInput.value) || 1);
  liveTotal.textContent = formatPrice(place.ticketPrice * count);
}

async function load() {
  const user = await requireLogin();
  if (!user) {
    return;
  }

  if (!placeParam) {
    summaryNode.replaceChildren(el("p", { class: "muted", text: "Yer seçilməyib." }));
    return;
  }

  showLoader();
  try {
    const data = await api.get(`/places/${encodeURIComponent(placeParam)}`);
    place = data.place;
    document.title = `${place.title} — Rezervasiya`;

    summaryNode.replaceChildren(
      el("div", {}, [
        el("h2", { text: place.title }),
        el("p", { class: "muted", text: taxonomyName(place.region) }),
        el("p", { class: "price", text: Number(place.ticketPrice) === 0 ? "Pulsuz" : formatPrice(place.ticketPrice) }),
      ])
    );

    dateInput.min = tomorrowString();
    updateTotal();
  } catch (error) {
    summaryNode.replaceChildren(el("p", { class: "muted", text: error.message }));
    showToast(error.message, "error");
  } finally {
    showLoader(false);
  }
}

peopleInput.addEventListener("input", updateTotal);
dateInput.addEventListener("change", updateTotal);

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  errorBox.hidden = true;

  if (!place) {
    errorBox.textContent = "Yer yüklənməyib.";
    errorBox.hidden = false;
    return;
  }

  const visitDate = dateInput.value;
  const peopleCount = Number(peopleInput.value);

  if (!visitDate) {
    errorBox.textContent = "Ziyarət tarixi seçin.";
    errorBox.hidden = false;
    return;
  }
  if (!Number.isInteger(peopleCount) || peopleCount < 1 || peopleCount > 20) {
    errorBox.textContent = "Qonaq sayı 1-20 arasında olmalıdır.";
    errorBox.hidden = false;
    return;
  }

  const submit = form.querySelector("button[type=submit]");
  submit.disabled = true;
  try {
    const data = await api.post("/bookings", {
      placeId: place._id,
      visitDate,
      peopleCount,
    });
    showToast("Rezervasiya yaradıldı.", "success");
    window.location.href = `/pages/payment.html?id=${encodeURIComponent(data.booking._id)}`;
  } catch (error) {
    errorBox.textContent = error.message;
    errorBox.hidden = false;
  } finally {
    submit.disabled = false;
  }
});

load();
