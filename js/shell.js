import {
  loadSession,
  loginParticipant,
  registerParticipant,
  passwordPolicyMessage,
  loadCart,
  saveCart,
  cartCount,
  cartTotal,
  buildWaOrderText,
  waLink,
  fetchSiteConfig,
  toggleTheme,
  getTheme,
  initTheme,
  toast,
  escapeHtml,
  bindAllPhoneInputs,
  SITE_LOGO,
  DEFAULT_AVATAR,
  resolveShareImage,
  updateSocialMeta,
} from "./core.js";
import { icon, iconLabel } from "./icons.js";
import { mountAdSlots } from "./ads.js";

let siteConfig = null;
let cartLines = loadCart();
let cartOpen = false;
let authBound = false;

const MODAL_CLOSE_MS = 280;

function animateModalClose(root, onDone) {
  if (!root) {
    onDone?.();
    return;
  }
  if (root.classList.contains("is-closing")) return;
  root.classList.add("is-closing");
  window.setTimeout(() => {
    onDone?.();
    syncBodyOverlayLock();
  }, MODAL_CLOSE_MS);
}

function syncBodyOverlayLock() {
  const drawerOpen = document.getElementById("site-drawer")?.classList.contains("is-open");
  const authOpen =
    !document.getElementById("auth-login")?.hasAttribute("hidden") ||
    !document.getElementById("auth-register")?.hasAttribute("hidden");
  const productOpen = !document.getElementById("product-modal")?.hasAttribute("hidden");
  const cartConfirmOpen = Boolean(document.getElementById("cart-confirm-modal"));
  const imageViewerOpen = Boolean(document.getElementById("image-viewer-modal"));
  const lock = Boolean(drawerOpen || authOpen || cartOpen || productOpen || cartConfirmOpen || imageViewerOpen);
  document.body.classList.toggle("is-overlay-open", lock);
}

const NAV = [
  { href: "/", label: "Главная", page: "home" },
  { href: "/#rating", label: "Рейтинг", page: "home" },
  { href: "/chefs", label: "Повара", page: "chefs" },
  { href: "/shop", label: "Арсенал", page: "shop" },
  { href: "/rules", label: "Правила", page: "rules" },
];

const DRAWER_ICONS = {
  Главная: "sparkle",
  Рейтинг: "trophy",
  Повара: "chef",
  Арсенал: "shop",
  Правила: "shield",
};

