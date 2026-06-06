/* ═══════════════════════════════════════════════════════════════════
   CHEF NETWORK — Admin Panel
═══════════════════════════════════════════════════════════════════ */
import {
  getSupabase,
  escapeHtml,
  toggleTheme,
  getTheme,
  toast,
  initTheme,
  SITE_LOGO,
  DEFAULT_AVATAR,
} from "./core.js";
import { icon, iconLabel } from "./icons.js";
import { AD_SLOT_META, defaultAdSlots, invalidateAdsCache } from "./ads.js";

const SECRET_KEY = "chefnet_admin_secret_v1";

function getSecret() {
  try {
    return localStorage.getItem(SECRET_KEY) || "";
  } catch {
    return "";
  }
}

function saveSecret(s) {
  try {
    if (s) localStorage.setItem(SECRET_KEY, s);
    else localStorage.removeItem(SECRET_KEY);
  } catch {}
}

async function rpc(name, args = {}, secret = getSecret()) {
  const sb = getSupabase();
  if (!sb) throw new Error("Supabase недоступна");
  const res = await sb.rpc(name, { p_secret: secret, ...args });
  if (res.error) throw new Error(res.error.message || "Ошибка запроса");
  return res.data;
}

async function tableSelect(table, query = (q) => q) {
  const sb = getSupabase();
  if (!sb) throw new Error("Supabase недоступна");
  const res = await query(sb.from(table).select("*"));
  if (res.error) throw new Error(res.error.message);
  return res.data ?? [];
}

/* ═══ Sections registry ═════════════════════════════════════ */
const SECTIONS = [
  { id: "dashboard", label: "Дашборд",   shortLabel: "Главная",   icon: "dashboard", primary: true },
  { id: "requests",  label: "Заявки",    shortLabel: "Заявки",    icon: "clipboard", primary: true },
  { id: "chefs",     label: "Повара",    shortLabel: "Повара",    icon: "chefHat",   primary: true },
  { id: "products",  label: "Товары",    shortLabel: "Товары",    icon: "box",       primary: true },
  { id: "categories",label: "Категории", shortLabel: "Категории", icon: "grid" },
  { id: "leagues",   label: "Лиги",      shortLabel: "Лиги",      icon: "badgeStar" },
  { id: "banners",   label: "Баннеры",   shortLabel: "Баннеры",   icon: "image" },
  { id: "ads",       label: "Реклама",   shortLabel: "Реклама",   icon: "sparkle" },
  { id: "config",    label: "Настройки", shortLabel: "Настройки", icon: "settings" },
];

let activeSection = "dashboard";

/* ═══ Login ═════════════════════════════════════════════════ */

function renderLogin(errMsg = "") {
  const root = document.getElementById("admin-root");
  if (!root) return;
  root.innerHTML = `
    <div class="admin-login">
      <form class="admin-login__card" id="adm-login-form">
        <span class="admin-login__logo"><img src="${SITE_LOGO}" alt="Chef Network"></span>
        <p class="admin-login__eyebrow">Chef Network · Admin</p>
        <h1 class="admin-login__title">Вход в админ-панель</h1>
        <p class="admin-login__sub">Введите служебный пароль администратора</p>
        <label class="form-label" style="margin-top:1.5rem">${icon("lock", 14)} Пароль</label>
        <input class="form-input" type="password" id="adm-secret" autocomplete="current-password" placeholder="••••••••" required>
        ${errMsg ? `<p class="form-error" style="display:flex">${icon("close", 14)} ${escapeHtml(errMsg)}</p>` : ""}
        <button type="submit" class="btn-gold btn-block btn-gold--lg" style="margin-top:1rem">${iconLabel("shield", "Войти", 16)}</button>
        <a href="/" class="link-muted" style="margin-top:0.85rem;display:flex;align-items:center;justify-content:center;gap:0.4rem">${icon("arrowLeft", 14)} На сайт</a>
      </form>
    </div>`;
  document.getElementById("adm-login-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const secret = document.getElementById("adm-secret").value.trim();
    if (!secret) return;
    saveSecret(secret);
    try {
      // Проверка через dashboard overview
      await rpc("admin_dashboard_overview");
      renderShell();
    } catch (err) {
      saveSecret("");
      renderLogin(err.message || "Неверный пароль");
    }
  });
}

/* ═══ Shell (sidebar + main) ════════════════════════════════ */

function renderShell() {
  const root = document.getElementById("admin-root");
  if (!root) return;

  const primary   = SECTIONS.filter((s) => s.primary);
  const secondary = SECTIONS.filter((s) => !s.primary);
  const hasSecondaryActive = secondary.some((s) => s.id === activeSection);

  root.innerHTML = `
    <div class="admin-shell">
      <a href="/" class="admin-sidebar__brand admin-shell__brand">
        <span class="admin-sidebar__logo"><img src="${SITE_LOGO}" alt="Chef Network"></span>
      </a>
      <div class="admin-sidebar__foot admin-shell__tools">
        <button type="button" class="admin-nav__item" id="adm-theme" aria-label="${getTheme() === "dark" ? "Светлая тема" : "Тёмная тема"}">
          <span class="admin-nav__icon">${icon(getTheme() === "dark" ? "sun" : "moon", 18)}</span>
          <span>${getTheme() === "dark" ? "Светлая тема" : "Тёмная тема"}</span>
        </button>
        <button type="button" class="admin-nav__item" id="adm-logout" aria-label="Выйти">
          <span class="admin-nav__icon">${icon("logout", 18)}</span>
          <span>Выйти</span>
        </button>
      </div>

      <!-- Desktop nav (all sections) -->
      <nav class="admin-nav admin-shell__nav admin-shell__nav--desktop" aria-label="Разделы админки">
        ${SECTIONS.map(
          (s) => `
          <button type="button" class="admin-nav__item${s.id === activeSection ? " is-active" : ""}" data-section="${s.id}" data-short="${escapeHtml(s.shortLabel || s.label)}">
            <span class="admin-nav__icon">${icon(s.icon, 18)}</span>
            <span>${s.label}</span>
          </button>`,
        ).join("")}
      </nav>

      <!-- Mobile bottom bar (primary + Ещё) -->
      <nav class="admin-shell__nav admin-shell__nav--mobile" aria-label="Навигация">
        ${primary.map(
          (s) => `
          <button type="button" class="admin-nav__item${s.id === activeSection ? " is-active" : ""}" data-section="${s.id}" data-short="${escapeHtml(s.shortLabel || s.label)}">
            <span class="admin-nav__icon">${icon(s.icon, 18)}</span>
            <span>${s.label}</span>
          </button>`,
        ).join("")}
        <button type="button" class="admin-nav__item admin-nav__more${hasSecondaryActive ? " is-active" : ""}" id="adm-more-btn" data-short="Ещё">
          <span class="admin-nav__icon">${icon("moreHorizontal", 18)}</span>
          <span>Ещё</span>
        </button>
      </nav>

      <!-- More panel (secondary sections) -->
      <div class="admin-more-backdrop" id="adm-more-backdrop" aria-hidden="true"></div>
      <div class="admin-more-panel" id="adm-more-panel" aria-hidden="true">
        <div class="admin-more-panel__handle"></div>
        <p class="admin-more-panel__title">Ещё разделы</p>
        <div class="admin-more-panel__grid">
          ${secondary.map(
            (s) => `
            <button type="button" class="admin-more-item${s.id === activeSection ? " is-active" : ""}" data-section="${s.id}">
              <span class="admin-more-item__icon">${icon(s.icon, 22)}</span>
              <span>${s.label}</span>
            </button>`,
          ).join("")}
        </div>
      </div>

      <main class="admin-main">
        <div class="admin-main__content" id="admin-content">
          <div class="admin-loader">${icon("sparkle", 28)}<p>Загрузка…</p></div>
        </div>
      </main>
    </div>`;

  // Section navigation
  function navigateTo(sectionId) {
    activeSection = sectionId;
    root.querySelectorAll("[data-section]").forEach((x) =>
      x.classList.toggle("is-active", x.getAttribute("data-section") === sectionId),
    );
    // sync more-panel items active state
    const hasSecActive = secondary.some((s) => s.id === sectionId);
    document.getElementById("adm-more-btn")?.classList.toggle("is-active", hasSecActive);
    closeMorePanel();
    renderSection();
  }

  root.querySelectorAll("[data-section]").forEach((b) =>
    b.addEventListener("click", () => navigateTo(b.getAttribute("data-section"))),
  );

  // More panel
  const moreBtn      = document.getElementById("adm-more-btn");
  const morePanel    = document.getElementById("adm-more-panel");
  const moreBackdrop = document.getElementById("adm-more-backdrop");

  function openMorePanel() {
    morePanel?.classList.add("is-open");
    moreBackdrop?.classList.add("is-open");
    morePanel?.setAttribute("aria-hidden", "false");
    moreBackdrop?.setAttribute("aria-hidden", "false");
  }
  function closeMorePanel() {
    morePanel?.classList.remove("is-open");
    moreBackdrop?.classList.remove("is-open");
    morePanel?.setAttribute("aria-hidden", "true");
    moreBackdrop?.setAttribute("aria-hidden", "true");
  }

  moreBtn?.addEventListener("click", () => {
    morePanel?.classList.contains("is-open") ? closeMorePanel() : openMorePanel();
  });
  moreBackdrop?.addEventListener("click", closeMorePanel);

  document.getElementById("adm-theme")?.addEventListener("click", () => {
    toggleTheme();
    renderShell();
  });
  document.getElementById("adm-logout")?.addEventListener("click", () => {
    saveSecret("");
    renderLogin();
  });

  renderSection();
}

