import { getCurrentUser, logout } from "./auth.js";
import { api } from "./api.js";
import { el } from "./ui.js";

// Adds the unread-message counter next to the admin link.
async function attachUnreadBadge(link) {
  try {
    const counts = await api.get("/admin/messages/counts");
    const unread = Number(counts && counts.unread) || 0;
    if (unread > 0 && link.isConnected) {
      link.appendChild(
        el("span", {
          class: "nav-badge",
          text: String(unread),
          title: `${unread} oxunmamış mesaj`,
        })
      );
    }
  } catch (error) {
    // The badge is optional; the admin panel still works without it.
  }
}

function navLink(href, label, activePath) {
  const isActive = activePath === href;
  return el("a", {
    href,
    text: label,
    ...(isActive ? { "aria-current": "page" } : {}),
  });
}

function renderHeader(user, activePath) {
  const header = document.getElementById("site-header");
  if (!header) {
    return;
  }

  const links = [
    navLink("/index.html", "Ana səhifə", activePath),
    navLink("/pages/places.html", "Yerlər", activePath),
    navLink("/pages/tours.html", "Tur paketləri", activePath),
  ];

  const actions = [];

  if (!user) {
    links.push(navLink("/pages/login.html", "Giriş", activePath));
    actions.push(
      el("a", { class: "btn btn-primary btn-sm", href: "/pages/register.html", text: "Qeydiyyat" })
    );
  } else {
    links.push(navLink("/pages/account.html", "Hesabım", activePath));
    if (user.role === "admin") {
      const adminLink = navLink("/admin", "Admin panel", activePath);
      links.push(adminLink);
      attachUnreadBadge(adminLink);
    }
    actions.push(
      el("button", {
        class: "btn btn-ghost btn-sm",
        type: "button",
        text: "Çıxış",
        onclick: () => logout(),
      })
    );
  }

  const navLinks = el("div", { id: "nav-links", class: "nav-links" }, [
    links,
    el("div", { class: "nav-actions" }, actions),
  ]);
  const navToggle = el("button", {
    class: "nav-toggle",
    type: "button",
    "aria-controls": "nav-links",
    "aria-expanded": "false",
    "aria-label": "Menyunu aç",
  }, [el("span"), el("span"), el("span")]);

  const nav = el("nav", { class: "nav container", "aria-label": "Əsas menyu" }, [
    el("a", { class: "brand", href: "/index.html" }, [
      el("span", { class: "brand-mark", text: "YC" }),
      "YellCamp",
    ]),
    navToggle,
    navLinks,
  ]);

  navToggle.addEventListener("click", () => {
    const open = nav.classList.toggle("is-open");
    navToggle.setAttribute("aria-expanded", String(open));
    navToggle.setAttribute("aria-label", open ? "Menyunu bağla" : "Menyunu aç");
  });

  header.className = "site-header";
  header.replaceChildren(nav);
}

function renderFooter() {
  const footer = document.getElementById("site-footer");
  if (!footer) {
    return;
  }

  const year = new Date().getFullYear();

  footer.className = "site-footer";
  footer.replaceChildren(
    el("div", { class: "container" }, [
      el("div", { class: "footer-grid" }, [
        el("div", {}, [
          el("h2", {}, [
            el("span", { class: "brand-mark", text: "YC", style: { marginRight: "0.5rem" } }),
            "YellCamp",
          ]),
          el("p", {
            class: "muted",
            text: "Azərbaycanın təbiətini, tarixini və mədəniyyətini kəşf etmək üçün bələdçiniz.",
          }),
        ]),
        el("div", {}, [
          el("h3", { text: "Keşf et" }),
          el("ul", {}, [
            el("li", {}, [el("a", { href: "/pages/places.html", text: "Bütün yerlər" })]),
            el("li", {}, [el("a", { href: "/pages/register.html", text: "Hesab yarat" })]),
            el("li", {}, [el("a", { href: "/pages/login.html", text: "Daxil ol" })]),
          ]),
        ]),
        el("div", {}, [
          el("h3", { text: "Məlumat" }),
          el("ul", {}, [
            el("li", {}, [el("a", { href: "/pages/about.html", text: "Haqqımızda" })]),
            el("li", {}, [el("a", { href: "/pages/faq.html", text: "Tez-tez verilən suallar" })]),
            el("li", {}, [el("a", { href: "/pages/contact.html", text: "Əlaqə" })]),
          ]),
        ]),
        el("div", {}, [
          el("h3", { text: "Əlaqə" }),
          el("ul", {}, [
            el("li", {}, [el("a", { href: "mailto:info@yellcamp.az", text: "info@yellcamp.az" })]),
            el("li", {}, [el("span", { text: "Bakı, Azərbaycan" })]),
            el("li", {}, [el("a", { href: "/pages/contact.html", text: "Mesaj göndər" })]),
          ]),
        ]),
      ]),
      el("div", { class: "footer-bottom" }, [
        el("span", { text: `© ${year} YellCamp. Bütün hüquqlar qorunur.` }),
      ]),
    ])
  );
}

async function init() {
  const activePath = window.location.pathname === "/" ? "/index.html" : window.location.pathname;
  const user = await getCurrentUser();
  renderHeader(user, activePath);
  renderFooter();
  document.dispatchEvent(new CustomEvent("auth:ready", { detail: user }));
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}