function navigate(path) {
  history.pushState(null, "", path);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

function authPageGoBack() {
  const ref = document.referrer;
  const sameOrigin = ref && new URL(ref).origin === location.origin;
  if (sameOrigin && window.history.length > 1) {
    history.back();
    return;
  }
  navigate("/");
}

function isMobileAuthFlow() {
  return window.matchMedia("(max-width: 768px)").matches;
}

function authPageTopbar(closeAttr) {
  return `<header class="auth-page__topbar"><button type="button" class="auth-page__back" ${closeAttr} aria-label="Назад">${iconLabel("arrowLeft", "Назад", 16)}</button></header>`;
}

function currentPage() {
  return document.body.dataset.page || "home";
}

function openDrawer() {
  const drawer = document.getElementById("site-drawer");
  if (!drawer) return;
  drawer.classList.add("is-open");
  drawer.setAttribute("aria-hidden", "false");
  document.body.classList.add("is-drawer-open");
  syncBodyOverlayLock();
}

function closeDrawer() {
  const drawer = document.getElementById("site-drawer");
  if (!drawer) return;
  drawer.classList.remove("is-open");
  drawer.setAttribute("aria-hidden", "true");
  document.body.classList.remove("is-drawer-open");
  syncBodyOverlayLock();
}

function isNavActive(item, page) {
  if (item.page !== page) return false;
  if (item.href === "/") return page === "home";
  return true;
}

function renderAvatar(name, url, size = "lg") {
  const cls = size === "xl" ? "avatar avatar--xl" : "avatar avatar--lg";
  const src = String(url || "").trim();
  if (src && !/^(null|undefined|none|-|—)$/i.test(src)) return `<img src="${escapeHtml(src)}" alt="" class="${cls}" onerror="this.onerror=null;this.src='${DEFAULT_AVATAR}';" />`;
  return `<img src="${DEFAULT_AVATAR}" alt="${escapeHtml(name || "Профиль")}" class="${cls}" />`;
}

function updateCartBadge() {
  const badge = document.querySelector("[data-cart-badge]");
  if (!badge) return;
  const n = cartCount(cartLines);
  if (n > 0) {
    badge.textContent = String(n);
    badge.hidden = false;
  } else {
    badge.hidden = true;
  }
}

function notifyCartChange() {
  window.dispatchEvent(new CustomEvent("chefnet:cart-change", { detail: { lines: cartLines } }));
}

function openAuth(view) {
  if (isMobileAuthFlow()) {
    navigate(view === "login" ? "/login" : "/register");
    return;
  }
  const login = document.getElementById("auth-login");
  const register = document.getElementById("auth-register");
  login?.classList.remove("is-closing");
  register?.classList.remove("is-closing");
  if (view === "login") {
    login?.removeAttribute("hidden");
    register?.setAttribute("hidden", "");
  } else {
    register?.removeAttribute("hidden");
    login?.setAttribute("hidden", "");
  }
  syncBodyOverlayLock();
}

function closeAuth() {
  if (location.pathname === "/login" || location.pathname === "/register") {
    authPageGoBack();
    return;
  }
  const login = document.getElementById("auth-login");
  const register = document.getElementById("auth-register");

  if (isMobileAuthFlow()) {
    login?.setAttribute("hidden", "");
    register?.setAttribute("hidden", "");
    syncBodyOverlayLock();
    authPageGoBack();
    return;
  }
  if (login && !login.hasAttribute("hidden")) {
    animateModalClose(login, () => login.setAttribute("hidden", ""));
  }
  if (register && !register.hasAttribute("hidden")) {
    animateModalClose(register, () => register.setAttribute("hidden", ""));
  }
}

/* ─── Cart ────────────────────────────────────────────── */

function renderCartModal() {
  const root = document.getElementById("cart-modal");
  if (!root) return;
  const total = cartTotal(cartLines);
  const count = cartCount(cartLines);
  root.className = `cart-modal-anchor${cartOpen ? " is-open" : ""}`;
  syncBodyOverlayLock();
  if (!cartOpen) {
    root.innerHTML = "";
    return;
  }
  root.innerHTML = `
    <button type="button" class="modal-backdrop" data-cart-close aria-label="Закрыть"></button>
    <div class="cart-modal" role="dialog" aria-label="Корзина">
      <header class="cart-head">
        <div>
          <h2>Корзина</h2>
          <p>${count > 0 ? `${count} ${count === 1 ? "позиция" : count < 5 ? "позиции" : "позиций"}` : "пусто"}</p>
        </div>
        <button type="button" class="modal-close" data-cart-close aria-label="Закрыть">${icon("close", 18)}</button>
      </header>
      <div class="cart-body">
        ${
          count === 0
            ? `<div class="cart-empty">${icon("cart", 40)}<p style="margin:0.5rem 0 0">Здесь будут ваши товары</p></div>`
            : cartLines
                .map(
                  (l) => `
          <div class="cart-line">
            <div class="cart-line__media">
              ${
                l.product.image_url
                  ? `<img src="${escapeHtml(l.product.image_url)}" alt="${escapeHtml(l.product.title || "")}" data-view-image="${escapeHtml(l.product.image_url)}" data-view-title="${escapeHtml(l.product.title || "")}">`
                  : `<span>${icon("shop", 20)}</span>`
              }
            </div>
            <div class="cart-line__info">
              <strong>${escapeHtml(l.product.title)}</strong>
              <p class="cart-line__price">₸ ${Number(l.product.price_kzt).toLocaleString("ru-RU")}</p>
            </div>
            <div class="cart-line__qty">
              <button type="button" class="qty-btn" data-qty-minus="${escapeHtml(l.product.id)}" aria-label="Уменьшить">${icon("minus", 14)}</button>
              <span class="cart-line__count">${l.qty}</span>
              <button type="button" class="qty-btn" data-qty-plus="${escapeHtml(l.product.id)}" aria-label="Увеличить">${icon("plus", 14)}</button>
            </div>
          </div>`,
                )
                .join("")
        }
      </div>
      <footer class="cart-foot">
        <p class="cart-foot__total"><span>Итого</span><strong>₸ ${total.toLocaleString("ru-RU")}</strong></p>
        <button type="button" class="btn-gold btn-block" data-cart-wa ${count === 0 ? "disabled" : ""}>${iconLabel("whatsapp", "Оформить в WhatsApp", 18)}</button>
      </footer>
    </div>`;

  root.querySelectorAll("[data-cart-close]").forEach((b) =>
    b.addEventListener("click", () => {
      cartOpen = false;
      renderCartModal();
    }),
  );
  root.querySelectorAll("[data-qty-minus]").forEach((b) =>
    b.addEventListener("click", () => {
      const id = b.getAttribute("data-qty-minus");
      cartLines = cartLines
        .map((l) => (String(l.product.id) === id ? { ...l, qty: l.qty - 1 } : l))
        .filter((l) => l.qty > 0);
      saveCart(cartLines);
      updateCartBadge();
      notifyCartChange();
      renderCartModal();
    }),
  );
  root.querySelectorAll("[data-qty-plus]").forEach((b) =>
    b.addEventListener("click", () => {
      const id = b.getAttribute("data-qty-plus");
      cartLines = cartLines.map((l) => (String(l.product.id) === id ? { ...l, qty: l.qty + 1 } : l));
      saveCart(cartLines);
      updateCartBadge();
      notifyCartChange();
      renderCartModal();
    }),
  );
  root.querySelectorAll("[data-view-image]").forEach((img) =>
    img.addEventListener("click", (e) => {
      e.stopPropagation();
      openImageViewer(img.getAttribute("data-view-image"), img.getAttribute("data-view-title"));
    }),
  );
  root.querySelector("[data-cart-wa]")?.addEventListener("click", async () => {
    const ok = await confirmCartOrder();
    if (!ok) return;
    const phone = siteConfig?.whatsapp_phone || "77771234567";
    const template = siteConfig?.wa_template || "";
    const text = buildWaOrderText(cartLines, template);
    window.open(waLink(phone, text), "_blank", "noopener,noreferrer");
    cartLines = [];
    saveCart(cartLines);
    cartOpen = false;
    updateCartBadge();
    notifyCartChange();
    renderCartModal();
    toast({ title: "Заказ отправлен", body: "Открыли WhatsApp для подтверждения." });
  });
}

export function addToCart(product, qty = 1) {
  const id = String(product.id);
  const existing = cartLines.find((l) => String(l.product.id) === id);
  if (existing) existing.qty += qty;
  else cartLines.push({ product, qty });
  saveCart(cartLines);
  updateCartBadge();
  notifyCartChange();
  toast({ title: "Добавлено", body: escapeHtml(product.title || "Товар в корзине") });
}

export function getCartQty(productId) {
  const line = cartLines.find((l) => String(l.product.id) === String(productId));
  return line ? line.qty : 0;
}

export function decrementCartItem(productId) {
  cartLines = cartLines
    .map((l) => (String(l.product.id) === String(productId) ? { ...l, qty: l.qty - 1 } : l))
    .filter((l) => l.qty > 0);
  saveCart(cartLines);
  updateCartBadge();
  notifyCartChange();
  if (cartOpen) renderCartModal();
}

export function renderProductCta(product) {
  const id = String(product.id);
  const qty = getCartQty(id);
  if (qty > 0) {
    return `
      <div class="product-card__qty" data-product-cta="${escapeHtml(id)}">
        <button type="button" class="qty-btn" data-card-qty-minus="${escapeHtml(id)}" aria-label="Уменьшить">${icon("minus", 14)}</button>
        <span class="cart-line__count">${qty}</span>
        <button type="button" class="qty-btn" data-card-qty-plus="${escapeHtml(id)}" aria-label="Увеличить">${icon("plus", 14)}</button>
      </div>`;
  }
  return `
    <div data-product-cta="${escapeHtml(id)}">
      <button type="button" class="btn-gold btn-block" data-add="${escapeHtml(id)}">${iconLabel("cart", "В корзину", 16)}</button>
    </div>`;
}

export function openProductModal(product) {
  const modal = document.getElementById("product-modal");
  if (!modal || !product) return;
  const currentPrice = Number(product.price_kzt || 0);
  const oldPrice = Number(product.old_price_kzt || 0);
  const price = currentPrice.toLocaleString("ru-RU");
  const title = escapeHtml(product.title || "Товар");
  const desc = escapeHtml(product.description || "Профессиональный товар для кухни и шеф-арсенала.");
  modal.classList.remove("is-closing");
  modal.removeAttribute("hidden");
  syncBodyOverlayLock();
  modal.innerHTML = `
    <button type="button" class="modal-backdrop" data-close-product aria-label="Закрыть"></button>
    <div class="modal-panel product-modal" role="dialog" aria-label="${title}">
      <button type="button" class="auth-modal__close product-modal__close" data-close-product aria-label="Закрыть">${icon("close", 16)}</button>
      <div class="product-modal__media">
        ${
          product.image_url
            ? `<img src="${escapeHtml(product.image_url)}" alt="${title}" data-view-image="${escapeHtml(product.image_url)}" data-view-title="${title}">`
            : `<div class="product-modal__placeholder">${icon("shop", 44)}</div>`
        }
      </div>
      <div class="product-modal__body">
        <span class="badge">${icon("shop", 12)} Шеф-арсенал</span>
        <h2 class="product-modal__title">${title}</h2>
        <p class="product-modal__desc">${desc}</p>
        <div class="product-modal__meta">
          <span>${icon("shield", 15)} Проверено Chef Network</span>
          <span>${icon("whatsapp", 15)} Заказ через WhatsApp</span>
        </div>
        <div class="product-modal__bottom">
          <div>
            <p class="product-modal__label">Цена</p>
            <div class="product-modal__prices">
              ${oldPrice > currentPrice ? `<span class="product-modal__old-price">₸ ${oldPrice.toLocaleString("ru-RU")}</span>` : ""}
              <p class="product-modal__price">₸ ${price}</p>
            </div>
          </div>
          <div class="product-modal__cta">
            ${renderProductCta(product)}
          </div>
        </div>
      </div>
    </div>`;

  modal.querySelectorAll("[data-close-product]").forEach((b) =>
    b.addEventListener("click", () => {
      animateModalClose(modal, () => modal.setAttribute("hidden", ""));
    }),
  );
  modal.querySelectorAll("[data-view-image]").forEach((img) =>
    img.addEventListener("click", (e) => {
      e.stopPropagation();
      openImageViewer(img.getAttribute("data-view-image"), img.getAttribute("data-view-title"));
    }),
  );
  bindProductCtas(modal, [product]);
}

function openImageViewer(src, title = "") {
  if (!src) return;
  const old = document.getElementById("image-viewer-modal");
  old?.remove();
  const wrap = document.createElement("div");
  wrap.className = "modal-root image-viewer-root";
  wrap.id = "image-viewer-modal";
  wrap.innerHTML = `
    <button type="button" class="modal-backdrop image-viewer__backdrop" data-close-image aria-label="Закрыть"></button>
    <div class="image-viewer" role="dialog" aria-modal="true" aria-label="${escapeHtml(title || "Фото товара")}">
      <button type="button" class="image-viewer__close" data-close-image aria-label="Закрыть">${icon("close", 18)}</button>
      <img src="${escapeHtml(src)}" alt="${escapeHtml(title || "Фото товара")}">
      ${title ? `<p>${escapeHtml(title)}</p>` : ""}
    </div>`;
  const close = () => {
    animateModalClose(wrap, () => {
      wrap.remove();
      document.removeEventListener("keydown", onKey);
    });
  };
  const onKey = (e) => {
    if (e.key === "Escape") close();
  };
  wrap.querySelectorAll("[data-close-image]").forEach((el) => el.addEventListener("click", close));
  document.addEventListener("keydown", onKey);
  document.body.appendChild(wrap);
  syncBodyOverlayLock();
}

function confirmCartOrder() {
  return new Promise((resolve) => {
    if (!cartLines.length) {
      resolve(false);
      return;
    }
    const old = document.getElementById("cart-confirm-modal");
    old?.remove();
    const total = cartTotal(cartLines);
    const wrap = document.createElement("div");
    wrap.className = "modal-root";
    wrap.id = "cart-confirm-modal";
    wrap.innerHTML = `
      <button type="button" class="modal-backdrop" data-cart-confirm-cancel aria-label="Закрыть"></button>
      <div class="modal-panel cart-confirm" role="dialog" aria-modal="true" aria-label="Подтверждение заказа">
        <div class="cart-confirm__icon">${icon("whatsapp", 24)}</div>
        <h2>Подтвердите заказ</h2>
        <p>Проверьте список товаров перед отправкой в WhatsApp.</p>
        <div class="cart-confirm__list">
          ${cartLines
            .map(
              (l) => `
            <div class="cart-confirm__item">
              <span>${escapeHtml(l.product.title)}</span>
              <strong>${l.qty} × ₸ ${Number(l.product.price_kzt).toLocaleString("ru-RU")}</strong>
            </div>`,
            )
            .join("")}
        </div>
        <div class="cart-confirm__total">
          <span>Итого</span>
          <strong>₸ ${total.toLocaleString("ru-RU")}</strong>
        </div>
        <div class="cart-confirm__actions">
          <button type="button" class="btn-ghost" data-cart-confirm-cancel>Назад</button>
          <button type="button" class="btn-gold" data-cart-confirm-ok>${iconLabel("whatsapp", "Отправить", 16)}</button>
        </div>
      </div>`;
    const close = (value) => {
      animateModalClose(wrap, () => {
        wrap.remove();
        document.removeEventListener("keydown", onKey);
        resolve(value);
      });
    };
    const onKey = (e) => {
      if (e.key === "Escape") close(false);
      if (e.key === "Enter") close(true);
    };
    wrap.querySelectorAll("[data-cart-confirm-cancel]").forEach((el) => el.addEventListener("click", () => close(false)));
    wrap.querySelector("[data-cart-confirm-ok]")?.addEventListener("click", () => close(true));
    document.addEventListener("keydown", onKey);
    document.body.appendChild(wrap);
    syncBodyOverlayLock();
    requestAnimationFrame(() => wrap.querySelector("[data-cart-confirm-ok]")?.focus());
  });
}

export function bindProductDetails(root, products) {
  if (!root) return;
  const map = Object.fromEntries(products.map((p) => [String(p.id), p]));
  if (root.__productDetailsBound) {
    root.__productDetailMap = { ...(root.__productDetailMap || {}), ...map };
    return;
  }
  root.__productDetailsBound = true;
  root.__productDetailMap = map;
  root.addEventListener("click", (e) => {
    if (e.target.closest("[data-add], [data-card-qty-plus], [data-card-qty-minus], a, button")) return;
    const card = e.target.closest("[data-product-id]");
    if (!card) return;
    const product = root.__productDetailMap?.[card.getAttribute("data-product-id")];
    if (product) openProductModal(product);
  });
  root.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const card = e.target.closest("[data-product-id]");
    if (!card || e.target.closest("[data-add], [data-card-qty-plus], [data-card-qty-minus], a, button")) return;
    e.preventDefault();
    const product = root.__productDetailMap?.[card.getAttribute("data-product-id")];
    if (product) openProductModal(product);
  });
}

