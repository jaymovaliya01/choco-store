const app = document.querySelector("#app");
const page = document.body.dataset.page;
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const isTouch = window.matchMedia("(hover: none), (pointer: coarse)").matches;

let cart = {};
try { cart = JSON.parse(localStorage.getItem("cart2")) || {}; } catch {}

let wishlist = [];
try {
  const rawW = JSON.parse(localStorage.getItem("wishlist") || "[]");
  wishlist = Array.isArray(rawW) ? rawW.map(Number).filter((n) => Number.isInteger(n) && n > 0) : [];
} catch {}

let authToken = "";
let currentUser = null;
try {
  authToken = localStorage.getItem("authToken") || "";
  currentUser = JSON.parse(localStorage.getItem("authUser") || "null");
} catch {}

const userInitials = (name) => String(name || "?")
  .trim()
  .split(/\s+/)
  .slice(0, 2)
  .map((w) => w[0]?.toUpperCase() || "")
  .join("");

function setAuth(token = "", user = null) {
  authToken = token;
  currentUser = user;
  if (token && user) {
    localStorage.setItem("authToken", token);
    localStorage.setItem("authUser", JSON.stringify(user));
  } else {
    localStorage.removeItem("authToken");
    localStorage.removeItem("authUser");
  }
  updateHeaderUser();
}

function updateHeaderUser() {
  const link = document.querySelector("#hdr-user-link");
  if (!link) return;
  if (currentUser) {
    link.classList.add("signed-in");
    link.title = `${currentUser.name} (Account)`;
    link.setAttribute("aria-label", `Account: ${currentUser.name}`);
    link.innerHTML = esc(userInitials(currentUser.name));
  } else {
    link.classList.remove("signed-in");
    link.title = "Sign in / Sign up";
    link.setAttribute("aria-label", "Sign in or sign up");
    link.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/>
    </svg>`;
  }
}

async function authFetch(url, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (authToken) headers.Authorization = `Bearer ${authToken}`;
  const res = await fetch(url, { ...options, headers });
  const text = await res.text();
  let data = {};
  try { data = JSON.parse(text); } catch {
    return {
      ok: false,
      status: res.status,
      error: res.status === 404
        ? "API route not found — restart `node server.js` so new features load."
        : "Server returned an unexpected response.",
    };
  }
  return { ok: res.ok, status: res.status, ...data };
}

let adminToken = "";
try { adminToken = sessionStorage.getItem("adminToken") || ""; } catch {}

async function adminFetch(url, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (adminToken) headers.Authorization = `Bearer ${adminToken}`;
  const res = await fetch(url, { ...options, headers });
  const text = await res.text();
  let data = {};
  try { data = JSON.parse(text); } catch {
    return {
      ok: false,
      status: res.status,
      error: "Admin API not loaded — restart `node server.js`.",
    };
  }
  return { ok: res.ok, status: res.status, ...data };
}

/* ---------- Helpers ---------- */
const esc = (s) => String(s ?? "")
  .replace(/&/g, "&amp;")
  .replace(/</g, "&lt;")
  .replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;");

function buildWhatsAppOrderLink(order, customHeading = "") {
  const digits = String(order.phone || "").replace(/\D/g, "");
  const waPhone = digits.length === 10 ? `91${digits}` : digits;
  const isOnline = /^UPI\b|^Card\b|^Razorpay\b/.test(order.payment || "");
  const trackUrl = `${location.origin}/track.html?id=${encodeURIComponent(order.id)}&phone=${encodeURIComponent(order.phone || "")}`;
  const eta = "2–4 business days";
  const heading = customHeading || "Cocoa Lane — Order Confirmed!";
  const text = [
    `*${heading}*`,
    `Order #${order.id}`,
    `Name: ${order.name}`,
    ``,
    `*Items:*`,
    ...String(order.items || "").split(",").map((x) => `• ${x.trim()}`).filter((x) => x !== "•"),
    ``,
    `*${isOnline ? "Amount Paid" : "Amount Payable"}:* ₹${order.total}${order.discount ? ` (Saved ₹${order.discount})` : ""}`,
    `*Payment:* ${order.payment}`,
    `*Status:* ${order.status || "Order received"}`,
    `*Estimated Delivery:* ${eta}`,
    `*Address:* ${order.address}`,
    ``,
    `Track live: ${trackUrl}`,
  ].join("\n");
  return `https://wa.me/${waPhone}?text=${encodeURIComponent(text)}`;
}

function save() {
  localStorage.setItem("cart2", JSON.stringify(cart));
  const countEl = document.querySelector("#count");
  if (countEl) countEl.textContent = Object.values(cart).reduce((a, b) => a + b, 0);
}

function saveWishlist() {
  wishlist = [...new Set(wishlist)];
  localStorage.setItem("wishlist", JSON.stringify(wishlist));
  const badge = document.querySelector("#wish-count");
  if (badge) {
    badge.textContent = wishlist.length;
    badge.classList.toggle("hidden", wishlist.length === 0);
  }
}

function toggleWishlist(id) {
  const numId = Number(id);
  const exists = wishlist.includes(numId);
  wishlist = exists ? wishlist.filter((x) => x !== numId) : [...wishlist, numId];
  saveWishlist();
  return !exists;
}

const starsHtml = (rating = 0) => {
  const full = Math.round(Number(rating) || 0);
  return `<span class="stars" aria-label="${Number(rating || 0).toFixed(1)} out of 5 stars">${"&#9733;".repeat(full)}${"&#9734;".repeat(Math.max(0, 5 - full))}</span>`;
};

function pulseCart() {
  const target = document.querySelector('header a[href="cart.html"]');
  if (!target || reducedMotion.matches) return;
  target.classList.remove("cart-bump");
  void target.offsetWidth;
  target.classList.add("cart-bump");
}

