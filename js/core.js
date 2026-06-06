/** Общая логика сайта: Supabase, API, auth, cart, utils, theme, toast */

export const SITE_ORIGIN = "https://chefnetwork.kz";
export const SITE_LOGO = "logo.jpg";
export const DEFAULT_AVATAR = "AVA.jpg";
export const DEFAULT_SHARE_IMAGE = `${SITE_ORIGIN}/share.jpg`;

function upsertMeta(attr, key, value) {
  if (!value) return;
  let el = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute("content", value);
}

export function resolveShareImage(url) {
  const u = String(url || "").trim();
  if (!u) return DEFAULT_SHARE_IMAGE;
  if (/^https?:\/\//i.test(u)) return u;
  if (u.startsWith("/")) return `${SITE_ORIGIN}${u}`;
  return `${SITE_ORIGIN}/${u}`;
}

export function updateSocialMeta({
  title = document.title,
  description,
  image = DEFAULT_SHARE_IMAGE,
  url = `${SITE_ORIGIN}${location.pathname || "/"}`,
} = {}) {
  upsertMeta("property", "og:type", "website");
  upsertMeta("property", "og:site_name", "Chef Network");
  upsertMeta("property", "og:title", title);
  upsertMeta("property", "og:url", url);
  upsertMeta("property", "og:image", image);
  upsertMeta("name", "twitter:card", "summary_large_image");
  upsertMeta("name", "twitter:title", title);
  upsertMeta("name", "twitter:image", image);
  if (description) {
    upsertMeta("name", "description", description);
    upsertMeta("property", "og:description", description);
    upsertMeta("name", "twitter:description", description);
  }
}

let sbClient = null;

export function getSupabase() {
  const cfg = window.CHEFNET_CONFIG || {};
  const url = String(cfg.SUPABASE_URL || "").trim();
  const key = String(cfg.SUPABASE_ANON_KEY || "").trim();
  if (!url || !key || /^ВАШ/i.test(url)) return null;
  if (!sbClient && window.supabase) {
    sbClient = window.supabase.createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
  }
  return sbClient;
}

/* ── Utils ── */
export function escapeHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function formatPoints(n) {
  const v = Math.max(0, Number(n) || 0);
  const num = v.toLocaleString("ru-RU");
  const mod10 = v % 10;
  const mod100 = v % 100;
  let word = "очков";
  if (mod100 < 11 || mod100 > 14) {
    if (mod10 === 1) word = "очко";
    else if (mod10 >= 2 && mod10 <= 4) word = "очка";
  }
  return { num, word };
}

/** Kazakhstan phone format: +7 (XXX) XXX-XX-XX */
export function formatKzPhone(input) {
  let digits = String(input || "").replace(/\D/g, "");
  if (digits.startsWith("8")) digits = "7" + digits.slice(1);
  if (!digits.startsWith("7")) digits = "7" + digits;
  digits = digits.slice(0, 11);
  const rest = digits.slice(1);
  let out = "+7";
  if (rest.length === 0) return out + " ";
  if (rest.length <= 3) return `${out} (${rest}`;
  if (rest.length <= 6) return `${out} (${rest.slice(0, 3)}) ${rest.slice(3)}`;
  if (rest.length <= 8) return `${out} (${rest.slice(0, 3)}) ${rest.slice(3, 6)}-${rest.slice(6)}`;
  return `${out} (${rest.slice(0, 3)}) ${rest.slice(3, 6)}-${rest.slice(6, 8)}-${rest.slice(8, 10)}`;
}

export function normalizeKzPhone(input) {
  let digits = String(input || "").replace(/\D/g, "");
  if (digits.startsWith("8")) digits = "7" + digits.slice(1);
  if (!digits.startsWith("7")) digits = "7" + digits;
  return digits.slice(0, 11);
}

/** Телефон input-ке автомат форматтау байлау */
export function bindPhoneInput(input) {
  if (!input || input.__phoneBound) return;
  input.__phoneBound = true;
  input.setAttribute("inputmode", "tel");
  input.setAttribute("autocomplete", input.getAttribute("autocomplete") || "tel");
  input.setAttribute("maxlength", "18");
  input.placeholder = input.placeholder || "+7 (700) 000-00-00";

  const reformat = (caretFromEnd) => {
    const formatted = formatKzPhone(input.value);
    input.value = formatted;
    if (caretFromEnd != null) {
      const pos = Math.max(0, formatted.length - caretFromEnd);
      try {
        input.setSelectionRange(pos, pos);
      } catch {}
    }
  };

  input.addEventListener("focus", () => {
    if (!input.value || input.value.replace(/\D/g, "").length === 0) {
      input.value = "+7 ";
    }
  });

  input.addEventListener("input", () => {
    const before = input.value;
    const beforeCaret = input.selectionStart ?? before.length;
    const fromEnd = before.length - beforeCaret;
    reformat(fromEnd);
  });

  input.addEventListener("keydown", (e) => {
    if (e.key === "Backspace" && input.selectionStart === input.selectionEnd) {
      const pos = input.selectionStart;
      const prev = input.value[pos - 1];
      if (prev && /[\s()\-+]/.test(prev)) {
        e.preventDefault();
        const digits = input.value.replace(/\D/g, "");
        if (digits.length <= 1) {
          input.value = "+7 ";
        } else {
          input.value = formatKzPhone(digits.slice(0, -1));
        }
        const newPos = input.value.length;
        try {
          input.setSelectionRange(newPos, newPos);
        } catch {}
      }
    }
  });

  input.addEventListener("paste", (e) => {
    e.preventDefault();
    const text = (e.clipboardData || window.clipboardData)?.getData("text") || "";
    input.value = formatKzPhone(text);
  });

  if (input.value) reformat();
}

/** Bind phone formatter to all phone inputs */
export function bindAllPhoneInputs(root = document) {
  root.querySelectorAll('input[type="tel"], input[data-phone]').forEach(bindPhoneInput);
}

export function initials(name) {
  const p = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!p.length) return "?";
  if (p.length === 1) return p[0].slice(0, 2).toUpperCase();
  return (p[0][0] + p[p.length - 1][0]).toUpperCase();
}