async function renderSection() {
  const content = document.getElementById("admin-content");
  if (!content) return;
  content.innerHTML = `<div class="admin-loader">${icon("sparkle", 28)}<p>Загрузка…</p></div>`;
  try {
    if (activeSection === "dashboard") await renderDashboard(content);
    else if (activeSection === "requests") await renderRequests(content);
    else if (activeSection === "chefs") await renderChefs(content);
    else if (activeSection === "products") await renderProducts(content);
    else if (activeSection === "categories") await renderCategories(content);
    else if (activeSection === "leagues") await renderLeagues(content);
    else if (activeSection === "banners") await renderBanners(content);
    else if (activeSection === "ads") await renderAds(content);
    else if (activeSection === "config") await renderConfig(content);
  } catch (err) {
    if (/permission|secret/i.test(err.message || "")) {
      saveSecret("");
      renderLogin("Сессия завершена — войдите заново");
      return;
    }
    content.innerHTML = `<div class="admin-error">${icon("close", 24)}<p>${escapeHtml(err.message || "Ошибка")}</p></div>`;
  }
}

/* ═══ Sections ══════════════════════════════════════════════ */

function sectionHead(title, sub, actions = "") {
  return `
    <div class="admin-section-head">
      <div>
        <h1>${escapeHtml(title)}</h1>
        ${sub ? `<p>${escapeHtml(sub)}</p>` : ""}
      </div>
      <div class="admin-section-head__actions">${actions}</div>
    </div>`;
}

/* ─── Dashboard ───────────────────────────────────────────── */
async function renderDashboard(root) {
  const d = await rpc("admin_dashboard_overview");
  const chefs = d?.chefs || {};
  const requests = d?.rating_requests || {};
  const registrations = d?.registrations || {};
  const products = d?.products || {};
  const whatsapp = d?.whatsapp || {};
  const leagues = Array.isArray(d?.leagues) ? d.leagues : [];
  const metrics = [
    { icon: "chef", label: "Поваров в рейтинге", value: chefs.visible ?? 0, sub: `${chefs.total ?? 0} всего · ${chefs.hidden ?? 0} скрыто`, tone: "gold" },
    { icon: "shield", label: "Заявок ожидают", value: requests.pending ?? 0, sub: `${requests.approved ?? 0} принято · ${requests.rejected ?? 0} отклонено`, tone: "blue" },
    { icon: "userPlus", label: "Регистраций", value: registrations.total ?? 0, sub: "Аккаунты участников турнира", tone: "green" },
    { icon: "shop", label: "Товаров", value: products.total ?? 0, sub: "Позиции в шеф-арсенале", tone: "violet" },
    { icon: "whatsapp", label: "WhatsApp 7 дней", value: whatsapp.clicks_7d ?? 0, sub: `${whatsapp.clicks_30d ?? 0} кликов за 30 дней`, tone: "green" },
    { icon: "star", label: "Средний балл", value: chefs.avg_points ?? 0, sub: `${chefs.points_sum ?? 0} очков суммарно`, tone: "gold" },
  ];
  const maxLeague = Math.max(1, ...leagues.map((l) => Number(l.chefs) || 0));
  root.innerHTML = `
    ${sectionHead("Обзор", "Живая статистика платформы")}
    <div class="admin-metrics">
      ${metrics
        .map(
          (m) => `
        <div class="admin-metric admin-metric--${m.tone}">
          <span class="admin-metric__icon">${icon(m.icon, 20)}</span>
          <div>
            <div class="admin-metric__value">${m.value}</div>
            <div class="admin-metric__label">${m.label}</div>
            <div class="admin-metric__sub">${m.sub}</div>
          </div>
        </div>`,
        )
        .join("")}
    </div>
    <div class="admin-dashboard-grid">
      <section class="admin-analytics-card">
        <div class="admin-analytics-card__head">
          <div>
            <h2>Распределение по лигам</h2>
            <p>Сколько поваров находится в каждой лиге</p>
          </div>
          <span>${icon("medal", 18)}</span>
        </div>
        <div class="admin-league-bars">
          ${
            leagues.length
              ? leagues
                  .map((l) => {
                    const count = Number(l.chefs) || 0;
                    const width = Math.max(6, Math.round((count / maxLeague) * 100));
                    return `<div class="admin-league-bar">
                      <div class="admin-league-bar__top"><strong>${escapeHtml(l.title || l.slug)}</strong><span>${count}</span></div>
                      <div class="admin-league-bar__track"><span style="width:${width}%"></span></div>
                    </div>`;
                  })
                  .join("")
              : `<div class="admin-empty">${icon("medal", 28)}<p>Лиги пока не настроены</p></div>`
          }
        </div>
      </section>
      <section class="admin-analytics-card admin-analytics-card--accent">
        <div class="admin-analytics-card__head">
          <div>
            <h2>Быстрый статус</h2>
            <p>Главные показатели для контроля сайта</p>
          </div>
          <span>${icon("bolt", 18)}</span>
        </div>
        <div class="admin-status-list">
          <div><span>Видимость рейтинга</span><strong>${chefs.visible ?? 0}/${chefs.total ?? 0}</strong></div>
          <div><span>Заявки в очереди</span><strong>${requests.pending ?? 0}</strong></div>
          <div><span>Средний возраст</span><strong>${chefs.avg_age ?? 0}</strong></div>
          <div><span>WhatsApp всего</span><strong>${whatsapp.clicks_all ?? 0}</strong></div>
        </div>
      </section>
    </div>`;
}

