import { fetchProducts, fetchProductCategories, escapeHtml } from "./core.js";
import { renderProductCta, bindProductCtas, bindProductDetails } from "./shell.js";
import { icon, iconLabel } from "./icons.js";
import { initReveal } from "./reveal.js";

function safe(fn, fallback) {
  return fn().catch((err) => {
    console.warn("[chefnet] fetch failed:", err?.message || err);
    return fallback;
  });
}

export async function initShopPage() {
  const grid = document.getElementById("shop-grid");
  if (!grid) return;

  grid.innerHTML = `<div style="grid-column:1/-1;padding:3rem 1rem;text-align:center;color:var(--text-muted)">${icon("shop", 32)}<p style="margin:0.75rem 0 0">Загрузка арсенала…</p></div>`;

  const [products, categories] = await Promise.all([
    safe(fetchProducts, []),
    safe(fetchProductCategories, []),
  ]);
  const tabs = document.getElementById("shop-tabs");

  let active = "all";

  function paint() {
    const list =
      active === "all"
        ? products
        : (products || []).filter((p) => String(p.category_id) === active || p.category_slug === active);
    grid.className = "product-grid reveal-stagger";
    if (!list || list.length === 0) {
      grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1">${icon("shop", 32)}<p class="empty-state__title">Витрина пуста</p><p class="empty-state__desc">В этой категории пока нет товаров</p></div>`;
      return;
    }
    grid.innerHTML = list
      .map(
        (p) => {
          const price = Number(p.price_kzt) || 0;
          const oldPrice = Number(p.old_price_kzt) || 0;
          return `
      <article class="product-card" data-product-id="${escapeHtml(p.id)}" tabindex="0" role="button" aria-label="Подробнее о товаре ${escapeHtml(p.title)}">
        <div class="product-card__media">
          ${p.category_title ? `<span class="product-card__category">${escapeHtml(p.category_title)}</span>` : ""}
          ${p.image_url ? `<img src="${escapeHtml(p.image_url)}" alt="${escapeHtml(p.title)}">` : ""}
        </div>
        <div class="product-card__body">
          <h3 class="product-card__title">${escapeHtml(p.title)}</h3>
          ${p.description ? `<p class="product-card__desc">${escapeHtml(p.description)}</p>` : ""}
          <div class="product-card__prices">
            ${oldPrice > price ? `<span class="product-card__old-price">₸ ${oldPrice.toLocaleString("ru-RU")}</span>` : ""}
            <span class="product-card__price">₸ ${price.toLocaleString("ru-RU")}</span>
          </div>
          <div class="product-card__cta">
            ${renderProductCta(p)}
          </div>
        </div>
      </article>`;
        },
      )
      .join("");
    bindProductCtas(grid, list);
    bindProductDetails(grid, list);
  }

  if (tabs) {
    tabs.innerHTML = `
      <button type="button" class="btn-ghost is-active" data-cat="all">${iconLabel("list", "Все", 14)}</button>
      ${(categories || [])
        .map(
          (c) => `<button type="button" class="btn-ghost" data-cat="${escapeHtml(c.slug || c.id)}">${escapeHtml(c.title || c.name)}</button>`,
        )
        .join("")}`;
    tabs.querySelectorAll("[data-cat]").forEach((b) =>
      b.addEventListener("click", () => {
        active = b.getAttribute("data-cat");
        tabs.querySelectorAll("[data-cat]").forEach((x) => x.classList.toggle("is-active", x === b));
        paint();
      }),
    );
  }
  paint();
  initReveal(grid);
}
