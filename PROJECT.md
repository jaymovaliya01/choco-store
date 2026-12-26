# Cocoa Lane — Project Map

Read this file first before inspecting source files. Update it at the end of every completed step.

## Stack & Run
- **Runtime:** Node.js (CommonJS, uses built-in `node:sqlite`)
- **Server:** Express `^5.3.0` (`server.js`), port `3000` (`http://localhost:3000`)
- **Database:** `photos.db` (override via `DB_PATH` env var for persistent cloud disks). Legacy unused files: `chocos.db`, `shop.db`, `store.db`, `public/choco.js`, `public/script.js`
- **Start command:** `npm start` (`node server.js`, requires Node `>=22.5.0`)
- **No build step.** Static files served from `public/`.

## File Map
| Path | Purpose |
|---|---|
| `package.json` | Dependencies (`express ^5.3.0`), `type: "commonjs"` |
| `db.js` | Opens `photos.db`, creates `products` & `orders` tables, seeds up to 27 products only if `public/photos/<id>.jpg` exists |
| `server.js` | Express API + static file server for `public/` |
| `public/index.html` | Home/catalog page (`data-page="index"`) |
| `public/product.html` | Product detail page (`data-page="product"`) |
| `public/cart.html` | Cart page (`data-page="cart"`) |
| `public/checkout.html` | Checkout page (`data-page="checkout"`) |
| `public/track.html` | Order tracking page (`data-page="track"`) |
| `public/offers.html` | Offers page (`data-page="offers"`) |
| `public/wishlist.html` | Wishlist page (`data-page="wishlist"`) |
| `public/account.html` | Sign up, login & profile dashboard (`data-page="account"`) |
| `public/admin.html` | Password-protected Admin dashboard (`data-page="admin"`) |
| `public/logo.svg` | Custom Cocoa Lane vector emblem |
| `public/style.css` | Full glassmorphism theme, animated gradient, animations, mobile styles, reduced-motion |
| `public/app.js` | SPA-like view renderer keyed by `body[data-page]`, cart (`localStorage["cart2"]`), visual FX (scroll reveal, 3D tilt, flying add-to-cart, bg shapes) |
| `public/photos/*.jpg` | Real product photos (`1.jpg`–`23.jpg`, `25.jpg`–`27.jpg`; `24.jpg` missing so product 24 is skipped) |

## Database Schema (`photos.db`)
- `products(id INTEGER PRIMARY KEY, name TEXT, category TEXT, price INTEGER, mrp INTEGER, info TEXT, image TEXT DEFAULT '')`
- `admin_sessions(token TEXT PRIMARY KEY, created_at TEXT DEFAULT CURRENT_TIMESTAMP, expires_at INTEGER NOT NULL)`
- `orders(id INTEGER PRIMARY KEY, name TEXT, phone TEXT, address TEXT, payment TEXT, items TEXT, total INTEGER, status TEXT DEFAULT 'Order received')`

- `reviews(id INTEGER PRIMARY KEY, product_id INTEGER NOT NULL, name TEXT NOT NULL, rating INTEGER NOT NULL, comment TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP)`
- `users(id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE COLLATE NOCASE, phone TEXT DEFAULT '', password_hash TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP)`
- `sessions(token TEXT PRIMARY KEY, user_id INTEGER NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP, expires_at INTEGER NOT NULL)`

## API Endpoints (`server.js`)
- `POST /api/auth/signup` → `{ ok, token, user }` (`scrypt` hashed password)
- `POST /api/auth/login` → `{ ok, token, user }`
- `GET /api/auth/me` → `{ ok, user }` (Bearer token)
- `POST /api/auth/logout` → deletes session
- `GET /api/auth/orders` → logged-in user's orders matched by phone
- `GET /api/products` → array of all products including `rating_avg` & `review_count`
- `GET /api/reviews/:productId` → `{ ok, avg, count, reviews }`
- `POST /api/reviews/:productId` → body `{ name, rating (1..5), comment }`. Saves to SQLite & returns updated `{ ok, message, avg, count, reviews }`
- `POST /api/orders` → body `{ name, phone, address, payment, coupon, items:[{id,qty}] }`. Validates 10-digit phone, qty `1..20`, payment (`Cash on Delivery`, `UPI...`, `Card...` — masked last-4 only, never raw card/CVV). Coupon `SWEET10` gives 10% off. Returns `{ ok, message, order }`.
- `POST /api/track` → body `{ orderId, phone }`. Returns `{ ok, message, order }` (404 when not found).

- `POST /api/admin/login` → body `{ password }` (env `ADMIN_PASSWORD`, default `cocoaadmin`). Returns `{ ok, token }`
- `GET /api/admin/dashboard` → protected KPI stats, orders, products
- `POST /api/admin/products` → protected add product (supports photo # or `https://` URL)
- `DELETE /api/admin/products/:id` → protected delete product
- `PATCH /api/admin/orders/:id/status` → protected update status (`Order received`, `Preparing`, `Out for delivery`, `Delivered`)

- `GET /api/payments/config` → `{ ok, razorpayEnabled, keyId, isTestMode }`
- `POST /api/payments/razorpay/order` → creates Razorpay order in paise via REST API (server-computed total + `SWEET10`)
- `POST /api/payments/razorpay/verify` → verifies HMAC-SHA256 signature with `timingSafeEqual` & saves order

## HTML Shell Contract (all 9 pages)
- `<body data-page="index|product|cart|checkout|track|offers">`
- `<header>` with brand link + `<nav>` containing `Cart (<span id="count">0</span>)`
- `<main id="app"></main>`
- Loads `style.css` and `<script type="module" src="app.js"></script>`

## Design Tokens (`public/style.css`)
- Theme: Velvet espresso / plum-cocoa dark moving gradient + warm amber/gold accents
- Glass: `--glass-bg`, `--glass-bg-strong`, `--glass-border`, `backdrop-filter: blur(18px) saturate(140%)`
- Accent: `--gold: #f5b942`, `--caramel: #e68e36`
- Text: `--text: #fff4ea`, `--muted: #d9bfb0`
- Reduced motion respected in both CSS (`@media (prefers-reduced-motion: reduce)`) and JS (`prefersReducedMotion`).

## Upgrade Roadmap & Status
- [x] **Step 1:** Glass design & animations (full-width layout, no side shapes, upgraded Cart, Checkout w/ UPI+Card test UI, Order Confirmed receipt, enhanced Track Order w/ recent orders)
- [x] **Step 2:** Home page upgrades (hero slider, best sellers, new arrivals, footer w/ logo + payment badges + license, real photo PowerShell command for missing `24.jpg`)
- [x] **Step 3:** Category filters, price sorting, and enhanced multi-word search
- [x] **Step 4:** Wishlist (`public/wishlist.html` + heart buttons + badge), product reviews & star ratings (SQLite + API + UI + `Highest Rated` sort)
- [x] **Step 5:** User sign up & login (`scrypt` + SQLite sessions + `public/account.html` + header avatar + order history + checkout/review autofill)
- [x] **Step 6:** Password-protected Admin page (`public/admin.html`, add/delete products, update order status, KPI stats)
- [x] **Step 7:** Razorpay test mode payment integration (REST API + HMAC-SHA256 verification + Checkout popup + `npm start` & `PORT` ready) — *ALL 7 STEPS COMPLETE!*
