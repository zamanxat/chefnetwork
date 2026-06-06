/** Premium VIP SVG icons — әсемделген, иллюстративті жүйе */

const ICONS = {
  // ─── Тема ──────────────────────────────────────────
  sun: `<circle cx="12" cy="12" r="4.5"/><path d="M12 2v3M12 19v3M4.22 4.22l2.12 2.12M17.66 17.66l2.12 2.12M2 12h3M19 12h3M4.22 19.78l2.12-2.12M17.66 6.34l2.12-2.12"/>`,
  moon: `<path d="M21 13.5A9 9 0 1 1 10.5 3a7.5 7.5 0 0 0 10.5 10.5Z"/>`,
  // ─── Әрекет ────────────────────────────────────────
  cart: `<path d="M6 6h15l-1.6 9a2 2 0 0 1-2 1.6H9.2A2 2 0 0 1 7.2 15L6 6Z"/><path d="M6 6 5.2 3H3"/><circle cx="9.5" cy="20" r="1.5"/><circle cx="17" cy="20" r="1.5"/>`,
  menu: `<path d="M4 7h16M4 12h16M4 17h16"/>`,
  close: `<path d="M6 6l12 12M18 6 6 18"/>`,
  arrowLeft: `<path d="M14 6 8 12l6 6"/><path d="M20 12H8"/>`,
  arrowRight: `<path d="M10 6l6 6-6 6"/><path d="M4 12h12"/>`,
  arrowDown: `<path d="M6 9l6 6 6-6"/>`,
  logout: `<path d="M10 6H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h4"/><path d="M14 12H8M18 8l4 4-4 4"/>`,
  plus: `<path d="M12 5v14M5 12h14"/>`,
  minus: `<path d="M5 12h14"/>`,
  edit: `<path d="M12 20h9"/><path d="m16.5 3.5 4 4L8 20H4v-4L16.5 3.5Z"/>`,
  trash: `<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/>`,
  check: `<path d="M5 12.5 10 17.5 19 7.5"/>`,
  search: `<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>`,
  filter: `<path d="M3 5h18M6 12h12M10 19h4"/>`,
  // ─── VIP жетістіктер ───────────────────────────────
  crown: `<path d="M3 9l3.5 8h11L21 9l-5 3-4-7-4 7-5-3Z"/><path d="M6.5 17h11M3 9l1-3M21 9l-1-3"/><circle cx="3" cy="6" r="1" fill="currentColor" stroke="none"/><circle cx="21" cy="6" r="1" fill="currentColor" stroke="none"/><circle cx="12" cy="3" r="1" fill="currentColor" stroke="none"/>`,
  star: `<path d="M12 3.5 14.2 9.2l6 .5-4.5 4 1.4 5.8L12 16.8 6.9 19.5l1.4-5.8-4.5-4 6-.5 2.2-5.7Z"/>`,
  trophy: `<path d="M8 4h8v3a4 4 0 0 1-8 0V4Z"/><path d="M10 17h4M12 13v4"/><path d="M9 21h6"/><path d="M6 4H4a1.5 1.5 0 0 0 1.5 1.5h.5a3 3 0 0 0 3 3M18 4h2a1.5 1.5 0 0 1-1.5 1.5H18a3 3 0 0 1-3 3"/>`,
  medal: `<circle cx="12" cy="14" r="6"/><path d="M9 2l3 6M15 2l-3 6M8 2h8"/><path d="M12 12v4M10 14h4" stroke-width="1.2"/>`,
  diamond: `<path d="M12 3 20 10l-8 11L4 10l8-7Z"/><path d="M4 10h16M9 10l3 11 3-11M9 10l3-7 3 7"/>`,
  shield: `<path d="M12 3 5 6v6c0 5 3 8 7 9 4-1 7-4 7-9V6l-7-3Z"/><path d="m9 12 2.2 2.2L15 10"/>`,
  // ─── Ұсыныстар ─────────────────────────────────────
  chef: `<path d="M12 4c-2.2 0-3.8 1.5-3.8 3.5 0 1 .4 1.9 1.1 2.6"/><path d="M12 4c2.2 0 3.8 1.5 3.8 3.5 0 1-.4 1.9-1.1 2.6"/><path d="M7 9.5c0 3.3 2.2 6 5 6s5-2.7 5-6"/><path d="M8 15.5v5M16 15.5v5M9 20.5h6"/>`,
  knife: `<path d="m3 21 5-5"/><path d="M14 4l6 6-9 4-1-1Z"/>`,
  fire: `<path d="M12 3c2 4 5 5 5 9a5 5 0 0 1-10 0c0-2 1-3.5 2.5-4.5C9 8 10.5 6.5 12 3Z"/><path d="M12 16c1.5 0 2.5-1 2.5-2.5"/>`,
  flame: `<path d="M12 3c1 3 3.5 4.5 3.5 8.5a4 4 0 0 1-7 2.5c-.5-1-.5-2 .3-3"/>`,
  // ─── Байланыс ──────────────────────────────────────
  whatsapp: `<path d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3Z"/><path d="M9.5 8.5c-.5 0-1 .2-1.2 1 0 .8.4 2 1 2.7 1 1.4 2.5 2.5 3.8 3 .6.2 1.5.3 2-.1.5-.4.7-.9.7-1.3 0-.3-.2-.4-.4-.5l-1.5-.7c-.3-.1-.5 0-.7.2l-.5.6c-.7-.3-1.5-1-1.9-1.6l.6-.6c.2-.2.2-.4.1-.6L9.9 9.1c-.1-.4-.3-.6-.4-.6Z"/>`,
  phone: `<path d="M5 4h3l1.5 4-2 1.5a11 11 0 0 0 5 5l1.5-2L18 14v3a2 2 0 0 1-2 2A13 13 0 0 1 3 6a2 2 0 0 1 2-2Z"/>`,
  mail: `<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/>`,
  pin: `<path d="M12 22c-4-5-7-9-7-12a7 7 0 0 1 14 0c0 3-3 7-7 12Z"/><circle cx="12" cy="10" r="2.5"/>`,
  // ─── Профиль ───────────────────────────────────────
  user: `<circle cx="12" cy="8" r="4"/><path d="M4 20c0-4.5 3.5-7 8-7s8 2.5 8 7"/>`,
  userPlus: `<circle cx="9" cy="8" r="4"/><path d="M2 20c0-4 3-7 7-7s7 3 7 7"/><path d="M19 8v6M16 11h6"/>`,
  lock: `<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>`,
  eye: `<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>`,
  eyeOff: `<path d="M3 3l18 18"/><path d="M10.6 6.1A10.9 10.9 0 0 1 12 6c6.5 0 10 6 10 6a13.7 13.7 0 0 1-3.6 4.2"/><path d="M6.6 6.6A14 14 0 0 0 2 12s3.5 6 10 6c1.4 0 2.7-.3 3.9-.7"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>`,
  // ─── Қосымша ───────────────────────────────────────
  sparkle: `<path d="M12 3v6M12 15v6M3 12h6M15 12h6M5.6 5.6l4.2 4.2M14.2 14.2l4.2 4.2M5.6 18.4l4.2-4.2M14.2 9.8l4.2-4.2"/>`,
  bolt: `<path d="M13 3 4 14h6l-1 7 9-11h-6l1-7Z"/>`,
  badge: `<path d="M12 2 9 6 4 7l1 5-3 4 4 2 2 4 4-2 4 2 2-4 4-2-3-4 1-5-5-1-3-4Z"/>`,
  shop: `<path d="M4 8h16l-1 11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 8Z"/><path d="M8 8V5a4 4 0 0 1 8 0v3"/>`,
  list: `<path d="M3 6h2M9 6h12M3 12h2M9 12h12M3 18h2M9 18h12"/>`,
  dashboard: `<rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="5" rx="2"/><rect x="13" y="10" width="8" height="11" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/>`,
  clipboard: `<rect x="7" y="4" width="10" height="3" rx="1.5"/><path d="M9 5.5a1.5 1.5 0 0 1 3 0"/><rect x="5" y="6.5" width="14" height="14" rx="2"/><path d="m9 13 2 2 4-4"/>`,
  chefHat: `<path d="M8 10.5c-2.2 0-3.8-1.5-3.8-3.6 0-2 1.6-3.6 3.8-3.6 1.4 0 2.5.6 3.2 1.7"/><path d="M16 10.5c2.2 0 3.8-1.5 3.8-3.6 0-2-1.6-3.6-3.8-3.6-1.4 0-2.5.6-3.2 1.7"/><path d="M7 10.5h10v4.3a2.8 2.8 0 0 1-2.8 2.8H9.8A2.8 2.8 0 0 1 7 14.8v-4.3Z"/><path d="M9 20.5h6"/>`,
  box: `<path d="M3 8.5 12 3l9 5.5-9 5.5L3 8.5Z"/><path d="M3 8.5V17l9 5 9-5V8.5"/><path d="M12 14v8"/>`,
  grid: `<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>`,
  badgeStar: `<circle cx="12" cy="12" r="9"/><path d="m12 6.8 1.7 3.4 3.7.5-2.7 2.5.7 3.7-3.4-1.8-3.4 1.8.7-3.7-2.7-2.5 3.7-.5L12 6.8Z"/>`,
  image: `<rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="8.5" cy="9" r="1.3"/><path d="m5.5 17 4.3-4.2a1.5 1.5 0 0 1 2.1 0L14 14.8"/><path d="m11.5 17 2.8-2.8a1.5 1.5 0 0 1 2.1 0l2.1 2.1"/>`,
  settings: `<circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0 .1-1l2-1.2-2-3.5-2.3.6a7 7 0 0 0-1.7-1l-.3-2.4h-4l-.3 2.4a7 7 0 0 0-1.7 1L4.9 6.3l-2 3.5 2 1.2a7 7 0 0 0 0 2l-2 1.2 2 3.5 2.3-.6a7 7 0 0 0 1.7 1l.3 2.4h4l.3-2.4a7 7 0 0 0 1.7-1l2.3.6 2-3.5-2-1.2c.1-.3.1-.7.1-1Z"/>`,
  moreHorizontal: `<circle cx="5" cy="12" r="1.8" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.8" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.8" fill="currentColor" stroke="none"/>`,
  // ─── Брендтер ──────────────────────────────────────
  instagram: `<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="0.8" fill="currentColor" stroke="none"/>`,
  telegram: `<path d="m4 11.5 16-7.5-2.5 17-6-4.5-3 3v-5l9-7-10 6Z"/>`,
};

export function icon(name, size = 20) {
  const body = ICONS[name];
  if (!body) return "";
  return `<svg class="cn-icon cn-icon--${name}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

export function iconLabel(name, label, size = 18) {
  return `<span class="cn-icon-label"><span class="cn-icon-label__icon">${icon(name, size)}</span><span class="cn-icon-label__text">${label}</span></span>`;
}

export function vipBadge(iconName = "crown", size = 16) {
  return `<span class="vip-badge" aria-hidden="true">${icon(iconName, size)}</span>`;
}