export function bindProductCtas(root, products) {
  if (!root) return;
  const map = Object.fromEntries(products.map((p) => [String(p.id), p]));
  root.__productCtaMap = map;
  const repaint = (id) => {
    const product = root.__productCtaMap[String(id)];
    if (!product) return;
    root.querySelectorAll(`[data-product-cta="${CSS.escape(String(id))}"]`).forEach((el) => {
      el.outerHTML = renderProductCta(product);
    });
  };
  if (root.__productCtasBound) {
    Object.keys(map).forEach(repaint);
    return;
  }
  root.__productCtasBound = true;
  root.addEventListener("click", (e) => {
    const add = e.target.closest("[data-add]");
    const plus = e.target.closest("[data-card-qty-plus]");
    const minus = e.target.closest("[data-card-qty-minus]");
    const id = add?.getAttribute("data-add") || plus?.getAttribute("data-card-qty-plus") || minus?.getAttribute("data-card-qty-minus");
    const product = root.__productCtaMap[id];
    if (!id || !product) return;
    if (add || plus) addToCart(product);
    if (minus) decrementCartItem(id);
    repaint(id);
  });
  window.addEventListener("chefnet:cart-change", () => {
    Object.keys(root.__productCtaMap || {}).forEach(repaint);
  });
}

export function openCart() {
  if (location.pathname === "/cart") return;
  history.pushState(null, "", "/cart");
  window.dispatchEvent(new PopStateEvent("popstate"));
}

