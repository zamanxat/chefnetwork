import { getSupabase, escapeHtml } from "./core.js";
import { icon } from "./icons.js";

export const AD_SLOT_META = {
  home_after_hero: { label: "Главная · после баннера", size: "leaderboard" },
  home_after_rating: { label: "Главная · после рейтинга", size: "leaderboard" },
  home_before_shop: { label: "Главная · перед арсеналом", size: "leaderboard" },
  chefs_top: { label: "Повара · под фильтром", size: "leaderboard" },
  chefs_bottom: { label: "Повара · внизу страницы", size: "rectangle" },
  shop_top: { label: "Магазин · под категориями", size: "leaderboard" },
  shop_bottom: { label: "Магазин · внизу страницы", size: "rectangle" },
};

const EMPTY_SLOT = { on: true, image_url: "", link_url: "", alt: "", show_placeholder: true };

let adsCache = null;

function normalizeSlot(raw) {
  const s = raw && typeof raw === "object" ? raw : {};
  return {
    on: s.on !== false,
    image_url: String(s.image_url || "").trim(),
    link_url: String(s.link_url || "").trim(),
    alt: String(s.alt || "").trim(),
    show_placeholder: Boolean(s.show_placeholder),
  };
}

export function defaultAdSlots() {
  return Object.fromEntries(Object.keys(AD_SLOT_META).map((k) => [k, { ...EMPTY_SLOT }]));
}

export async function fetchSiteAds(force = false) {
  if (adsCache && !force) return adsCache;
  const slots = defaultAdSlots();
  const sb = getSupabase();
  if (sb) {
    try {
      const res = await sb.rpc("get_site_ads");
      if (!res.error && res.data?.slots && typeof res.data.slots === "object") {
        for (const key of Object.keys(AD_SLOT_META)) {
          if (res.data.slots[key]) slots[key] = normalizeSlot(res.data.slots[key]);
        }
      }
    } catch {}
  }
  adsCache = slots;
  return slots;
}

export function invalidateAdsCache() {
  adsCache = null;
}

function renderSlotHtml(key, slot) {
  const meta = AD_SLOT_META[key];
  if (!meta || slot.on === false) return "";

  const size = meta.size || "leaderboard";
  const image = slot.image_url;
  const hasImage = Boolean(image);

  if (!hasImage && !slot.show_placeholder) return "";

  const inner = hasImage
    ? slot.link_url
      ? `<a class="ad-slot__link" href="${escapeHtml(slot.link_url)}" target="_blank" rel="noopener noreferrer sponsored">${`<img class="ad-slot__img" src="${escapeHtml(image)}" alt="${escapeHtml(slot.alt || meta.label)}" loading="lazy" decoding="async">`}</a>`
      : `<img class="ad-slot__img" src="${escapeHtml(image)}" alt="${escapeHtml(slot.alt || meta.label)}" loading="lazy" decoding="async">`
    : `<div class="ad-slot__placeholder" aria-hidden="true">${icon("image", 22)}<span>Рекламное место</span></div>`;

  return `
    <aside class="ad-slot ad-slot--${size}${hasImage ? "" : " ad-slot--empty"}" data-ad-key="${escapeHtml(key)}">
      <span class="ad-slot__label">Реклама</span>
      ${inner}
    </aside>`;
}

export async function mountAdSlots(root = document) {
  const hosts = [...(root.querySelectorAll?.("[data-ad-slot]") || [])];
  if (!hosts.length) return;

  const slots = await fetchSiteAds();
  for (const host of hosts) {
    const key = host.getAttribute("data-ad-slot");
    if (!key || !AD_SLOT_META[key]) {
      host.remove();
      continue;
    }
    const html = renderSlotHtml(key, slots[key] || EMPTY_SLOT);
    if (!html) {
      host.remove();
      continue;
    }
    host.className = "ad-slot-wrap reveal-on-scroll";
    host.innerHTML = html;
  }
}
