import {
  getSupabase,
  loadSession,
  saveSession,
  clearSession,
  loginParticipant,
  passwordPolicyMessage,
  toggleTheme,
  getTheme,
  toast,
  escapeHtml,
  bindAllPhoneInputs,
  formatKzPhone,
  normalizeKzPhone,
  SITE_LOGO,
  DEFAULT_AVATAR,
} from "./core.js";
import { icon, iconLabel } from "./icons.js";

function creds(session) {
  return { p_registration_id: session.id, p_password: session.password };
}

const LEAGUES = [
  { value: "18-25", label: "Золотая (18–25 лет)" },
  { value: "25-40", label: "Серебряная (25–40 лет)" },
  { value: "40plus", label: "Бронзовая (40+)" },
];

function leagueLabel(value) {
  return LEAGUES.find((l) => l.value === value)?.label || "Серебряная (25–40 лет)";
}

async function fetchCabinetData(session) {
  const sb = getSupabase();
  if (!sb) return null;
  const res = await sb.rpc("my_chef_rating_requests", creds(session));
  if (res.error || !res.data?.ok) return null;
  return {
    profile: {
      full_name: String(res.data.profile?.full_name || "—").trim(),
      phone_number: String(res.data.profile?.phone_number || "—").trim(),
      age_group: String(res.data.profile?.age_group || "25-40").trim(),
      avatar_url: String(res.data.profile?.avatar_url || "").trim(),
    },
    state: res.data.state || {},
  };
}

async function saveProfile(session, { fullName, phone, ageGroup }) {
  const sb = getSupabase();
  if (!sb) return "База недоступна";
  const res = await sb.rpc("update_my_profile", {
    ...creds(session),
    p_full_name: fullName.trim(),
    p_phone: phone.trim(),
    p_age_group: ageGroup,
  });
  if (res.error) return res.error.message;
  if (!res.data?.ok) {
    const messages = {
      bad_name: "ФИО заполнено некорректно",
      bad_phone: "Номер телефона указан некорректно",
      phone_taken: "Этот номер телефона уже зарегистрирован",
      bad_league: "Выберите корректную лигу",
      auth: "Сессия устарела. Войдите заново.",
    };
    return messages[res.data?.error] || "Не удалось сохранить";
  }
  saveSession({
    ...session,
    full_name: fullName.trim(),
    phone_number: formatKzPhone(res.data.phone_number || phone),
  });
  return null;
}

async function uploadProfileAvatar(session, file) {
  const sb = getSupabase();
  if (!sb) return { error: "База недоступна" };
  if (!file) return { error: "Выберите фото" };
  if (!file.type?.startsWith("image/")) return { error: "Можно загрузить только изображение" };
  if (file.size > 5 * 1024 * 1024) return { error: "Фото должно быть меньше 5 МБ" };

  const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  const path = `${session.id}/${Date.now()}.${ext}`;
  const up = await sb.storage.from("profile-avatars").upload(path, file, {
    cacheControl: "3600",
    upsert: true,
    contentType: file.type || "image/jpeg",
  });
  if (up.error) return { error: up.error.message };

  const pub = sb.storage.from("profile-avatars").getPublicUrl(path);
  const avatarUrl = pub.data?.publicUrl;
  if (!avatarUrl) return { error: "Не удалось получить URL фото" };

  const res = await sb.rpc("update_my_profile_avatar", {
    ...creds(session),
    p_avatar_url: avatarUrl,
  });
  if (res.error) return { error: res.error.message };
  if (!res.data?.ok) {
    const messages = {
      auth: "Сессия устарела. Войдите заново.",
      too_long: "Ссылка на фото слишком длинная",
      not_found: "Профиль не найден",
    };
    return { error: messages[res.data?.error] || "Не удалось сохранить фото" };
  }

  saveSession({ ...session, avatar_url: avatarUrl });
  return { avatarUrl };
}