export async function initCartPage() {
  const root = document.getElementById("cart-page-root");
  if (!root) return;

  const total = cartTotal(cartLines);
  const count = cartCount(cartLines);

  root.innerHTML = `
    <div class="cart-page">
      <div class="section-head">
        <span class="badge">${icon("cart", 12)} Корзина</span>
        <h1 class="font-display" style="margin-top:0.5rem">Ваш заказ</h1>
        <p>${count > 0 ? `${count} ${count === 1 ? "позиция" : count < 5 ? "позиции" : "позиций"}` : "Корзина пуста"}</p>
      </div>
      <div class="cart-page__panel">
        ${
          count === 0
            ? `<div class="cart-empty">${icon("cart", 42)}<p style="margin:0.6rem 0 0">Добавьте товары из шеф-арсенала</p><a href="/shop" class="btn-ghost">${iconLabel("arrowRight", "Перейти в каталог", 16)}</a></div>`
            : `<div class="cart-body cart-page__body">
              ${cartLines
                .map(
                  (l) => `
              <div class="cart-line">
                <div class="cart-line__media">
                  ${
                    l.product.image_url
                      ? `<img src="${escapeHtml(l.product.image_url)}" alt="${escapeHtml(l.product.title || "")}" data-view-image="${escapeHtml(l.product.image_url)}" data-view-title="${escapeHtml(l.product.title || "")}">`
                      : `<span>${icon("shop", 20)}</span>`
                  }
                </div>
                <div class="cart-line__info">
                  <strong>${escapeHtml(l.product.title)}</strong>
                  <p class="cart-line__price">₸ ${Number(l.product.price_kzt).toLocaleString("ru-RU")}</p>
                </div>
                <div class="cart-line__qty">
                  <button type="button" class="qty-btn" data-qty-minus="${escapeHtml(l.product.id)}" aria-label="Уменьшить">${icon("minus", 14)}</button>
                  <span class="cart-line__count">${l.qty}</span>
                  <button type="button" class="qty-btn" data-qty-plus="${escapeHtml(l.product.id)}" aria-label="Увеличить">${icon("plus", 14)}</button>
                </div>
              </div>`,
                )
                .join("")}
            </div>`
        }
      </div>
      ${
        count > 0
          ? `<footer class="cart-foot cart-page__foot">
              <p class="cart-foot__total"><span>Итого</span><strong>₸ ${total.toLocaleString("ru-RU")}</strong></p>
              <button type="button" class="btn-gold btn-block" data-cart-wa>${iconLabel("whatsapp", "Оформить в WhatsApp", 18)}</button>
            </footer>`
          : ""
      }
    </div>`;

  root.querySelectorAll("[data-qty-minus]").forEach((b) =>
    b.addEventListener("click", () => {
      const id = b.getAttribute("data-qty-minus");
      cartLines = cartLines
        .map((l) => (String(l.product.id) === id ? { ...l, qty: l.qty - 1 } : l))
        .filter((l) => l.qty > 0);
      saveCart(cartLines);
      updateCartBadge();
      notifyCartChange();
      initCartPage();
    }),
  );

  root.querySelectorAll("[data-qty-plus]").forEach((b) =>
    b.addEventListener("click", () => {
      const id = b.getAttribute("data-qty-plus");
      cartLines = cartLines.map((l) => (String(l.product.id) === id ? { ...l, qty: l.qty + 1 } : l));
      saveCart(cartLines);
      updateCartBadge();
      notifyCartChange();
      initCartPage();
    }),
  );

  root.querySelectorAll("[data-view-image]").forEach((img) =>
    img.addEventListener("click", (e) => {
      e.stopPropagation();
      openImageViewer(img.getAttribute("data-view-image"), img.getAttribute("data-view-title"));
    }),
  );

  root.querySelector("[data-cart-wa]")?.addEventListener("click", async () => {
    const ok = await confirmCartOrder();
    if (!ok) return;
    const phone = siteConfig?.whatsapp_phone || "77771234567";
    const template = siteConfig?.wa_template || "";
    const text = buildWaOrderText(cartLines, template);
    window.open(waLink(phone, text), "_blank", "noopener,noreferrer");
    cartLines = [];
    saveCart(cartLines);
    updateCartBadge();
    notifyCartChange();
    await initCartPage();
    toast({ title: "Заказ отправлен", body: "Открыли WhatsApp для подтверждения." });
  });
}

