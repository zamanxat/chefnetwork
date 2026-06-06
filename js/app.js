import { HOME_HTML, CHEFS_HTML, SHOP_HTML, CART_HTML, LOGIN_HTML, REGISTER_HTML, RULES_HTML, CABINET_HTML, ADMIN_HTML } from "./pages.js";
import { initHome } from "./home.js";
import { initChefsPage } from "./chefs.js";
import { initShopPage } from "./shop.js";
import { initCabinetPage } from "./cabinet.js";
import { initAdminPage } from "./admin.js";
import { initShell, initCartPage, initAuthLoginPage, initAuthRegisterPage } from "./shell.js";
import { initTheme, updateSocialMeta } from "./core.js";
import { initReveal } from "./reveal.js";

const ROUTES = {
  "/": {
    page: "home",
    title: "Chef Network — каталог поваров Казахстана",
    html: HOME_HTML,
    init: initHome,
  },
  "/chefs": {
    page: "chefs",
    title: "Каталог поваров — Chef Network",
    html: CHEFS_HTML,
    init: initChefsPage,
  },
  "/shop": {
    page: "shop",
    title: "Шеф-арсенал — Chef Network",
    html: SHOP_HTML,
    init: initShopPage,
  },
  "/cart": {
    page: "cart",
    title: "Корзина — Chef Network",
    html: CART_HTML,
    init: initCartPage,
  },
  "/login": {
    page: "auth-login",
    title: "Вход — Chef Network",
    html: LOGIN_HTML,
    init: initAuthLoginPage,
  },
  "/register": {
    page: "auth-register",
    title: "Регистрация — Chef Network",
    html: REGISTER_HTML,
    init: initAuthRegisterPage,
  },
  "/rules": {
    page: "rules",
    title: "Правила участия — Chef Network",
    html: RULES_HTML,
    init: null,
  },
  "/cabinet": {
    page: "cabinet",
    title: "Личный кабинет — Chef Network",
    html: CABINET_HTML,
    init: initCabinetPage,
  },
  "/admin": {
    page: "admin",
    title: "Админ-панель — Chef Network",
    html: ADMIN_HTML,
    init: initAdminPage,
  },
};

function normalizePath(pathname) {
  const p = pathname.replace(/\/+$/, "") || "/";
  return ROUTES[p] ? p : "/";
}

function setChromeVisible({ header = true, footer = true, pageClass = "page-main" } = {}) {
  document.getElementById("site-header")?.classList.toggle("hidden", !header);
  document.getElementById("site-footer")?.classList.toggle("hidden", !footer);
  const app = document.getElementById("app");
  if (app) app.className = pageClass;
}

function scrollToHash(hash, behavior = "smooth") {
  const id = decodeURIComponent(String(hash || "").replace(/^#/, ""));
  if (!id) return false;
  const target = document.getElementById(id);
  if (!target) return false;
  target.scrollIntoView({ behavior, block: "start" });
  target.classList.remove("is-anchor-highlight");
  requestAnimationFrame(() => target.classList.add("is-anchor-highlight"));
  window.setTimeout(() => target.classList.remove("is-anchor-highlight"), 1200);
  return true;
}

async function renderRoute() {
  const path = normalizePath(location.pathname);
  const route = ROUTES[path];
  const isCabinet = route.page === "cabinet";
  const isAdmin = route.page === "admin";
  const isAuth = route.page.startsWith("auth-");
  const isCart = route.page === "cart";
  const hideChrome = isCabinet || isAdmin || isAuth;

  document.body.dataset.page = route.page;
  document.title = route.title;
  updateSocialMeta({ title: route.title });
  setChromeVisible({
    header: !hideChrome,
    footer: !hideChrome && !isCart,
    pageClass: hideChrome ? "cabinet-main" : "page-main",
  });

  const app = document.getElementById("app");
  if (app?.innerHTML.trim()) {
    app.classList.add("is-leaving");
    await new Promise((r) => setTimeout(r, 220));
  }

  if (app) {
    app.innerHTML = route.html;
    app.classList.remove("is-leaving");
    app.classList.add("is-entering");
    requestAnimationFrame(() => {
      requestAnimationFrame(() => app.classList.remove("is-entering"));
    });
  }

  if (hideChrome) {
    if (route.init) await route.init();
  } else {
    await initShell();
    if (route.init) await route.init();
    initReveal(app);
  }

  const hash = location.hash.replace("#", "");
  if (hash) {
    requestAnimationFrame(() => scrollToHash(hash));
  } else if (path !== "/") {
    window.scrollTo(0, 0);
  }
}

function shouldHandleLink(a) {
  if (!a || a.target === "_blank" || a.hasAttribute("download")) return false;
  const href = a.getAttribute("href");
  if (!href || href.startsWith("mailto:") || href.startsWith("tel:") || href.startsWith("http")) return false;
  if (href.startsWith("#")) return false;
  return href.startsWith("/");
}

document.addEventListener("click", (e) => {
  const a = e.target.closest("a");
  if (!a) return;
  const href = a.getAttribute("href");
  if (href?.startsWith("#") && href.length > 1) {
    e.preventDefault();
    history.pushState(null, "", href);
    scrollToHash(href);
    document.getElementById("site-drawer")?.classList.remove("is-open");
    return;
  }
  if (!shouldHandleLink(a)) return;

  const url = new URL(href, location.origin);
  const sameRoute = normalizePath(url.pathname) === normalizePath(location.pathname);

  if (sameRoute && url.hash) {
    e.preventDefault();
    history.pushState(null, "", `${url.pathname}${url.hash}`);
    scrollToHash(url.hash);
    document.getElementById("site-drawer")?.classList.remove("is-open");
    return;
  }

  e.preventDefault();
  history.pushState(null, "", href);
  void renderRoute();
});

window.addEventListener("popstate", () => void renderRoute());

document.addEventListener("DOMContentLoaded", () => {
  initTheme();
  void renderRoute();
});
