/* Shared DOM helpers, toasts, loader and formatters. */

/**
 * Creates an element.
 * attrs: class, text, dataset, style, event handlers (onclick) and attributes.
 * children: node, string or array of them.
 */
export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);

  for (const [key, value] of Object.entries(attrs || {})) {
    if (value === null || value === undefined || value === false) {
      continue;
    }
    if (key === "class") {
      node.className = value;
    } else if (key === "text") {
      node.textContent = value;
    } else if (key === "dataset") {
      Object.assign(node.dataset, value);
    } else if (key === "style") {
      Object.assign(node.style, value);
    } else if (key.startsWith("on") && typeof value === "function") {
      node.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (value === true) {
      node.setAttribute(key, "");
    } else {
      node.setAttribute(key, value);
    }
  }

  const list = Array.isArray(children) ? children.flat(Infinity) : [children];
  for (const child of list) {
    if (child === null || child === undefined || child === false) {
      continue;
    }
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }

  return node;
}

export function clear(node) {
  if (node) {
    node.replaceChildren();
  }
}

function toastContainer() {
  let container = document.getElementById("toast-container");
  if (!container) {
    container = el("div", { id: "toast-container", class: "toast-container" });
    document.body.appendChild(container);
  }
  return container;
}

export function showToast(message, type = "info", timeout = 3800) {
  const toast = el("div", {
    class: `toast toast-${type}`,
    role: "status",
  }, [el("span", { text: message })]);

  toastContainer().appendChild(toast);
  window.setTimeout(() => toast.remove(), timeout);
  return toast;
}

let loaderNode = null;

export function showLoader(active = true) {
  if (!active) {
    if (loaderNode) {
      loaderNode.remove();
      loaderNode = null;
    }
    return;
  }
  if (loaderNode) {
    return;
  }
  loaderNode = el("div", { class: "loader-overlay", role: "status", "aria-live": "polite" }, [
    el("span", { class: "spinner spinner-lg", "aria-label": "Yüklənir" }),
  ]);
  document.body.appendChild(loaderNode);
}

export function formatPrice(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) {
    return "—";
  }
  const formatted = new Intl.NumberFormat("az-AZ", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount);
  return `${formatted} ₼`;
}

export function formatDate(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "—";
  }
  return new Intl.DateTimeFormat("az-AZ", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(date);
}

export function emptyState(title, text) {
  return el("div", { class: "empty" }, [
    el("strong", { text: title }),
    text ? el("p", { class: "muted", text }) : null,
  ]);
}