/* ─── Header ──────────────────────────────────────────── */

function renderHeader() {
  const el = document.getElementById("site-header");
  if (!el) return;
  const page = currentPage();
  const session = loadSession();
  const catalog = page === "chefs" || page === "shop" || page === "rules" || page === "cart";

  el.innerHTML = `
    <header class="site-header">
      <div class="wrap site-header__top">
        <div class="site-header__brand-col">
          ${
            catalog
              ? `<a href="/" class="site-back-link">${iconLabel("arrowLeft", "На главную", 16)}</a>`
              : `<a href="/" class="site-brand">
                  <span class="site-brand__logo-wrap"><img src="${SITE_LOGO}" alt="Chef Network"></span>
                </a>`
          }
        </div>
        <div class="header-actions">
          <button type="button" class="icon-btn" data-theme-toggle aria-label="Тема">${icon(getTheme() === "dark" ? "sun" : "moon", 18)}</button>
          <button type="button" class="icon-btn" data-open-cart aria-label="Корзина">
            ${icon("cart", 18)}
            <span class="cart-badge" data-cart-badge hidden></span>
          </button>
          ${
            session
              ? `<a href="/cabinet" class="btn-gold btn-gold--sm">${iconLabel("user", "Кабинет", 15)}</a>`
              : `<button type="button" class="btn-ghost btn-ghost--sm site-auth-login" data-auth="login">${iconLabel("user", "Войти", 15)}</button>
                 <button type="button" class="btn-gold btn-gold--sm site-auth-register" data-auth="register">${iconLabel("userPlus", "Регистрация", 15)}</button>`
          }
          <button type="button" class="icon-btn site-drawer-btn" data-drawer-open aria-label="Меню">${icon("menu", 18)}</button>
        </div>
      </div>
      ${
        catalog
          ? ""
          : `<div class="site-header__nav-bar">
        <div class="wrap">
          <nav class="site-nav site-nav--bar" aria-label="Навигация">
            ${NAV.map((n) => `<a href="${n.href}" class="site-nav__link${n.page === page && (n.href === "/" || page !== "home") ? " is-active" : ""}">${n.label}</a>`).join("")}
          </nav>
        </div>
      </div>`
      }
    </header>
    <div class="site-drawer" id="site-drawer" aria-hidden="true">
      <button type="button" class="site-drawer__backdrop" data-drawer-close aria-label="Закрыть меню"></button>
      <div class="site-drawer__panel" role="dialog" aria-modal="true" aria-label="Меню сайта">
        <div class="site-drawer__head">
          <a href="/" class="site-brand site-drawer__brand">
            <span class="site-brand__logo-wrap"><img src="${SITE_LOGO}" alt="Chef Network"></span>
          </a>
          <button type="button" class="site-drawer__close" data-drawer-close aria-label="Закрыть меню">${icon("close", 20)}</button>
        </div>
        <nav class="drawer-nav" aria-label="Навигация">
          ${NAV.map((n) => `<a href="${n.href}" class="drawer-nav__link${isNavActive(n, page) ? " is-active" : ""}"><span class="drawer-nav__icon">${icon(DRAWER_ICONS[n.label] || "sparkle", 18)}</span><span class="drawer-nav__text">${n.label}</span>${icon("arrowRight", 16)}</a>`).join("")}
        </nav>
        <div class="drawer-nav__foot">
          ${
            session
              ? `<a href="/cabinet" class="btn-gold btn-block drawer-nav__cta">${iconLabel("user", "Личный кабинет", 16)}</a>`
              : `<button type="button" class="btn-gold btn-block drawer-nav__cta" data-auth="register">${iconLabel("userPlus", "Регистрация", 16)}</button>
                 <button type="button" class="btn-ghost btn-block drawer-nav__cta" data-auth="login">${iconLabel("user", "Войти", 16)}</button>`
          }
        </div>
      </div>
    </div>`;

  el.querySelector("[data-theme-toggle]")?.addEventListener("click", () => {
    toggleTheme();
    renderHeader();
  });
  el.querySelector("[data-open-cart]")?.addEventListener("click", openCart);
  el.querySelector("[data-drawer-open]")?.addEventListener("click", openDrawer);
  el.querySelectorAll("[data-drawer-close]").forEach((b) => b.addEventListener("click", closeDrawer));
  el.querySelectorAll(".drawer-nav__link, .drawer-nav__foot a").forEach((a) =>
    a.addEventListener("click", closeDrawer),
  );
  el.querySelectorAll("[data-auth]").forEach((b) =>
    b.addEventListener("click", () => {
      openAuth(b.getAttribute("data-auth"));
      closeDrawer();
    }),
  );
  updateCartBadge();
}