function renderTopbar(showLogout = false) {
  return `
    <header class="cab-topbar">
      <a href="/" class="cab-topbar__brand">
        <span class="cab-topbar__logo"><img src="${SITE_LOGO}" alt="Chef Network"></span>
      </a>
      <div class="cab-topbar__actions">
        <a href="/" class="cab-back-link">${iconLabel("arrowLeft", "Артқа қайту", 14)}</a>
        <button type="button" class="cab-icon-btn" id="cab-theme" aria-label="Тема">${icon(getTheme() === "dark" ? "sun" : "moon", 18)}</button>
        ${showLogout ? `<button type="button" class="cab-icon-btn" id="cab-logout" title="Выйти" aria-label="Выйти">${icon("logout", 18)}</button>` : ""}
      </div>
    </header>`;
}

function bindProfileDirtyState(form, profile) {
  const saveBtn = form?.querySelector("#cab-profile-save");
  if (!form || !saveBtn) return;
  const initial = {
    fullName: String(profile.full_name === "—" ? "" : profile.full_name).trim(),
    phone: normalizeKzPhone(profile.phone_number),
    ageGroup: String(profile.age_group || "25-40"),
  };
  const current = () => ({
    fullName: String(form.elements.full_name?.value || "").trim(),
    phone: normalizeKzPhone(form.elements.phone?.value || ""),
    ageGroup: String(form.elements.age_group?.value || ""),
  });
  const update = () => {
    const next = current();
    const dirty =
      next.fullName !== initial.fullName ||
      next.phone !== initial.phone ||
      next.ageGroup !== initial.ageGroup;
    saveBtn.classList.toggle("is-hidden", !dirty);
    saveBtn.disabled = !dirty;
  };
  form.addEventListener("input", update);
  form.addEventListener("change", update);
  update();
}

function cabinetConfirm({ title, body, confirmLabel = "Ок", cancelLabel = "Отмена", danger = false }) {
  return new Promise((resolve) => {
    document.getElementById("cab-confirm-modal")?.remove();
    const wrap = document.createElement("div");
    wrap.className = "modal-root";
    wrap.id = "cab-confirm-modal";
    wrap.innerHTML = `
      <button type="button" class="modal-backdrop" data-cab-confirm-cancel aria-label="Закрыть"></button>
      <div class="modal-panel cab-confirm" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
        <div class="cab-confirm__icon ${danger ? "cab-confirm__icon--danger" : ""}">
          ${icon(danger ? "logout" : "shield", 22)}
        </div>
        <h2>${escapeHtml(title)}</h2>
        ${body ? `<p>${escapeHtml(body)}</p>` : ""}
        <div class="cab-confirm__actions">
          <button type="button" class="btn-ghost" data-cab-confirm-cancel>${escapeHtml(cancelLabel)}</button>
          <button type="button" class="${danger ? "btn-ghost cab-confirm__danger" : "btn-gold"}" data-cab-confirm-ok>${escapeHtml(confirmLabel)}</button>
        </div>
      </div>`;

    const close = (value) => {
      wrap.remove();
      document.removeEventListener("keydown", onKey);
      resolve(value);
    };
    const onKey = (e) => {
      if (e.key === "Escape") close(false);
    };

    wrap.querySelectorAll("[data-cab-confirm-cancel]").forEach((el) => el.addEventListener("click", () => close(false)));
    wrap.querySelector("[data-cab-confirm-ok]")?.addEventListener("click", () => close(true));
    document.addEventListener("keydown", onKey);
    document.body.appendChild(wrap);
    requestAnimationFrame(() => wrap.querySelector("[data-cab-confirm-ok]")?.focus());
  });
}