function normalizeChefs(rows) {
  return rows.map((c) => {
    const x = { ...c };
    if (!x.age_group && c.league) {
      const lg = c.league;
      if (lg === "Diamond") x.age_group = "__hero_only__";
      else if (lg === "Gold") x.age_group = "18-25";
      else if (lg === "Silver") x.age_group = "25-40";
      else if (lg === "Bronze") x.age_group = "40plus";
      else x.age_group = "25-40";
    }
    if (!x.age_group) x.age_group = "25-40";
    let age = Number(x.age);
    if (!age || age < 18) age = 30;
    x.age = age;
    const avatar = String(x.avatar_url || "").trim();
    x.avatar_url = avatar && !/^(null|undefined|none|-|—)$/i.test(avatar) ? avatar : "";
    return x;
  });
}

export function chefsByLeague(list, slug) {
  return list
    .filter((c) => c.age_group === slug)
    .sort((a, b) => Number(a.chef_rank) - Number(b.chef_rank));
}

export function topThreeByPoints(list) {
  return [...list].sort((a, b) => Number(b.points) - Number(a.points)).slice(0, 3);
}

export function leagueAccent(lg) {
  const ac = lg.accent_color?.trim();
  if (ac && /^#[0-9a-fA-F]{3,6}$/.test(ac)) return ac.toLowerCase();
  const th = lg.theme ?? "gold";
  if (th === "silver") return "#9ea3ad";
  if (th === "bronze") return "#b07a4a";
  return "#d4a857";
}

export function deviceTierFromWidth(w) {
  if (w < 720) return "phone";
  if (w < 1024) return "tablet";
  return "desktop";
}

export function pickHeroUrlsForTier(banners, tier) {
  const d = banners.hero_desktop ?? banners.hero_urls ?? [];
  const t = banners.hero_tablet?.length ? banners.hero_tablet : d;
  const p = banners.hero_phone?.length ? banners.hero_phone : t.length ? t : d;
  const order =
    tier === "phone" ? ["phone", "tablet", "desktop"] : tier === "tablet" ? ["tablet", "desktop", "phone"] : ["desktop", "tablet", "phone"];
  const map = { desktop: d, tablet: t, phone: p };
  for (const key of order) {
    const urls = map[key].filter(Boolean);
    if (urls.length) return urls;
  }
  return [];
}

export function pickBgUrlForTier(bgs, tier) {
  const order =
    tier === "phone" ? ["phone", "tablet", "desktop"] : tier === "tablet" ? ["tablet", "desktop", "phone"] : ["desktop", "tablet", "phone"];
  for (const key of order) {
    const u = bgs[key]?.trim();
    if (u) return u;
  }
  return "";
}

/* ── Theme ── */
const THEME_KEY = "chefnet_theme_v1";

export function getTheme() {
  return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
}

export function toggleTheme() {
  const next = getTheme() === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  document.documentElement.style.colorScheme = next;
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch {}
}

export function initTheme() {
  document.documentElement.classList.add("theme-ready");
}

/* ── Toast ── */
export function toast(msg) {
  const el = document.getElementById("toast-root");
  if (!el) return;
  const item = document.createElement("div");
  item.className = "toast";
  if (typeof msg === "string") item.textContent = msg;
  else item.innerHTML = `<strong>${msg.title || ""}</strong><p>${msg.body || ""}</p>`;
  el.appendChild(item);
  setTimeout(() => {
    item.classList.add("is-leaving");
    setTimeout(() => item.remove(), 280);
  }, 3900);
}

/* ── Auth ── */
export const LS_REG_SESSION = "chefnet_reg_v1";

export function passwordPolicyMessage(pw) {
  if (typeof pw !== "string" || pw.length < 8) return "Пароль не короче 8 символов.";
  if (!/[A-ZА-ЯЁ]/.test(pw)) return "Нужна минимум одна заглавная буква.";
  if (!/[a-zа-яё]/.test(pw)) return "Нужна минимум одна строчная буква.";
  if (!/[0-9]/.test(pw)) return "Нужна минимум одна цифра.";
  return null;
}

export function loadSession() {
  try {
    const raw = localStorage.getItem(LS_REG_SESSION);
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (!s?.id || !s?.password) return null;
    return s;
  } catch {
    return null;
  }
}

export function saveSession(s) {
  localStorage.setItem(LS_REG_SESSION, JSON.stringify(s));
}

export function clearSession() {
  localStorage.removeItem(LS_REG_SESSION);
}

function makeParticipantSession({ id, password, fullName, phone }) {
  const session = {
    id: String(id),
    password,
    full_name: fullName ? String(fullName) : undefined,
    phone_number: formatKzPhone(phone),
  };
  saveSession(session);
  return session;
}

export async function loginParticipant(phone, password) {
  const sb = getSupabase();
  if (!sb) throw new Error("База данных недоступна");
  const normalizedPhone = normalizeKzPhone(phone);
  const variants = Array.from(new Set([normalizedPhone, formatKzPhone(normalizedPhone), String(phone || "").trim()])).filter(Boolean);
  let lastError = null;
  for (const p of variants) {
    const res = await sb.rpc("login_tournament_participant", { p_phone: p, p_password: password });
    if (res.error) throw res.error;
    const d = res.data;
    const participantId = d?.participant_id || d?.id;
    if (d?.ok && participantId) {
      return makeParticipantSession({
        id: participantId,
        password,
        fullName: d.full_name,
        phone: d.phone_number || normalizedPhone,
      });
    }
    lastError = d?.message || d?.error;
  }
  const messages = {
    not_found: "Аккаунт с этим номером не найден",
    bad_password: "Неверный телефон или пароль",
    no_password: "Для аккаунта не задан пароль",
    auth: "Неверный телефон или пароль",
  };
  throw new Error(messages[lastError] || "Неверный телефон или пароль");
}

export async function registerParticipant(fullName, phone, password, ageGroup) {
  const sb = getSupabase();
  if (!sb) throw new Error("База данных недоступна");
  const normalizedPhone = normalizeKzPhone(phone);
  let reg = await sb.rpc("register_tournament_participant", {
    p_full_name: fullName,
    p_phone: normalizedPhone,
    p_password: password,
    p_age_group: ageGroup,
  });
  if (reg.error && /schema cache|function .*register_tournament_participant/i.test(reg.error.message || "")) {
    const parts = String(fullName || "").trim().split(/\s+/);
    reg = await sb.rpc("register_tournament_participant", {
      p_family_name: parts[0] || fullName,
      p_given_name: parts.slice(1).join(" ") || parts[0] || fullName,
      p_phone: normalizedPhone,
      p_password: password,
    });
  }
  if (reg.error) throw reg.error;
  if (!reg.data?.ok) {
    const code = reg.data?.message || reg.data?.error;
    if (code === "duplicate_phone") {
      try {
        return await loginParticipant(phone, password);
      } catch {}
    }
    const messages = {
      invalid_name: "ФИО заполнено некорректно",
      invalid_phone: "Номер телефона указан некорректно",
      invalid_password: "Пароль должен быть не короче 8 символов",
      duplicate_phone: "Этот номер телефона уже зарегистрирован",
    };
    throw new Error(messages[code] || "Ошибка регистрации");
  }
  const participantId = reg.data?.participant_id || reg.data?.id;
  if (participantId) {
    return makeParticipantSession({
      id: participantId,
      password,
      fullName,
      phone: normalizedPhone,
    });
  }
  return loginParticipant(phone, password);
}

/* ── Cart ── */
const LS_CART = "chefNetwork_cart_v1";

function cartKey(session) {
  if (session?.id) return `${LS_CART}__acct_${session.id}`;
  return `${LS_CART}__guest`;
}

export function loadCart(session = loadSession()) {
  try {
    const raw = localStorage.getItem(cartKey(session));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCart(lines, session = loadSession()) {
  localStorage.setItem(cartKey(session), JSON.stringify(lines));
}

export function cartTotal(lines) {
  return lines.reduce((s, l) => s + (Number(l.product.price_kzt) || 0) * l.qty, 0);
}

export function cartCount(lines) {
  return lines.reduce((s, l) => s + l.qty, 0);
}

export function buildWaOrderText(lines, template) {
  const items = lines
    .map((l, i) => {
      const title = String(l.product?.title || `Товар ${i + 1}`).trim();
      const qty = Number(l.qty) || 1;
      const price = Number(l.product?.price_kzt) || 0;
      return `${i + 1}. ${title} × ${qty} — ₸ ${(price * qty).toLocaleString("ru-RU")}`;
    })
    .join("\n");
  const total = cartTotal(lines);
  const totalText = total.toLocaleString("ru-RU");
  const date = new Date().toLocaleString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  const source = template || "Здравствуйте! Заказ с сайта CHEF NETWORK:\n\n#cart\n\nИтого: ₸ #sum";
  return String(source)
    .replace(/#\s*cart\b/gi, items)
    .replace(/#\s*sum\b/gi, totalText)
    .replace(/#\s*total\b/gi, totalText)
    .replace(/#\s*date\b/gi, date)
    .replace(/\{\s*items\s*\}/gi, items)
    .replace(/\{\s*cart\s*\}/gi, items)
    .replace(/\{\s*total\s*\}/gi, totalText)
    .replace(/\{\s*sum\s*\}/gi, totalText)
    .replace(/\{\s*date\s*\}/gi, date);
}

export function waLink(phone, text) {
  return `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
}

/* ── API ── */
const DEFAULT_HERO = [
  "https://images.unsplash.com/photo-1577219491135-ce391730f7e3?auto=format&fit=crop&w=1600&q=88",
];

function defaultLeagues() {
  return [
    { slug: "18-25", title: "Золотая лига", subtitle: "18–25 лет", theme: "gold", sort_order: 1 },
    { slug: "25-40", title: "Серебряная лига", subtitle: "25–40 лет", theme: "silver", sort_order: 2 },
    { slug: "40plus", title: "Бронзовая лига", subtitle: "40+ лет", theme: "bronze", sort_order: 3 },
  ];
}

function parseUrlArray(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.map((u) => String(u || "").trim()).filter(Boolean);
}

export async function fetchChefs() {
  const sb = getSupabase();
  if (!sb) return [];
  const res = await sb.from("chefs").select("*").order("age_group").order("chef_rank");
  if (res.error) throw res.error;
  return normalizeChefs((res.data ?? []).filter((c) => c.visible_in_rating !== false));
}

export async function fetchLeagues() {
  const sb = getSupabase();
  if (!sb) return defaultLeagues();
  const res = await sb.from("league_configs").select("*").order("sort_order");
  if (res.error || !res.data?.length) return defaultLeagues();
  return res.data;
}

export async function fetchProducts() {
  const sb = getSupabase();
  if (!sb) return [];
  const res = await sb.from("products").select("*, product_categories(title, slug)").order("sort_order");
  if (res.error) throw res.error;
  return (res.data ?? []).map(normalizeProductCategory);
}

export async function fetchProductCategories() {
  const sb = getSupabase();
  if (!sb) return [];
  const res = await sb.from("product_categories").select("*").order("sort_order");
  if (res.error) throw res.error;
  return res.data ?? [];
}

export async function fetchShopFeaturedProducts(limit = 8) {
  const sb = getSupabase();
  if (!sb) return [];
  // 1) Products explicitly assigned to home_slot
  const slotted = await sb
    .from("products")
    .select("*, product_categories(title, slug)")
    .not("home_slot", "is", null)
    .order("home_slot")
    .limit(limit);
  let list = slotted.error ? [] : slotted.data ?? [];
  // 2) If not enough, fill with latest products
  if (list.length < limit) {
    const need = limit - list.length;
    const have = new Set(list.map((p) => String(p.id)));
    const extra = await sb
      .from("products")
      .select("*, product_categories(title, slug)")
      .order("created_at", { ascending: false })
      .limit(limit + list.length);
    if (!extra.error && Array.isArray(extra.data)) {
      for (const p of extra.data) {
        if (have.has(String(p.id))) continue;
        list.push(p);
        if (list.length >= limit) break;
      }
    }
  }
  return list.slice(0, limit).map(normalizeProductCategory);
}

function normalizeProductCategory(p) {
  const cat = p?.product_categories;
  return {
    ...p,
    category_title: cat?.title || p?.category_slug || "",
    category_slug: cat?.slug || p?.category_slug || "",
  };
}

function parseSideCardFields(d) {
  const legacy = d.side_card != null ? String(d.side_card).trim() : "";
  const desktop = d.side_card_desktop != null ? String(d.side_card_desktop).trim() : legacy;
  const tablet = d.side_card_tablet != null ? String(d.side_card_tablet).trim() : desktop;
  const phone = d.side_card_phone != null ? String(d.side_card_phone).trim() : tablet || desktop;
  return {
    side_card: desktop || legacy || null,
    side_card_desktop: desktop || null,
    side_card_tablet: (tablet || desktop) || null,
    side_card_phone: (phone || tablet || desktop) || null,
  };
}

export async function fetchHomeBanners() {
  const fallbackSide = parseSideCardFields({});
  const fallback = {
    hero_urls: DEFAULT_HERO,
    hero_desktop: DEFAULT_HERO,
    hero_tablet: DEFAULT_HERO,
    hero_phone: DEFAULT_HERO,
    rating_banner: null,
    ...fallbackSide,
  };
  const sb = getSupabase();
  if (!sb) return fallback;
  const res = await sb.rpc("get_home_banners");
  if (res.error || !res.data?.configured) return fallback;
  const d = res.data;
  const desktop = parseUrlArray(d.hero_desktop ?? d.hero_urls);
  const tablet = parseUrlArray(d.hero_tablet);
  const phone = parseUrlArray(d.hero_phone);
  const heroDesktop = desktop.length ? desktop : DEFAULT_HERO;
  const heroTablet = tablet.length ? tablet : heroDesktop;
  const heroPhone = phone.length ? phone : heroTablet;
  const side = parseSideCardFields(d);
  return {
    hero_urls: heroDesktop,
    hero_desktop: heroDesktop,
    hero_tablet: heroTablet,
    hero_phone: heroPhone,
    rating_banner: d.rating_banner != null ? String(d.rating_banner).trim() : null,
    ...side,
  };
}

export async function fetchSiteConfig() {
  const sb = getSupabase();
  if (!sb) return null;
  const res = await sb.rpc("get_site_public_config");
  if (res.error || !res.data?.configured) return null;
  return res.data;
}

export async function fetchPublicSiteStats() {
  const empty = { registrationsKnown: false, registrationsOrLeaguesCount: 0, chefs_in_rating: 0, shop_products: 0 };
  const sb = getSupabase();
  if (!sb) return empty;
  const rpc = await sb.rpc("get_public_site_stats");
  if (!rpc.error && rpc.data) {
    const d = rpc.data;
    const n = (x) => (typeof x === "number" && Number.isFinite(x) ? Math.max(0, Math.round(x)) : null);
    const reg = n(d.registered_accounts);
    const chefs = n(d.chefs_in_rating);
    const products = n(d.shop_products);
    if (reg != null && chefs != null && products != null) {
      return { registrationsKnown: true, registrationsOrLeaguesCount: reg, chefs_in_rating: chefs, shop_products: products };
    }
  }
  const [cRes, pRes, lRes] = await Promise.all([
    sb.from("chefs").select("*", { count: "exact", head: true }).or("visible_in_rating.is.null,visible_in_rating.eq.true"),
    sb.from("products").select("*", { count: "exact", head: true }),
    sb.from("league_configs").select("*", { count: "exact", head: true }),
  ]);
  return {
    registrationsKnown: false,
    registrationsOrLeaguesCount: lRes.count ?? 0,
    chefs_in_rating: cRes.count ?? 0,
    shop_products: pRes.count ?? 0,
  };
}

export async function fetchPageBackgrounds() {
  const sb = getSupabase();
  if (!sb) return { desktop: "", tablet: "", phone: "" };
  const res = await sb.rpc("get_site_page_backgrounds");
  if (res.error || res.data == null) return { desktop: "", tablet: "", phone: "" };
  const row = typeof res.data === "string" ? JSON.parse(res.data) : res.data;
  return {
    desktop: String(row.desktop ?? "").trim(),
    tablet: String(row.tablet ?? "").trim(),
    phone: String(row.phone ?? "").trim(),
  };
}
