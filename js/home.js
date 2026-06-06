import {
  fetchChefs,
  fetchLeagues,
  fetchHomeBanners,
  fetchShopFeaturedProducts,
  fetchPublicSiteStats,
  topThreeByPoints,
  chefsByLeague,
  leagueAccent,
  formatPoints,
  pickHeroUrlsForTier,
  pickBgUrlForTier,
  deviceTierFromWidth,
  escapeHtml,
  loadSession,
} from "./core.js";
import { renderAvatar, renderProductCta, bindProductCtas, bindProductDetails } from "./shell.js";
import { icon, iconLabel } from "./icons.js";
import { initReveal } from "./reveal.js";

function tier() {
  return deviceTierFromWidth(window.innerWidth);
}

function dedupe(urls) {
  const seen = new Set();
  return urls.filter((u) => {
    const x = String(u || "").trim();
    if (!x || seen.has(x)) return false;
    seen.add(x);
    return true;
  });
}

const LEAGUE_ICONS = {
  "18-25": "star",
  "25-40": "medal",
  "40plus": "trophy",
};

function renderHero(banners) {
  const root = document.getElementById("hero-root");
  if (!root) return;
  let urls = [];
  try {
    urls = dedupe(pickHeroUrlsForTier(banners || EMPTY_BANNERS, tier()) || []);
  } catch (e) {
    urls = [];
  }
  function sideCardBg() {
    if (!banners) return null;
    const url = pickBgUrlForTier(
      {
        desktop: banners.side_card_desktop || banners.side_card || "",
        tablet: banners.side_card_tablet || "",
        phone: banners.side_card_phone || "",
      },
      tier(),
    );
    return url || null;
  }
  let idx = 0;
  const session = loadSession();

  function paint(animate = false) {
    const current = urls[idx] ?? urls[0];
    const side = urls.length > 1 ? urls[(idx + 1) % urls.length] : null;
    const sideBg = sideCardBg();
    const slideClass = animate ? " is-slide-in" : "";
    root.innerHTML = `
      <section id="home" class="hero-wrap">
        <div class="wrap">
          <div class="hero-layout">
            <article class="hero-banner">
              <div class="hero-banner__media${slideClass}">
                ${current ? `<img src="${escapeHtml(current)}" alt="" class="hero-banner__img">` : ""}
                <div class="hero-banner__scrim" aria-hidden></div>
                <div class="hero-banner__panel">
                  <span class="hero-banner__eyebrow">CHEF NETWORK</span>
                  <h1 class="hero-banner__title">
                    Лучшие шефы Казахстана
                  </h1>
                  <div class="hero-banner__actions">
                    ${
                      session
                        ? `<a href="/cabinet" class="btn-gold btn-gold--lg">${iconLabel("user", "Личный кабинет", 16)}</a>`
                        : `<button type="button" class="btn-gold btn-gold--lg" onclick="window.dispatchEvent(new CustomEvent('chefnet:auth',{detail:'register'}))">${iconLabel("crown", "Участвовать", 16)}</button>`
                    }
                    <a href="#rating" class="btn-ghost btn-ghost--lg hero-banner__ghost">${iconLabel("arrowDown", "К рейтингу", 14)}</a>
                  </div>
                </div>
                ${
                  urls.length > 1
                    ? `<div class="hero-banner__dots">${urls
                        .map(
                          (_, i) =>
                            `<button type="button" aria-label="Слайд ${i + 1}" data-slide="${i}" class="hero-dot${i === idx ? " is-active" : ""}"></button>`,
                        )
                        .join("")}</div>`
                    : ""
                }
              </div>
            </article>
            <aside class="hero-side-card" ${sideBg ? `data-side-bg="${escapeHtml(sideBg)}"` : ""}>
              ${side && !sideBg ? `<img src="${escapeHtml(side)}" alt="" class="hero-side-card__img">` : ""}
              <div class="hero-side-card__body">
                <span class="hero-side-card__badge">${icon("sparkle", 12)} Каталог</span>
                <h2>Повара для вашего события</h2>
                <a href="/chefs" class="hero-side-card__link">${iconLabel("arrowRight", "Смотреть", 14)}</a>
              </div>
            </aside>
          </div>
        </div>
      </section>`;
    const sideCard = root.querySelector("[data-side-bg]");
    if (sideCard && sideBg) {
      sideCard.style.backgroundImage = `url("${sideBg.replace(/"/g, '\\"')}")`;
      sideCard.style.backgroundSize = "cover";
      sideCard.style.backgroundPosition = "center";
    }
    root.querySelectorAll("[data-slide]").forEach((b) =>
      b.addEventListener("click", () => {
        idx = Number(b.getAttribute("data-slide"));
        paint(true);
      }),
    );
  }

  paint(false);
  if (urls.length > 1) {
    setInterval(() => {
      idx = (idx + 1) % urls.length;
      paint(true);
    }, 6500);
  }
}