function renderLogin() {
  const root = document.getElementById("cabinet-root");
  if (!root) return;
  root.innerHTML = `
    <div class="cabinet-root">
      ${renderTopbar(false)}
      <div class="cab-login">
        <div class="cab-login__card">
          <div class="cab-login__logo"><img src="${SITE_LOGO}" alt="Chef Network"></div>
          <p class="cab-login__eyebrow">Личный кабинет</p>
          <h1 class="cab-login__heading">Вход в аккаунт</h1>
          <p class="text-muted" style="margin: 0.5rem 0 1.75rem; font-size: 0.9rem">Введите данные, указанные при регистрации</p>
          <form id="cab-login-form" class="form-stack">
            <div class="form-field">
              <label class="form-label" for="cab-phone">${icon("phone", 14)} Номер телефона</label>
              <input class="form-input" id="cab-phone" name="phone" type="tel" required placeholder="+7 (700) 000-00-00" autocomplete="tel">
            </div>
            <div class="form-field">
              <label class="form-label" for="cab-pw">${icon("lock", 14)} Пароль</label>
              <input class="form-input" id="cab-pw" name="password" type="password" required placeholder="Введите пароль" autocomplete="current-password">
            </div>
            <p class="form-error hidden" id="cab-login-err"></p>
            <button type="submit" class="btn-gold btn-block btn-gold--lg">${iconLabel("user", "Войти", 18)}</button>
          </form>
          <a href="/" class="link-muted" style="margin-top:1rem;display:inline-flex;align-items:center;gap:0.4rem;justify-content:center;width:100%">${icon("arrowLeft", 14)} На главную</a>
        </div>
      </div>
    </div>`;
  bindAllPhoneInputs(root);

  document.getElementById("cab-theme")?.addEventListener("click", () => {
    toggleTheme();
    renderLogin();
  });
  document.getElementById("cab-login-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const err = document.getElementById("cab-login-err");
    const submitBtn = e.target.querySelector("[type=submit]");
    err.classList.add("hidden");
    const pw = String(fd.get("password"));
    if (!pw) {
      err.textContent = "Введите пароль";
      err.classList.remove("hidden");
      return;
    }
    submitBtn.disabled = true;
    try {
      await loginParticipant(String(fd.get("phone")).trim(), pw);
      toast({ title: "С возвращением!", body: "Вход выполнен успешно." });
      renderCabinet(loadSession());
    } catch (ex) {
      err.textContent = ex.message || "Ошибка входа";
      err.classList.remove("hidden");
    } finally {
      submitBtn.disabled = false;
    }
  });
}

function statusInfo(state) {
  if (state.in_public_rating)
    return { icon: "check", label: "Вы в публичном рейтинге", tone: "ok" };
  if (state.has_pending)
    return { icon: "shield", label: "Заявка на рассмотрении", tone: "wait" };
  if (state.can_submit)
    return { icon: "sparkle", label: "Можно подать заявку", tone: "go" };
  return { icon: "user", label: "Уточните статус", tone: "" };
}

