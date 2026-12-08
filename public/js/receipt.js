import { api } from "./api.js";
import { requireLogin } from "./auth.js";
import { el, formatPrice, formatDate, showLoader, showToast } from "./ui.js";

const params = new URLSearchParams(window.location.search);
const bookingId = params.get("id");

const receiptNode = document.getElementById("receipt");
const printBtn = document.getElementById("print-btn");

let booking = null;

async function load() {
  const user = await requireLogin();
  if (!user) {
    return;
  }

  if (!bookingId) {
    receiptNode.replaceChildren(el("p", { class: "muted", text: "Rezervasiya seçilməyib." }));
    return;
  }

  showLoader();
  try {
    const data = await api.get(`/bookings/${encodeURIComponent(bookingId)}`);
    booking = data.booking;
    document.title = "Qəbz — YellCamp";

    const place = booking.place || {};
    const tour = booking.tour || {};
    const payment = booking.payment || {};

    receiptNode.replaceChildren(
      el("div", {}, [
        el("h1", { text: "YellCamp — Ödəniş qəbzi" }),
        el("p", { class: "muted", text: "Test rejimi (simulyasiya)" }),
        el("div", { style: { marginTop: "1rem" } }, [
          el("div", { class: "receipt-row" }, [
            el("span", { class: "receipt-label", text: "Qəbz №" }),
            el("span", { class: "receipt-value", text: booking._id }),
          ]),
          el("div", { class: "receipt-row" }, [
            el("span", { class: "receipt-label", text: "Tranzaksiya" }),
            el("span", { class: "receipt-value", text: payment.transactionId || "—" }),
          ]),
          el("div", { class: "receipt-row" }, [
            el("span", { class: "receipt-label", text: booking.type === "tour" ? "Tur paketi" : "Məkan" }),
            el("span", { class: "receipt-value", text: place.title || tour.title || "—" }),
          ]),
          el("div", { class: "receipt-row" }, [
            el("span", { class: "receipt-label", text: "Ziyarət tarixi" }),
            el("span", { class: "receipt-value", text: formatDate(booking.visitDate) }),
          ]),
          el("div", { class: "receipt-row" }, [
            el("span", { class: "receipt-label", text: "Qonaq sayı" }),
            el("span", { class: "receipt-value", text: String(booking.peopleCount) }),
          ]),
          el("div", { class: "receipt-row" }, [
            el("span", { class: "receipt-label", text: "Məbləğ" }),
            el("span", { class: "receipt-value", text: formatPrice(booking.totalPrice) }),
          ]),
          el("div", { class: "receipt-row" }, [
            el("span", { class: "receipt-label", text: "Ödəniş tarixi" }),
            el("span", { class: "receipt-value", text: payment.paidAt ? formatDate(payment.paidAt) : "—" }),
          ]),
          el("div", { class: "receipt-row" }, [
            el("span", { class: "receipt-label", text: "Status" }),
            el("span", { class: "receipt-value", text: booking.status === "paid" ? "Ödənilib" : booking.status }),
          ]),
        ]),
      ])
    );
  } catch (error) {
    receiptNode.replaceChildren(el("p", { class: "muted", text: error.message }));
    showToast(error.message, "error");
  } finally {
    showLoader(false);
  }
}

printBtn.addEventListener("click", () => window.print());

load();