/* ─── Requests ───────────────────────────────────────────── */
async function renderRequests(root) {
  const data = await rpc("admin_list_rating_requests");
  const list = Array.isArray(data?.items) ? data.items : Array.isArray(data) ? data : [];
  root.innerHTML = `
    ${sectionHead("Заявки на рейтинг", `${list.length} заявок ждут решения`)}
    ${
      list.length === 0
        ? `<div class="admin-empty">${icon("shield", 32)}<p>Активных заявок нет</p></div>`
        : `<div class="admin-table-wrap"><table class="admin-table">
          <thead><tr><th>Дата</th><th>ФИО</th><th>Телефон</th><th>Лига</th><th>Статус</th><th></th></tr></thead>
          <tbody>
            ${list
              .map(
                (r) => `
              <tr>
                <td>${escapeHtml(formatDate(r.created_at))}</td>
                <td><strong>${escapeHtml(r.full_name || "—")}</strong></td>
                <td>${escapeHtml(r.phone_number || "—")}</td>
                <td>${escapeHtml(r.age_group || "—")}</td>
                <td><span class="admin-pill admin-pill--${r.status || "pending"}">${escapeHtml(r.status || "pending")}</span></td>
                <td>
                  <div class="admin-row-actions">
                    <button type="button" class="btn-soft btn-soft--sm" data-approve="${escapeHtml(r.id)}">${iconLabel("check", "Принять", 13)}</button>
                    <button type="button" class="btn-ghost btn-ghost--sm" data-reject="${escapeHtml(r.id)}">${iconLabel("close", "Отклонить", 13)}</button>
                  </div>
                </td>
              </tr>`,
              )
              .join("")}
          </tbody>
        </table></div>`
    }`;

  root.querySelectorAll("[data-approve]").forEach((b) =>
    b.addEventListener("click", async () => {
      const ok = await adminConfirm({
        title: "Принять заявку?",
        body: "Профиль участника появится в публичном рейтинге.",
        confirmLabel: "Принять",
      });
      if (!ok) return;
      try {
        await rpc("admin_approve_rating_request", { p_request_id: b.getAttribute("data-approve") });
        toast({ title: "Готово", body: "Заявка принята" });
        renderSection();
      } catch (e) {
        toast({ title: "Ошибка", body: e.message });
      }
    }),
  );
  root.querySelectorAll("[data-reject]").forEach((b) =>
    b.addEventListener("click", async () => {
      const ok = await adminConfirm({
        title: "Отклонить заявку?",
        body: "Заявка будет отмечена как отклонённая.",
        confirmLabel: "Отклонить",
        danger: true,
      });
      if (!ok) return;
      try {
        await rpc("admin_reject_rating_request", { p_request_id: b.getAttribute("data-reject") });
        toast({ title: "Готово", body: "Заявка отклонена" });
        renderSection();
      } catch (e) {
        toast({ title: "Ошибка", body: e.message });
      }
    }),
  );
}

/* ─── Chefs ──────────────────────────────────────────────── */
async function renderChefs(root) {
  const data = await rpc("admin_list_chefs_for_editor");
  const list = Array.isArray(data?.items) ? data.items : Array.isArray(data) ? data : [];

  root.innerHTML = `
    ${sectionHead("Повара", `${list.length} профилей`, `
      <input type="search" class="form-input" id="adm-chef-q" placeholder="Поиск по имени…">
    `)}
    <div class="admin-grid admin-grid--two" id="adm-chef-grid">
      ${list.map((c) => chefCard(c)).join("")}
    </div>`;

  const q = document.getElementById("adm-chef-q");
  q?.addEventListener("input", () => {
    const v = q.value.trim().toLowerCase();
    root.querySelectorAll("#adm-chef-grid [data-chef-card]").forEach((card) => {
      card.style.display = !v || card.getAttribute("data-name").includes(v) ? "" : "none";
    });
  });

  document.getElementById("adm-chef-grid")?.addEventListener("click", (e) => {
    if (e.target.closest("input, textarea, select")) return;
    const card = e.target.closest("[data-chef-card]");
    if (!card) return;
    const id = card.getAttribute("data-chef-card");
    const chef = list.find((c) => String(c.id) === id);
    if (chef) openChefEditor(chef);
  });
}

function chefCard(c) {
  const visible = c.visible_in_rating !== false;
  const initials = String(c.full_name || "?").trim().charAt(0).toUpperCase() || "?";
  const avatar = String(c.avatar_url || "").trim();
  return `
    <article class="admin-card admin-chef-card" data-chef-card="${escapeHtml(c.id)}" data-name="${escapeHtml((c.full_name || "").toLowerCase())}">
      <div class="admin-chef-card__top">
        <span class="admin-chef-card__avatar">
          ${avatar && !/^(null|undefined|none|-|—)$/i.test(avatar)
            ? `<img src="${escapeHtml(avatar)}" alt="" onerror="this.onerror=null;this.src='${DEFAULT_AVATAR}';">`
            : `<img src="${DEFAULT_AVATAR}" alt="">`}
        </span>
        <span class="admin-chef-card__rank">${c.chef_rank ?? "—"}</span>
      </div>
      <strong class="admin-chef-card__name">${escapeHtml(c.full_name || "Без имени")}</strong>
      <span class="admin-chef-card__phone">${escapeHtml(c.phone_number || "")}</span>
      <div class="admin-chef-card__meta">
        <span class="admin-pill">${escapeHtml(c.age_group || "—")}</span>
        <span class="admin-pill ${visible ? "admin-pill--on" : "admin-pill--off"}">${visible ? "виден" : "скрыт"}</span>
      </div>
      <div class="admin-chef-card__pts"><span>${Number(c.points) || 0}</span> очков</div>
      <button type="button" class="btn-soft btn-soft--sm admin-chef-card__edit" data-chef-edit>${iconLabel("edit", "Изменить", 13)}</button>
    </article>`;
}