function renderPodium(top3, bannerUrl) {
  const root = document.getElementById("podium-root");
  if (!root) return;
  const safe3 = Array.isArray(top3) ? top3 : [];
  const slots = [
    { chef: safe3[1], place: 2, badgeIcon: "medal" },
    { chef: safe3[0], place: 1, center: true, badgeIcon: "crown" },
    { chef: safe3[2], place: 3, badgeIcon: "star" },
  ];
  root.innerHTML = `
    <div class="podium-block">
      ${bannerUrl ? `<img src="${escapeHtml(bannerUrl)}" alt="" class="podium-block__bg">` : ""}
      <div class="podium-block__veil"></div>
      <div class="podium-block__inner">
        <div class="podium-block__eyebrow"><span class="badge" style="background:rgba(212,168,87,0.18);color:#f5d68a;border-color:rgba(212,168,87,0.32)">${icon("diamond", 12)} Бриллиантовая лига</span></div>
        <h3 class="podium-block__title font-display">Топ-3 по рейтингу</h3>
        <div class="podium-grid">
          ${slots
            .map(({ chef, place, center, badgeIcon }) => {
              const name = chef?.full_name ?? "—";
              const pts = chef ? formatPoints(chef.points) : null;
              return `<div class="podium-slot ${center ? "podium-slot--center" : ""}">
                <p class="podium-slot__place">${center ? `<span class="vip-badge vip-badge--glow" aria-hidden="true">${icon(badgeIcon, 14)}</span>` : `<span class="vip-badge vip-badge--sm" aria-hidden="true">${icon(badgeIcon, 10)}</span>`}${place} место</p>
                ${renderAvatar(name, chef?.avatar_url, center ? "xl" : "lg")}
                <p class="podium-slot__name">${escapeHtml(name)}</p>
                ${pts ? `<p class="podium-slot__pts">${pts.num} ${pts.word}</p>` : ""}
              </div>`;
            })
            .join("")}
        </div>
        <div class="podium-block__actions">
          <button type="button" class="btn-gold" id="open-top3">${iconLabel("arrowRight", "Открыть профили", 16)}</button>
        </div>
      </div>
    </div>`;
  document.getElementById("open-top3")?.addEventListener("click", () => {
    const modal = document.getElementById("top3-modal");
    if (modal) modal.removeAttribute("hidden");
  });
}

function renderLeagues(leagues, chefs) {
  const root = document.getElementById("leagues-root");
  if (!root) return;
  root.innerHTML = leagues
    .map((lg) => {
      const rows = chefsByLeague(chefs, lg.slug).slice(0, 5);
      const accent = leagueAccent(lg);
      const iconName = LEAGUE_ICONS[lg.slug] || "medal";
      return `
      <article class="league-card" style="--league-accent:${accent}">
        <div class="league-card__head">
          <span class="league-card__icon">${icon(iconName, 18)}</span>
          <div>
            <h3 class="font-display league-card__title">${escapeHtml(lg.title)}</h3>
            ${lg.subtitle ? `<p class="league-card__sub">${escapeHtml(lg.subtitle)}</p>` : ""}
          </div>
        </div>
        <div class="league-card__body">
          <table class="league-table">
            <thead><tr><th>#</th><th>Повар</th><th>Очки</th></tr></thead>
            <tbody>
              ${
                rows.length
                  ? rows
                      .map((c) => {
                        const pts = formatPoints(c.points);
                        return `<tr><td>${c.chef_rank ?? "—"}</td><td>${escapeHtml(c.full_name)}</td><td>${pts.num}</td></tr>`;
                      })
                      .join("")
                  : `<tr><td colspan="3" class="league-table__empty">Скоро здесь будут результаты</td></tr>`
              }
            </tbody>
          </table>
        </div>
      </article>`;
    })
    .join("");
}

