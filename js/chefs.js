import { fetchChefs, fetchLeagues, chefsByLeague, formatPoints, leagueAccent, escapeHtml } from "./core.js";
import { renderAvatar } from "./shell.js";
import { icon, iconLabel } from "./icons.js";
import { initReveal } from "./reveal.js";

function syncOverlayLock() {
  const anyModalOpen = Array.from(document.querySelectorAll(".modal-root")).some((el) => !el.hasAttribute("hidden"));
  const cartOpen = Boolean(document.querySelector(".cart-modal-anchor.is-open"));
  const drawerOpen = Boolean(document.getElementById("site-drawer")?.classList.contains("is-open"));
  document.body.classList.toggle("is-overlay-open", anyModalOpen || cartOpen || drawerOpen);
}

function renderChefCard(c) {
  const pts = formatPoints(c.points);
  const accent = leagueAccent({ theme: c.age_group === "18-25" ? "gold" : c.age_group === "40plus" ? "bronze" : "silver" });
  const avatar = renderAvatar(c.full_name, c.avatar_url);
  return `
    <button type="button" class="chef-card" data-chef-id="${escapeHtml(c.id)}" style="--accent:${accent}">
      <span class="chef-card__accent-bar" style="background:${accent}"></span>
      <span class="chef-card__inner">
        <span class="chef-card__rank">${c.chef_rank == 1 ? `<span class="vip-badge vip-badge--sm">${icon("crown", 11)}</span>` : c.chef_rank ?? "—"}</span>
        <span class="chef-card__avatar-wrap">${avatar}</span>
        <span class="chef-card__info">
          <span class="chef-card__name">${escapeHtml(c.full_name)}</span>
          <span class="chef-card__meta">${c.age} лет</span>
        </span>
        <span class="chef-card__points">
          <span class="chef-card__points-num">${pts.num}</span>
          <span class="chef-card__points-word">${pts.word}</span>
        </span>
      </span>
    </button>`;
}

function openProfile(chef) {
  const modal = document.getElementById("chef-modal");
  if (!modal || !chef) return;
  const pts = formatPoints(chef.points);
  modal.removeAttribute("hidden");
  syncOverlayLock();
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
  modal.querySelectorAll("[data-close-chef]").forEach((b) =>
    b.addEventListener("click", () => {
      modal.setAttribute("hidden", "");
      syncOverlayLock();
    }),
  );
}

const FALLBACK_LEAGUES_CHEFS = [
  { slug: "18-25", title: "Золотая лига (18–25)" },
  { slug: "25-40", title: "Серебряная лига (25–40)" },
  { slug: "40plus", title: "Бронзовая лига (40+)" },
];

function safe(fn, fallback) {
  return fn().catch((err) => {
    console.warn("[chefnet] fetch failed:", err?.message || err);
    return fallback;
  });
}

export async function initChefsPage() {
  const grid = document.getElementById("chefs-grid");
  if (!grid) return;

  grid.innerHTML = `<div style="grid-column:1/-1;padding:3rem 1rem;text-align:center;color:var(--text-muted)">${icon("chef", 32)}<p style="margin:0.75rem 0 0">Загрузка списка поваров…</p></div>`;

  const [chefs, leagues] = await Promise.all([
    safe(fetchChefs, []),
    safe(fetchLeagues, FALLBACK_LEAGUES_CHEFS),
  ]);
  const safeLeagues = leagues && leagues.length ? leagues : FALLBACK_LEAGUES_CHEFS;
  const filter = document.getElementById("league-filter");
  const search = document.getElementById("chef-search");

  let activeLeague = "all";
  let query = "";

  function paint() {
    let list = chefs;
    if (activeLeague !== "all") list = chefsByLeague(chefs, activeLeague);
    const rawQuery = query.trim();
    if (rawQuery) {
      const q = rawQuery.toLowerCase();
      list = list.filter((c) => c.full_name.toLowerCase().includes(q));
    }
    grid.className = "chefs-grid reveal-stagger";
    if (!list || list.length === 0) {
      const emptyTitle = rawQuery ? "Повар не найден" : "Список пуст";
      const emptyDesc = rawQuery
        ? `По запросу «${escapeHtml(rawQuery)}» поваров не найдено`
        : "Здесь скоро появятся повара турнира";
      grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1">${icon("search", 32)}<p class="empty-state__title">${emptyTitle}</p><p class="empty-state__desc">${emptyDesc}</p></div>`;
      return;
    }
    grid.innerHTML = list.map(renderChefCard).join("");
    grid.querySelectorAll("[data-chef-id]").forEach((btn) =>
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-chef-id");
        openProfile(chefs.find((c) => String(c.id) === id));
      }),
    );
  }

  if (filter) {
    filter.innerHTML = `<option value="all">Все лиги</option>${safeLeagues
      .map((l) => `<option value="${escapeHtml(l.slug)}">${escapeHtml(l.title)}</option>`)
      .join("")}`;
    filter.addEventListener("change", () => {
      activeLeague = filter.value;
      paint();
    });
  }
  search?.addEventListener("input", () => {
    query = search.value;
    paint();
  });
  paint();
  initReveal(grid);
}
