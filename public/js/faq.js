import { api } from "./api.js";
import { el, emptyState, showToast } from "./ui.js";

const list = document.getElementById("faq-list");

function faqItem(item, index) {
  const answer = el("p", { class: "faq-answer", text: item.answer });

  return el("details", { class: "faq-item", ...(index === 0 ? { open: true } : {}) }, [
    el("summary", { class: "faq-question" }, [
      el("span", { text: item.question }),
      el("span", { class: "faq-icon", "aria-hidden": "true", text: "+" }),
    ]),
    el("div", { class: "faq-body" }, [answer]),
  ]);
}

async function load() {
  try {
    const data = await api.get("/faqs");
    const items = data.items || [];

    list.replaceChildren();
    if (!items.length) {
      list.appendChild(emptyState("Hələ sual əlavə edilməyib", "Tezliklə burada suallar görünəcək."));
      return;
    }
    items.forEach((item, index) => list.appendChild(faqItem(item, index)));
  } catch (error) {
    list.replaceChildren(emptyState("Yüklənmə alınmadı", error.message));
    showToast(error.message, "error");
  }
}

load();