function renderShop(products) {
  const root = document.getElementById("shop-root");
  if (!root) return;
  if (!products || products.length === 0) {
    root.innerHTML = `
      <div class="empty-state">
        ${icon("shop", 36)}
        <p class="empty-state__title">Витрина пока пуста</p>
        <p class="empty-state__desc">Скоро здесь появятся товары.</p>
        <a href="/shop" class="btn-ghost">${iconLabel("arrowRight", "Перейти в магазин", 16)}</a>
      </div>`;
    return;
  }
  root.innerHTML = `
    <div class="product-grid reveal-stagger">
      ${products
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
        .join("")}
    </div>
    <div class="text-center" style="margin-top:2.5rem">
      <a href="/shop" class="btn-ghost btn-ghost--lg">${iconLabel("arrowRight", "Весь арсенал", 16)}</a>
    </div>`;

  bindProductCtas(root, products);
  bindProductDetails(root, products);
}

function renderStats(stats) {
  const root = document.getElementById("stats-root");
  if (!root) return;
  const leagueCount = stats.registrationsKnown ? 3 : stats.registrationsOrLeaguesCount || 3;
  const clientStats = [
    {
      icon: "shield",
      value: `${stats.chefs_in_rating}+`,
      title: "Проверенных поваров",
      desc: "Выбирайте шефа по рейтингу, лиге и опыту для ресторана, кейтеринга или события.",
    },
    {
      icon: "medal",
      value: leagueCount,
      title: "Лиги под разные задачи",
      desc: "Молодые таланты, сильные практики и опытные профи собраны в понятные категории.",
    },
    {
      icon: "shop",
      value: `${stats.shop_products}+`,
      title: "Товаров для кухни",
      desc: "Полезный арсенал для поваров, сервиса и подготовки к мероприятиям в одном каталоге.",
    },
  ];
  root.innerHTML = `
    <div class="site-live-stats">
      <div class="site-live-stats__grid">
        ${clientStats
          .map(
            (item) => `
              <div class="site-live-stats__card">
                <span class="site-live-stats__icon">${icon(item.icon, 18)}</span>
                <span class="site-live-stats__value">${item.value}</span>
                <span class="site-live-stats__title">${item.title}</span>
                <span class="site-live-stats__desc">${item.desc}</span>
              </div>`,
          )
          .join("")}
      </div>
    </div>`;
}

function renderTop3Modal(top3) {
  const root = document.getElementById("top3-modal");
  if (!root) return;
  if (!Array.isArray(top3) || top3.length === 0) {
    root.innerHTML = "";
    return;
  }
  root.innerHTML = `
    <button type="button" class="modal-backdrop" data-close-top3 aria-label="Закрыть"></button>
    <div class="modal-panel modal-panel--wide glass-panel">
      <div class="modal-head">
        <div>
          <h2>Топ-3 — все возрасты</h2>
          <p>Лидеры по очкам всех лиг</p>
        </div>
        <button type="button" class="modal-close" data-close-top3 aria-label="Закрыть">${icon("close", 18)}</button>
      </div>
      <div class="modal-body">
        <ul style="list-style:none;padding:0;margin:0;display:flex;flex-direction:column;gap:0.75rem">
          ${top3
            .map((c, i) => {
              const pts = formatPoints(c.points);
              const badgeIcon = i === 0 ? "crown" : i === 1 ? "medal" : "star";
              return `<li>
              <button type="button" class="top3-profile-card" data-top3-index="${i}" aria-label="Открыть профиль ${escapeHtml(c.full_name)}">
                <span class="vip-badge${i === 0 ? " vip-badge--glow" : ""}" aria-hidden="true">${icon(badgeIcon, 14)}</span>
                ${renderAvatar(c.full_name, c.avatar_url)}
                <span style="flex:1;min-width:0">
                  <strong style="display:block">${escapeHtml(c.full_name)}</strong>
                  <p class="text-muted" style="margin:0.15rem 0 0;font-size:0.8125rem">${pts.num} ${pts.word} · ${c.age} лет</p>
                </span>
                <span class="top3-profile-card__arrow">${icon("arrowRight", 16)}</span>
              </button>
              </li>`;
            })
            .join("")}
        </ul>
      </div>
    </div>`;
  root.querySelectorAll("[data-close-top3]").forEach((b) => b.addEventListener("click", () => root.setAttribute("hidden", "")));
  root.querySelectorAll("[data-top3-index]").forEach((card) =>
    card.addEventListener("click", () => {
      const chef = top3[Number(card.getAttribute("data-top3-index"))];
      openTop3Profile(chef);
    }),
  );
}

