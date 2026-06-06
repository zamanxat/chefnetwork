/** HTML-шаблоны страниц (один index.html) */
import { iconLabel, icon } from "./icons.js";

export const HOME_HTML = `
  <div id="hero-root"></div>
  <div class="wrap ad-slot-host"><div data-ad-slot="home_after_hero"></div></div>

  <section id="rating" class="section-pad reveal-on-scroll">
    <div class="wrap">
      <div class="section-head section-head--row">
        <div>
          <span class="badge">${icon("trophy", 12)} Рейтинг</span>
          <h2 class="font-display" style="margin-top:0.5rem">Лучшие повара Казахстана</h2>
          <p>Официальный рейтинг участников турнира по лигам</p>
        </div>
        <a href="/chefs" class="section-head__link">${iconLabel("arrowRight", "Все повара", 16)}</a>
      </div>
      <div id="podium-root"></div>
      <div id="leagues-root" class="leagues-stack"></div>
      <div class="ad-slot-host"><div data-ad-slot="home_after_rating"></div></div>
    </div>
  </section>

  <section id="clients" class="section-pad section-pad--alt reveal-on-scroll">
    <div class="wrap clients-grid">
      <div>
        <span class="badge">${icon("sparkle", 12)} Заказчикам</span>
        <h2 class="font-display clients-title">Профессиональный <em>каталог поваров</em> для бизнеса</h2>
        <p class="text-muted" style="font-size:1.0625rem;line-height:1.65">Найдите лучшего шефа для ресторана, кейтеринга, бренда или частного мероприятия. Все участники прошли отбор и состоят в официальном рейтинге.</p>
        <div class="actions-row">
          <a href="/#rating" class="btn-gold">${iconLabel("trophy", "Открыть рейтинг", 16)}</a>
          <a href="/chefs" class="btn-ghost">${iconLabel("chef", "Каталог поваров", 16)}</a>
        </div>
        <div id="stats-root"></div>
      </div>
      <div class="feature-stack reveal-stagger">
        <article class="feature-card">
          <span class="feature-card__icon">${icon("pin", 22)}</span>
          <h3>По всему Казахстану</h3>
          <p>Шефы из крупных городов и регионов. Удобный фильтр по локации и лигам.</p>
        </article>
        <article class="feature-card">
          <span class="feature-card__icon">${icon("trophy", 22)}</span>
          <h3>Рейтинг и турниры</h3>
          <p>Прозрачные правила соревнований. Очки начисляются по итогам каждого турнира.</p>
        </article>
        <article class="feature-card">
          <span class="feature-card__icon">${icon("whatsapp", 22)}</span>
          <h3>Связь в один клик</h3>
          <p>Прямой WhatsApp шефа из карточки. Без посредников и комиссий.</p>
        </article>
      </div>
    </div>
  </section>

  <div class="wrap ad-slot-host"><div data-ad-slot="home_before_shop"></div></div>

  <section id="shop" class="section-pad reveal-on-scroll">
    <div class="wrap">
      <div class="section-head section-head--row">
        <div>
          <span class="badge">${icon("knife", 12)} Арсенал</span>
          <h2 class="font-display" style="margin-top:0.5rem">Профессиональная экипировка</h2>
          <p>Ножи, наборы и аксессуары для шефа</p>
        </div>
        <a href="/shop" class="section-head__link">${iconLabel("arrowRight", "Весь каталог", 16)}</a>
      </div>
      <div id="shop-root"></div>
    </div>
  </section>`;

export const CHEFS_HTML = `
  <div class="wrap section-pad reveal-on-scroll">
    <div class="section-head">
      <span class="badge">${icon("chef", 12)} Каталог</span>
      <h1 class="font-display" style="margin-top:0.5rem">Повара Казахстана</h1>
      <p>Поиск по имени или выбор по лиге</p>
    </div>
    <div class="chefs-filter-panel">
      <input id="chef-search" class="form-input" type="search" placeholder="Поиск по имени…" autocomplete="off">
      <select id="league-filter" class="form-input"></select>
    </div>
    <div class="ad-slot-host"><div data-ad-slot="chefs_top"></div></div>
    <div id="chefs-grid" class="chefs-grid"></div>
    <div class="ad-slot-host"><div data-ad-slot="chefs_bottom"></div></div>
  </div>`;

export const SHOP_HTML = `
  <div class="wrap section-pad reveal-on-scroll">
    <div class="section-head">
      <span class="badge">${icon("knife", 12)} Шеф-арсенал</span>
      <h1 class="font-display" style="margin-top:0.5rem">Кухонная экипировка</h1>
      <p>Профессиональные инструменты с доставкой</p>
    </div>
    <div id="shop-tabs" class="shop-tabs"></div>
    <div class="ad-slot-host"><div data-ad-slot="shop_top"></div></div>
    <div id="shop-grid" class="product-grid"></div>
    <div class="ad-slot-host"><div data-ad-slot="shop_bottom"></div></div>
  </div>`;

export const CART_HTML = `
  <div class="wrap section-pad section-pad--cart">
    <div id="cart-page-root"></div>
  </div>`;

export const LOGIN_HTML = `<div id="auth-page-root" data-auth-view="login"></div>`;

export const REGISTER_HTML = `<div id="auth-page-root" data-auth-view="register"></div>`;

export const RULES_HTML = `
  <div class="wrap section-pad reveal-on-scroll">
    <div class="rules-wrap">
      <div class="section-head">
        <span class="badge">${icon("shield", 12)} Правила</span>
        <h1 class="font-display rules-title" style="margin-top:0.5rem">Правила участия</h1>
        <p>Принципы рейтинга CHEF NETWORK</p>
      </div>
      <div class="glass-panel rules-panel">
        <p class="text-muted" style="font-size:1.0625rem">Турнир CHEF NETWORK — открытая платформа с прозрачными правилами для всех участников.</p>
        <ul class="rules-list">
          <li>Регистрация осуществляется по номеру телефона с надёжным паролем.</li>
          <li>Участник указывает возрастную лигу при регистрации (Золотая, Серебряная, Бронзовая).</li>
          <li>Очки и место в рейтинге начисляются организаторами по итогам турниров.</li>
          <li>Публичный профиль попадает в рейтинг после модерации организаторами.</li>
          <li>Заказчики связываются с поварами через официальные контакты платформы.</li>
          <li>Платформа не взимает комиссию за заказы между поварами и клиентами.</li>
          <li>В случае нарушения правил профиль может быть скрыт или удалён.</li>
        </ul>
      </div>
    </div>
  </div>`;

export const CABINET_HTML = `<div id="cabinet-root"></div>`;

export const ADMIN_HTML = `<div id="admin-root"></div>`;