function openChefEditor(chef) {
  const visible = chef.visible_in_rating !== false;
  const avatar = String(chef.avatar_url || "").trim();
  const avatarHtml =
    avatar && !/^(null|undefined|none|-|—)$/i.test(avatar)
      ? `<img src="${escapeHtml(avatar)}" alt="" onerror="this.onerror=null;this.src='${DEFAULT_AVATAR}';">`
      : `<img src="${DEFAULT_AVATAR}" alt="">`;
  const old = document.getElementById("admin-chef-modal");
  if (old) old.remove();

  const wrap = document.createElement("div");
  wrap.className = "modal-root";
  wrap.id = "admin-chef-modal";
  wrap.innerHTML = `
    <button type="button" class="modal-backdrop" data-chef-modal-close aria-label="Закрыть"></button>
    <div class="modal-panel admin-chef-editor" role="dialog" aria-modal="true" aria-label="Редактор повара">
      <div class="admin-chef-editor__head">
        <div class="admin-chef-editor__head-text">
          <span class="admin-chef-editor__eyebrow">${icon("chef", 13)} Повар</span>
          <h2>Редактирование</h2>
        </div>
        <button type="button" class="admin-icon-btn" data-chef-modal-close aria-label="Закрыть">${icon("close", 16)}</button>
      </div>
      <div class="admin-chef-editor__hero">
        <span class="admin-chef-editor__avatar">${avatarHtml}</span>
        <div class="admin-chef-editor__profile">
          <strong>${escapeHtml(chef.full_name || "Без имени")}</strong>
          <span>${escapeHtml(chef.phone_number || "—")}</span>
          <div class="admin-chef-editor__badges">
            <span class="admin-chef-editor__rank">#${chef.chef_rank ?? "—"}</span>
            <span class="admin-pill">${escapeHtml(chef.age_group || "—")}</span>
            <span class="admin-pill ${visible ? "admin-pill--on" : "admin-pill--off"}">${visible ? "В рейтинге" : "Скрыт"}</span>
          </div>
        </div>
      </div>
      <div class="admin-chef-editor__body">
        <div class="admin-chef-editor__field">
          <label class="form-label" for="chef-ed-points">${icon("trophy", 13)} Очки</label>
          <input type="number" class="form-input" id="chef-ed-points" value="${Number(chef.points) || 0}">
        </div>
        <div class="admin-chef-editor__status-card">
          <div class="admin-chef-editor__status-copy">
            <label class="form-label">${icon("eye", 13)} Видимость</label>
            <p>${visible ? "Профиль отображается в публичном рейтинге" : "Профиль скрыт из рейтинга"}</p>
          </div>
          ${visible
            ? `<button type="button" class="btn-ghost btn-ghost--sm" id="chef-ed-hide">${iconLabel("eyeOff", "Скрыть", 13)}</button>`
            : `<button type="button" class="btn-soft btn-soft--sm" id="chef-ed-restore">${iconLabel("sparkle", "Вернуть", 13)}</button>`}
        </div>
      </div>
      <div class="admin-chef-editor__actions">
        <button type="button" class="btn-ghost admin-danger admin-chef-editor__danger" id="chef-ed-del">${iconLabel("trash", "Удалить повара", 14)}</button>
        <div class="admin-chef-editor__actions-row">
          <button type="button" class="btn-ghost" data-chef-modal-close>Отмена</button>
          <button type="button" class="btn-gold" id="chef-ed-save">${iconLabel("check", "Сохранить", 14)}</button>
        </div>
      </div>
    </div>`;
  document.body.appendChild(wrap);

  const close = () => wrap.remove();
  wrap.querySelectorAll("[data-chef-modal-close]").forEach((el) => el.addEventListener("click", close));

  wrap.querySelector("#chef-ed-save")?.addEventListener("click", async () => {
    const pts = Number(wrap.querySelector("#chef-ed-points")?.value || 0);
    try {
      await rpc("admin_patch_chef", { p_chef_id: chef.id, p_patch: { points: pts } });
      toast({ title: "Сохранено", body: `Очки: ${pts}` });
      close();
      renderSection();
    } catch (e) {
      toast({ title: "Ошибка", body: e.message });
    }
  });

  wrap.querySelector("#chef-ed-hide")?.addEventListener("click", async () => {
    const ok = await adminConfirm({
      title: "Скрыть повара?",
      body: "Профиль пропадёт из публичного рейтинга, но данные сохранятся.",
      confirmLabel: "Скрыть",
    });
    if (!ok) return;
    try {
      await rpc("admin_remove_chef_from_rating", { p_chef_id: chef.id });
      toast({ title: "Готово", body: "Повар скрыт" });
      close();
      renderSection();
    } catch (e) {
      toast({ title: "Ошибка", body: e.message });
    }
  });

  wrap.querySelector("#chef-ed-restore")?.addEventListener("click", async () => {
    try {
      await rpc("admin_restore_chef_to_rating", { p_chef_id: chef.id });
      toast({ title: "Готово", body: "Повар возвращён" });
      close();
      renderSection();
    } catch (e) {
      toast({ title: "Ошибка", body: e.message });
    }
  });

  wrap.querySelector("#chef-ed-del")?.addEventListener("click", async () => {
    const ok = await adminConfirm({
      title: "Удалить повара?",
      body: "Действие необратимо. Профиль и связанные данные будут удалены.",
      confirmLabel: "Удалить",
      danger: true,
    });
    if (!ok) return;
    try {
      await rpc("admin_delete_chef", { p_chef_id: chef.id });
      toast({ title: "Удалено" });
      close();
      renderSection();
    } catch (e) {
      toast({ title: "Ошибка", body: e.message });
    }
  });
}

/* ─── Products ──────────────────────────────────────────── */
async function renderProducts(root) {
  const [products, categories] = await Promise.all([
    tableSelect("products", (q) => q.order("title")),
    tableSelect("product_categories", (q) => q.order("sort_order")),
  ]);

  root.innerHTML = `
    ${sectionHead("Товары", `${products.length} позиций`, `
      <button type="button" class="btn-gold btn-gold--sm" id="adm-prod-add">${iconLabel("plus", "Добавить", 14)}</button>
      <button type="button" class="btn-soft btn-soft--sm admin-save-hidden" id="adm-prod-save">${iconLabel("check", "Сохранить всё", 14)}</button>
    `)}
    <div class="admin-grid" id="adm-prod-grid">
      ${products.map((p, i) => productCard(p, categories, i)).join("")}
    </div>`;

  document.getElementById("adm-prod-add")?.addEventListener("click", () => {
    const grid = document.getElementById("adm-prod-grid");
    const id = `new-${Date.now()}`;
    grid.insertAdjacentHTML(
      "afterbegin",
      productCard(
        {
          id,
          title: "",
          description: "",
          image_url: "",
          price_kzt: 0,
          old_price_kzt: null,
          category_slug: categories[0]?.slug || null,
          home_slot: null,
        },
        categories,
        products.length,
        true,
      ),
    );
    const newCard = grid.querySelector(`[data-prod-card="${id}"]`);
    if (newCard) openProductEditor(newCard, categories, root);
    markDirty(root, "#adm-prod-save");
  });

  document.getElementById("adm-prod-save")?.addEventListener("click", async () => {
    const items = [];
    const errors = [];
    document.querySelectorAll("[data-prod-card]").forEach((card) => {
      const get = (sel) => card.querySelector(`[data-prod-${sel}]`)?.value ?? "";
      const title = get("title").trim();
      const image = get("image").trim();
      if (!title) errors.push("Название товара не должно быть пустым");
      if (!image) errors.push(`Для товара "${title || "Новый товар"}" обязательно нужен URL изображения`);
      items.push({
        id: card.getAttribute("data-prod-card").startsWith("new-") ? null : card.getAttribute("data-prod-card"),
        title,
        description: get("desc"),
        image_url: image,
        price_kzt: Number(get("price")) || 0,
        old_price_kzt: get("old-price") ? Number(get("old-price")) : null,
        category_slug: get("cat") || null,
        home_slot: get("slot") ? Number(get("slot")) : null,
      });
    });
    if (errors.length) {
      toast({ title: "Заполните данные", body: errors[0] });
      return;
    }
    try {
      await rpc("admin_sync_products", { p_items: items });
      toast({ title: "Сохранено", body: `${items.length} товаров` });
      renderSection();
    } catch (e) {
      toast({ title: "Ошибка", body: e.message });
    }
  });

  document.getElementById("adm-prod-grid")?.addEventListener("click", async (e) => {
    const clickedCard = e.target.closest("[data-prod-card]");
    if (clickedCard && !e.target.closest("[data-prod-remove], [data-prod-edit], input, textarea, select, button")) {
      openProductEditor(clickedCard, categories, root);
      return;
    }

    const editBtn = e.target.closest("[data-prod-edit]");
    if (editBtn) {
      const card = editBtn.closest("[data-prod-card]");
      if (card) openProductEditor(card, categories, root);
      return;
    }

    const btn = e.target.closest("[data-prod-remove]");
    if (!btn) return;
    const card = btn.closest("[data-prod-card]");
    const title = card?.querySelector("[data-prod-title]")?.value?.trim() || "товар";
    const ok = await adminConfirm({
      title: "Убрать товар?",
      body: `"${title}" будет удалён после «Сохранить всё».`,
      confirmLabel: "Убрать",
      danger: true,
    });
    if (ok) {
      card?.remove();
      markDirty(root, "#adm-prod-save");
    }
  });

  document.getElementById("adm-prod-grid")?.addEventListener("dblclick", (e) => {
    const card = e.target.closest("[data-prod-card]");
    if (!card) return;
    if (e.target.closest("[data-prod-remove]")) return;
    openProductEditor(card, categories, root);
  });

  bindDirty(root, "#adm-prod-grid", "#adm-prod-save");
}