/* ─── Footer ──────────────────────────────────────────── */

function renderFooter() {
  const el = document.getElementById("site-footer");
  if (!el) return;
  const phone = siteConfig?.call_phone || "+7 (777) 123-45-67";
  const tel = phone.replace(/[^\d+]/g, "");
  const year = new Date().getFullYear();
  el.innerHTML = `
    <footer class="site-footer">
      <div class="wrap">
        <div class="site-footer__panel">
          <div class="site-footer__brand-card">
            <div class="site-footer__brand-row">
              <span class="site-brand__logo-wrap"><img src="${SITE_LOGO}" alt="Chef Network"></span>
            </div>
            <p class="site-footer__desc">Профессиональный каталог поваров Казахстана: рейтинг по лигам, турниры, заявки и шеф-арсенал в одном месте.</p>
            <div class="site-footer__social">
              <a class="footer-social" href="https://instagram.com" target="_blank" rel="noopener" aria-label="Instagram">${icon("instagram", 17)}</a>
              <a class="footer-social" href="https://t.me" target="_blank" rel="noopener" aria-label="Telegram">${icon("telegram", 17)}</a>
              <a class="footer-social" href="https://wa.me/${tel.replace(/\D/g, "")}" target="_blank" rel="noopener" aria-label="WhatsApp">${icon("whatsapp", 17)}</a>
            </div>
          </div>

          <div class="site-footer__grid">
            <div class="site-footer__mini-card">
              <h3 class="footer-heading">Покупателям</h3>
              <ul class="site-footer__nav">
                <li><a class="footer-link" href="/">Главная</a></li>
                <li><a class="footer-link" href="/chefs">Каталог поваров</a></li>
                <li><a class="footer-link" href="/shop">Шеф-арсенал</a></li>
                <li><a class="footer-link" href="/rules">Правила участия</a></li>
                <li><a class="footer-link" href="/#clients">Для заказчиков</a></li>
              </ul>
            </div>
            <div class="site-footer__mini-card">
              <h3 class="footer-heading">Участникам</h3>
              <ul class="site-footer__nav">
                <li><button type="button" class="footer-link footer-link--button" onclick="window.dispatchEvent(new CustomEvent('chefnet:auth',{detail:'register'}))">Стать участником</button></li>
                <li><a class="footer-link" href="/cabinet">Личный кабинет</a></li>
                <li><a class="footer-link" href="/#rating">Рейтинг поваров</a></li>
                <li><a class="footer-link" href="/rules">Как начисляются очки</a></li>
              </ul>
            </div>
            <div class="site-footer__mini-card">
              <h3 class="footer-heading">Сотрудничество</h3>
              <ul class="site-footer__nav">
                <li><a class="footer-link" href="/chefs">Найти шефа</a></li>
                <li><a class="footer-link" href="/shop">Товары для кухни</a></li>
                <li><a class="footer-link" href="mailto:partners@chefnetwork.kz">Партнёрам</a></li>
                <li><a class="footer-link" href="mailto:brands@chefnetwork.kz">Брендам</a></li>
              </ul>
            </div>
            <div class="site-footer__mini-card site-footer__contact-card">
              <h3 class="footer-heading">Служба поддержки</h3>
              <ul class="site-footer__nav">
                <li><a class="footer-contact" href="tel:${tel}"><span>${icon("phone", 16)}</span><strong>${escapeHtml(phone)}</strong></a></li>
                <li><a class="footer-contact" href="https://wa.me/${tel.replace(/\D/g, "")}" target="_blank" rel="noopener"><span>${icon("whatsapp", 16)}</span><strong>WhatsApp</strong></a></li>
                <li><a class="footer-contact" href="mailto:hello@chefnetwork.kz"><span>${icon("mail", 16)}</span><strong>hello@chefnetwork.kz</strong></a></li>
              </ul>
            </div>
          </div>
        </div>
        <div class="site-footer__bottom">
          <p class="footer-credit__made">© ${year} Chef Network · официальный рейтинг поваров Казахстана</p>
          <p class="footer-credit__made footer-credit__made--team">Сайт создан командой <strong>JobaLab</strong></p>
        </div>
      </div>
    </footer>`;
}

/* ─── Auth modals (premium design) ────────────────────── */