function openTop3Profile(chef) {
  const modal = document.getElementById("chef-modal");
  if (!modal || !chef) return;
  const pts = formatPoints(chef.points);
  modal.removeAttribute("hidden");
  modal.innerHTML = `
    <button type="button" class="modal-backdrop" data-close-chef aria-label="Закрыть"></button>
    <div class="modal-panel glass-panel">
      <div class="modal-head">
        <div>
          <h2>${escapeHtml(chef.full_name)}</h2>
          <p>${pts.num} ${pts.word} · ${chef.age} лет</p>
        </div>
        <button type="button" class="modal-close" data-close-chef aria-label="Закрыть">${icon("close", 18)}</button>
      </div>
      <div class="modal-body" style="text-align:center">
        <div style="margin: 0.5rem 0 1.25rem">${renderAvatar(chef.full_name, chef.avatar_url, "xl")}</div>
        ${chef.bio ? `<p class="text-muted" style="margin: 0 0 1.5rem; line-height: 1.6">${escapeHtml(chef.bio)}</p>` : ""}
        ${chef.whatsapp ? `<a class="btn-gold btn-gold--lg" href="https://wa.me/${chef.whatsapp.replace(/\D/g, "")}" target="_blank" rel="noopener">${iconLabel("whatsapp", "Связаться в WhatsApp", 18)}</a>` : `<p class="text-muted" style="margin:0">Контакты по запросу</p>`}
      </div>
    </div>`;
  modal.querySelectorAll("[data-close-chef]").forEach((b) => b.addEventListener("click", () => modal.setAttribute("hidden", "")));
}

function safe(fn, fallback) {
  return fn().catch((err) => {
    console.warn("[chefnet] data fetch failed:", err?.message || err);
    return fallback;
  });
}

const EMPTY_BANNERS = {
  hero_urls: [],
  hero_desktop: [],
  hero_tablet: [],
  hero_phone: [],
  rating_banner: null,
};

const EMPTY_STATS = {
  registrationsKnown: false,
  registrationsOrLeaguesCount: 0,
  chefs_in_rating: 0,
  shop_products: 0,
};

const FALLBACK_LEAGUES = [
  { slug: "18-25", title: "Золотая лига", subtitle: "18–25 лет", theme: "gold" },
  { slug: "25-40", title: "Серебряная лига", subtitle: "25–40 лет", theme: "silver" },
  { slug: "40plus", title: "Бронзовая лига", subtitle: "40+ лет", theme: "bronze" },
];

function tryRun(fn, label) {
  try {
    fn();
  } catch (err) {
    console.warn(`[chefnet] render(${label}) failed:`, err?.message || err);
  }
}

export async function initHome() {
  // Render hero immediately with fallback (так что страница не пустая)
  tryRun(() => renderHero(EMPTY_BANNERS), "hero-initial");

  const [chefs, leagues, banners, products, stats] = await Promise.all([
    safe(fetchChefs, []),
    safe(fetchLeagues, FALLBACK_LEAGUES),
    safe(fetchHomeBanners, EMPTY_BANNERS),
    safe(fetchShopFeaturedProducts, []),
    safe(fetchPublicSiteStats, EMPTY_STATS),
  ]);

  const safeLeagues = leagues && leagues.length ? leagues : FALLBACK_LEAGUES;
  const top3 = topThreeByPoints(chefs || []);

  tryRun(() => renderHero(banners), "hero");
  tryRun(() => renderPodium(top3, banners?.rating_banner), "podium");
  tryRun(() => renderLeagues(safeLeagues, chefs || []), "leagues");
  tryRun(() => renderShop(products || []), "shop");
  tryRun(() => renderStats(stats || EMPTY_STATS), "stats");
  tryRun(() => renderTop3Modal(top3), "top3-modal");

  tryRun(() => initReveal(document.getElementById("shop-root")), "reveal");
}