function flyToCart(sourceEl) {
  const target = document.querySelector('header a[href="cart.html"]');
  if (!sourceEl || !target || reducedMotion.matches) {
    pulseCart();
    return;
  }
  const srcRect = sourceEl.getBoundingClientRect();
  const dstRect = target.getBoundingClientRect();
  const clone = document.createElement("img");
  clone.src = sourceEl.currentSrc || sourceEl.src;
  clone.alt = "";
  clone.className = "flying-img";
  clone.style.left = `${srcRect.left}px`;
  clone.style.top = `${srcRect.top}px`;
  clone.style.width = `${srcRect.width}px`;
  clone.style.height = `${srcRect.height}px`;
  document.body.appendChild(clone);

  const dx = dstRect.left + dstRect.width / 2 - (srcRect.left + srcRect.width / 2);
  const dy = dstRect.top + dstRect.height / 2 - (srcRect.top + srcRect.height / 2);

  const anim = clone.animate(
    [
      { transform: "translate(0, 0) scale(1) rotate(0deg)", opacity: 1, borderRadius: "16px" },
      { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 60}px) scale(0.45) rotate(-8deg)`, opacity: 0.92, borderRadius: "50%" },
      { transform: `translate(${dx}px, ${dy}px) scale(0.12) rotate(12deg)`, opacity: 0.15, borderRadius: "50%" },
    ],
    { duration: 680, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "forwards" }
  );
  anim.onfinish = () => {
    clone.remove();
    pulseCart();
  };
}

const addToCart = (id, sourceImg = null) => {
  cart[id] = Math.min((cart[id] || 0) + 1, 20);
  save();
  flyToCart(sourceImg);
};

const photoSrc = (p) => (p && p.image ? esc(p.image) : `photos/${p.id}.jpg`);
const img = (p, cls = "", eager = true) => `<img class="${cls}" src="${photoSrc(p)}" alt="${esc(p.name)}" ${eager ? 'loading="eager"' : 'loading="lazy"'} decoding="async">`;

async function post(url, body) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let data = {};
  try { data = JSON.parse(text); } catch {
    return {
      ok: false,
      error: res.status === 404
        ? "API route not found — please restart `node server.js` and refresh."
        : "Server returned an unexpected response.",
    };
  }
  return { ok: res.ok, ...data };
}

/* ---------- Top Strip, Boutique Header (with Logo), Scroll State & Footer ---------- */
function setupChrome() {
  if (!document.querySelector(".top-strip")) {
    const strip = document.createElement("div");
    strip.className = "top-strip";
    strip.innerHTML = `Melt-free delivery across India &bull; Use code <a href="offers.html">SWEET10</a> for 10% off`;
    document.body.prepend(strip);
  }

  const header = document.querySelector("header");
  if (header) {
    const existingCount = document.querySelector("#count")?.textContent || "0";
    header.innerHTML = `
      <a class="brand-link" href="index.html" aria-label="Cocoa Lane home">
        <img class="brand-logo-img" src="assets/logo.svg" alt="Cocoa Lane emblem">
        <span class="brand-text">
          <span class="brand-name">Cocoa Lane</span>
          <span class="brand-sub">Artisan Chocolatier</span>
        </span>
      </a>
      <nav class="nav-center" aria-label="Primary">
        <a href="index.html#catalog" data-nav="catalog">Shop All</a>
        <a href="index.html#best-sellers" data-nav="best-sellers">Best Sellers</a>
        <a href="index.html#new-arrivals" data-nav="new-arrivals">New Arrivals</a>
        <a href="offers.html" data-nav="offers" class="${page === "offers" ? "active-link" : ""}">Offers</a>
        <a href="track.html" data-nav="track" class="${page === "track" ? "active-link" : ""}">Track Order</a>
      </nav>
      <div class="nav-utils">
        <button class="icon-btn" id="hdr-search-btn" type="button" aria-label="Search chocolates" title="Search chocolates">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/>
          </svg>
        </button>
        <a class="wish-icon-link ${page === "wishlist" ? "active-link" : ""}" href="wishlist.html" aria-label="Open wishlist" title="Wishlist">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="${page === "wishlist" ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21.2l7.8-7.8 1-1a5.5 5.5 0 0 0 0-7.8z"/>
          </svg>
          <span id="wish-count" class="${wishlist.length ? "" : "hidden"}">${wishlist.length}</span>
        </a>
        <a class="user-icon-link ${page === "account" ? "active-link" : ""}" id="hdr-user-link" href="account.html" aria-label="Sign in or sign up" title="Account"></a>
        <a class="cart-icon-link" href="cart.html" aria-label="Open cart" title="Cart">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/>
            <path d="M2.5 3.5h3l2.2 11a2 2 0 0 0 2 1.6h8.8a2 2 0 0 0 1.9-1.5L22 7H6.2"/>
          </svg>
          <span id="count">${esc(existingCount)}</span>
        </a>
      </div>`;

    const searchBtn = header.querySelector("#hdr-search-btn");
    if (searchBtn) {
      searchBtn.onclick = () => {
        const s = document.querySelector("#search");
        if (s) {
          s.scrollIntoView({ behavior: reducedMotion.matches ? "auto" : "smooth", block: "center" });
          setTimeout(() => s.focus(), 250);
        } else {
          location.href = "index.html#catalog";
        }
      };
    }

    const onScroll = () => header.classList.toggle("scrolled", window.scrollY > 18);
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    updateHeaderUser();

    /* Dynamic active link highlight for home sections & clicks */
    const setActiveNav = (key) => {
      header.querySelectorAll(".nav-center a").forEach((a) => {
        a.classList.toggle("active-link", a.dataset.nav === key);
      });
    };

    if (page === "index") {
      if ("scrollRestoration" in history) history.scrollRestoration = "manual";
      /* Always clear any stale #hash on open/refresh so F5 stays at the top hero */
      if (location.hash) {
        history.replaceState(null, "", location.pathname + location.search);
      }
      setActiveNav("");
      window.scrollTo({ top: 0, behavior: "auto" });

      /* Clicking the Cocoa Lane logo always returns to the very top hero */
      const logoLink = header.querySelector(".brand-link");
      if (logoLink) {
        logoLink.addEventListener("click", (e) => {
          e.preventDefault();
          setActiveNav("");
          window.scrollTo({ top: 0, behavior: reducedMotion.matches ? "auto" : "smooth" });
        });
      }

      let clickLockUntil = 0;
      header.querySelectorAll('.nav-center a[href^="index.html#"]').forEach((link) => {
        link.addEventListener("click", (e) => {
          const targetId = link.dataset.nav;
          const sec = document.getElementById(targetId);
          setActiveNav(targetId);
          clickLockUntil = Date.now() + 850;
          if (sec) {
            e.preventDefault();
            sec.scrollIntoView({ behavior: reducedMotion.matches ? "auto" : "smooth", block: "start" });
          }
        });
      });

      const onSpy = () => {
        if (Date.now() < clickLockUntil) return;
        if (window.scrollY < 260) {
          setActiveNav("");
          return;
        }
        const ids = ["best-sellers", "new-arrivals", "catalog"];
        let active = "";
        const marker = window.scrollY + 180;
        for (const id of ids) {
          const el = document.getElementById(id);
          if (el && el.offsetTop <= marker) active = id;
        }
        setActiveNav(active);
      };
      window.addEventListener("scroll", onSpy, { passive: true });
    }
  }
  if (!document.querySelector(".site-footer")) {
    const year = new Date().getFullYear();
    const footer = document.createElement("footer");
    footer.className = "site-footer glass-panel";
    footer.innerHTML = `<div class="footer-top">
        <div class="footer-brand" style="display:flex;align-items:center;gap:0.75rem">
          <img class="brand-logo-img" src="assets/logo.svg" alt="" style="width:40px;height:40px">
          <div style="display:grid">
            <b>Cocoa Lane</b>
            <span>Small-batch handcrafted chocolates &bull; Use code <strong style="color:var(--gold)">SWEET10</strong> for 10% off</span>
          </div>
        </div>
        <div class="footer-links">
          <a href="index.html">Shop</a>
          <a href="wishlist.html">Wishlist</a>
          <a href="account.html">Account</a>
          <a href="offers.html">Offers</a>
          <a href="track.html">Track Order</a>
          <a href="cart.html">Cart</a>
          <a href="admin.html">Admin</a>
        </div>
      </div>
      <div class="footer-pay-row">
        <div class="pay-badges" aria-label="Accepted cards">
          <span class="pay-badge-label">Cards</span>
          <span class="pay-badge">Visa</span>
          <span class="pay-badge">Mastercard</span>
          <span class="pay-badge">RuPay</span>
        </div>
        <div class="pay-badges" aria-label="Accepted UPI apps">
          <span class="pay-badge-label">UPI Apps</span>
          <span class="pay-badge upi">GPay</span>
          <span class="pay-badge upi">PhonePe</span>
          <span class="pay-badge upi">Paytm</span>
          <span class="pay-badge upi">BHIM</span>
          <span class="pay-badge cod">Cash on Delivery</span>
        </div>
      </div>
      <div class="footer-bottom">
        <span>&copy; ${year} Choco Store (Cocoa Lane). All rights reserved. License: MIT / Demo Store Use.</span>
        <span style="display:inline-flex;align-items:center;gap:0.75rem;flex-wrap:wrap;justify-content:center">
          <button id="pwa-install-btn" class="btn-ghost btn-sm" type="button" style="display:none">Install App</button>
          <span>Crafted by <strong>Choco Store</strong></span>
        </span>
      </div>`;
    document.body.appendChild(footer);
  }
}

/* ---------- Luxury Toast Notifications ---------- */
let toastWrap = null;
function showToast(text, linkHref = "", linkLabel = "") {
  if (!toastWrap) {
    toastWrap = document.createElement("div");
    toastWrap.className = "toast-wrap";
    toastWrap.setAttribute("role", "status");
    toastWrap.setAttribute("aria-live", "polite");
    document.body.appendChild(toastWrap);
  }
  const el = document.createElement("div");
  el.className = "toast";
  el.innerHTML = `<span>${esc(text)}</span>${linkHref ? `<a href="${esc(linkHref)}">${esc(linkLabel)}</a>` : ""}`;
  toastWrap.appendChild(el);
  while (toastWrap.children.length > 2) toastWrap.firstChild.remove();
  setTimeout(() => {
    el.classList.add("out");
    setTimeout(() => el.remove(), 290);
  }, 2400);
}

/* ---------- Cinematic Scroll Progress Bar & Back-to-Top Button ---------- */
function setupCinematicScroll() {
  if (!document.querySelector(".scroll-progress")) {
    const barWrap = document.createElement("div");
    barWrap.className = "scroll-progress";
    barWrap.setAttribute("aria-hidden", "true");
    barWrap.innerHTML = `<div class="scroll-progress-bar" id="scroll-progress-bar"></div>`;
    document.body.prepend(barWrap);
  }

  let topBtn = document.querySelector("#to-top-btn");
  if (!topBtn) {
    topBtn = document.createElement("button");
    topBtn.id = "to-top-btn";
    topBtn.className = "to-top-btn";
    topBtn.type = "button";
    topBtn.setAttribute("aria-label", "Back to top");
    topBtn.title = "Back to top";
    topBtn.innerHTML = "&#8593;";
    topBtn.onclick = () => window.scrollTo({ top: 0, behavior: reducedMotion.matches ? "auto" : "smooth" });
    document.body.appendChild(topBtn);
  }

  const bar = document.querySelector("#scroll-progress-bar");
  let ticking = false;
  const update = () => {
    ticking = false;
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const pct = Math.min(100, Math.max(0, (window.scrollY / max) * 100));
    if (bar) bar.style.width = `${pct.toFixed(2)}%`;
    topBtn.classList.toggle("show", window.scrollY > 420);

    /* Subtle hero depth parallax on desktop while hero is visible */
    if (!reducedMotion.matches && !isTouch && window.scrollY < 860) {
      const heroImg = document.querySelector(".ed-hero-slide.active .ed-hero-bg");
      if (heroImg) {
        const shift = window.scrollY * 0.09;
        heroImg.style.transform = `translate3d(0, ${shift.toFixed(1)}px, 0) scale(1.04)`;
      }
      document.querySelectorAll(".ed-hero-slide.active .ed-float-stage").forEach((st) => {
        st.style.transform = `translate3d(0, ${(window.scrollY * -0.11).toFixed(1)}px, 0)`;
      });
    }
  };

  window.addEventListener("scroll", () => {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(update);
    }
  }, { passive: true });
  update();
}

/* ---------- PWA Service Worker & Install Prompt ---------- */
function setupPWA() {
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }
  let deferredPrompt = null;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
    const btn = document.querySelector("#pwa-install-btn");
    if (!btn) return;
    btn.style.display = "inline-flex";
    btn.onclick = async () => {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      deferredPrompt = null;
      btn.style.display = "none";
    };
  });
}

/* ---------- Scroll Reveal (IntersectionObserver) ---------- */
let revealObserver;
function observeReveals(root = app) {
  const els = root.querySelectorAll(".reveal");
  if (!els.length) return;
  if (reducedMotion.matches || !("IntersectionObserver" in window)) {
    els.forEach((el) => el.classList.add("revealed"));
    return;
  }
  if (revealObserver) revealObserver.disconnect();
  revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("revealed");
          revealObserver.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.01, rootMargin: "220px 0px 220px 0px" }
  );
  els.forEach((el) => revealObserver.observe(el));
}

/* ---------- 3D Card Tilt with Specular Glass Glare ---------- */
function attachTilt(el) {
  if (isTouch || reducedMotion.matches) return;
  let raf = 0;
  el.addEventListener("pointermove", (e) => {
    if (reducedMotion.matches) return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const rx = (0.5 - py) * 11;
      const ry = (px - 0.5) * 13;
      el.classList.add("tilting");
      el.style.setProperty("--gx", `${px * 100}%`);
      el.style.setProperty("--gy", `${py * 100}%`);
      el.style.transform = `perspective(900px) rotateX(${rx}deg) rotateY(${ry}deg) translateY(-4px)`;
    });
  });
  el.addEventListener("pointerleave", () => {
    cancelAnimationFrame(raf);
    el.classList.remove("tilting");
    el.style.transform = "";
  });
}

/* ---------- Reusable Product Card ---------- */
function productCardHtml(p, index = 0, tag = "") {
  const off = p.mrp > p.price ? Math.round((1 - p.price / p.mrp) * 100) : 0;
  const delay = Math.min(index * 15, 90);
  const isSaved = wishlist.includes(Number(p.id));
  const tagHtml = tag === "best"
    ? `<span class="tag-pill-badge tag-best">Best Seller</span>`
    : tag === "new"
      ? `<span class="tag-pill-badge tag-new">New</span>`
      : "";
  const ratingHtml = p.review_count > 0
    ? `<div class="rating-line">${starsHtml(p.rating_avg)}<span>${Number(p.rating_avg).toFixed(1)} (${p.review_count})</span></div>`
    : "";
  return `<article class="card reveal" style="--delay:${delay}ms">
    <div class="card-media">
      <a class="card-link" href="product.html?id=${p.id}">
        ${off ? `<span class="discount-badge">${off}% OFF</span>` : ""}
        ${tagHtml}
        ${img(p)}
      </a>
      <button class="wish-btn ${isSaved ? "saved" : ""}" type="button" data-wish="${p.id}" aria-label="${isSaved ? "Remove from wishlist" : "Add to wishlist"}" title="${isSaved ? "Remove from wishlist" : "Save to wishlist"}">${isSaved ? "&#10084;" : "&#9825;"}</button>
    </div>
    <a class="card-link" href="product.html?id=${p.id}">
      <span class="cat-tag">${esc(p.category)}</span>
      <h3>${esc(p.name)}</h3>
      ${ratingHtml}
    </a>
    <div class="card-foot">
      <div class="price-row"><b>₹${p.price}</b>${off ? `<s>₹${p.mrp}</s>` : ""}</div>
      <button class="btn-sm" data-add="${p.id}" type="button">Add</button>
    </div>
  </article>`;
}

function wireProductCards(container, onAfterAdd = null, onWishChange = null) {
  container.querySelectorAll(".card").forEach(attachTilt);
  container.querySelectorAll("[data-add]").forEach((btn) => {
    btn.onclick = () => {
      const card = btn.closest(".card");
      const cardImg = card.querySelector("img");
      const title = card.querySelector("h3")?.textContent || "Chocolate";
      addToCart(Number(btn.dataset.add), cardImg);
      showToast(`Added ${title} to cart`, "cart.html", "View Cart →");
      const prev = btn.textContent;
      btn.textContent = "Added";
      setTimeout(() => {
        btn.textContent = prev;
        if (onAfterAdd) onAfterAdd();
      }, 650);
    };
  });
  container.querySelectorAll("[data-wish]").forEach((btn) => {
    btn.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const pid = Number(btn.dataset.wish);
      const saved = toggleWishlist(pid);
      /* Sync every matching heart button currently visible on screen */
      document.querySelectorAll(`[data-wish="${pid}"]`).forEach((b) => {
        b.classList.toggle("saved", saved);
        b.innerHTML = saved ? "&#10084;" : "&#9825;";
        b.setAttribute("aria-label", saved ? "Remove from wishlist" : "Add to wishlist");
        b.title = saved ? "Remove from wishlist" : "Save to wishlist";
      });
      showToast(saved ? "Saved to your wishlist" : "Removed from wishlist", saved ? "wishlist.html" : "", saved ? "Wishlist →" : "");
      if (onWishChange) onWishChange(pid, saved);
    };
  });
}

/* ---------- Sliding Offer Banner Component ---------- */
function offerBanner() {
  const items = `
    <span><span class="offer-pill">SWEET10</span> Get 10% off every order at checkout</span>
    <span>Handcrafted Belgian-style artisanal chocolates</span>
    <span>Fresh small-batch truffles, pralines &amp; dark bars</span>
    <span>Live order tracking &amp; cash on delivery available</span>
  `;
  return `<a class="offer-banner" href="offers.html" aria-label="Use code SWEET10 for 10% off">
    <div class="offer-track">
      <div class="offer-group">${items}</div>
      <div class="offer-group" aria-hidden="true">${items}</div>
    </div>
  </a>`;
}

/* ---------- Page Views ---------- */
const views = {
  index(products) {
    const byIds = (ids, fallback) => {
      const found = ids.map((id) => products.find((p) => p.id === id)).filter(Boolean);
      return found.length >= 4 ? found : fallback;
    };

    const bestSellers = byIds([27, 21, 14, 16, 20, 1], products.slice(0, 6));
    const newArrivals = byIds([14, 16, 21, 20, 1, 27, 25], products.slice(0, 7));

    const heroSlides = [
      {
        bg: products.find((x) => x.id === 16) || products[0],
        f1: products.find((x) => x.id === 14) || products[1] || products[0],
        f2: products.find((x) => x.id === 21) || products[2] || products[0],
        f3: products.find((x) => x.id === 27) || products[0],
        eyebrow: "Artisan Small-Batch Chocolatier",
        line1: "A little wild.",
        line2: "A lot of",
        italic: "wonder.",
        sub: "Extraordinary cacao, roasted in small batches and crafted to melt slowly.",
        cta: "Explore Collection",
        target: "#catalog",
      },
      {
        bg: products.find((x) => x.id === 27) || products[0],
        f1: products.find((x) => x.id === 20) || products[1] || products[0],
        f2: products.find((x) => x.id === 25) || products[2] || products[0],
        f3: products.find((x) => x.id === 1) || products[0],
        eyebrow: "Tempered With Care • Code SWEET10",
        line1: "A fine break.",
        line2: "A full",
        italic: "feeling.",
        sub: "Hand-tempered dark bars, velvet truffles, and nut pralines packed melt-free.",
        cta: "Build Your 3-Bar Box",
        target: "#build-box",
      },
      {
        bg: products.find((x) => x.id === 14) || products[0],
        f1: products.find((x) => x.id === 16) || products[0],
        f2: products.find((x) => x.id === 19) || products[1] || products[0],
        f3: products.find((x) => x.id === 22) || products[0],
        eyebrow: "Freshly Packed Across India",
        line1: "Pure cacao.",
        line2: "Pure",
        italic: "indulgence.",
        sub: "No artificial wax — just satin snap, toasted nuts, and rich lingering aroma.",
        cta: "See Favourites",
        target: "#best-sellers",
      },
    ].filter((s) => s.bg);

    const spotlights = [
      {
        p: products.find((x) => x.id === 16) || products[0],
        bg: "#ebd9c5",
        num: "01",
        sub: "Deep Roasted Cacao",
        notes: ["70% rich dark snap", "Warm roasted cocoa", "Silky long finish"],
        pair: "Lovely with espresso or chai.",
      },
      {
        p: products.find((x) => x.id === 21) || products[1] || products[0],
        bg: "#eed6de",
        num: "02",
        sub: "Hand-Rolled Ganache",
        notes: ["Velvet truffle center", "Crisp artisan toppings", "Melt-on-tongue richness"],
        pair: "Lovely for gifting & celebrations.",
      },
      {
        p: products.find((x) => x.id === 14) || products[2] || products[0],
        bg: "#efe4c2",
        num: "03",
        sub: "Toasted Nut Selection",
        notes: ["Crunchy roasted almonds", "Balanced sweet cream", "Golden caramelized aroma"],
        pair: "Lovely with roasted coffee.",
      },
      {
        p: products.find((x) => x.id === 20) || products[3] || products[0],
        bg: "#d9e3da",
        num: "04",
        sub: "Silky Praline Shells",
        notes: ["Delicate nut praline", "Smooth cocoa butter", "Clean aromatic finish"],
        pair: "Lovely with sparkling water.",
      },
    ].filter((s) => s.p);

    const archTints = ["#efe3bf", "#ebd8d0", "#eed8e0", "#d7e3dd", "#d9e2ec", "#f0dec8", "#e2dbed"];
    const boxChoices = products.slice(0, 8);
    let boxSelection = [];

    const chapters = [
      {
        num: "01",
        tab: "01 Select & roast",
        title: "Begin with character.",
        copy: "Great chocolate starts long before the first bite. Our cacao beans are chosen for their deep aroma, then gently roasted to awaken warm nutty and dark-fruit notes.",
        img: products.find((x) => x.id === 16) || products[0],
      },
      {
        num: "02",
        tab: "02 Grind & conche",
        title: "Patience creates silk.",
        copy: "Slow stone grinding transforms roasted nibs into mirror-smooth chocolate liquor — eliminating grit until every spoonful glides across your palate effortlessly.",
        img: products.find((x) => x.id === 21) || products[1] || products[0],
      },
      {
        num: "03",
        tab: "03 Temper & mould",
        title: "The unmistakable snap.",
        copy: "Careful temperature tempering locks cocoa butter crystals into alignment, delivering that crisp break, luminous satin sheen, and slow lingering melt.",
        img: products.find((x) => x.id === 14) || products[2] || products[0],
      },
      {
        num: "04",
        tab: "04 Wrap & savour",
        title: "Sealed for the moment.",
        copy: "Every box is packed fresh to order inside insulated, melt-free protection — arriving intact, fragrant, and ready to unwrap like a true gift.",
        img: products.find((x) => x.id === 27) || products[0],
      },
    ];

    const heroHtml = `<section class="ed-hero" id="ed-hero" aria-label="Featured chocolates">
      ${heroSlides.map((s, i) => `<div class="ed-hero-slide ${i === 0 ? "active" : ""}">
        <img class="ed-hero-bg" src="${photoSrc(s.bg)}" alt="${esc(s.bg.name)}" loading="eager" decoding="async" ${i === 0 ? 'fetchpriority="high"' : ""}>
        <div class="ed-hero-scrim"></div>
        <div class="ed-float-stage" aria-hidden="true">
          <div class="ed-float-card ed-f1"><img src="${photoSrc(s.f1)}" alt="" loading="eager" decoding="async"></div>
          <div class="ed-float-card ed-f2"><img src="${photoSrc(s.f2)}" alt="" loading="eager" decoding="async"></div>
          <div class="ed-float-card ed-f3"><img src="${photoSrc(s.f3)}" alt="" loading="eager" decoding="async"></div>
        </div>
        <div class="ed-hero-inner">
          <div class="ed-hero-copy">
            <span class="ed-eyebrow-dark">${esc(s.eyebrow)}</span>
            <h1 class="ed-display">${esc(s.line1)}<br>${esc(s.line2)} <em>${esc(s.italic)}</em></h1>
            <p class="ed-hero-sub">${esc(s.sub)}</p>
            <div class="ed-hero-actions">
              <a class="ed-btn-light" href="${s.target}">${esc(s.cta)} &rarr;</a>
              <a class="ed-btn-outline-light" href="#best-sellers">Taste Favourites</a>
            </div>
          </div>
          <div class="ed-hero-ctrl">
            <button type="button" class="ed-circle-btn" data-hdir="-1" aria-label="Previous slide">&larr;</button>
            <span class="ed-slide-count" id="ed-hero-count">01 / 0${heroSlides.length}</span>
            <button type="button" class="ed-circle-btn" data-hdir="1" aria-label="Next slide">&rarr;</button>
          </div>
        </div>
      </div>`).join("")}
    </section>`;

    app.innerHTML = `${heroHtml}

      <!-- Section 01: Interactive Spotlight Flavor Showcase -->
      <section class="ed-band" id="best-sellers">
        <div class="ed-container">
          <span class="ed-eyebrow">01 / The Favourites</span>
          <h2 class="ed-title">First taste. <em>Lasting love.</em></h2>
          <div class="spot-grid" id="spot-stage"></div>
          <div class="spot-tabs" id="spot-tabs">
            ${spotlights.map((s, i) => `<button type="button" class="spot-tab ${i === 0 ? "active" : ""}" data-spot="${i}">
              <span style="opacity:0.55">${s.num}</span><span>${esc(s.p.name)}</span>
            </button>`).join("")}
          </div>
        </div>
      </section>

      <!-- Section 02: Asymmetric Arch-Card Collection -->
      <section class="ed-band ed-band-alt" id="new-arrivals">
        <div class="ed-container">
          <div class="arch-head">
            <div>
              <span class="ed-eyebrow">02 / Signature Personalities</span>
              <h2 class="ed-title">Find your <em>kind of dark.</em></h2>
            </div>
            <a class="ed-outline-btn" href="#catalog">Shop All ${products.length} &rarr;</a>
          </div>
          <div class="arch-grid" id="arch-grid">
            ${newArrivals.slice(0, 7).map((p, i) => {
              const off = p.mrp > p.price ? Math.round((1 - p.price / p.mrp) * 100) : 0;
              return `<article class="arch-card ${i === 0 ? "is-featured" : ""} reveal" style="--arch-bg:${archTints[i % archTints.length]}">
                <a href="product.html?id=${p.id}" style="display:block">
                  <div class="arch-media">
                    ${img(p)}
                  </div>
                </a>
                <div class="arch-meta">
                  <span class="arch-cat">${esc(p.category)}${off ? ` &bull; ${off}% OFF` : ""}</span>
                  <h3><a href="product.html?id=${p.id}">${esc(p.name)}</a></h3>
                  <div class="arch-foot">
                    <div class="arch-price">₹${p.price}${off ? `<s>₹${p.mrp}</s>` : ""}</div>
                    <button type="button" class="arch-add-btn" data-arch-add="${p.id}" aria-label="Add ${esc(p.name)} to cart" title="Add to cart">+</button>
                  </div>
                </div>
              </article>`;
            }).join("")}
          </div>
        </div>
      </section>

      <!-- Section 03: Build Your Own 3-Bar Tasting Box -->
      <section class="ed-band" id="build-box">
        <div class="ed-container">
          <div class="arch-head" style="margin-bottom:0.5rem">
            <div>
              <span class="ed-eyebrow">03 / Build Your Edition</span>
              <h2 class="ed-title">Entirely <em>you.</em></h2>
            </div>
            <p class="ed-muted" style="max-width:340px;font-size:0.94rem">Follow a craving. Pick any <b>3 chocolates</b> and save <b>10% automatically</b> with code <b>SWEET10</b>.</p>
          </div>
          <div class="box-builder-grid">
            <div class="box-pick-grid" id="box-pick-grid"></div>
            <aside class="box-frame-card" id="box-frame-card"></aside>
          </div>
        </div>
      </section>

      <!-- Section 04: Interactive 4-Chapter Craft Story -->
      <section class="ed-band ed-band-alt" id="our-craft">
        <div class="ed-container">
          <span class="ed-eyebrow">04 / The Art of Taking Time</span>
          <h2 class="ed-title">Nothing rushed. <em>Nothing ordinary.</em></h2>
          <div class="chapter-tabs" id="chapter-tabs">
            ${chapters.map((c, i) => `<button type="button" class="chapter-tab ${i === 0 ? "active" : ""}" data-ch="${i}">
              <span>${esc(c.tab)}</span><span>&#8599;</span>
            </button>`).join("")}
          </div>
          <div id="chapter-stage"></div>
          <div class="metrics-row">
            <div class="metric-cell"><strong>85%</strong><span>Cacao in our deepest dark</span></div>
            <div class="metric-cell"><strong>Bean <em>to bar</em></strong><span>Small-batch crafted fresh</span></div>
            <div class="metric-cell"><strong>100g</strong><span>Generous tasting bars &amp; boxes</span></div>
          </div>
        </div>
      </section>

      <!-- Full Searchable, Filterable & Sortable Collection -->
      <section class="ed-band" id="catalog">
        <div class="ed-container">
          <div class="section-head" style="margin-bottom:0.85rem">
            <div>
              <span class="ed-eyebrow">Full Collection</span>
              <h2 class="ed-title" style="font-size:clamp(2rem,3.6vw,3.1rem)">All Chocolates <em>(${products.length})</em></h2>
              <p class="ed-muted">Filter by flavor, sort by price or rating, or search across our entire box.</p>
            </div>
          </div>

          <div class="catalog-controls glass-panel">
            <div class="controls-top">
              <div class="search-wrap">
                <input id="search" type="search" placeholder="Search: dark bar, truffle, almond..." aria-label="Search chocolates">
                <button id="search-clear" class="search-clear hidden" type="button" aria-label="Clear search">&times;</button>
              </div>
              <div class="sort-wrap">
                <label for="sort-select">Sort by</label>
                <select id="sort-select" class="sort-select" aria-label="Sort chocolates">
                  <option value="featured">Featured</option>
                  <option value="rating">Highest Rated</option>
                  <option value="price-asc">Price: Low to High</option>
                  <option value="price-desc">Price: High to Low</option>
                  <option value="discount">Biggest Discount</option>
                  <option value="name-asc">Name: A to Z</option>
                </select>
              </div>
            </div>
            <div class="cat-chips" id="cat-chips" role="group" aria-label="Filter by category"></div>
          </div>

          <div class="results-meta">
            <span id="results-count">Showing ${products.length} of ${products.length} chocolates</span>
            <button id="reset-filters" class="reset-link hidden" type="button">Reset filters</button>
          </div>

          <div class="grid" id="catalog-grid"></div>
        </div>
      </section>

      <!-- Section 05: FAQ Accordion -->
      <section class="ed-band ed-band-alt" id="faq">
        <div class="ed-container" style="text-align:center">
          <span class="ed-eyebrow">05 / Good to Know</span>
          <h2 class="ed-title">A few little <em>answers.</em></h2>
          <div class="faq-list" style="text-align:left">
            <details class="faq-item" open>
              <summary>How do you keep chocolates from melting during delivery?</summary>
              <p>Every order is sealed inside insulated, melt-free packaging so your bars, pralines, and truffles arrive glossy, firm, and fresh across India.</p>
            </details>
            <details class="faq-item">
              <summary>How does the 10% SWEET10 discount work?</summary>
              <p>Build any 3-bar tasting box above or enter code <b>SWEET10</b> inside your cart or checkout to instantly take 10% off your entire order.</p>
            </details>
            <details class="faq-item">
              <summary>Which payment methods are supported?</summary>
              <p>We support Razorpay (UPI, Visa, Mastercard, RuPay, Netbanking), UPI Apps (GPay, PhonePe, Paytm, BHIM), Debit/Credit Cards, and Cash on Delivery.</p>
            </details>
            <details class="faq-item">
              <summary>How can I track where my order is?</summary>
              <p>Save your Order #ID after checkout and open <b>Track Order</b> anytime — or sign into your <b>Account</b> to view every order with one tap.</p>
            </details>
          </div>
        </div>
      </section>`;

    /* ---- Hero Slider Logic ---- */
    const heroEl = app.querySelector("#ed-hero");
    const heroSlideEls = heroEl.querySelectorAll(".ed-hero-slide");
    let heroIdx = 0;
    let heroTimer = null;
    const showHero = (next) => {
      heroIdx = (next + heroSlideEls.length) % heroSlideEls.length;
      heroSlideEls.forEach((s, i) => {
        s.classList.toggle("active", i === heroIdx);
        const cnt = s.querySelector(".ed-slide-count");
        if (cnt) cnt.textContent = `0${heroIdx + 1} / 0${heroSlideEls.length}`;
      });
    };
    const startHero = () => {
      if (reducedMotion.matches || heroTimer) return;
      heroTimer = setInterval(() => showHero(heroIdx + 1), 6200);
    };
    const stopHero = () => { if (heroTimer) { clearInterval(heroTimer); heroTimer = null; } };
    heroEl.querySelectorAll("[data-hdir]").forEach((b) => {
      b.onclick = () => { stopHero(); showHero(heroIdx + Number(b.dataset.hdir)); startHero(); };
    });
    heroEl.addEventListener("pointerenter", stopHero);
    heroEl.addEventListener("pointerleave", startHero);
    startHero();

    /* ---- Section 01: Spotlight Showcase Logic ---- */
    const spotStage = app.querySelector("#spot-stage");
    const spotTabs = app.querySelectorAll(".spot-tab");
    let spotIdx = 0;
    const renderSpot = (idx) => {
      spotIdx = (idx + spotlights.length) % spotlights.length;
      const s = spotlights[spotIdx];
      spotTabs.forEach((t, i) => t.classList.toggle("active", i === spotIdx));
      spotStage.innerHTML = `
        <div class="spot-left">
          <span class="ed-eyebrow">${esc(s.p.category)} &bull; ${esc(s.sub)}</span>
          <h3>${esc(s.p.name)}</h3>
          <p>${esc(s.p.info || "Handcrafted small-batch chocolate with deep roasted aroma.")}</p>
          <div style="display:flex;gap:0.65rem;flex-wrap:wrap;align-items:center">
            <button type="button" class="ed-dark-btn" id="spot-add">Add &bull; ₹${s.p.price}</button>
            <a class="ed-outline-btn" href="product.html?id=${s.p.id}">View Details</a>
          </div>
          <div class="spot-nav-row">
            <button type="button" class="spot-arrow" data-sdir="-1" aria-label="Previous favourite">&larr;</button>
            <span style="font-size:0.84rem;font-weight:700;color:#6b5348">${s.num} / 0${spotlights.length}</span>
            <button type="button" class="spot-arrow" data-sdir="1" aria-label="Next favourite">&rarr;</button>
          </div>
        </div>
        <div class="spot-center">
          <div class="spot-halo" style="--spot-bg:${s.bg}">
            <span class="spot-big-num">${s.num}</span>
            <a href="product.html?id=${s.p.id}" class="spot-photo-3d">
              <img src="${photoSrc(s.p)}" alt="${esc(s.p.name)}" id="spot-img" loading="eager" decoding="async">
            </a>
          </div>
        </div>
        <div class="spot-notes">
          <h4>The Tasting Notes</h4>
          <ul>${s.notes.map((n) => `<li>&mdash; ${esc(n)}</li>`).join("")}</ul>
          <p class="spot-pairing">${esc(s.pair)}</p>
        </div>`;
      spotStage.querySelectorAll("[data-sdir]").forEach((b) => {
        b.onclick = () => renderSpot(spotIdx + Number(b.dataset.sdir));
      });
      spotStage.querySelector("#spot-add").onclick = () => {
        addToCart(s.p.id, spotStage.querySelector("#spot-img"));
        showToast(`Added ${s.p.name} to cart`, "cart.html", "View Cart →");
      };
    };
    spotTabs.forEach((t) => { t.onclick = () => renderSpot(Number(t.dataset.spot)); });
    renderSpot(0);

    /* ---- Section 02: Arch Card Quick Add ---- */
    app.querySelectorAll("[data-arch-add]").forEach((btn) => {
      btn.onclick = () => {
        const pid = Number(btn.dataset.archAdd);
        const prod = products.find((x) => x.id === pid);
        const cardImg = btn.closest(".arch-card")?.querySelector("img");
        addToCart(pid, cardImg);
        showToast(`Added ${prod?.name || "chocolate"} to cart`, "cart.html", "View Cart →");
      };
    });

    /* ---- Section 03: Build Your Own 3-Bar Box (with Flying In & Out Animation) ---- */
    const pickGrid = app.querySelector("#box-pick-grid");
    const boxFrame = app.querySelector("#box-frame-card");

    const flyBoxPhoto = (fromEl, toEl, srcUrl, onFinish) => {
      if (!fromEl || !toEl || reducedMotion.matches) {
        onFinish();
        return;
      }
      const r1 = fromEl.getBoundingClientRect();
      const r2 = toEl.getBoundingClientRect();
      const ghost = document.createElement("img");
      ghost.src = srcUrl;
      ghost.alt = "";
      ghost.className = "flying-box-img";
      ghost.style.left = `${r1.left}px`;
      ghost.style.top = `${r1.top}px`;
      ghost.style.width = `${r1.width}px`;
      ghost.style.height = `${r1.height}px`;
      document.body.appendChild(ghost);

      const dx = (r2.left + r2.width / 2) - (r1.left + r1.width / 2);
      const dy = (r2.top + r2.height / 2) - (r1.top + r1.height / 2);
      const sx = Math.max(0.35, r2.width / Math.max(1, r1.width));
      const sy = Math.max(0.35, r2.height / Math.max(1, r1.height));

      const anim = ghost.animate(
        [
          { transform: "translate3d(0,0,0) scale(1,1) rotate(0deg)", opacity: 1 },
          { transform: `translate3d(${dx * 0.5}px, ${dy * 0.5 - 56}px, 0) scale(${(1 + sx) * 0.52}, ${(1 + sy) * 0.52}) rotate(-6deg)`, opacity: 0.96 },
          { transform: `translate3d(${dx}px, ${dy}px, 0) scale(${sx}, ${sy}) rotate(0deg)`, opacity: 0.92 },
        ],
        { duration: 480, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "forwards" }
      );
      anim.onfinish = () => {
        ghost.remove();
        onFinish();
      };
    };

    const flashRow = (id) => {
      const row = pickGrid.querySelector(`[data-brow="${id}"]`);
      if (!row) return;
      row.classList.remove("return-pulse");
      void row.offsetWidth;
      row.classList.add("return-pulse");
    };

    const renderBuilder = (pulseSlotIdx = -1, returnId = null) => {
      pickGrid.innerHTML = boxChoices.map((p) => {
        const picked = boxSelection.includes(p.id);
        return `<div class="box-pick-row ${picked ? "picked" : ""}" data-brow="${p.id}">
          <img src="${photoSrc(p)}" alt="${esc(p.name)}" loading="eager" decoding="async">
          <div style="min-width:0">
            <div class="arch-cat" style="font-size:0.65rem;color:#7d5b49;text-transform:uppercase;letter-spacing:0.1em">${esc(p.category)}</div>
            <div style="font-weight:700;font-size:0.9rem;color:#231411;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(p.name)}</div>
            <div style="font-size:0.82rem;color:#6b5348">${picked ? "Moved to box" : `₹${p.price}`}</div>
          </div>
          <button type="button" class="box-pick-btn ${picked ? "picked" : ""}" data-bpick="${p.id}" aria-label="${picked ? "Return" : "Add"} ${esc(p.name)}">${picked ? "&#8617;" : "+"}</button>
        </div>`;
      }).join("");

      const selectedProds = boxSelection.map((id) => products.find((x) => x.id === id)).filter(Boolean);
      const rawSum = selectedProds.reduce((s, x) => s + x.price, 0);
      const discounted = selectedProds.length === 3 ? Math.round(rawSum * 0.9) : rawSum;

      boxFrame.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center">
          <span class="ed-eyebrow" style="margin:0">Your Tasting Edition</span>
          <b style="font-size:0.82rem;color:#7d5b49">${selectedProds.length} / 3</b>
        </div>
        <div class="box-slots">
          ${[0, 1, 2].map((idx) => {
            const p = selectedProds[idx];
            const popCls = idx === pulseSlotIdx ? "slot-pop" : "";
            return p
              ? `<div class="box-slot filled ${popCls}" data-slot="${idx}" data-slot-pid="${p.id}"><img src="${photoSrc(p)}" alt="${esc(p.name)}"><button type="button" class="box-slot-remove" data-brem="${p.id}" title="Return to list" aria-label="Return ${esc(p.name)} to list">&times;</button></div>`
              : `<div class="box-slot" data-slot="${idx}">0${idx + 1}</div>`;
          }).join("")}
        </div>
        <div class="box-list-lines">
          ${[0, 1, 2].map((idx) => {
            const p = selectedProds[idx];
            return `<div><span>0${idx + 1} ${p ? esc(p.name) : "A little possibility..."}</span><b>${p ? `₹${p.price}` : ""}</b></div>`;
          }).join("")}
        </div>
        <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:0.9rem">
          <div>
            <b style="color:#231411">Your box</b>
            <div style="font-size:0.75rem;color:#7d5b49">${selectedProds.length === 3 ? "10% SWEET10 bundle applied!" : `Pick ${3 - selectedProds.length} more to unlock 10% off`}</div>
          </div>
          <strong style="font-family:'Cormorant Garamond',Georgia,serif;font-size:1.7rem;color:#231411">₹${discounted}</strong>
        </div>
        <button type="button" class="ed-dark-btn" id="box-add-cart" style="width:100%" ${selectedProds.length === 0 ? "disabled" : ""}>
          ${selectedProds.length === 3 ? "Add Tasting Box to Cart →" : `Add ${selectedProds.length || ""} Selected to Cart`}
        </button>`;

      const removeWithAnimation = (id) => {
        const slotEl = boxFrame.querySelector(`[data-slot-pid="${id}"]`);
        const slotImg = slotEl?.querySelector("img");
        const rowTarget = pickGrid.querySelector(`[data-brow="${id}"] img`);
        const prod = products.find((x) => x.id === id);
        if (slotEl) slotEl.style.opacity = "0.25";
        flyBoxPhoto(slotImg || slotEl, rowTarget, photoSrc(prod), () => {
          boxSelection = boxSelection.filter((x) => x !== id);
          renderBuilder(-1, id);
        });
      };

      pickGrid.querySelectorAll("[data-bpick]").forEach((btn) => {
        btn.onclick = () => {
          const id = Number(btn.dataset.bpick);
          if (boxSelection.includes(id)) {
            removeWithAnimation(id);
            return;
          }
          if (boxSelection.length >= 3) {
            showToast("Box is full — remove one slot first");
            return;
          }
          const targetSlotIdx = boxSelection.length;
          const rowImg = btn.closest(".box-pick-row")?.querySelector("img");
          const slotEl = boxFrame.querySelector(`[data-slot="${targetSlotIdx}"]`);
          const prod = products.find((x) => x.id === id);
          if (rowImg) rowImg.style.opacity = "0.25";
          flyBoxPhoto(rowImg, slotEl, photoSrc(prod), () => {
            boxSelection.push(id);
            renderBuilder(targetSlotIdx, null);
          });
        };
      });

      boxFrame.querySelectorAll("[data-brem]").forEach((btn) => {
        btn.onclick = () => removeWithAnimation(Number(btn.dataset.brem));
      });

      if (returnId != null) flashRow(returnId);

      boxFrame.querySelector("#box-add-cart").onclick = () => {
        if (!selectedProds.length) return;
        selectedProds.forEach((p) => { cart[p.id] = Math.min((cart[p.id] || 0) + 1, 20); });
        if (selectedProds.length === 3) {
          try { sessionStorage.setItem("couponCode", "SWEET10"); } catch {}
        }
        save();
        pulseCart();
        showToast(
          selectedProds.length === 3 ? "3-bar Tasting Box added (SWEET10 applied!)" : `Added ${selectedProds.length} chocolates to cart`,
          "cart.html",
          "View Cart →"
        );
        boxSelection = [];
        renderBuilder();
      };
    };
    renderBuilder();

    /* ---- Section 04: 4-Chapter Craft Story ---- */
    const chStage = app.querySelector("#chapter-stage");
    const chTabs = app.querySelectorAll(".chapter-tab");
    let chIdx = 0;
    const renderChapter = (idx) => {
      chIdx = (idx + chapters.length) % chapters.length;
      const c = chapters[chIdx];
      chTabs.forEach((t, i) => t.classList.toggle("active", i === chIdx));
      chStage.innerHTML = `<div class="chapter-stage">
        <div class="chapter-photo"><img src="${photoSrc(c.img)}" alt="${esc(c.title)}" loading="eager" decoding="async"></div>
        <div class="chapter-body">
          <span class="chapter-num">${c.num}</span>
          <h3>${esc(c.title)}</h3>
          <p>${esc(c.copy)}</p>
          <div>
            <button type="button" class="ed-outline-btn" id="ch-next">The next chapter &rarr;</button>
          </div>
        </div>
      </div>`;
      chStage.querySelector("#ch-next").onclick = () => renderChapter(chIdx + 1);
    };
    chTabs.forEach((t) => { t.onclick = () => renderChapter(Number(t.dataset.ch)); });
    renderChapter(0);

    const grid = app.querySelector("#catalog-grid");

    const searchInput = app.querySelector("#search");
    const clearBtn = app.querySelector("#search-clear");
    const sortSelect = app.querySelector("#sort-select");
    const chipBox = app.querySelector("#cat-chips");
    const countLabel = app.querySelector("#results-count");
    const resetBtn = app.querySelector("#reset-filters");

    let activeCategory = "All";
    let sortMode = "featured";

    /* Build category chips with live counts */
    const catCounts = new Map();
    products.forEach((p) => catCounts.set(p.category, (catCounts.get(p.category) || 0) + 1));
    const categories = ["All", ...[...catCounts.keys()].sort()];

    chipBox.innerHTML = categories
      .map((cat) => {
        const cnt = cat === "All" ? products.length : catCounts.get(cat);
        return `<button type="button" class="cat-chip ${cat === "All" ? "active" : ""}" data-cat="${esc(cat)}">
          <span>${esc(cat)}</span><span class="chip-count">(${cnt})</span>
        </button>`;
      })
      .join("");

    const getDiscountPct = (p) => (p.mrp > p.price ? ((p.mrp - p.price) / p.mrp) * 100 : 0);

    const draw = () => {
      const rawWord = searchInput.value.trim();
      const tokens = rawWord.toLowerCase().split(/\s+/).filter(Boolean);
      clearBtn.classList.toggle("hidden", !rawWord);

      const isFiltered = activeCategory !== "All" || tokens.length > 0 || sortMode !== "featured";
      resetBtn.classList.toggle("hidden", !isFiltered);

      let list = products.filter((p) => {
        if (activeCategory !== "All" && p.category !== activeCategory) return false;
        if (!tokens.length) return true;
        const haystack = `${p.name} ${p.category} ${p.info || ""}`.toLowerCase();
        return tokens.every((tok) => haystack.includes(tok));
      });

      if (sortMode === "rating") list = [...list].sort((a, b) => (b.rating_avg || 0) - (a.rating_avg || 0) || (b.review_count || 0) - (a.review_count || 0));
      else if (sortMode === "price-asc") list = [...list].sort((a, b) => a.price - b.price);
      else if (sortMode === "price-desc") list = [...list].sort((a, b) => b.price - a.price);
      else if (sortMode === "discount") list = [...list].sort((a, b) => getDiscountPct(b) - getDiscountPct(a));
      else if (sortMode === "name-asc") list = [...list].sort((a, b) => a.name.localeCompare(b.name));

      const catText = activeCategory === "All" ? "" : ` in ${activeCategory}`;
      countLabel.textContent = `Showing ${list.length} of ${products.length} chocolates${catText}`;

      if (!list.length) {
        grid.innerHTML = `<div class="empty-state glass-panel" style="grid-column:1/-1">
          <h3>No matching chocolates</h3>
          <p>Try another keyword or reset your filters to browse all ${products.length} treats.</p>
          <button type="button" id="empty-reset">Reset filters</button>
        </div>`;
        grid.querySelector("#empty-reset").onclick = resetAll;
        return;
      }

      grid.innerHTML = list.map((p, i) => productCardHtml(p, i)).join("");
      wireProductCards(grid);
      observeReveals(grid);
    };

    const resetAll = () => {
      activeCategory = "All";
      sortMode = "featured";
      searchInput.value = "";
      sortSelect.value = "featured";
      chipBox.querySelectorAll(".cat-chip").forEach((c) => c.classList.toggle("active", c.dataset.cat === "All"));
      draw();
    };

    chipBox.querySelectorAll(".cat-chip").forEach((chip) => {
      chip.onclick = () => {
        activeCategory = chip.dataset.cat;
        chipBox.querySelectorAll(".cat-chip").forEach((c) => c.classList.toggle("active", c === chip));
        draw();
      };
    });

    searchInput.oninput = draw;
    clearBtn.onclick = () => { searchInput.value = ""; searchInput.focus(); draw(); };
    sortSelect.onchange = () => { sortMode = sortSelect.value; draw(); };
    resetBtn.onclick = resetAll;

    draw();
    observeReveals();

    /* Always open & refresh right at the top dark 3D Hero (starting point) */
    if (location.hash) {
      history.replaceState(null, "", location.pathname + location.search);
    }
    window.scrollTo({ top: 0, behavior: "auto" });
    setTimeout(() => window.scrollTo({ top: 0, behavior: "auto" }), 60);
    window.addEventListener("load", () => window.scrollTo({ top: 0, behavior: "auto" }), { once: true });
  },

  product(products) {
    if (!products.length) {
      app.innerHTML = `<div class="empty-state glass-panel"><p>No products available.</p></div>`;
      return;
    }
    const id = Number(new URLSearchParams(location.search).get("id"));
    const p = products.find((x) => x.id === id) || products[0];
    const off = p.mrp > p.price ? Math.round((1 - p.price / p.mrp) * 100) : 0;
    const saveAmt = Math.max((p.mrp || p.price) - p.price, 0);
    const sweetPrice = Math.round(p.price * 0.9);
    const richInfo = {
      Truffle: "Hand-rolled small-batch ganache truffles crafted for melt-in-the-mouth richness and elegant gifting.",
      Praline: "Silky chocolate shells filled with roasted nut praline cream — balanced, indulgent, and freshly boxed.",
      Dark: "Deep roasted cacao with crisp tempered snap, bold bittersweet aroma, and lingering cocoa notes.",
      Milk: "Velvety smooth milk chocolate with creamy caramelized undertones loved by every age.",
      White: "Silky cocoa-butter sweetness delicately paired with artisan toppings and crisp textures.",
      Nuts: "Generously loaded with crunchy toasted nuts folded into smooth, handcrafted chocolate.",
      Wafer: "Light, crisp layered wafers generously coated in smooth, rich Cocoa Lane chocolate.",
      Assorted: "A curated tasting box blending dark, milk, and white chocolate favorites in every bite.",
    }[p.category] || p.info || "Handcrafted small-batch chocolate made with rich cacao.";

    const zooms = [
      ["Full View", 1, "center center"],
      ["Close-up", 1.85, "center center"],
      ["Left Detail", 2.05, "left center"],
      ["Right Detail", 2.05, "right center"],
    ];

    const relatedSame = products.filter((x) => x.id !== p.id && x.category === p.category);
    const relatedOther = products.filter((x) => x.id !== p.id && x.category !== p.category);
    const related = [...relatedSame, ...relatedOther].slice(0, 5);

    let qty = 1;

    app.innerHTML = `<nav class="breadcrumb" aria-label="Breadcrumb">
        <a href="index.html">&larr; Back to shop</a>
        <span>/</span>
        <span>${esc(p.category)}</span>
        <span>/</span>
        <span class="muted">${esc(p.name)}</span>
      </nav>

      <div class="product-layout">
        <div class="product-stage glass-panel reveal">
          <div class="zoom-frame" id="zoom-frame" title="Click or move pointer to zoom">
            ${off ? `<span class="discount-badge">${off}% OFF</span>` : ""}
            ${img(p, "big")}
            <span class="zoom-hint" id="zoom-hint">Click to zoom</span>
          </div>
          <div class="thumbs">
            ${zooms.map(([label, scale, origin], i) => `
              <button type="button" class="${i === 0 ? "active" : ""}">
                <div class="thumb-crop">
                  <img src="${photoSrc(p)}" alt="${esc(label)}" style="transform:scale(${scale});transform-origin:${origin}">
                </div>
                <span>${label}</span>
              </button>`).join("")}
          </div>
        </div>

        <aside class="product-info glass-panel reveal" style="--delay:80ms">
          <div class="product-top-row">
            <span class="cat-tag" style="margin:0">${esc(p.category)}</span>
            <span class="stock-pill">In stock &bull; Fresh batch</span>
          </div>

          <h1>${esc(p.name)}</h1>
          <a class="rating-jump" href="#reviews" id="rating-summary-link">
            ${starsHtml(p.rating_avg)}
            <span>${p.review_count > 0 ? `<b>${Number(p.rating_avg).toFixed(1)}</b> &bull; ${p.review_count} ${p.review_count === 1 ? "review" : "reviews"}` : "Be the first to review"}</span>
          </a>
          <p class="product-desc">${esc(richInfo)}</p>

          <div class="product-price-box">
            <div class="price-main-line">
              <span class="price-now">₹${p.price}</span>
              ${saveAmt ? `<s class="price-mrp">₹${p.mrp}</s><span class="save-tag" style="margin:0">Save ₹${saveAmt} (${off}% OFF)</span>` : ""}
            </div>
            <div class="coupon-hint">Extra 10% off with <b>SWEET10</b> &mdash; just <b>₹${sweetPrice}</b> at checkout!</div>
          </div>

          <div class="buy-row">
            <div class="qty-stepper" aria-label="Quantity">
              <button type="button" id="p-dec" aria-label="Decrease quantity">&minus;</button>
              <span class="qty-val" id="p-qty">1</span>
              <button type="button" id="p-inc" aria-label="Increase quantity">+</button>
            </div>
            <button id="add" class="primary-cta" type="button">Add to cart &bull; ₹${p.price}</button>
          </div>
          <div style="display:grid;grid-template-columns:1fr auto;gap:0.65rem">
            <button id="buy" class="btn-ghost" type="button" style="padding:0.72rem 1.25rem">Buy now &rarr;</button>
            <button id="wish-detail" class="btn-ghost wish-btn-full ${wishlist.includes(Number(p.id)) ? "saved" : ""}" type="button" style="padding:0.72rem 1rem">
              ${wishlist.includes(Number(p.id)) ? "&#10084; Saved" : "&#9825; Wishlist"}
            </button>
          </div>

          <div class="perk-grid">
            <div class="perk-tile"><strong>Small-Batch Fresh</strong><span>Crafted &amp; packed to order</span></div>
            <div class="perk-tile"><strong>Free Delivery</strong><span>Insulated box protection</span></div>
            <div class="perk-tile"><strong>Gift Ready</strong><span>Neat premium presentation</span></div>
            <div class="perk-tile"><strong>Live Tracking</strong><span>Follow every delivery step</span></div>
          </div>

          <div class="spec-strip">
            <div><span>Category</span><b>${esc(p.category)}</b></div>
            <div><span>Storage</span><b>Cool &amp; dry</b></div>
            <div><span>Best before</span><b>30&ndash;45 days</b></div>
          </div>
        </aside>
      </div>

      ${related.length ? `<section class="upsell-section">
        <div class="upsell-head">
          <h2>You may also like</h2>
          <a class="muted" href="index.html#catalog" style="font-size:0.9rem">View all &rarr;</a>
        </div>
        <div class="grid" id="related-grid">${related.map((x, i) => productCardHtml(x, i)).join("")}</div>
      </section>` : ""}

      <section class="reviews-section" id="reviews">
        <div class="section-head">
          <div>
            <span class="eyebrow">Customer Feedback</span>
            <h2>Reviews &amp; Ratings</h2>
          </div>
        </div>
        <div class="reviews-layout">
          <div class="review-side">
            <div class="rating-overview glass-panel" id="rating-overview"></div>
            <div class="review-form-card glass-panel">
              <h3 style="margin-bottom:0.75rem">Write a Review</h3>
              <form id="review-form">
                <div class="field">
                  <label>Your rating</label>
                  <div class="star-picker" id="star-picker" role="group" aria-label="Select rating">
                    ${[1, 2, 3, 4, 5].map((n) => `<button type="button" class="star-pick on" data-star="${n}" aria-label="${n} stars">&#9733;</button>`).join("")}
                  </div>
                </div>
                <div class="field">
                  <label for="rev-name">Your name</label>
                  <input id="rev-name" name="name" maxlength="50" value="${esc(currentUser?.name || "")}" placeholder="e.g. Riya M." required>
                </div>
                <div class="field">
                  <label for="rev-comment">Your review</label>
                  <textarea id="rev-comment" name="comment" maxlength="500" placeholder="How was the taste, texture, and packaging?" required></textarea>
                </div>
                <button type="submit">Post review</button>
              </form>
              <p role="status" id="rev-status" style="margin-top:0.65rem"></p>
            </div>
          </div>
          <div class="review-list" id="review-list">
            <div class="glass-panel" style="padding:1.25rem;border-radius:18px;color:var(--muted)">Loading reviews...</div>
          </div>
        </div>
      </section>`;

    const zoomFrame = app.querySelector("#zoom-frame");
    const zoomHint = app.querySelector("#zoom-hint");
    const big = app.querySelector(".big");
    const thumbButtons = app.querySelectorAll(".thumbs button");
    let currentZoom = 0;

    const applyZoom = (i) => {
      currentZoom = i;
      thumbButtons.forEach((x, idx) => x.classList.toggle("active", idx === i));
      big.style.transformOrigin = zooms[i][2];
      big.style.transform = `scale(${zooms[i][1]})`;
      const isZ = zooms[i][1] > 1;
      zoomFrame.classList.toggle("is-zoomed", isZ);
      zoomHint.textContent = isZ ? "Click to reset" : "Click to zoom";
    };

    thumbButtons.forEach((b, i) => {
      b.onclick = () => applyZoom(i);
    });

    zoomFrame.onclick = (e) => {
      if (currentZoom === 0) {
        const r = zoomFrame.getBoundingClientRect();
        const px = ((e.clientX - r.left) / r.width) * 100;
        const py = ((e.clientY - r.top) / r.height) * 100;
        big.style.transformOrigin = `${px}% ${py}%`;
        big.style.transform = "scale(2)";
        zoomFrame.classList.add("is-zoomed");
        zoomHint.textContent = "Click to reset";
        currentZoom = 1;
        thumbButtons.forEach((x, idx) => x.classList.toggle("active", idx === 1));
      } else {
        applyZoom(0);
      }
    };

    const qtyEl = app.querySelector("#p-qty");
    const addBtn = app.querySelector("#add");
    const syncQty = () => {
      qtyEl.textContent = qty;
      addBtn.textContent = `Add to cart • ₹${p.price * qty}`;
    };

    app.querySelector("#p-dec").onclick = () => { qty = Math.max(1, qty - 1); syncQty(); };
    app.querySelector("#p-inc").onclick = () => { qty = Math.min(20, qty + 1); syncQty(); };

    addBtn.onclick = () => {
      cart[p.id] = Math.min((cart[p.id] || 0) + qty, 20);
      save();
      flyToCart(big);
      addBtn.textContent = `Added ${qty} to cart!`;
      setTimeout(syncQty, 1000);
    };

    app.querySelector("#buy").onclick = () => {
      cart[p.id] = Math.min((cart[p.id] || 0) + qty, 20);
      save();
      location.href = "cart.html";
    };

    const wishDetailBtn = app.querySelector("#wish-detail");
    wishDetailBtn.onclick = () => {
      const saved = toggleWishlist(p.id);
      wishDetailBtn.classList.toggle("saved", saved);
      wishDetailBtn.innerHTML = saved ? "&#10084; Saved" : "&#9825; Wishlist";
    };

    const relGrid = app.querySelector("#related-grid");
    if (relGrid) wireProductCards(relGrid);

    /* ---------- Reviews & Star Rating Logic ---------- */
    const overviewEl = app.querySelector("#rating-overview");
    const listEl = app.querySelector("#review-list");
    const summaryLink = app.querySelector("#rating-summary-link");
    const starBtns = app.querySelectorAll("#star-picker .star-pick");
    let chosenRating = 5;

    const paintPicker = (val) => {
      chosenRating = val;
      starBtns.forEach((b) => b.classList.toggle("on", Number(b.dataset.star) <= val));
    };
    starBtns.forEach((b) => {
      b.onclick = () => paintPicker(Number(b.dataset.star));
    });

    const initials = (name) => String(name || "?")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || "")
      .join("");

    const renderReviews = ({ avg = 0, count = 0, reviews = [] }) => {
      summaryLink.innerHTML = `${starsHtml(avg)} <span>${count > 0 ? `<b>${Number(avg).toFixed(1)}</b> &bull; ${count} ${count === 1 ? "review" : "reviews"}` : "Be the first to review"}</span>`;

      const counts = [5, 4, 3, 2, 1].map((s) => ({
        star: s,
        n: reviews.filter((r) => r.rating === s).length,
      }));

      overviewEl.innerHTML = `<div class="rating-big-row">
          <div class="rating-score">${count ? Number(avg).toFixed(1) : "—"}</div>
          <div>
            ${starsHtml(avg)}
            <div class="muted" style="font-size:0.86rem;margin-top:0.2rem">${count} ${count === 1 ? "verified review" : "verified reviews"}</div>
          </div>
        </div>
        <div class="rating-bars">
          ${counts.map(({ star, n }) => {
            const pct = count ? Math.round((n / count) * 100) : 0;
            return `<div class="bar-row"><span>${star}&#9733;</span><div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div><span>${n}</span></div>`;
          }).join("")}
        </div>`;

      if (!reviews.length) {
        listEl.innerHTML = `<div class="empty-state glass-panel" style="margin:0;max-width:none">
          <h3>No reviews yet</h3>
          <p>Tried ${esc(p.name)}? Share your thoughts and help fellow chocolate lovers!</p>
        </div>`;
        return;
      }

      listEl.innerHTML = reviews.map((r) => {
        const dt = r.created_at ? new Date(r.created_at.replace(" ", "T") + "Z").toLocaleDateString() : "Recent";
        return `<article class="review-card glass-panel">
          <div class="review-head">
            <div class="reviewer-id">
              <div class="avatar-circle">${esc(initials(r.name))}</div>
              <div>
                <strong>${esc(r.name)}</strong>
                <div class="muted" style="font-size:0.78rem">${esc(dt)}</div>
              </div>
            </div>
            ${starsHtml(r.rating)}
          </div>
          <p>${esc(r.comment)}</p>
        </article>`;
      }).join("");
    };

    fetch(`/api/reviews/${p.id}`)
      .then((r) => r.json())
      .then((data) => { if (data.ok) renderReviews(data); })
      .catch(() => {
        listEl.innerHTML = `<div class="glass-panel" style="padding:1.2rem;border-radius:18px;color:var(--coral)">Could not load reviews right now.</div>`;
      });

    app.querySelector("#review-form").onsubmit = async (e) => {
      e.preventDefault();
      const status = app.querySelector("#rev-status");
      const btn = e.target.querySelector("button[type=submit]");
      const fd = new FormData(e.target);
      btn.disabled = true;
      btn.textContent = "Posting...";
      try {
        const data = await post(`/api/reviews/${p.id}`, {
          name: fd.get("name"),
          rating: chosenRating,
          comment: fd.get("comment"),
        });
        status.textContent = data.message || data.error;
        status.className = data.ok ? "is-ok" : "is-err";
        if (data.ok) {
          e.target.reset();
          paintPicker(5);
          renderReviews(data);
        }
      } catch {
        status.textContent = "Could not post review. Try again.";
        status.className = "is-err";
      } finally {
        btn.disabled = false;
        btn.textContent = "Post review";
      }
    };

    observeReveals();
  },

  wishlist(products) {
    const saved = products.filter((p) => wishlist.includes(Number(p.id)));
    if (!saved.length) {
      app.innerHTML = `<div class="page-head">
          <div>
            <span class="eyebrow">Saved Favorites</span>
            <h1>Your Wishlist</h1>
          </div>
        </div>
        <div class="empty-state glass-panel reveal">
          <div class="status-icon-ring" aria-hidden="true">&#9825;</div>
          <h2>No saved chocolates yet</h2>
          <p>Tap the heart icon on any chocolate bar, truffle, or praline to save it for later.</p>
          <a class="button" href="index.html#catalog">Explore chocolates</a>
        </div>`;
      observeReveals();
      return;
    }

    app.innerHTML = `<div class="page-head">
        <div>
          <span class="eyebrow">Saved Favorites</span>
          <h1>Your Wishlist (${saved.length})</h1>
          <p class="muted">Move your favorite chocolates straight to your cart anytime.</p>
        </div>
        <div style="display:flex;gap:0.6rem;flex-wrap:wrap">
          <button id="wish-add-all" class="btn-sm" type="button">Add all to cart</button>
          <button id="wish-clear" class="btn-ghost btn-sm" type="button">Clear wishlist</button>
        </div>
      </div>
      <div class="grid" id="wish-grid">${saved.map((p, i) => productCardHtml(p, i)).join("")}</div>`;

    wireProductCards(app.querySelector("#wish-grid"), null, () => views.wishlist(products));

    app.querySelector("#wish-add-all").onclick = () => {
      saved.forEach((p) => { cart[p.id] = Math.min((cart[p.id] || 0) + 1, 20); });
      save();
      pulseCart();
      const b = app.querySelector("#wish-add-all");
      b.textContent = "Added all!";
      setTimeout(() => { b.textContent = "Add all to cart"; }, 1100);
    };

    app.querySelector("#wish-clear").onclick = () => {
      wishlist = [];
      saveWishlist();
      views.wishlist(products);
    };
    observeReveals();
  },

  cart(products) {
    const rows = products.filter((p) => cart[p.id]);
    const itemCount = rows.reduce((sum, p) => sum + cart[p.id], 0);
    const subtotal = rows.reduce((sum, p) => sum + p.price * cart[p.id], 0);
    const mrpTotal = rows.reduce((sum, p) => sum + Math.max(p.mrp || p.price, p.price) * cart[p.id], 0);
    const productSavings = mrpTotal - subtotal;

    let savedCoupon = "";
    try { savedCoupon = sessionStorage.getItem("couponCode") || ""; } catch {}
    const couponValid = savedCoupon.trim().toUpperCase() === "SWEET10";
    const finalTotal = couponValid ? Math.round(subtotal * 0.9) : subtotal;
    const couponSavings = subtotal - finalTotal;

    const suggestions = products.filter((p) => !cart[p.id]).slice(0, 5);

    if (!rows.length) {
      app.innerHTML = `<div class="page-head">
          <div>
            <span class="eyebrow">Shopping Bag</span>
            <h1>Your cart is empty</h1>
          </div>
        </div>
        <div class="empty-state glass-panel reveal">
          <div class="status-icon-ring" aria-hidden="true">&#127851;</div>
          <h2>Craving something rich?</h2>
          <p>Explore our handcrafted bars, velvet truffles, and nut pralines to fill your box.</p>
          <a class="button" href="index.html">Explore chocolates</a>
        </div>
        ${suggestions.length ? `<section class="upsell-section">
          <div class="upsell-head"><h2>Popular picks to start with</h2></div>
          <div class="grid" id="upsell-grid">${suggestions.map(productCardHtml).join("")}</div>
        </section>` : ""}`;
      if (suggestions.length) {
        wireProductCards(app.querySelector("#upsell-grid"), () => views.cart(products));
      }
      observeReveals();
      return;
    }

    app.innerHTML = `<div class="page-head">
        <div>
          <span class="eyebrow">Shopping Bag</span>
          <h1>Your Cart</h1>
          <p class="muted">${itemCount} ${itemCount === 1 ? "item" : "items"} ready for checkout</p>
        </div>
        <div style="display:flex;gap:0.6rem;flex-wrap:wrap">
          <a class="button btn-ghost btn-sm" href="index.html">Continue shopping</a>
          <button id="clear-cart" class="btn-ghost btn-sm" type="button">Clear cart</button>
        </div>
      </div>

      <div class="cart-layout">
        <div class="cart-items">
          ${rows.map((p, i) => {
            const qty = cart[p.id];
            const saveEach = Math.max((p.mrp || p.price) - p.price, 0);
            const lineTotal = p.price * qty;
            return `<article class="cart-card glass-panel reveal" style="--delay:${Math.min(i * 45, 280)}ms">
              <a href="product.html?id=${p.id}">${img(p, "cart-thumb")}</a>
              <div class="cart-meta">
                <span class="cat-tag">${esc(p.category)}</span>
                <h3><a href="product.html?id=${p.id}">${esc(p.name)}</a></h3>
                <div class="price-row">
                  <b>₹${p.price}</b>
                  ${saveEach ? `<s>₹${p.mrp}</s><span class="save-tag">Save ₹${saveEach * qty}</span>` : ""}
                </div>
              </div>
              <div class="cart-actions">
                <span class="line-total">₹${lineTotal}</span>
                <div class="qty-stepper">
                  <button type="button" data-id="${p.id}" data-step="-1" aria-label="Decrease quantity">&minus;</button>
                  <span class="qty-val">${qty}</span>
                  <button type="button" data-id="${p.id}" data-step="1" aria-label="Increase quantity">+</button>
                </div>
                <button class="remove-link" type="button" data-id="${p.id}" data-step="-99">Remove</button>
              </div>
            </article>`;
          }).join("")}
        </div>

        <aside class="summary-card glass-panel reveal" style="--delay:80ms">
          <h2>Order Summary</h2>
          <div class="summary-line"><span>Items (${itemCount})</span><b>₹${mrpTotal}</b></div>
          ${productSavings ? `<div class="summary-line is-saving"><span>Offer savings</span><b>&minus;₹${productSavings}</b></div>` : ""}
          <div class="summary-line"><span>Delivery</span><b style="color:var(--mint)">FREE</b></div>

          <div class="coupon-box">
            <input id="cart-coupon" value="${esc(savedCoupon)}" placeholder="Coupon (try SWEET10)" aria-label="Coupon code">
            <button id="apply-coupon" class="btn-sm" type="button">Apply</button>
          </div>
          <div class="coupon-msg ${couponValid ? "is-ok" : ""}" id="coupon-msg">
            ${couponValid ? "SWEET10 applied &mdash; 10% off!" : ""}
          </div>

          ${couponSavings ? `<div class="summary-line is-saving"><span>Coupon SWEET10</span><b>&minus;₹${couponSavings}</b></div>` : ""}
          <div class="summary-divider"></div>
          <div class="summary-total">
            <span>Total</span>
            <strong>₹${finalTotal}</strong>
          </div>
          <a class="button summary-cta" href="checkout.html">Proceed to checkout</a>

          <div class="trust-list">
            <div><span class="trust-dot"></span>Small-batch fresh chocolates packed with care</div>
            <div><span class="trust-dot"></span>Apply <b>SWEET10</b> for an extra 10% discount</div>
            <div><span class="trust-dot"></span>Track every order step live on Track Order</div>
          </div>
        </aside>
      </div>

      ${suggestions.length ? `<section class="upsell-section">
        <div class="upsell-head">
          <h2>Pair it with</h2>
          <a class="muted" href="index.html" style="font-size:0.9rem">View all &rarr;</a>
        </div>
        <div class="grid" id="upsell-grid">${suggestions.map(productCardHtml).join("")}</div>
      </section>` : ""}`;

    app.querySelectorAll("[data-step]").forEach((b) => {
      b.onclick = () => {
        const id = b.dataset.id;
        cart[id] = Math.min(cart[id] + Number(b.dataset.step), 20);
        if (cart[id] < 1) delete cart[id];
        save();
        views.cart(products);
      };
    });

    app.querySelector("#clear-cart").onclick = () => {
      cart = {};
      save();
      views.cart(products);
    };

    app.querySelector("#apply-coupon").onclick = () => {
      const code = app.querySelector("#cart-coupon").value.trim().toUpperCase();
      try { sessionStorage.setItem("couponCode", code); } catch {}
      if (!code || code === "SWEET10") {
        views.cart(products);
      } else {
        const msg = app.querySelector("#coupon-msg");
        msg.textContent = "Invalid code. Try SWEET10 for 10% off.";
        msg.className = "coupon-msg is-err";
      }
    };

    if (suggestions.length) {
      wireProductCards(app.querySelector("#upsell-grid"), () => views.cart(products));
    }
    observeReveals();
  },

  checkout(products) {
    const rows = products.filter((p) => cart[p.id]);
    if (!rows.length) {
      app.innerHTML = `<div class="page-head">
          <div>
            <span class="eyebrow">Checkout</span>
            <h1>Your bag is empty</h1>
          </div>
        </div>
        <div class="empty-state glass-panel reveal">
          <div class="status-icon-ring" aria-hidden="true">&#127851;</div>
          <h2>Add chocolates before checking out</h2>
          <p>Pick your favorite bars, pralines, or truffles and come right back.</p>
          <a class="button" href="index.html">Shop chocolates</a>
        </div>`;
      observeReveals();
      return;
    }

    let savedCoupon = "";
    try { savedCoupon = sessionStorage.getItem("couponCode") || ""; } catch {}
    let payMode = "upi";
    let upiApp = "GPay";
    let razorpayEnabled = false;

    const loadRazorpaySdk = () => new Promise((resolve, reject) => {
      if (window.Razorpay) return resolve();
      const s = document.createElement("script");
      s.src = "https://checkout.razorpay.com/v1/checkout.js";
      s.onload = () => resolve();
      s.onerror = () => reject(new Error("Could not load Razorpay Checkout SDK."));
      document.head.appendChild(s);
    });

    const calcTotals = (code = "") => {
      const itemCount = rows.reduce((sum, p) => sum + cart[p.id], 0);
      const subtotal = rows.reduce((sum, p) => sum + p.price * cart[p.id], 0);
      const mrpTotal = rows.reduce((sum, p) => sum + Math.max(p.mrp || p.price, p.price) * cart[p.id], 0);
      const productSavings = mrpTotal - subtotal;
      const couponValid = code.trim().toUpperCase() === "SWEET10";
      const total = couponValid ? Math.round(subtotal * 0.9) : subtotal;
      const couponSavings = subtotal - total;
      return { itemCount, subtotal, mrpTotal, productSavings, couponValid, couponSavings, total };
    };

    const saveRecentOrder = (order) => {
      try {
        const list = JSON.parse(localStorage.getItem("recentOrders") || "[]");
        const next = [
          { id: order.id, phone: order.phone, total: order.total, status: order.status, date: new Date().toLocaleDateString() },
          ...list.filter((x) => Number(x.id) !== Number(order.id)),
        ].slice(0, 5);
        localStorage.setItem("recentOrders", JSON.stringify(next));
      } catch {}
    };

    const renderConfirmation = (order) => {
      const itemList = String(order.items || "").split(",").map((x) => x.trim()).filter(Boolean);
      const isOnline = /^UPI\b|^Card\b|^Razorpay\b/.test(order.payment || "");
      app.innerHTML = `<section class="order-confirm glass-panel">
        <div class="confirm-ring" aria-hidden="true">&#10003;</div>
        <span class="eyebrow">Order Confirmed</span>
        <h1>Thank you, ${esc(order.name)}!</h1>
        <p class="muted">Your fresh chocolate box is scheduled for packing. Save your order number to track every step live.</p>

        <div class="order-id-pill">
          <span>Order #${esc(order.id)}</span>
          <button id="copy-oid" class="btn-ghost btn-sm" type="button">Copy ID</button>
        </div>

        <div class="timeline" aria-label="Order progress" style="text-align:center">
          <div class="step current"><div class="step-dot">1</div><span class="step-title">Order received</span></div>
          <div class="step"><div class="step-dot">2</div><span class="step-title">Preparing</span></div>
          <div class="step"><div class="step-dot">3</div><span class="step-title">Out for delivery</span></div>
          <div class="step"><div class="step-dot">4</div><span class="step-title">Delivered</span></div>
        </div>

        <div class="order-details-grid confirm-details">
          <div class="detail-tile"><span>Total ${isOnline ? "Paid" : "Payable"}</span><b>₹${esc(order.total)}${order.discount ? ` (Saved ₹${esc(order.discount)})` : ""}</b></div>
          <div class="detail-tile"><span>Payment Method</span><b>${esc(order.payment)}</b></div>
          <div class="detail-tile"><span>Estimated Delivery</span><b>2&ndash;4 business days</b></div>
          <div class="detail-tile"><span>Deliver To</span><b>${esc(order.address)}</b></div>
        </div>

        ${itemList.length ? `<div style="text-align:left">
          <span class="eyebrow">Items ordered</span>
          <div class="item-chips">${itemList.map((it) => `<span class="item-chip">${esc(it)}</span>`).join("")}</div>
        </div>` : ""}

        <div class="confirm-actions">
          <a class="button btn-whatsapp" href="${buildWhatsAppOrderLink(order)}" target="_blank" rel="noopener">Send Receipt on WhatsApp</a>
          <a class="button" href="track.html?id=${encodeURIComponent(order.id)}&phone=${encodeURIComponent(order.phone)}">Track this order &rarr;</a>
          <a class="button btn-ghost" href="index.html">Continue shopping</a>
        </div>
      </section>`;

      app.querySelector("#copy-oid").onclick = async (e) => {
        try {
          await navigator.clipboard.writeText(String(order.id));
          e.currentTarget.textContent = "Copied!";
        } catch {
          e.currentTarget.textContent = `#${order.id}`;
        }
        setTimeout(() => { e.currentTarget.textContent = "Copy ID"; }, 1400);
      };
    };

    const t0 = calcTotals(savedCoupon);
    app.innerHTML = `<div class="page-head">
        <div>
          <span class="eyebrow">Secure Checkout</span>
          <h1>Complete Your Order</h1>
          <p class="muted">Enter your delivery details and pay with UPI, Card, or Cash on Delivery.</p>
        </div>
        <a class="button btn-ghost btn-sm" href="cart.html">&larr; Back to cart</a>
      </div>

      <div class="checkout-layout">
        <div class="checkout-card glass-panel reveal">
          <form id="checkout-form">
            <div class="section-block">
              <h2 class="section-title"><span class="step-badge">1</span> Delivery Details</h2>
              <div class="form-grid-2">
                <div class="field">
                  <label for="co-name">Full name</label>
                  <input id="co-name" name="name" value="${esc(currentUser?.name || "")}" placeholder="Your full name" required>
                </div>
                <div class="field">
                  <label for="co-phone">Phone number</label>
                  <input id="co-phone" name="phone" type="tel" inputmode="numeric" pattern="[0-9]{10}" maxlength="10" value="${esc(currentUser?.phone || "")}" placeholder="10-digit mobile number" required>
                </div>
              </div>
              <div class="field">
                <label for="co-address">Delivery address</label>
                <textarea id="co-address" name="address" placeholder="House/Flat no., street, landmark, city & pincode" required></textarea>
              </div>
            </div>

            <div class="section-block">
              <h2 class="section-title"><span class="step-badge">2</span> Payment Method</h2>
              <div class="pay-methods" role="radiogroup" aria-label="Payment method" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr))">
                <label class="pay-option" data-pay="razorpay">
                  <input type="radio" name="payMode" value="razorpay">
                  <strong>Razorpay (Test)</strong>
                  <span>UPI, Cards, Netbanking</span>
                </label>
                <label class="pay-option active" data-pay="upi">
                  <input type="radio" name="payMode" value="upi" checked>
                  <strong>UPI App (Demo)</strong>
                  <span>GPay, PhonePe, Paytm</span>
                </label>
                <label class="pay-option" data-pay="card">
                  <input type="radio" name="payMode" value="card">
                  <strong>Card (Demo)</strong>
                  <span>Visa, Mastercard, RuPay</span>
                </label>
                <label class="pay-option" data-pay="cod">
                  <input type="radio" name="payMode" value="cod">
                  <strong>Cash on Delivery</strong>
                  <span>Pay at your doorstep</span>
                </label>
              </div>
              <div id="pay-details"></div>
            </div>

            <p role="status" id="co-status" style="margin-top:0"></p>
            <button id="place-btn" class="summary-cta" type="submit">Pay &amp; Place Order &bull; ₹${t0.total}</button>
          </form>
        </div>

        <aside class="summary-card glass-panel reveal" style="--delay:80ms">
          <h2>Order Summary</h2>
          <div class="checkout-items-mini">
            ${rows.map((p) => `<div class="mini-item">
              ${img(p)}
              <div style="min-width:0">
                <div class="mini-item-name">${esc(p.name)}</div>
                <div class="mini-item-sub">Qty ${cart[p.id]} &times; ₹${p.price}</div>
              </div>
              <b>₹${p.price * cart[p.id]}</b>
            </div>`).join("")}
          </div>

          <div class="coupon-box">
            <input id="co-coupon" value="${esc(savedCoupon)}" placeholder="Coupon (try SWEET10)" aria-label="Coupon code">
            <button id="co-apply" class="btn-sm" type="button">Apply</button>
          </div>
          <div class="coupon-msg ${t0.couponValid ? "is-ok" : ""}" id="co-coupon-msg">
            ${t0.couponValid ? "SWEET10 applied &mdash; 10% off!" : ""}
          </div>

          <div id="co-totals"></div>

          <div class="trust-list">
            <div><span class="trust-dot"></span>Card numbers &amp; CVV are never saved on our server</div>
            <div><span class="trust-dot"></span>Instant order ID &amp; live delivery tracker after checkout</div>
            <div><span class="trust-dot"></span>Razorpay Test Mode uses HMAC-SHA256 signature verification</div>
          </div>
        </aside>
      </div>`;

    const payDetails = app.querySelector("#pay-details");
    const placeBtn = app.querySelector("#place-btn");
    const couponInput = app.querySelector("#co-coupon");
    const couponMsg = app.querySelector("#co-coupon-msg");
    const totalsBox = app.querySelector("#co-totals");

    const renderTotals = () => {
      const t = calcTotals(couponInput.value);
      totalsBox.innerHTML = `
        <div class="summary-line"><span>Items (${t.itemCount})</span><b>₹${t.mrpTotal}</b></div>
        ${t.productSavings ? `<div class="summary-line is-saving"><span>Offer savings</span><b>&minus;₹${t.productSavings}</b></div>` : ""}
        ${t.couponSavings ? `<div class="summary-line is-saving"><span>Coupon SWEET10</span><b>&minus;₹${t.couponSavings}</b></div>` : ""}
        <div class="summary-line"><span>Delivery</span><b style="color:var(--mint)">FREE</b></div>
        <div class="summary-divider"></div>
        <div class="summary-total"><span>Total</span><strong>₹${t.total}</strong></div>`;
      placeBtn.textContent = payMode === "cod"
        ? `Place Order (COD) • ₹${t.total}`
        : payMode === "razorpay"
          ? `Pay ₹${t.total} with Razorpay (Test)`
          : `Pay ₹${t.total} & Place Order`;
    };

    const renderPayPanel = () => {
      if (payMode === "razorpay") {
        payDetails.innerHTML = `<div class="pay-panel">
          ${razorpayEnabled
            ? `<p style="color:var(--mint);font-weight:700">Razorpay Test Mode is LIVE &amp; ready!</p>
               <p class="muted">Click below to open the official Razorpay Checkout popup (UPI, Cards, Netbanking &amp; Wallets in ₹0 Test Mode).</p>`
            : `<p style="color:#ffe3a8;font-weight:700">Add your free Razorpay Test Keys to activate the popup</p>
               <p class="muted" style="font-size:0.86rem">Start the server in PowerShell with your keys from Razorpay Dashboard → Settings → API Keys (Test Mode):</p>
               <div class="test-note" style="font-family:ui-monospace,Consolas,monospace;font-size:0.78rem;overflow-x:auto">
                 $env:RAZORPAY_KEY_ID="rzp_test_xxxxx"<br>
                 $env:RAZORPAY_KEY_SECRET="your_secret"<br>
                 node server.js
               </div>
               <p class="muted" style="font-size:0.82rem">Or switch to <b>UPI App (Demo)</b>, <b>Card (Demo)</b>, or <b>Cash on Delivery</b> right now.</p>`}
        </div>`;
      } else if (payMode === "upi") {
        payDetails.innerHTML = `<div class="pay-panel">
          <div class="upi-apps" role="group" aria-label="Choose UPI app">
            ${["GPay", "PhonePe", "Paytm", "BHIM"].map((a) => `<button type="button" class="upi-chip ${upiApp === a ? "active" : ""}" data-app="${a}">${a}</button>`).join("")}
          </div>
          <div class="field">
            <label for="upi-id">Your UPI ID (${esc(upiApp)})</label>
            <input id="upi-id" placeholder="example@okaxis or 9876543210@ybl" autocomplete="off">
          </div>
          <div class="test-note">Demo payment mode: no real money is charged. Live Razorpay UPI checkout will be added in Step 7.</div>
        </div>`;
        payDetails.querySelectorAll("[data-app]").forEach((btn) => {
          btn.onclick = () => {
            upiApp = btn.dataset.app;
            const prevId = payDetails.querySelector("#upi-id")?.value || "";
            renderPayPanel();
            const nextInput = payDetails.querySelector("#upi-id");
            if (nextInput) nextInput.value = prevId;
          };
        });
      } else if (payMode === "card") {
        payDetails.innerHTML = `<div class="pay-panel">
          <div class="card-preview" aria-hidden="true">
            <div class="card-preview-top"><div class="card-chip"></div><span>Test Card Preview</span></div>
            <div class="card-preview-num" id="pv-num">&bull;&bull;&bull;&bull; &bull;&bull;&bull;&bull; &bull;&bull;&bull;&bull; &bull;&bull;&bull;&bull;</div>
            <div class="card-preview-bot"><span id="pv-name">CARD HOLDER</span><span id="pv-exp">MM/YY</span></div>
          </div>
          <div class="field">
            <label for="cc-num">Card number (test only — not saved)</label>
            <input id="cc-num" inputmode="numeric" maxlength="19" placeholder="4242 4242 4242 4242" autocomplete="off">
          </div>
          <div class="field">
            <label for="cc-name">Name on card</label>
            <input id="cc-name" placeholder="Name printed on card" autocomplete="off">
          </div>
          <div class="form-grid-2">
            <div class="field">
              <label for="cc-exp">Expiry (MM/YY)</label>
              <input id="cc-exp" inputmode="numeric" maxlength="5" placeholder="12/28" autocomplete="off">
            </div>
            <div class="field">
              <label for="cc-cvv">CVV</label>
              <input id="cc-cvv" type="password" inputmode="numeric" maxlength="4" placeholder="123" autocomplete="off">
            </div>
          </div>
          <div class="test-note">Do not enter a real card. Only the last 4 digits are recorded for display (no card number or CVV is stored).</div>
        </div>`;

        const ccNum = payDetails.querySelector("#cc-num");
        const ccName = payDetails.querySelector("#cc-name");
        const ccExp = payDetails.querySelector("#cc-exp");
        const pvNum = payDetails.querySelector("#pv-num");
        const pvName = payDetails.querySelector("#pv-name");
        const pvExp = payDetails.querySelector("#pv-exp");

        ccNum.oninput = () => {
          const digits = ccNum.value.replace(/\D/g, "").slice(0, 16);
          const formatted = digits.replace(/(.{4})/g, "$1 ").trim();
          ccNum.value = formatted;
          pvNum.textContent = formatted || "•••• •••• •••• ••••";
        };
        ccName.oninput = () => {
          pvName.textContent = ccName.value.trim().toUpperCase() || "CARD HOLDER";
        };
        ccExp.oninput = () => {
          const d = ccExp.value.replace(/\D/g, "").slice(0, 4);
          ccExp.value = d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
          pvExp.textContent = ccExp.value || "MM/YY";
        };
      } else {
        payDetails.innerHTML = `<div class="pay-panel">
          <p class="muted">Pay conveniently with cash or UPI scanner when your chocolate box arrives at your doorstep. No advance payment required.</p>
        </div>`;
      }
      renderTotals();
    };

    app.querySelectorAll(".pay-option").forEach((opt) => {
      opt.onclick = () => {
        payMode = opt.dataset.pay;
        app.querySelectorAll(".pay-option").forEach((o) => o.classList.toggle("active", o === opt));
        opt.querySelector("input").checked = true;
        renderPayPanel();
      };
    });

    app.querySelector("#co-apply").onclick = () => {
      const code = couponInput.value.trim().toUpperCase();
      couponInput.value = code;
      try { sessionStorage.setItem("couponCode", code); } catch {}
      if (!code) {
        couponMsg.textContent = "";
        couponMsg.className = "coupon-msg";
      } else if (code === "SWEET10") {
        couponMsg.textContent = "SWEET10 applied — 10% off!";
        couponMsg.className = "coupon-msg is-ok";
      } else {
        couponMsg.textContent = "Invalid code. Try SWEET10 for 10% off.";
        couponMsg.className = "coupon-msg is-err";
      }
      renderTotals();
    };

    app.querySelector("#checkout-form").onsubmit = async (e) => {
      e.preventDefault();
      const status = app.querySelector("#co-status");
      status.textContent = "";
      status.className = "";

      let paymentLabel = "Cash on Delivery";
      if (payMode === "upi") {
        const upiId = (app.querySelector("#upi-id")?.value || "").trim();
        if (!/^[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}$/.test(upiId)) {
          status.textContent = "Enter a valid UPI ID (example: name@okaxis).";
          status.className = "is-err";
          return;
        }
        paymentLabel = `UPI - ${upiApp} (${upiId})`.slice(0, 64);
      } else if (payMode === "card") {
        const digits = (app.querySelector("#cc-num")?.value || "").replace(/\D/g, "");
        const exp = (app.querySelector("#cc-exp")?.value || "").trim();
        const cvv = (app.querySelector("#cc-cvv")?.value || "").replace(/\D/g, "");
        if (digits.length < 13 || digits.length > 16) {
          status.textContent = "Enter a valid test card number (13–16 digits).";
          status.className = "is-err";
          return;
        }
        if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(exp)) {
          status.textContent = "Enter card expiry as MM/YY.";
          status.className = "is-err";
          return;
        }
        if (cvv.length < 3 || cvv.length > 4) {
          status.textContent = "Enter a valid 3 or 4 digit CVV.";
          status.className = "is-err";
          return;
        }
        paymentLabel = `Card •••• ${digits.slice(-4)} (test)`;
      }

      const fd = new FormData(e.target);
      const items = Object.entries(cart).map(([id, qty]) => ({ id, qty }));
      const prevBtn = placeBtn.textContent;

      /* Official Razorpay Test Mode Checkout flow */
      if (payMode === "razorpay") {
        if (!razorpayEnabled) {
          status.textContent = "Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in PowerShell first, or choose Demo UPI / Card / COD.";
          status.className = "is-err";
          return;
        }
        placeBtn.disabled = true;
        placeBtn.textContent = "Opening Razorpay...";
        try {
          await loadRazorpaySdk();
          const orderRes = await post("/api/payments/razorpay/order", {
            name: fd.get("name"),
            phone: fd.get("phone"),
            address: fd.get("address"),
            coupon: couponInput.value.trim(),
            items,
          });
          if (!orderRes.ok) {
            status.textContent = orderRes.error || "Could not start Razorpay checkout.";
            status.className = "is-err";
            placeBtn.disabled = false;
            placeBtn.textContent = prevBtn;
            return;
          }

          const rzp = new window.Razorpay({
            key: orderRes.keyId,
            amount: orderRes.amount,
            currency: orderRes.currency,
            name: "Cocoa Lane",
            description: "Artisan Chocolates (Test Mode)",
            order_id: orderRes.orderId,
            prefill: {
              name: String(fd.get("name") || ""),
              contact: String(fd.get("phone") || ""),
              email: currentUser?.email || "",
            },
            theme: { color: "#e88d35" },
            modal: {
              ondismiss: () => {
                placeBtn.disabled = false;
                placeBtn.textContent = prevBtn;
                status.textContent = "Razorpay popup closed before payment completed.";
                status.className = "is-err";
              },
            },
            handler: async (resp) => {
              placeBtn.textContent = "Verifying payment...";
              const verify = await post("/api/payments/razorpay/verify", {
                name: fd.get("name"),
                phone: fd.get("phone"),
                address: fd.get("address"),
                coupon: couponInput.value.trim(),
                items,
                razorpay_order_id: resp.razorpay_order_id,
                razorpay_payment_id: resp.razorpay_payment_id,
                razorpay_signature: resp.razorpay_signature,
              });
              if (verify.ok && verify.order) {
                cart = {};
                try { sessionStorage.removeItem("couponCode"); } catch {}
                save();
                saveRecentOrder(verify.order);
                renderConfirmation(verify.order);
                window.scrollTo({ top: 0, behavior: reducedMotion.matches ? "auto" : "smooth" });
              } else {
                status.textContent = verify.error || "Payment verification failed.";
                status.className = "is-err";
                placeBtn.disabled = false;
                placeBtn.textContent = prevBtn;
              }
            },
          });
          rzp.open();
        } catch (err) {
          status.textContent = err?.message || "Could not open Razorpay Checkout.";
          status.className = "is-err";
          placeBtn.disabled = false;
          placeBtn.textContent = prevBtn;
        }
        return;
      }

      placeBtn.disabled = true;
      placeBtn.textContent = payMode === "cod" ? "Placing order..." : "Processing test payment...";

      try {
        if (payMode !== "cod") await new Promise((r) => setTimeout(r, 650));
        const data = await post("/api/orders", {
          name: fd.get("name"),
          phone: fd.get("phone"),
          address: fd.get("address"),
          coupon: couponInput.value.trim(),
          payment: paymentLabel,
          items,
        });
        if (data.ok && data.order) {
          cart = {};
          try { sessionStorage.removeItem("couponCode"); } catch {}
          save();
          saveRecentOrder(data.order);
          renderConfirmation(data.order);
          window.scrollTo({ top: 0, behavior: reducedMotion.matches ? "auto" : "smooth" });
        } else {
          status.textContent = data.error || data.message || "Could not place order.";
          status.className = "is-err";
          placeBtn.disabled = false;
          placeBtn.textContent = prevBtn;
        }
      } catch {
        status.textContent = "Could not connect to server. Please try again.";
        status.className = "is-err";
        placeBtn.disabled = false;
        placeBtn.textContent = prevBtn;
      }
    };

    renderPayPanel();
    observeReveals();

    /* Detect if Razorpay Test Keys are configured on server */
    fetch("/api/payments/config")
      .then((r) => r.json())
      .then((cfg) => {
        if (cfg?.razorpayEnabled) {
          razorpayEnabled = true;
          payMode = "razorpay";
          app.querySelectorAll(".pay-option").forEach((o) => {
            const isRzp = o.dataset.pay === "razorpay";
            o.classList.toggle("active", isRzp);
            o.querySelector("input").checked = isRzp;
          });
          renderPayPanel();
        }
      })
      .catch(() => {});
  },

  track() {
    const steps = [
      { label: "Order received", msg: "We received your order and queued it for our chocolatiers." },
      { label: "Preparing", msg: "Your chocolates are being freshly packed with insulated care." },
      { label: "Out for delivery", msg: "Your sweet box is on the road — keep your phone handy!" },
      { label: "Delivered", msg: "Delivered! Hope you enjoy every bite of Cocoa Lane." },
    ];

    const getStepIndex = (statusText = "") => {
      const s = statusText.toLowerCase();
      if (s.includes("delivered")) return 3;
      if (s.includes("out") || s.includes("ship") || s.includes("transit") || s.includes("dispatch")) return 2;
      if (s.includes("prepar") || s.includes("pack") || s.includes("making")) return 1;
      return 0;
    };

    let recent = [];
    try { recent = JSON.parse(localStorage.getItem("recentOrders") || "[]"); } catch {}

    const renderOrder = (order) => {
      const currentIdx = getStepIndex(order.status);
      const progressPct = [16, 46, 76, 100][currentIdx];
      const itemList = String(order.items || "").split(",").map((x) => x.trim()).filter(Boolean);
      const isOnline = /^UPI\b|^Card\b|^Razorpay\b/.test(order.payment || "");
      return `<div class="order-header">
          <div>
            <span class="eyebrow">Order #${esc(order.id)}</span>
            <h2>Hi ${esc(order.name || "there")}!</h2>
            <p class="muted">Live status for your chocolate delivery</p>
          </div>
          <div style="display:flex;gap:0.5rem;align-items:center;flex-wrap:wrap">
            <span class="status-pill">${esc(order.status)}</span>
            <button id="track-copy" class="btn-ghost btn-sm" type="button">Copy #${esc(order.id)}</button>
          </div>
        </div>

        <div class="status-banner">
          <span><strong>Where is my order?</strong> ${steps[currentIdx].msg}</span>
          <span class="muted">Est. 2&ndash;4 business days</span>
        </div>

        <div class="progress-bar" aria-hidden="true"><div class="progress-fill" style="width:${progressPct}%"></div></div>

        <div class="timeline" aria-label="Order progress">
          ${steps.map((st, idx) => {
            const cls = idx < currentIdx ? "done" : idx === currentIdx ? "current" : "";
            const mark = idx < currentIdx ? "&#10003;" : idx + 1;
            return `<div class="step ${cls}">
              <div class="step-dot">${mark}</div>
              <span class="step-title">${st.label}</span>
            </div>`;
          }).join("")}
        </div>

        <div class="order-details-grid">
          <div class="detail-tile"><span>${isOnline ? "Total Paid" : "Total Payable"}</span><b>₹${esc(order.total)}</b></div>
          <div class="detail-tile"><span>Payment Status</span><b>${isOnline ? "Paid (Test)" : "Cash on Delivery"}</b></div>
          <div class="detail-tile"><span>Payment Method</span><b>${esc(order.payment)}</b></div>
          <div class="detail-tile"><span>Delivery Address</span><b>${esc(order.address || "On file")}</b></div>
        </div>

        ${itemList.length ? `<div style="margin-top:1.25rem">
          <span class="eyebrow">Items in this box</span>
          <div class="item-chips">${itemList.map((it) => `<span class="item-chip">${esc(it)}</span>`).join("")}</div>
        </div>` : ""}`;
    };

    app.innerHTML = `<div class="page-head">
        <div>
          <span class="eyebrow">Order Lookup</span>
          <h1>Where Is My Order?</h1>
          <p class="muted">Track your order live using your order number and phone — or pick a recent order below.</p>
        </div>
        <a class="button btn-ghost btn-sm" href="index.html">Back to shop</a>
      </div>

      <div class="track-layout">
        <div class="track-form-card glass-panel reveal">
          <form id="track-form">
            <div class="field">
              <label for="orderId">Order number</label>
              <input id="orderId" name="orderId" inputmode="numeric" placeholder="e.g. 1" required>
            </div>
            <div class="field">
              <label for="trackPhone">Phone number</label>
              <input id="trackPhone" name="phone" type="tel" pattern="[0-9]{10}" placeholder="10-digit phone used at checkout" required>
            </div>
            <button type="submit" style="margin-top:0.3rem">Track order</button>
          </form>

          ${recent.length ? `<div class="recent-orders">
            <span class="eyebrow">Your recent orders</span>
            ${recent.map((o) => `<button type="button" class="recent-chip" data-oid="${esc(o.id)}" data-ph="${esc(o.phone)}">
              <span><b>Order #${esc(o.id)}</b> &bull; ₹${esc(o.total)}</span>
              <span class="muted">${esc(o.date || "Recent")} &rarr;</span>
            </button>`).join("")}
          </div>` : ""}

          <div class="track-tips">
            <div><strong style="color:var(--text)">Where is my order number?</strong> Shown right on the confirmation receipt after checkout.</div>
            <div>Use the exact 10-digit mobile number you entered when placing the order.</div>
          </div>
        </div>

        <div class="track-result glass-panel reveal" id="track-result" style="--delay:80ms">
          <div class="track-placeholder">
            <div class="status-icon-ring" aria-hidden="true">&#128230;</div>
            <h2>Ready when you are</h2>
            <p class="muted">Enter your details or click a recent order to see live delivery progress, payment status, and items inside your box.</p>
          </div>
        </div>
      </div>`;

    const form = app.querySelector("#track-form");
    const orderInput = app.querySelector("#orderId");
    const phoneInput = app.querySelector("#trackPhone");
    const panel = app.querySelector("#track-result");

    const lookup = async (orderId, phone) => {
      const btn = form.querySelector("button[type=submit]");
      const prevText = btn.textContent;
      btn.textContent = "Checking...";
      btn.disabled = true;
      try {
        const data = await post("/api/track", { orderId, phone });
        if (data.ok && data.order) {
          panel.innerHTML = renderOrder(data.order);
          const copyBtn = panel.querySelector("#track-copy");
          if (copyBtn) {
            copyBtn.onclick = async () => {
              try {
                await navigator.clipboard.writeText(String(data.order.id));
                copyBtn.textContent = "Copied!";
              } catch {
                copyBtn.textContent = `#${data.order.id}`;
              }
              setTimeout(() => { copyBtn.textContent = `Copy #${data.order.id}`; }, 1400);
            };
          }
        } else {
          panel.innerHTML = `<div class="track-error">
            <h3 style="margin-bottom:0.35rem">Order not found</h3>
            <p>${esc(data.message || "Double-check your order number and 10-digit phone number.")}</p>
          </div>`;
        }
      } catch {
        panel.innerHTML = `<div class="track-error"><p>Could not connect to server. Please try again.</p></div>`;
      } finally {
        btn.textContent = prevText;
        btn.disabled = false;
      }
    };

    form.onsubmit = (e) => {
      e.preventDefault();
      lookup(orderInput.value.trim(), phoneInput.value.trim());
    };

    app.querySelectorAll(".recent-chip").forEach((chip) => {
      chip.onclick = () => {
        orderInput.value = chip.dataset.oid;
        phoneInput.value = chip.dataset.ph;
        lookup(chip.dataset.oid, chip.dataset.ph);
      };
    });

    const params = new URLSearchParams(location.search);
    const qId = params.get("id");
    const qPhone = params.get("phone");
    if (qId && qPhone) {
      orderInput.value = qId;
      phoneInput.value = qPhone;
      lookup(qId, qPhone);
    }

    observeReveals();
  },

  account() {
    let mode = "login";

    const renderAuthForm = () => {
      app.innerHTML = `<div class="page-head" style="justify-content:center;text-align:center">
          <div>
            <span class="eyebrow">Cocoa Lane Account</span>
            <h1>${mode === "login" ? "Welcome Back" : "Create Account"}</h1>
            <p class="muted">${mode === "login" ? "Sign in to view your orders and enjoy faster checkout." : "Join Cocoa Lane for faster checkout and order history."}</p>
          </div>
        </div>
        <div class="auth-wrap glass-panel reveal">
          <div class="auth-tabs" role="tablist">
            <button type="button" class="auth-tab ${mode === "login" ? "active" : ""}" data-mode="login">Login</button>
            <button type="button" class="auth-tab ${mode === "signup" ? "active" : ""}" data-mode="signup">Sign Up</button>
          </div>
          <form id="auth-form">
            ${mode === "signup" ? `
              <div class="field">
                <label for="au-name">Full name</label>
                <input id="au-name" name="name" maxlength="60" placeholder="Your full name" required>
              </div>
              <div class="field">
                <label for="au-phone">Phone number (optional — links your orders)</label>
                <input id="au-phone" name="phone" type="tel" pattern="[0-9]{10}" maxlength="10" placeholder="10-digit mobile number">
              </div>` : ""}
            <div class="field">
              <label for="au-email">Email address</label>
              <input id="au-email" name="email" type="email" placeholder="you@example.com" required>
            </div>
            <div class="field">
              <label for="au-pw">Password</label>
              <div class="pw-wrap">
                <input id="au-pw" name="password" type="password" minlength="6" placeholder="${mode === "signup" ? "Create a password (min 6 chars)" : "Enter your password"}" required>
                <button type="button" class="pw-toggle" id="pw-toggle">Show</button>
              </div>
            </div>
            <button type="submit" style="margin-top:0.35rem">${mode === "login" ? "Login" : "Create account"}</button>
          </form>
          <p role="status" id="auth-status"></p>
        </div>`;

      app.querySelectorAll(".auth-tab").forEach((tab) => {
        tab.onclick = () => {
          mode = tab.dataset.mode;
          renderAuthForm();
        };
      });

      const pwInput = app.querySelector("#au-pw");
      const pwToggle = app.querySelector("#pw-toggle");
      pwToggle.onclick = () => {
        const show = pwInput.type === "password";
        pwInput.type = show ? "text" : "password";
        pwToggle.textContent = show ? "Hide" : "Show";
      };

      app.querySelector("#auth-form").onsubmit = async (e) => {
        e.preventDefault();
        const status = app.querySelector("#auth-status");
        const btn = e.target.querySelector("button[type=submit]");
        btn.disabled = true;
        btn.textContent = mode === "login" ? "Signing in..." : "Creating account...";
        try {
          const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/signup";
          const data = await post(endpoint, Object.fromEntries(new FormData(e.target)));
          if (data.ok && data.token && data.user) {
            setAuth(data.token, data.user);
            renderDashboard();
          } else {
            status.textContent = data.error || data.message || "Authentication failed.";
            status.className = "is-err";
          }
        } catch {
          status.textContent = "Could not connect to server.";
          status.className = "is-err";
        } finally {
          btn.disabled = false;
          btn.textContent = mode === "login" ? "Login" : "Create account";
        }
      };
      observeReveals();
    };

    const renderDashboard = async () => {
      const joined = currentUser?.created_at
        ? new Date(currentUser.created_at.replace(" ", "T") + "Z").toLocaleDateString()
        : "Member";
      app.innerHTML = `<div class="page-head">
          <div>
            <span class="eyebrow">My Account</span>
            <h1>Hello, ${esc(currentUser.name)}!</h1>
            <p class="muted">Manage your profile, saved favorites, and chocolate orders.</p>
          </div>
          <button id="logout-btn" class="btn-ghost btn-sm" type="button">Sign out</button>
        </div>

        <div class="account-layout">
          <aside class="profile-card glass-panel reveal">
            <div class="profile-avatar">${esc(userInitials(currentUser.name))}</div>
            <div>
              <h2>${esc(currentUser.name)}</h2>
              <p class="muted">${esc(currentUser.email)}</p>
              ${currentUser.phone ? `<p class="muted" style="font-size:0.88rem">${esc(currentUser.phone)}</p>` : ""}
              <p class="muted" style="font-size:0.78rem;margin-top:0.25rem">Member since ${esc(joined)}</p>
            </div>
            <div class="profile-links">
              <a href="wishlist.html"><span>My Wishlist (${wishlist.length})</span><span>&rarr;</span></a>
              <a href="cart.html"><span>My Cart</span><span>&rarr;</span></a>
              <a href="track.html"><span>Track an Order</span><span>&rarr;</span></a>
              <a href="index.html#catalog"><span>Shop All Chocolates</span><span>&rarr;</span></a>
            </div>
          </aside>

          <section class="orders-panel glass-panel reveal" style="--delay:80ms">
            <h2>My Orders</h2>
            <div id="my-orders-list" class="muted">Loading your orders...</div>
          </section>
        </div>`;

      app.querySelector("#logout-btn").onclick = async () => {
        try { await authFetch("/api/auth/logout", { method: "POST" }); } catch {}
        setAuth("", null);
        renderAuthForm();
      };

      const box = app.querySelector("#my-orders-list");
      try {
        const data = await authFetch("/api/auth/orders");
        if (!data.ok) {
          box.innerHTML = `<p class="muted">Please sign in again to view orders.</p>`;
        } else if (!data.orders.length) {
          box.innerHTML = `<div class="empty-state" style="margin:0;padding:1.5rem 0;text-align:left">
            <p>${currentUser.phone ? "No orders placed with your phone number yet." : "Sign up with your 10-digit phone number to automatically see orders here."}</p>
            <a class="button btn-sm" href="index.html#catalog">Shop chocolates</a>
          </div>`;
        } else {
          box.innerHTML = data.orders.map((o) => `<div class="order-row-card">
            <div>
              <b>Order #${esc(o.id)}</b> &bull; <span style="color:#ffe8b8">₹${esc(o.total)}</span>
              <div class="muted" style="font-size:0.84rem">${esc(o.items)}</div>
              <div class="muted" style="font-size:0.78rem">${esc(o.payment)}</div>
            </div>
            <div style="display:flex;align-items:center;gap:0.6rem;flex-wrap:wrap">
              <span class="status-pill">${esc(o.status)}</span>
              <a class="button btn-ghost btn-sm" href="track.html?id=${encodeURIComponent(o.id)}&phone=${encodeURIComponent(o.phone)}">Track &rarr;</a>
            </div>
          </div>`).join("");
        }
      } catch {
        box.innerHTML = `<p style="color:var(--coral)">Could not load order history.</p>`;
      }
      observeReveals();
    };

    if (authToken) {
      authFetch("/api/auth/me").then((data) => {
        if (data.ok && data.user) {
          setAuth(authToken, data.user);
          renderDashboard();
        } else {
          setAuth("", null);
          renderAuthForm();
        }
      }).catch(() => renderAuthForm());
    } else {
      renderAuthForm();
    }
  },

  admin() {
    let tab = "orders";
    let dashData = null;

    const renderLogin = (msg = "") => {
      app.innerHTML = `<div class="page-head" style="justify-content:center;text-align:center">
          <div>
            <span class="eyebrow">Store Management</span>
            <h1>Admin Sign In</h1>
            <p class="muted">Enter your admin password to manage products and update order statuses.</p>
          </div>
        </div>
        <div class="auth-wrap glass-panel reveal">
          <form id="admin-login-form">
            <div class="field">
              <label for="adm-pw">Admin password</label>
              <div class="pw-wrap">
                <input id="adm-pw" name="password" type="password" placeholder="Enter admin password" required>
                <button type="button" class="pw-toggle" id="adm-pw-toggle">Show</button>
              </div>
            </div>
            <button type="submit">Unlock Admin Panel</button>
          </form>
          <p role="status" id="adm-status" class="${msg ? "is-err" : ""}">${esc(msg)}</p>
          <div class="test-note" style="margin-top:0.9rem">
            Default local password: <b>cocoaadmin</b> (change via <code>$env:ADMIN_PASSWORD</code> before hosting live).
          </div>
        </div>`;

      const pwInput = app.querySelector("#adm-pw");
      const pwToggle = app.querySelector("#adm-pw-toggle");
      pwToggle.onclick = () => {
        const show = pwInput.type === "password";
        pwInput.type = show ? "text" : "password";
        pwToggle.textContent = show ? "Hide" : "Show";
      };

      app.querySelector("#admin-login-form").onsubmit = async (e) => {
        e.preventDefault();
        const status = app.querySelector("#adm-status");
        const data = await post("/api/admin/login", { password: pwInput.value });
        if (data.ok && data.token) {
          adminToken = data.token;
          try { sessionStorage.setItem("adminToken", adminToken); } catch {}
          loadDashboard();
        } else {
          status.textContent = data.error || "Sign in failed.";
          status.className = "is-err";
        }
      };
      observeReveals();
    };

    const renderDashboard = (toastMsg = "", isErr = false) => {
      const { stats, orders, products, statuses } = dashData;
      const cats = [...new Set(["Assorted", "Dark", "Milk", "White", "Truffle", "Praline", "Nuts", "Wafer", ...products.map((p) => p.category)])];

      app.innerHTML = `<div class="page-head">
          <div>
            <span class="eyebrow">Store Management</span>
            <h1>Cocoa Lane Admin</h1>
            <p class="muted">Track orders, update delivery statuses, and add new chocolates live.</p>
          </div>
          <div style="display:flex;gap:0.6rem;flex-wrap:wrap">
            <button id="adm-refresh" class="btn-ghost btn-sm" type="button">Refresh</button>
            <button id="adm-logout" class="btn-ghost btn-sm" type="button">Sign out</button>
          </div>
        </div>

        <div class="kpi-grid">
          <div class="kpi-card glass-panel reveal"><span>Total Products</span><strong>${stats.products}</strong></div>
          <div class="kpi-card glass-panel reveal" style="--delay:40ms"><span>Total Orders</span><strong>${stats.orders}</strong></div>
          <div class="kpi-card glass-panel reveal" style="--delay:80ms"><span>Active Orders</span><strong>${stats.pending}</strong></div>
          <div class="kpi-card glass-panel reveal" style="--delay:120ms"><span>Total Revenue</span><strong>₹${stats.revenue}</strong></div>
        </div>

        <div class="admin-tabs" role="tablist">
          <button type="button" class="auth-tab ${tab === "orders" ? "active" : ""}" data-tab="orders">Orders (${orders.length})</button>
          <button type="button" class="auth-tab ${tab === "products" ? "active" : ""}" data-tab="products">Products (${products.length})</button>
        </div>

        ${toastMsg ? `<p role="status" class="${isErr ? "is-err" : "is-ok"}" style="margin:0 0 1rem">${esc(toastMsg)}</p>` : ""}

        <section class="admin-panel glass-panel">
          ${tab === "orders" ? (
            orders.length ? `<div class="admin-orders-list">
              ${orders.map((o) => `<div class="admin-order-row">
                <div>
                  <div style="display:flex;flex-wrap:wrap;gap:0.5rem;align-items:center;margin-bottom:0.2rem">
                    <b>Order #${esc(o.id)}</b>
                    <span class="status-pill" style="font-size:0.74rem;padding:0.18rem 0.65rem">${esc(o.status)}</span>
                    <b style="color:#7a3e2c">₹${esc(o.total)}</b>
                  </div>
                  <div style="font-size:0.9rem">${esc(o.name)} &bull; <span class="muted">${esc(o.phone)}</span></div>
                  <div class="muted" style="font-size:0.84rem">${esc(o.items)}</div>
                  <div class="muted" style="font-size:0.78rem">${esc(o.payment)} &bull; ${esc(o.address)}</div>
                </div>
                <div class="admin-status-ctrl">
                  <select data-osel="${o.id}" aria-label="Status for order ${o.id}">
                    ${statuses.map((st) => `<option value="${esc(st)}" ${st === o.status ? "selected" : ""}>${esc(st)}</option>`).join("")}
                  </select>
                  <button class="btn-sm" type="button" data-oupdate="${o.id}">Update</button>
                  <a class="button btn-sm btn-whatsapp" href="${buildWhatsAppOrderLink(o, `Cocoa Lane — Order Update: ${o.status}`)}" target="_blank" rel="noopener">WhatsApp</a>
                </div>
              </div>`).join("")}
            </div>` : `<div class="empty-state" style="margin:0;max-width:none"><p>No orders placed yet.</p></div>`
          ) : `<div class="admin-products-layout">
            <div class="admin-add-form">
              <h2 style="margin-bottom:0.9rem">Add New Product</h2>
              <form id="adm-add-form">
                <div class="field">
                  <label for="np-name">Product name</label>
                  <input id="np-name" name="name" maxlength="80" placeholder="e.g. Hazelnut Velvet Bar" required>
                </div>
                <div class="form-grid-2">
                  <div class="field">
                    <label for="np-cat">Category</label>
                    <select id="np-cat" name="category">
                      ${cats.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("")}
                    </select>
                  </div>
                  <div class="field">
                    <label for="np-img">Photo # or URL</label>
                    <input id="np-img" name="image" placeholder="e.g. 14 or https://...">
                  </div>
                </div>
                <div class="form-grid-2">
                  <div class="field">
                    <label for="np-price">Price (₹)</label>
                    <input id="np-price" name="price" type="number" min="1" required placeholder="499">
                  </div>
                  <div class="field">
                    <label for="np-mrp">MRP (₹)</label>
                    <input id="np-mrp" name="mrp" type="number" min="1" placeholder="599">
                  </div>
                </div>
                <div class="field">
                  <label for="np-info">Description</label>
                  <textarea id="np-info" name="info" placeholder="Short tasting notes..."></textarea>
                </div>
                <button type="submit">Add Product</button>
              </form>
            </div>
            <div>
              <h2 style="margin-bottom:0.9rem">Catalog (${products.length})</h2>
              <div class="admin-prod-list">
                ${products.map((p) => `<div class="admin-prod-row">
                  ${img(p)}
                  <div style="min-width:0">
                    <div style="font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(p.name)}</div>
                    <div class="muted" style="font-size:0.8rem">#${p.id} &bull; ${esc(p.category)} &bull; <b>₹${p.price}</b> <s>₹${p.mrp}</s></div>
                  </div>
                  <button type="button" class="btn-danger btn-sm" data-pdel="${p.id}">Delete</button>
                </div>`).join("")}
              </div>
            </div>
          </div>`}
        </section>`;

      app.querySelectorAll("[data-tab]").forEach((btn) => {
        btn.onclick = () => { tab = btn.dataset.tab; renderDashboard(); };
      });
      app.querySelector("#adm-refresh").onclick = () => loadDashboard();
      app.querySelector("#adm-logout").onclick = async () => {
        try { await adminFetch("/api/admin/logout", { method: "POST" }); } catch {}
        adminToken = "";
        try { sessionStorage.removeItem("adminToken"); } catch {}
        renderLogin();
      };

      app.querySelectorAll("[data-oupdate]").forEach((btn) => {
        btn.onclick = async () => {
          const id = btn.dataset.oupdate;
          const status = app.querySelector(`[data-osel="${id}"]`).value;
          btn.disabled = true;
          const data = await adminFetch(`/api/admin/orders/${id}/status`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status }),
          });
          if (data.ok) {
            await loadDashboard(data.message, false);
          } else {
            renderDashboard(data.error || "Update failed.", true);
          }
        };
      });

      const addForm = app.querySelector("#adm-add-form");
      if (addForm) {
        addForm.onsubmit = async (e) => {
          e.preventDefault();
          const payload = Object.fromEntries(new FormData(e.target));
          const data = await adminFetch("/api/admin/products", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
          if (data.ok) {
            await loadDashboard(data.message, false);
          } else {
            renderDashboard(data.error || "Could not add product.", true);
          }
        };
      }

      app.querySelectorAll("[data-pdel]").forEach((btn) => {
        btn.onclick = async () => {
          const id = btn.dataset.pdel;
          if (!confirm(`Delete product #${id}?`)) return;
          const data = await adminFetch(`/api/admin/products/${id}`, { method: "DELETE" });
          if (data.ok) await loadDashboard(data.message, false);
          else renderDashboard(data.error || "Delete failed.", true);
        };
      });

      observeReveals();
    };

    const loadDashboard = async (toastMsg = "", isErr = false) => {
      const data = await adminFetch("/api/admin/dashboard");
      if (data.ok) {
        dashData = data;
        renderDashboard(toastMsg, isErr);
      } else if (data.status === 401) {
        adminToken = "";
        try { sessionStorage.removeItem("adminToken"); } catch {}
        renderLogin(toastMsg);
      } else {
        renderLogin(data.error || "Could not load admin panel.");
      }
    };

    if (adminToken) loadDashboard();
    else renderLogin();
  },

  offers() {
    app.innerHTML = `${offerBanner()}
      <div class="ad reveal">
        <h1>10% off your order</h1>
        <p class="muted">Enter this code at checkout:</p>
        <div class="code-chip">SWEET10</div>
        <div style="margin-top:1.1rem">
          <a class="button" href="index.html">Shop now</a>
        </div>
      </div>`;
    observeReveals();
  },
};

/* ---------- Boot ---------- */
setupChrome();
setupCinematicScroll();
setupPWA();
save();
saveWishlist();
if (authToken && page !== "account") {
  authFetch("/api/auth/me").then((data) => {
    if (data.ok && data.user) setAuth(authToken, data.user);
    else setAuth("", null);
  }).catch(() => {});
}
fetch("/api/products")
  .then((r) => r.json())
  .then((products) => {
    views[page]?.(products);
    /* Warm browser + service worker cache for all product photos so scrolling is instant */
    if (Array.isArray(products)) {
      const preload = () => products.forEach((p) => { const im = new Image(); im.decoding = "async"; im.src = p.image || `photos/${p.id}.jpg`; });
      if ("requestIdleCallback" in window) requestIdleCallback(preload, { timeout: 600 });
      else setTimeout(preload, 120);
    }
  })
  .catch(() => {
    app.innerHTML = `<div class="empty-state glass-panel"><p>Could not load chocolates. Make sure the server is running.</p></div>`;
  });