function setupAuthModals() {
  const wrap = document.getElementById("auth-modals");
  if (!wrap) return;
  wrap.innerHTML = `
    <div class="modal-root" id="auth-login" hidden>
      <button type="button" class="modal-backdrop" data-close-auth aria-label="Закрыть"></button>
      <div class="modal-panel auth-modal">
        ${authPageTopbar('data-close-auth')}
        <button type="button" class="auth-modal__close auth-modal__close--desktop" data-close-auth aria-label="Закрыть">${icon("close", 16)}</button>
        <div class="auth-modal__hero">
          <span class="auth-modal__logo"><img src="${SITE_LOGO}" alt="Chef Network"></span>
          <h2 class="auth-modal__title">Добро пожаловать</h2>
          <p class="auth-modal__subtitle">Войдите в свой кабинет участника</p>
        </div>
        <form class="auth-modal__body form-stack" id="login-form" autocomplete="on">
          <div class="form-field">
            <label class="form-label" for="login-phone">${icon("phone", 14)} Номер телефона</label>
            <input class="form-input" id="login-phone" name="phone" type="tel" placeholder="+7 700 000 00 00" autocomplete="tel" required>
          </div>
          <div class="form-field">
            <label class="form-label" for="login-password">${icon("lock", 14)} Пароль</label>
            <input class="form-input" id="login-password" name="password" type="password" placeholder="Введите пароль" autocomplete="current-password" required>
          </div>
          <p class="form-error hidden" id="login-error"></p>
          <button type="submit" class="btn-gold btn-block btn-gold--lg">${iconLabel("user", "Войти", 18)}</button>
          <div class="auth-modal__divider">или</div>
          <button type="button" class="btn-ghost btn-block" data-switch-auth="register">${iconLabel("userPlus", "Создать аккаунт", 16)}</button>
        </form>
      </div>
    </div>
    <div class="modal-root" id="auth-register" hidden>
      <button type="button" class="modal-backdrop" data-close-auth aria-label="Закрыть"></button>
      <div class="modal-panel auth-modal">
        ${authPageTopbar('data-close-auth')}
        <button type="button" class="auth-modal__close auth-modal__close--desktop" data-close-auth aria-label="Закрыть">${icon("close", 16)}</button>
        <div class="auth-modal__hero">
          <span class="auth-modal__logo"><img src="${SITE_LOGO}" alt="Chef Network"></span>
          <h2 class="auth-modal__title">Стать участником</h2>
          <p class="auth-modal__subtitle">Регистрация в турнире CHEF NETWORK</p>
        </div>
        <form class="auth-modal__body form-stack" id="register-form" autocomplete="on">
          <div class="form-field">
            <label class="form-label" for="reg-name">${icon("user", 14)} ФИО полностью</label>
            <input class="form-input" id="reg-name" name="full_name" type="text" placeholder="Иванов Иван Иванович" autocomplete="name" required>
          </div>
          <div class="form-field">
            <label class="form-label" for="reg-phone">${icon("phone", 14)} Номер телефона</label>
            <input class="form-input" id="reg-phone" name="phone" type="tel" placeholder="+7 700 000 00 00" autocomplete="tel" required>
          </div>
          <div class="form-field">
            <label class="form-label" for="reg-league">${icon("trophy", 14)} Возрастная лига</label>
            <select class="form-input" id="reg-league" name="age_group">
              <option value="18-25">Золотая (18–25 лет)</option>
              <option value="25-40" selected>Серебряная (25–40 лет)</option>
              <option value="40plus">Бронзовая (40+ лет)</option>
            </select>
          </div>
          <div class="form-field">
            <label class="form-label" for="reg-password">${icon("lock", 14)} Пароль</label>
            <input class="form-input" id="reg-password" name="password" type="password" placeholder="Минимум 8 символов" autocomplete="new-password" required>
            <p class="form-hint">8+ символов, заглавная, строчная, цифра</p>
          </div>
          <p class="form-error hidden" id="register-error"></p>
          <button type="submit" class="btn-gold btn-block btn-gold--lg">${iconLabel("crown", "Зарегистрироваться", 18)}</button>
          <div class="auth-modal__divider">или</div>
          <button type="button" class="btn-ghost btn-block" data-switch-auth="login">${iconLabel("user", "У меня уже есть аккаунт", 16)}</button>
        </form>
      </div>
    </div>`;

  bindAllPhoneInputs(wrap);

  wrap.querySelectorAll("[data-close-auth]").forEach((b) => b.addEventListener("click", closeAuth));
  wrap.querySelectorAll("[data-switch-auth]").forEach((b) =>
    b.addEventListener("click", () => openAuth(b.getAttribute("data-switch-auth"))),
  );

  // Esc to close
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeAuth();
      cartOpen = false;
      renderCartModal();
      document.getElementById("site-drawer")?.classList.remove("is-open");
    }
  });

  window.addEventListener("chefnet:auth", (e) => openAuth(e.detail || "login"));

  document.getElementById("login-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const errEl = document.getElementById("login-error");
    const submitBtn = e.target.querySelector("[type=submit]");
    errEl.classList.add("hidden");
    const pw = String(fd.get("password"));
    if (!pw) {
      errEl.textContent = "Введите пароль";
      errEl.classList.remove("hidden");
      return;
    }
    submitBtn.disabled = true;
    try {
      await loginParticipant(String(fd.get("phone")).trim(), pw);
      closeAuth();
      renderHeader();
      toast({ title: "С возвращением!", body: "Вход выполнен успешно." });
    } catch (err) {
      errEl.textContent = err.message || "Ошибка входа";
      errEl.classList.remove("hidden");
    } finally {
      submitBtn.disabled = false;
    }
  });

  document.getElementById("register-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const errEl = document.getElementById("register-error");
    const submitBtn = e.target.querySelector("[type=submit]");
    errEl.classList.add("hidden");
    const pw = String(fd.get("password"));
    const pwErr = passwordPolicyMessage(pw);
    if (pwErr) {
      errEl.textContent = pwErr;
      errEl.classList.remove("hidden");
      return;
    }
    submitBtn.disabled = true;
    try {
      await registerParticipant(
        String(fd.get("full_name")).trim(),
        String(fd.get("phone")).trim(),
        pw,
        String(fd.get("age_group")),
      );
      closeAuth();
      renderHeader();
      toast({ title: "Добро пожаловать!", body: "Регистрация успешно завершена." });
    } catch (err) {
      errEl.textContent = err.message || "Ошибка регистрации";
      errEl.classList.remove("hidden");
    } finally {
      submitBtn.disabled = false;
    }
  });
}