function productCard(p, categories, i, isNew = false) {
  const imageUrl = String(p.image_url || "").trim();
  const price = Number(p.price_kzt) || 0;
  const oldPrice = Number(p.old_price_kzt) || 0;
  const category = categories.find((c) => c.slug === p.category_slug);
  const title = String(p.title || "").trim();
  const catTitle = String(category?.title || category?.name || p.category_slug || "Без категории");
  const escapedId = escapeHtml(p.id || `new-${i}`);

  return `
    <article class="admin-card admin-product-tile" data-prod-card="${escapedId}">
      <div class="admin-product-tile__preview-wrap">
        ${
          imageUrl
            ? `<img class="admin-product-tile__preview" data-prod-image-view src="${escapeHtml(imageUrl)}" alt="">`
            : `<div class="admin-product-tile__placeholder" data-prod-image-empty>${icon("image", 28)}<span>Нет фото</span></div>`
        }
        <button type="button" class="admin-icon-btn admin-product-tile__remove" data-prod-remove title="Убрать">${icon("trash", 14)}</button>
      </div>
      <div class="admin-product-tile__body">
        <div class="admin-product-tile__eyebrow">${isNew ? "Новый товар" : "Товар"}</div>
        <strong class="admin-product-tile__title" data-prod-title-view>${escapeHtml(title || "Без названия")}</strong>
        <div class="admin-product-tile__meta">
          <span class="admin-product-tile__price" data-prod-price-view>${price.toLocaleString("ru-RU")} ₸</span>
          ${oldPrice > price ? `<span class="admin-product-tile__old-price" data-prod-old-price-view>${oldPrice.toLocaleString("ru-RU")} ₸</span>` : `<span class="admin-product-tile__old-price" data-prod-old-price-view hidden></span>`}
        </div>
        <div class="admin-product-tile__cat" data-prod-cat-view>${escapeHtml(catTitle)}</div>
        <button type="button" class="btn-soft btn-soft--sm admin-product-tile__edit" data-prod-edit>${iconLabel("edit", "Изменить", 13)}</button>
      </div>
      <div class="admin-product-state" hidden>
        <input class="form-input" data-prod-title value="${escapeHtml(p.title || "")}">
        <textarea class="form-input" data-prod-desc rows="2">${escapeHtml(p.description || "")}</textarea>
        <input class="form-input" data-prod-image value="${escapeHtml(p.image_url || "")}">
        <input type="number" class="form-input" data-prod-price value="${price}">
        <input type="number" class="form-input" data-prod-old-price value="${oldPrice || ""}">
        <input type="number" class="form-input" data-prod-slot value="${p.home_slot ?? ""}">
        <select class="form-input" data-prod-cat>
          <option value="">— без категории —</option>
          ${categories
            .map((c) => `<option value="${escapeHtml(c.slug)}"${c.slug === p.category_slug ? " selected" : ""}>${escapeHtml(c.title || c.name || c.slug)}</option>`)
            .join("")}
        </select>
      </div>
    </article>`;
}

function syncProductCardView(card) {
  if (!card) return;
  const title = card.querySelector("[data-prod-title]")?.value?.trim() || "Без названия";
  const image = card.querySelector("[data-prod-image]")?.value?.trim() || "";
  const price = Number(card.querySelector("[data-prod-price]")?.value || 0);
  const oldPrice = Number(card.querySelector("[data-prod-old-price]")?.value || 0);
  const catLabel = card.querySelector("[data-prod-cat] option:checked")?.textContent?.trim() || "Без категории";

  const titleView = card.querySelector("[data-prod-title-view]");
  if (titleView) titleView.textContent = title;

  const priceView = card.querySelector("[data-prod-price-view]");
  if (priceView) priceView.textContent = `${price.toLocaleString("ru-RU")} ₸`;

  const oldPriceView = card.querySelector("[data-prod-old-price-view]");
  if (oldPriceView) {
    if (oldPrice > price && oldPrice > 0) {
      oldPriceView.hidden = false;
      oldPriceView.textContent = `${oldPrice.toLocaleString("ru-RU")} ₸`;
    } else {
      oldPriceView.hidden = true;
      oldPriceView.textContent = "";
    }
  }

  const catView = card.querySelector("[data-prod-cat-view]");
  if (catView) catView.textContent = catLabel;

  let imgView = card.querySelector("[data-prod-image-view]");
  let emptyView = card.querySelector("[data-prod-image-empty]");
  const wrap = card.querySelector(".admin-product-tile__preview-wrap");
  if (!wrap) return;

  if (image) {
    if (!imgView) {
      emptyView?.remove();
      wrap.insertAdjacentHTML("afterbegin", `<img class="admin-product-tile__preview" data-prod-image-view src="${escapeHtml(image)}" alt="">`);
      imgView = wrap.querySelector("[data-prod-image-view]");
    }
    imgView.src = image;
  } else {
    imgView?.remove();
    if (!emptyView) {
      wrap.insertAdjacentHTML("afterbegin", `<div class="admin-product-tile__placeholder" data-prod-image-empty>${icon("image", 28)}<span>Нет фото</span></div>`);
    }
  }
}

function openProductEditor(card, categories, root) {
  if (!card) return;
  const current = {
    title: card.querySelector("[data-prod-title]")?.value ?? "",
    desc: card.querySelector("[data-prod-desc]")?.value ?? "",
    image: card.querySelector("[data-prod-image]")?.value ?? "",
    price: card.querySelector("[data-prod-price]")?.value ?? "0",
    oldPrice: card.querySelector("[data-prod-old-price]")?.value ?? "",
    slot: card.querySelector("[data-prod-slot]")?.value ?? "",
    cat: card.querySelector("[data-prod-cat]")?.value ?? "",
  };

  const old = document.getElementById("admin-product-modal");
  if (old) old.remove();

  const wrap = document.createElement("div");
  wrap.className = "modal-root";
  wrap.id = "admin-product-modal";
  wrap.innerHTML = `
    <button type="button" class="modal-backdrop" data-prod-modal-close aria-label="Закрыть"></button>
    <div class="modal-panel admin-product-editor" role="dialog" aria-modal="true" aria-label="Редактор товара">
      <div class="admin-product-editor__head">
        <h2>Редактирование товара</h2>
        <button type="button" class="admin-icon-btn" data-prod-modal-close aria-label="Закрыть">${icon("close", 16)}</button>
      </div>
      <div class="admin-product-editor__body">
        <label class="form-label">Название</label>
        <input class="form-input" id="prod-ed-title" value="${escapeHtml(current.title)}">
        <label class="form-label">Описание</label>
        <textarea class="form-input" id="prod-ed-desc" rows="3">${escapeHtml(current.desc)}</textarea>
        <label class="form-label">URL картинки</label>
        <input class="form-input" id="prod-ed-image" value="${escapeHtml(current.image)}" placeholder="https://...jpg">
        <div class="admin-product-editor__grid">
          <div>
            <label class="form-label">Цена (₸)</label>
            <input type="number" class="form-input" id="prod-ed-price" value="${escapeHtml(String(current.price || "0"))}">
          </div>
          <div>
            <label class="form-label">Старая цена (₸)</label>
            <input type="number" class="form-input" id="prod-ed-old" value="${escapeHtml(String(current.oldPrice || ""))}" placeholder="необязательно">
          </div>
          <div>
            <label class="form-label">Слот на главной</label>
            <input type="number" class="form-input" id="prod-ed-slot" value="${escapeHtml(String(current.slot || ""))}" placeholder="0–8">
          </div>
        </div>
        <label class="form-label">Категория</label>
        <select class="form-input" id="prod-ed-cat">
          <option value="">— без категории —</option>
          ${categories
            .map((c) => `<option value="${escapeHtml(c.slug)}"${c.slug === current.cat ? " selected" : ""}>${escapeHtml(c.title || c.name || c.slug)}</option>`)
            .join("")}
        </select>
      </div>
      <div class="admin-product-editor__actions">
        <button type="button" class="btn-ghost" data-prod-modal-close>Отмена</button>
        <button type="button" class="btn-gold" id="prod-ed-save">Сохранить</button>
      </div>
    </div>`;
  document.body.appendChild(wrap);

  const close = () => wrap.remove();
  wrap.querySelectorAll("[data-prod-modal-close]").forEach((el) => el.addEventListener("click", close));

  wrap.querySelector("#prod-ed-save")?.addEventListener("click", () => {
    const setVal = (sel, value) => {
      const field = card.querySelector(sel);
      if (field) field.value = value;
    };
    setVal("[data-prod-title]", wrap.querySelector("#prod-ed-title")?.value?.trim() || "");
    setVal("[data-prod-desc]", wrap.querySelector("#prod-ed-desc")?.value || "");
    setVal("[data-prod-image]", wrap.querySelector("#prod-ed-image")?.value?.trim() || "");
    setVal("[data-prod-price]", wrap.querySelector("#prod-ed-price")?.value || "0");
    setVal("[data-prod-old-price]", wrap.querySelector("#prod-ed-old")?.value || "");
    setVal("[data-prod-slot]", wrap.querySelector("#prod-ed-slot")?.value || "");
    setVal("[data-prod-cat]", wrap.querySelector("#prod-ed-cat")?.value || "");
    syncProductCardView(card);
    markDirty(root, "#adm-prod-save");
    close();
  });
}

