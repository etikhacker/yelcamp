import { api } from "./api.js";
import { requireLogin } from "./auth.js";
import { el, formatPrice, formatDate, showLoader, showToast } from "./ui.js";

const params = new URLSearchParams(window.location.search);
const bookingId = params.get("id");

const summaryNode = document.getElementById("payment-summary");
const form = document.getElementById("payment-form");
const errorBox = document.getElementById("payment-error");
const resultBox = document.getElementById("result-box");
const cardInput = document.getElementById("cardNumber");
const expiryInput = document.getElementById("expiry");
const cvvInput = document.getElementById("cvv");
const cardIcon = document.getElementById("card-icon");
const payButton = document.getElementById("pay-button");

let booking = null;

function cardType(digits) {
  if (digits.startsWith("4")) {
    return "Visa";
  }
  if (/^5[1-5]/.test(digits)) {
    return "Mastercard";
  }
  if (/^3[47]/.test(digits)) {
    return "Amex";
  }
  return "";
}

function updateCardIcon() {
  const digits = cardInput.value.replace(/\s+/g, "");
  const type = cardType(digits);
  cardIcon.textContent = type;
}

cardInput.addEventListener("input", () => {
  let digits = cardInput.value.replace(/\D/g, "").slice(0, 16);
  const groups = digits.match(/.{1,4}/g) || [];
  cardInput.value = groups.join(" ");
  updateCardIcon();
});

expiryInput.addEventListener("input", () => {
  let v = expiryInput.value.replace(/\D/g, "").slice(0, 4);
  if (v.length >= 3) {
    v = `${v.slice(0, 2)}/${v.slice(2)}`;
  }
  expiryInput.value = v;
});

cvvInput.addEventListener("input", () => {
  cvvInput.value = cvvInput.value.replace(/\D/g, "").slice(0, 4);
});

async function load() {
  const user = await requireLogin();
  if (!user) {
    return;
  }

  if (!bookingId) {
    summaryNode.replaceChildren(el("p", { class: "muted", text: "Rezervasiya seçilməyib." }));
    form.hidden = true;
    return;
  }

  showLoader();
  try {
    const data = await api.get(`/bookings/${encodeURIComponent(bookingId)}`);
    booking = data.booking;
    document.title = "Ödəniş — YellCamp";

    const place = booking.place;
    summaryNode.replaceChildren(
      el("div", {}, [
        el("h2", { text: place ? place.title : "Rezervasiya" }),
        el("p", { class: "muted", text: `${formatDate(booking.visitDate)} · ${booking.peopleCount} nəfər` }),
        el("p", { class: "price", text: formatPrice(booking.totalPrice) }),
        booking.status === "paid"
          ? el("p", { class: "muted", text: "Bu rezervasiya artıq ödənilib." })
          : null,
      ])
    );

    if (booking.status === "paid") {
      form.hidden = true;
      resultBox.hidden = false;
      resultBox.textContent = "Bu rezervasiya artıq ödənilib.";
      setTimeout(() => {
        window.location.href = `/pages/receipt.html?id=${encodeURIComponent(bookingId)}`;
      }, 800);
    }
  } catch (error) {
    summaryNode.replaceChildren(el("p", { class: "muted", text: error.message }));
    form.hidden = true;
    showToast(error.message, "error");
  } finally {
    showLoader(false);
  }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  errorBox.hidden = true;
  resultBox.hidden = true;

  const cardNumber = cardInput.value;
  const expiry = expiryInput.value;
  const cvv = cvvInput.value;

  const submit = payButton;
  submit.disabled = true;
  submit.textContent = "Yüklənir…";

  try {
    const data = await api.post(`/bookings/${encodeURIComponent(bookingId)}/pay`, {
      cardNumber,
      expiry,
      cvv,
    });
    booking = data.booking;
    resultBox.hidden = false;
    resultBox.textContent = "Ödəniş uğurla tamamlandı.";
    showToast("Ödəniş uğurla tamamlandı.", "success");
    setTimeout(() => {
      window.location.href = `/pages/receipt.html?id=${encodeURIComponent(bookingId)}`;
    }, 900);
  } catch (error) {
    errorBox.textContent = error.message;
    errorBox.hidden = false;
    resultBox.hidden = true;
  } finally {
    submit.disabled = false;
    submit.textContent = "Ödənişi tamamla";
  }
});

load();