function renderAuthStandalone(view = "login") {
  const root = document.getElementById("auth-page-root");
  if (!root) return;

  const isLogin = view === "login";
  root.innerHTML = isLogin
    ? `
      <section class="auth-standalone">
        <div class="auth-modal auth-modal--standalone">
          ${authPageTopbar("data-auth-page-close")}
          <div class="auth-modal__hero">
            <span class="auth-modal__logo"><img src="${SITE_LOGO}" alt="Chef Network"></span>
            <h2 class="auth-modal__title">Добро пожаловать</h2>
            <p class="auth-modal__subtitle">Войдите в свой кабинет участника</p>
          </div>
          <form class="auth-modal__body form-stack" id="auth-page-login-form" autocomplete="on">
            <div class="form-field">
              <label class="form-label" for="auth-page-login-phone">${icon("phone", 14)} Номер телефона</label>
              <input class="form-input" id="auth-page-login-phone" name="phone" type="tel" placeholder="+7 700 000 00 00" autocomplete="tel" required>
            </div>
            <div class="form-field">
              <label class="form-label" for="auth-page-login-password">${icon("lock", 14)} Пароль</label>
              <input class="form-input" id="auth-page-login-password" name="password" type="password" placeholder="Введите пароль" autocomplete="current-password" required>
            </div>
            <p class="form-error hidden" id="auth-page-login-error"></p>
            <button type="submit" class="btn-gold btn-block btn-gold--lg">${iconLabel("user", "Войти", 18)}</button>
            <div class="auth-modal__divider">или</div>
            <button type="button" class="btn-ghost btn-block" data-auth-page-switch="register">${iconLabel("userPlus", "Создать аккаунт", 16)}</button>
          </form>
        </div>
      </section>`
    : `
      <section class="auth-standalone">
        <div class="auth-modal auth-modal--standalone">
          ${authPageTopbar("data-auth-page-close")}
          <div class="auth-modal__hero">
            <span class="auth-modal__logo"><img src="${SITE_LOGO}" alt="Chef Network"></span>
            <h2 class="auth-modal__title">Стать участником</h2>
            <p class="auth-modal__subtitle">Регистрация в турнире CHEF NETWORK</p>
          </div>
          <form class="auth-modal__body form-stack" id="auth-page-register-form" autocomplete="on">
            <div class="form-field">
              <label class="form-label" for="auth-page-reg-name">${icon("user", 14)} ФИО полностью</label>
              <input class="form-input" id="auth-page-reg-name" name="full_name" type="text" placeholder="Иванов Иван Иванович" autocomplete="name" required>
            </div>
            <div class="form-field">
              <label class="form-label" for="auth-page-reg-phone">${icon("phone", 14)} Номер телефона</label>
              <input class="form-input" id="auth-page-reg-phone" name="phone" type="tel" placeholder="+7 700 000 00 00" autocomplete="tel" required>
            </div>
            <div class="form-field">
              <label class="form-label" for="auth-page-reg-league">${icon("trophy", 14)} Возрастная лига</label>
              <select class="form-input" id="auth-page-reg-league" name="age_group">
                <option value="18-25">Золотая (18–25 лет)</option>
                <option value="25-40" selected>Серебряная (25–40 лет)</option>
                <option value="40plus">Бронзовая (40+ лет)</option>
              </select>
            </div>
            <div class="form-field">
              <label class="form-label" for="auth-page-reg-password">${icon("lock", 14)} Пароль</label>
              <input class="form-input" id="auth-page-reg-password" name="password" type="password" placeholder="Минимум 8 символов" autocomplete="new-password" required>
              <p class="form-hint">8+ символов, заглавная, строчная, цифра</p>
            </div>
            <p class="form-error hidden" id="auth-page-register-error"></p>
            <button type="submit" class="btn-gold btn-block btn-gold--lg">${iconLabel("crown", "Зарегистрироваться", 18)}</button>
            <div class="auth-modal__divider">или</div>
            <button type="button" class="btn-ghost btn-block" data-auth-page-switch="login">${iconLabel("user", "У меня уже есть аккаунт", 16)}</button>
          </form>
        </div>
      </section>`;

  bindAllPhoneInputs(root);

  root.querySelector("[data-auth-page-close]")?.addEventListener("click", authPageGoBack);
  root.querySelectorAll("[data-auth-page-switch]").forEach((b) =>
    b.addEventListener("click", () => navigate(b.getAttribute("data-auth-page-switch") === "login" ? "/login" : "/register")),
  );

  root.querySelector("#auth-page-login-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const errEl = root.querySelector("#auth-page-login-error");
    const submitBtn = e.target.querySelector("[type=submit]");
    errEl.classList.add("hidden");
    const pw = String(fd.get("password") || "");
    if (!pw) {
      errEl.textContent = "Введите пароль";
      errEl.classList.remove("hidden");
      return;
    }
    submitBtn.disabled = true;
    try {
      await loginParticipant(String(fd.get("phone")).trim(), pw);
      toast({ title: "С возвращением!", body: "Вход выполнен успешно." });
      navigate("/");
    } catch (err) {
      errEl.textContent = err.message || "Ошибка входа";
      errEl.classList.remove("hidden");
    } finally {
      submitBtn.disabled = false;
    }
  });

  root.querySelector("#auth-page-register-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const errEl = root.querySelector("#auth-page-register-error");
    const submitBtn = e.target.querySelector("[type=submit]");
    errEl.classList.add("hidden");
    const pw = String(fd.get("password") || "");
    const pwErr = passwordPolicyMessage(pw);
    if (pwErr) {
      errEl.textContent = pwErr;
      errEl.classList.remove("hidden");
      return;
    }
    submitBtn.disabled = true;
    try {
      await registerParticipant(
        String(fd.get("full_name")).trim(),
        String(fd.get("phone")).trim(),
        pw,
        String(fd.get("age_group")),
      );
      toast({ title: "Добро пожаловать!", body: "Регистрация успешно завершена." });
      navigate("/");
    } catch (err) {
      errEl.textContent = err.message || "Ошибка регистрации";
      errEl.classList.remove("hidden");
    } finally {
      submitBtn.disabled = false;
    }
  });
}

export async function initAuthLoginPage() {
  initTheme();
  renderAuthStandalone("login");
}

export async function initAuthRegisterPage() {
  initTheme();
  renderAuthStandalone("register");
}

/* ─── Init ────────────────────────────────────────────── */

export async function initShell() {
  initTheme();
  if (!siteConfig) {
    try {
      siteConfig = await fetchSiteConfig();
    } catch {}
  }
  updateSocialMeta({ image: resolveShareImage(siteConfig?.share_image) });
  renderHeader();
  renderFooter();
  if (!authBound) {
    setupAuthModals();
    authBound = true;
  }
  renderCartModal();

  // Header scroll state
  if (!window.__cnScrollBound) {
    window.__cnScrollBound = true;
    const onScroll = () => {
      const header = document.querySelector(".site-header");
      if (header) header.classList.toggle("is-scrolled", window.scrollY > 8);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  if (!window.__cnDrawerEscBound) {
    window.__cnDrawerEscBound = true;
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeDrawer();
    });
  }

  await mountAdSlots(document.getElementById("app"));
}

export { renderAvatar, escapeHtml };