/* ─── Categories ────────────────────────────────────────── */
async function renderCategories(root) {
  const list = await tableSelect("product_categories", (q) => q.order("sort_order"));
  root.innerHTML = `
    ${sectionHead("Категории товаров", `${list.length} категорий`, `
      <button type="button" class="btn-gold btn-gold--sm" id="adm-cat-add">${iconLabel("plus", "Добавить", 14)}</button>
      <button type="button" class="btn-soft btn-soft--sm admin-save-hidden" id="adm-cat-save">${iconLabel("check", "Сохранить всё", 14)}</button>
    `)}
    <div class="admin-cat-list" id="adm-cat-list">
      ${list.map((c, i) => catRow(c, i)).join("")}
    </div>`;

  document.getElementById("adm-cat-add")?.addEventListener("click", () => {
    document
      .getElementById("adm-cat-list")
      .insertAdjacentHTML("beforeend", catRow({ id: `new-${Date.now()}`, title: "", slug: "", sort_order: list.length + 1 }, list.length, true));
    bindCategoryRows(root);
    markDirty(root, "#adm-cat-save");
  });

  document.getElementById("adm-cat-save")?.addEventListener("click", async () => {
    const items = Array.from(document.querySelectorAll("[data-cat-row]")).map((r, i) => ({
      id: r.getAttribute("data-cat-row").startsWith("new-") ? null : r.getAttribute("data-cat-row"),
      title: r.querySelector("[data-cat-title]").value,
      slug: r.querySelector("[data-cat-slug]").value,
      sort_order: i + 1,
    }));
    try {
      await rpc("admin_sync_product_categories", { p_items: items });
      toast({ title: "Сохранено", body: `${items.length} категорий` });
      renderSection();
    } catch (e) {
      toast({ title: "Ошибка", body: e.message });
    }
  });

  bindCategoryRows(root);
  bindDirty(root, "#adm-cat-list", "#adm-cat-save");
}

function catRow(c, i, isNew = false) {
  return `
    <div class="admin-row-card" data-cat-row="${escapeHtml(c.slug || c.id || `new-${i}`)}">
      <input class="form-input" data-cat-title value="${escapeHtml(c.title || "")}" placeholder="Название">
      <input class="form-input" data-cat-slug value="${escapeHtml(c.slug || "")}" placeholder="slug">
      <button type="button" class="admin-icon-btn admin-danger" data-cat-remove>${icon("trash", 14)}</button>
    </div>`;
}

function bindCategoryRows(root) {
  root.querySelectorAll("[data-cat-row]").forEach((r) => {
    if (r.__catBound) return;
    r.__catBound = true;
    const title = r.querySelector("[data-cat-title]");
    const slug = r.querySelector("[data-cat-slug]");
    title?.addEventListener("input", () => {
      if (!slug.value.trim()) slug.value = slugify(title.value);
      markDirty(root, "#adm-cat-save");
    });
    r.querySelector("[data-cat-remove]")?.addEventListener("click", async () => {
      const title = r.querySelector("[data-cat-title]")?.value?.trim() || "категория";
      const ok = await adminConfirm({
        title: "Убрать категорию?",
        body: `"${title}" будет удалена из списка при сохранении. Если к ней привязаны товары, они могут остаться без категории.`,
        confirmLabel: "Убрать",
        danger: true,
      });
      if (ok) {
        r.remove();
        markDirty(root, "#adm-cat-save");
      }
    });
  });
}

/* ─── Leagues ───────────────────────────────────────────── */
async function renderLeagues(root) {
  const list = await tableSelect("league_configs", (q) => q.order("sort_order"));
  root.innerHTML = `
    ${sectionHead("Лиги", `${list.length} лиг`, `
      <button type="button" class="btn-soft btn-soft--sm admin-save-hidden" id="adm-lg-save">${iconLabel("check", "Сохранить", 14)}</button>
    `)}
    <div class="admin-grid" id="adm-lg-grid">
      ${list.map((lg) => leagueCard(lg)).join("")}
    </div>`;

  document.getElementById("adm-lg-save")?.addEventListener("click", async () => {
    const items = Array.from(document.querySelectorAll("[data-lg-card]")).map((card) => ({
      slug: card.getAttribute("data-lg-card"),
      title: card.querySelector("[data-lg-title]").value,
      subtitle: card.querySelector("[data-lg-sub]").value,
      theme: card.querySelector("[data-lg-theme]").value,
    }));
    try {
      await rpc("admin_sync_league_configs", { p_items: items });
      toast({ title: "Сохранено", body: `${items.length} лиг` });
      renderSection();
    } catch (e) {
      toast({ title: "Ошибка", body: e.message });
    }
  });
  bindDirty(root, "#adm-lg-grid", "#adm-lg-save");
}

function leagueCard(lg) {
  const theme = String(lg.theme || "gold");
  const themeLabels = { gold: "Алтын", silver: "Күміс", bronze: "Қола" };
  return `
    <div class="admin-card admin-league-card admin-league-card--${escapeHtml(theme)}" data-lg-card="${escapeHtml(lg.slug)}">
      <div class="admin-card__head">
        <div>
          <span class="admin-league-card__eyebrow">Лига</span>
          <strong>${escapeHtml(lg.title || lg.slug)}</strong>
        </div>
        <span class="admin-league-card__theme">${escapeHtml(themeLabels[theme] || theme)}</span>
      </div>
      <div class="admin-card__body">
        <div class="admin-league-card__layout">
          <div class="admin-league-card__preview">
            <span class="admin-league-card__medal">${icon("medal", 34)}</span>
            <strong>${escapeHtml(lg.slug)}</strong>
            <p>${escapeHtml(lg.subtitle || "Описание лиги")}</p>
          </div>
          <div class="admin-league-card__fields">
            <label class="form-label">Название</label>
            <input class="form-input" data-lg-title value="${escapeHtml(lg.title || "")}">
            <label class="form-label">Подзаголовок</label>
            <input class="form-input" data-lg-sub value="${escapeHtml(lg.subtitle || "")}">
            <label class="form-label">Тема</label>
            <select class="form-input" data-lg-theme>
              ${["gold", "silver", "bronze"].map((t) => `<option value="${t}"${t === lg.theme ? " selected" : ""}>${escapeHtml(themeLabels[t])}</option>`).join("")}
            </select>
          </div>
        </div>
      </div>
    </div>`;
}

function parseSideCardAdmin(d = {}) {
  const desk = String(d.side_card_desktop ?? d.side_card ?? "").trim();
  const tab = String(d.side_card_tablet ?? "").trim();
  const phone = String(d.side_card_phone ?? "").trim();
  if (desk || tab || phone) {
    return { desktop: desk, tablet: tab || desk, phone: phone || tab || desk };
  }
  const raw = String(d.side_card ?? "").trim();
  if (!raw) return { desktop: "", tablet: "", phone: "" };
  if (raw.startsWith("{")) {
    try {
      const o = JSON.parse(raw);
      return {
        desktop: String(o.desktop ?? "").trim(),
        tablet: String(o.tablet ?? "").trim(),
        phone: String(o.phone ?? "").trim(),
      };
    } catch {}
  }
  return { desktop: raw, tablet: raw, phone: raw };
}