function renderCabinet(session) {
  const root = document.getElementById("cabinet-root");
  if (!root) return;
  root.innerHTML = `<div class="cabinet-root">${renderTopbar(true)}<p class="text-muted" style="padding:3rem;text-align:center">Загрузка…</p></div>`;

  fetchCabinetData(session).then((data) => {
    if (!data) {
      clearSession();
      renderLogin();
      return;
    }
    const { profile, state } = data;
    const st = statusInfo(state);
    root.innerHTML = `
      <div class="cabinet-root">
        ${renderTopbar(true)}
        <main class="cab-shell">
          <section class="cab-shell-hero">
            <div class="cab-shell-hero__inner">
              <div class="cab-profile-chip">
                ${
                  profile.avatar_url
                    ? `<img src="${escapeHtml(profile.avatar_url)}" alt="" class="cab-profile-chip__avatar">`
                    : `<img src="${DEFAULT_AVATAR}" alt="${escapeHtml(profile.full_name || "Профиль")}" class="cab-profile-chip__avatar">`
                }
                <div>
                  <strong>${escapeHtml(profile.full_name)}</strong>
                  <p>${escapeHtml(formatKzPhone(profile.phone_number))} · ${escapeHtml(leagueLabel(profile.age_group))}</p>
                </div>
              </div>
            </div>
          </section>
          <div class="cab-shell-body">
            <div class="cab-card">
              <div style="display:flex;align-items:center;gap:0.6rem;margin-bottom:0.5rem">
                <span class="vip-badge vip-badge--sm">${icon(st.icon, 12)}</span>
                <h2 style="margin:0">Статус</h2>
              </div>
              <p>${st.label}</p>
            </div>
            <div class="cab-card">
              <h2 style="display:flex;align-items:center;gap:0.5rem">${icon("user", 18)} Профиль</h2>
              <div class="cab-avatar-editor">
                <img src="${escapeHtml(profile.avatar_url || DEFAULT_AVATAR)}" alt="${escapeHtml(profile.full_name || "Профиль")}" id="cab-avatar-preview">
                <div>
                  <strong>Фото профиля</strong>
                  <p>Загрузите квадратное фото до 5 МБ. Оно появится в рейтинге и кабинете.</p>
                  <input id="cab-avatar-input" type="file" accept="image/*" hidden>
                  <button type="button" class="btn-soft btn-soft--sm" id="cab-avatar-btn">${iconLabel("user", "Ауыстыру", 14)}</button>
                </div>
              </div>
              <form id="cab-profile-form" class="form-stack">
                <div class="form-field">
                  <label class="form-label" for="cab-name">ФИО</label>
                  <input class="cab-inp form-input" id="cab-name" name="full_name" value="${escapeHtml(profile.full_name === "—" ? "" : profile.full_name)}">
                </div>
                <div class="form-field">
                  <label class="form-label" for="cab-profile-phone">${icon("phone", 14)} Номер телефона</label>
                  <input class="cab-inp form-input" id="cab-profile-phone" name="phone" type="tel" data-phone value="${escapeHtml(formatKzPhone(profile.phone_number))}" placeholder="+7 (700) 000-00-00" autocomplete="tel">
                </div>
                <div class="form-field">
                  <label class="form-label" for="cab-profile-league">${icon("trophy", 14)} Лига</label>
                  <select class="cab-inp form-input" id="cab-profile-league" name="age_group">
                    ${LEAGUES.map((l) => `<option value="${l.value}"${l.value === profile.age_group ? " selected" : ""}>${escapeHtml(l.label)}</option>`).join("")}
                  </select>
                </div>
                <button type="submit" class="btn-gold cab-profile-save is-hidden" id="cab-profile-save" disabled>${iconLabel("check", "Сохранить", 16)}</button>
              </form>
            </div>
          </div>
        </main>
      </div>`;

    document.getElementById("cab-theme")?.addEventListener("click", () => {
      toggleTheme();
      renderCabinet(session);
    });
    document.getElementById("cab-logout")?.addEventListener("click", async () => {
      const ok = await cabinetConfirm({
        title: "Кабинеттен шығасыз ба?",
        body: "Қайта кіру үшін телефон нөмірі мен пароль қажет болады.",
        confirmLabel: "Шығу",
        cancelLabel: "Қалу",
        danger: true,
      });
      if (!ok) return;
      clearSession();
      renderLogin();
    });
    bindAllPhoneInputs(root);
    bindProfileDirtyState(document.getElementById("cab-profile-form"), profile);

    document.getElementById("cab-avatar-btn")?.addEventListener("click", () => {
      document.getElementById("cab-avatar-input")?.click();
    });
    document.getElementById("cab-avatar-input")?.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const btn = document.getElementById("cab-avatar-btn");
      const preview = document.getElementById("cab-avatar-preview");
      btn.disabled = true;
      btn.innerHTML = iconLabel("sparkle", "Жүктелуде...", 14);
      try {
        const localUrl = URL.createObjectURL(file);
        if (preview) preview.src = localUrl;
        const result = await uploadProfileAvatar(session, file);
        URL.revokeObjectURL(localUrl);
        if (result.error) {
          toast({ title: "Ошибка", body: result.error });
          if (preview) preview.src = profile.avatar_url || DEFAULT_AVATAR;
          return;
        }
        toast({ title: "Фото обновлено", body: "Аватар успешно сохранён." });
        renderCabinet(loadSession() || session);
      } finally {
        btn.disabled = false;
        btn.innerHTML = iconLabel("user", "Ауыстыру", 14);
        e.target.value = "";
      }
    });

    document.getElementById("cab-profile-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const err = await saveProfile(session, {
        fullName: String(fd.get("full_name")),
        phone: String(fd.get("phone")),
        ageGroup: String(fd.get("age_group")),
      });
      if (err) toast({ title: "Ошибка", body: err });
      else {
        toast({ title: "Сохранено", body: "Профиль обновлён успешно." });
        renderCabinet(loadSession() || session);
      }
    });
  });
}

export function initCabinetPage() {
  const session = loadSession();
  if (session) renderCabinet(session);
  else renderLogin();
}