/* ─── Banners ───────────────────────────────────────────── */
async function renderBanners(root) {
  const sb = getSupabase();
  let current = { desktop: [], tablet: [], phone: [], rating: "", side: { desktop: "", tablet: "", phone: "" } };
  try {
    const res = await sb.rpc("get_home_banners");
    if (!res.error && res.data) {
      current = {
        desktop: parseArr(res.data.hero_desktop ?? res.data.hero_urls),
        tablet: parseArr(res.data.hero_tablet),
        phone: parseArr(res.data.hero_phone),
        rating: String(res.data.rating_banner ?? ""),
        side: parseSideCardAdmin(res.data),
      };
    }
  } catch {}

  root.innerHTML = `
    ${sectionHead("Баннеры на главной", "Список URL картинок, по одной на строке", `
      <button type="button" class="btn-soft btn-soft--sm admin-save-hidden" id="adm-bn-save">${iconLabel("check", "Сохранить", 14)}</button>
    `)}
    <div class="admin-form-stack">
      <div class="admin-form-row">
        <label class="form-label">Hero · Desktop</label>
        <textarea class="form-input" id="bn-desktop" rows="4" placeholder="https://...">${escapeHtml(current.desktop.join("\n"))}</textarea>
      </div>
      <div class="admin-form-row">
        <label class="form-label">Hero · Tablet</label>
        <textarea class="form-input" id="bn-tablet" rows="3">${escapeHtml(current.tablet.join("\n"))}</textarea>
      </div>
      <div class="admin-form-row">
        <label class="form-label">Hero · Phone</label>
        <textarea class="form-input" id="bn-phone" rows="3">${escapeHtml(current.phone.join("\n"))}</textarea>
      </div>
      <div class="admin-form-row">
        <label class="form-label">Баннер рейтинга (за подиумом)</label>
        <input class="form-input" id="bn-rating" value="${escapeHtml(current.rating)}">
      </div>
      <div class="admin-form-row">
        <label class="form-label">Hero Side Card · Desktop</label>
        <input class="form-input" id="bn-side-desktop" value="${escapeHtml(current.side.desktop)}" placeholder="https://.../side-card-desktop.jpg">
      </div>
      <div class="admin-form-row">
        <label class="form-label">Hero Side Card · Tablet</label>
        <input class="form-input" id="bn-side-tablet" value="${escapeHtml(current.side.tablet)}" placeholder="https://.../side-card-tablet.jpg">
      </div>
      <div class="admin-form-row">
        <label class="form-label">Hero Side Card · Phone</label>
        <input class="form-input" id="bn-side-phone" value="${escapeHtml(current.side.phone)}" placeholder="https://.../side-card-phone.jpg">
        <div class="form-hint">Отдельные картинки для правой карточки «Каталог» в шапке главной. Пустое поле — fallback с более крупного экрана.</div>
      </div>
    </div>`;

  document.getElementById("adm-bn-save")?.addEventListener("click", async () => {
    try {
      await rpc("admin_set_home_banners", {
        p_hero_desktop: splitLines(document.getElementById("bn-desktop").value),
        p_hero_tablet: splitLines(document.getElementById("bn-tablet").value),
        p_hero_phone: splitLines(document.getElementById("bn-phone").value),
        p_rating_banner: document.getElementById("bn-rating").value.trim() || null,
        p_side_card: (() => {
          const desktop = document.getElementById("bn-side-desktop").value.trim();
          const tablet = document.getElementById("bn-side-tablet").value.trim();
          const phone = document.getElementById("bn-side-phone").value.trim();
          if (!desktop && !tablet && !phone) return null;
          return JSON.stringify({ desktop, tablet, phone });
        })(),
      });
      toast({ title: "Сохранено", body: "Баннеры обновлены" });
    } catch (e) {
      toast({ title: "Ошибка", body: e.message });
    }
  });
  bindDirty(root, ".admin-form-stack", "#adm-bn-save");
}

/* ─── Ads ───────────────────────────────────────────────── */
async function renderAds(root) {
  const sb = getSupabase();
  let slots = defaultAdSlots();
  try {
    const res = await sb.rpc("get_site_ads");
    if (!res.error && res.data?.slots && typeof res.data.slots === "object") {
      slots = { ...slots, ...res.data.slots };
    }
  } catch {}

  root.innerHTML = `
    ${sectionHead("Рекламные блоки", "Места для баннеров между разделами сайта", `
      <button type="button" class="btn-soft btn-soft--sm admin-save-hidden" id="adm-ads-save">${iconLabel("check", "Сохранить", 14)}</button>
    `)}
    <div class="admin-ads-grid">
      ${Object.entries(AD_SLOT_META)
        .map(([key, meta]) => {
          const slot = slots[key] || {};
          const on = slot.on !== false;
          const image = String(slot.image_url || "");
          const link = String(slot.link_url || "");
          const alt = String(slot.alt || "");
          const placeholder = Boolean(slot.show_placeholder);
          return `
        <article class="admin-card admin-ad-card" data-ad-key="${escapeHtml(key)}">
          <div class="admin-ad-card__head">
            <div>
              <strong>${escapeHtml(meta.label)}</strong>
              <span>${escapeHtml(meta.size)}</span>
            </div>
            <label class="admin-ad-card__toggle">
              <input type="checkbox" data-ad-on ${on ? "checked" : ""}>
              <span>Вкл</span>
            </label>
          </div>
          <div class="admin-ad-card__body">
            <label class="form-label">Картинка (URL)</label>
            <input class="form-input" data-ad-image value="${escapeHtml(image)}" placeholder="https://.../banner.jpg">
            <label class="form-label">Ссылка</label>
            <input class="form-input" data-ad-link value="${escapeHtml(link)}" placeholder="https://...">
            <label class="form-label">Alt-текст</label>
            <input class="form-input" data-ad-alt value="${escapeHtml(alt)}" placeholder="Описание баннера">
            <label class="admin-ad-card__placeholder">
              <input type="checkbox" data-ad-placeholder ${placeholder ? "checked" : ""}>
              <span>Показывать заглушку без картинки</span>
            </label>
          </div>
        </article>`;
        })
        .join("")}
    </div>`;

  document.getElementById("adm-ads-save")?.addEventListener("click", async () => {
    const payload = {};
    root.querySelectorAll("[data-ad-key]").forEach((card) => {
      const key = card.getAttribute("data-ad-key");
      payload[key] = {
        on: Boolean(card.querySelector("[data-ad-on]")?.checked),
        image_url: card.querySelector("[data-ad-image]")?.value?.trim() || "",
        link_url: card.querySelector("[data-ad-link]")?.value?.trim() || "",
        alt: card.querySelector("[data-ad-alt]")?.value?.trim() || "",
        show_placeholder: Boolean(card.querySelector("[data-ad-placeholder]")?.checked),
      };
    });
    try {
      await rpc("admin_set_site_ads", { p_slots: payload });
      invalidateAdsCache();
      toast({ title: "Сохранено", body: "Рекламные блоки обновлены" });
    } catch (e) {
      toast({ title: "Ошибка", body: e.message });
    }
  });
  bindDirty(root, ".admin-ads-grid", "#adm-ads-save");
}

/* ─── Config ────────────────────────────────────────────── */
async function renderConfig(root) {
  const sb = getSupabase();
  let cfg = {};
  try {
    const res = await sb.rpc("get_site_public_config");
    if (!res.error && res.data) cfg = res.data;
  } catch {}

  root.innerHTML = `
    ${sectionHead("Настройки сайта", "Контакты, превью в Google и WhatsApp-шаблон", `
      <button type="button" class="btn-soft btn-soft--sm admin-save-hidden" id="adm-cfg-save">${iconLabel("check", "Сохранить", 14)}</button>
    `)}
    <div class="admin-form-stack">
      <div class="admin-form-row">
        <label class="form-label">${icon("phone", 13)} Телефон для звонков</label>
        <input class="form-input" id="cfg-call" value="${escapeHtml(cfg.call_phone || "")}" placeholder="+7 (700) 000-00-00">
      </div>
      <div class="admin-form-row">
        <label class="form-label">${icon("whatsapp", 13)} WhatsApp-номер (для заказов)</label>
        <input class="form-input" id="cfg-wa" value="${escapeHtml(cfg.whatsapp_phone || "")}" placeholder="77001234567">
      </div>
      <div class="admin-form-row">
        <label class="form-label">${icon("image", 13)} Превью в Google / соцсетях</label>
        <input class="form-input" id="cfg-share" value="${escapeHtml(cfg.share_image || "")}" placeholder="https://chefnetwork.kz/share.jpg">
        <div class="form-hint">Баннер или фото товара для большой картинки в поиске. Не используйте logo.jpg — иначе логотип дублируется.</div>
      </div>
      <div class="admin-form-row">
        <label class="form-label">Шаблон WhatsApp-сообщения</label>
        <div class="admin-template-help">
          <p>Доступные переменные для шаблона:</p>
          <div class="admin-template-tokens">
            ${templateTokenButton("#cart", "Список товаров")}
            ${templateTokenButton("#sum", "Итоговая сумма")}
            ${templateTokenButton("#date", "Время заказа")}
          </div>
        </div>
        <textarea class="form-input" id="cfg-tpl" rows="7" placeholder="Мысалы:
*Корзина:*
#cart

*Время заказа:* #date
*Сумма:* #sum">${escapeHtml(cfg.wa_template || "")}</textarea>
      </div>
    </div>`;

  root.querySelectorAll("[data-template-token]").forEach((btn) =>
    btn.addEventListener("click", () => {
      insertAtCursor(document.getElementById("cfg-tpl"), btn.getAttribute("data-template-token"));
      markDirty(root, "#adm-cfg-save");
    }),
  );

  document.getElementById("adm-cfg-save")?.addEventListener("click", async () => {
    try {
      await rpc("admin_set_site_public_config", {
        p_config: {
          call_phone: document.getElementById("cfg-call").value.trim(),
          whatsapp_phone: document.getElementById("cfg-wa").value.trim(),
          share_image: document.getElementById("cfg-share").value.trim(),
          wa_template: document.getElementById("cfg-tpl").value,
        },
      });
      toast({ title: "Сохранено", body: "Настройки обновлены" });
    } catch (e) {
      toast({ title: "Ошибка", body: e.message });
    }
  });
  bindDirty(root, ".admin-form-stack", "#adm-cfg-save");
}

function templateTokenButton(token, hint) {
  return `<button type="button" class="admin-token-btn" data-template-token="${escapeHtml(token)}"><code>${escapeHtml(token)}</code><span>${escapeHtml(hint)}</span></button>`;
}

function insertAtCursor(input, text) {
  if (!input || !text) return;
  const start = input.selectionStart ?? input.value.length;
  const end = input.selectionEnd ?? input.value.length;
  const before = input.value.slice(0, start);
  const after = input.value.slice(end);
  const needsSpaceBefore = before && !/[\s\n]$/.test(before) ? " " : "";
  const needsSpaceAfter = after && !/^[\s\n]/.test(after) ? " " : "";
  const insert = `${needsSpaceBefore}${text}${needsSpaceAfter}`;
  input.value = before + insert + after;
  const pos = before.length + insert.length;
  input.focus();
  input.setSelectionRange(pos, pos);
}

function markDirty(root, saveSelector) {
  root.querySelector(saveSelector)?.classList.remove("admin-save-hidden");
}

function bindDirty(root, scopeSelector, saveSelector) {
  const scope = root.querySelector(scopeSelector);
  if (!scope || scope.__dirtyBound) return;
  scope.__dirtyBound = true;
  scope.addEventListener("input", (e) => {
    if (e.target.matches("input, textarea, select")) markDirty(root, saveSelector);
  });
  scope.addEventListener("change", (e) => {
    if (e.target.matches("input, textarea, select")) markDirty(root, saveSelector);
  });
}

function adminConfirm({ title, body, confirmLabel = "Ок", cancelLabel = "Отмена", danger = false }) {
  return new Promise((resolve) => {
    const old = document.getElementById("admin-confirm-modal");
    old?.remove();

    const wrap = document.createElement("div");
    wrap.className = "modal-root";
    wrap.id = "admin-confirm-modal";
    wrap.innerHTML = `
      <button type="button" class="modal-backdrop" data-admin-confirm-cancel aria-label="Закрыть"></button>
      <div class="modal-panel admin-confirm" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
        <div class="admin-confirm__icon ${danger ? "admin-confirm__icon--danger" : ""}">
          ${icon(danger ? "close" : "shield", 22)}
        </div>
        <h2>${escapeHtml(title)}</h2>
        ${body ? `<p>${escapeHtml(body)}</p>` : ""}
        <div class="admin-confirm__actions">
          <button type="button" class="btn-ghost" data-admin-confirm-cancel>${escapeHtml(cancelLabel)}</button>
          <button type="button" class="${danger ? "btn-ghost admin-danger" : "btn-gold"}" data-admin-confirm-ok>${escapeHtml(confirmLabel)}</button>
        </div>
      </div>`;

    const close = (value) => {
      wrap.remove();
      document.removeEventListener("keydown", onKey);
      resolve(value);
    };
    const onKey = (e) => {
      if (e.key === "Escape") close(false);
      if (e.key === "Enter") close(true);
    };

    wrap.querySelectorAll("[data-admin-confirm-cancel]").forEach((el) => el.addEventListener("click", () => close(false)));
    wrap.querySelector("[data-admin-confirm-ok]")?.addEventListener("click", () => close(true));
    document.addEventListener("keydown", onKey);
    document.body.appendChild(wrap);
    requestAnimationFrame(() => wrap.querySelector("[data-admin-confirm-ok]")?.focus());
  });
}

/* ═══ Helpers ═══════════════════════════════════════════════ */
function slugify(s) {
  const basic = String(s || "")
    .trim()
    .toLowerCase()
    .replace(/[аә]/g, "a")
    .replace(/[б]/g, "b")
    .replace(/[в]/g, "v")
    .replace(/[гғ]/g, "g")
    .replace(/[д]/g, "d")
    .replace(/[еёэ]/g, "e")
    .replace(/[ж]/g, "zh")
    .replace(/[з]/g, "z")
    .replace(/[иіы]/g, "i")
    .replace(/[й]/g, "y")
    .replace(/[кқ]/g, "k")
    .replace(/[л]/g, "l")
    .replace(/[м]/g, "m")
    .replace(/[нң]/g, "n")
    .replace(/[оө]/g, "o")
    .replace(/[п]/g, "p")
    .replace(/[р]/g, "r")
    .replace(/[с]/g, "s")
    .replace(/[т]/g, "t")
    .replace(/[уұү]/g, "u")
    .replace(/[ф]/g, "f")
    .replace(/[хһ]/g, "h")
    .replace(/[ц]/g, "ts")
    .replace(/[ч]/g, "ch")
    .replace(/[ш]/g, "sh")
    .replace(/[щ]/g, "shch")
    .replace(/[ьъ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return /^[a-z]/.test(basic) ? basic.slice(0, 48) : `cat-${basic || Date.now()}`.slice(0, 48);
}

function parseArr(v) {
  if (Array.isArray(v)) return v.map(String);
  if (typeof v === "string") {
    const s = v.trim();
    if (!s) return [];
    if (s.startsWith("[")) {
      try {
        return JSON.parse(s).map(String);
      } catch {}
    }
    return s.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
  }
  return [];
}

function splitLines(s) {
  return String(s || "")
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean);
}

function formatDate(d) {
  if (!d) return "—";
  try {
    return new Date(d).toLocaleString("ru-RU", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return String(d);
  }
}

/* ═══ Entry ═════════════════════════════════════════════════ */
export async function initAdminPage() {
  initTheme();
  if (!getSecret()) {
    renderLogin();
    return;
  }
  try {
    await rpc("admin_dashboard_overview");
    renderShell();
  } catch {
    renderLogin("Сессия истекла — войдите заново");
  }
}
