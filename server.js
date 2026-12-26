const express = require("express");
const path = require("node:path");
const crypto = require("node:crypto");
const db = require("./db");
const app = express();
app.use(express.json());
app.use("/photos", express.static(path.join(__dirname, "public/photos"), {
  maxAge: "30d",
  immutable: true,
}));
app.use("/assets", express.static(path.join(__dirname, "public/assets"), {
  maxAge: "30d",
}));
app.use(express.static(path.join(__dirname, "public"), {
  maxAge: "1h",
}));

/* ---------- Auth Helpers (scrypt + SQLite sessions) ---------- */
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(String(password), salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, key] = String(stored || "").split(":");
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(String(password), salt, 64);
  const saved = Buffer.from(key, "hex");
  return derived.length === saved.length && crypto.timingSafeEqual(derived, saved);
}

function createSession(userId) {
  const token = crypto.randomBytes(32).toString("hex");
  const expiresAt = Date.now() + SESSION_MS;
  db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(Date.now());
  db.prepare("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)")
    .run(token, userId, expiresAt);
  return token;
}

function getToken(req) {
  const auth = String(req.headers.authorization || "");
  if (auth.startsWith("Bearer ")) return auth.slice(7).trim();
  return String(req.headers["x-auth-token"] || "").trim();
}

function getAuthUser(req) {
  const token = getToken(req);
  if (!token) return null;
  const row = db.prepare(`
    SELECT u.id, u.name, u.email, u.phone, u.created_at, s.expires_at
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token = ?
  `).get(token);
  if (!row || row.expires_at < Date.now()) {
    if (row) db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
    return null;
  }
  const { expires_at, ...user } = row;
  return user;
}

app.post("/api/auth/signup", (req, res) => {
  const name = String(req.body?.name ?? "").trim();
  const email = String(req.body?.email ?? "").trim().toLowerCase();
  const phone = String(req.body?.phone ?? "").trim();
  const password = String(req.body?.password ?? "");

  if (name.length < 2 || name.length > 60) {
    return res.status(400).json({ ok: false, error: "Enter your full name (2–60 characters)." });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ ok: false, error: "Enter a valid email address." });
  }
  if (phone && !/^\d{10}$/.test(phone)) {
    return res.status(400).json({ ok: false, error: "Phone must be 10 digits (or leave blank)." });
  }
  if (password.length < 6) {
    return res.status(400).json({ ok: false, error: "Password must be at least 6 characters." });
  }

  const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
  if (existing) {
    return res.status(409).json({ ok: false, error: "An account with this email already exists." });
  }

  const result = db.prepare(
    "INSERT INTO users (name, email, phone, password_hash) VALUES (?, ?, ?, ?)"
  ).run(name, email, phone, hashPassword(password));
  const userId = Number(result.lastInsertRowid);
  const token = createSession(userId);
  const user = db.prepare("SELECT id, name, email, phone, created_at FROM users WHERE id = ?").get(userId);
  res.status(201).json({ ok: true, message: "Account created! Welcome to Cocoa Lane.", token, user });
});

app.post("/api/auth/login", (req, res) => {
  const email = String(req.body?.email ?? "").trim().toLowerCase();
  const password = String(req.body?.password ?? "");
  if (!email || !password) {
    return res.status(400).json({ ok: false, error: "Enter your email and password." });
  }
  const row = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
  if (!row || !verifyPassword(password, row.password_hash)) {
    return res.status(401).json({ ok: false, error: "Invalid email or password." });
  }
  const token = createSession(row.id);
  const user = { id: row.id, name: row.name, email: row.email, phone: row.phone, created_at: row.created_at };
  res.json({ ok: true, message: `Welcome back, ${user.name}!`, token, user });
});

app.get("/api/auth/me", (req, res) => {
  const user = getAuthUser(req);
  if (!user) return res.status(401).json({ ok: false, error: "Not signed in." });
  res.json({ ok: true, user });
});

app.post("/api/auth/logout", (req, res) => {
  const token = getToken(req);
  if (token) db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
  res.json({ ok: true, message: "Signed out." });
});

app.get("/api/auth/orders", (req, res) => {
  const user = getAuthUser(req);
  if (!user) return res.status(401).json({ ok: false, error: "Please sign in first." });
  if (!user.phone) return res.json({ ok: true, orders: [] });
  const orders = db.prepare(
    "SELECT id, name, phone, address, payment, items, total, status FROM orders WHERE phone = ? ORDER BY id DESC LIMIT 20"
  ).all(user.phone);
  res.json({ ok: true, orders });
});

/* ---------- Admin Auth & Management Endpoints ---------- */
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "cocoaadmin";
const ORDER_STATUSES = ["Order received", "Preparing", "Out for delivery", "Delivered"];

function safePasswordEquals(input, secret) {
  const h1 = crypto.createHash("sha256").update(String(input || "")).digest();
  const h2 = crypto.createHash("sha256").update(String(secret || "")).digest();
  return crypto.timingSafeEqual(h1, h2);
}

function getAdminToken(req) {
  const auth = String(req.headers.authorization || "");
  if (auth.startsWith("Bearer ")) return auth.slice(7).trim();
  return String(req.headers["x-admin-token"] || "").trim();
}

function requireAdmin(req, res, next) {
  const token = getAdminToken(req);
  if (!token) return res.status(401).json({ ok: false, error: "Admin sign in required." });
  const row = db.prepare("SELECT token, expires_at FROM admin_sessions WHERE token = ?").get(token);
  if (!row || row.expires_at < Date.now()) {
    if (row) db.prepare("DELETE FROM admin_sessions WHERE token = ?").run(token);
    return res.status(401).json({ ok: false, error: "Admin session expired. Please sign in again." });
  }
  next();
}

app.post("/api/admin/login", (req, res) => {
  const password = String(req.body?.password ?? "");
  if (!safePasswordEquals(password, ADMIN_PASSWORD)) {
    return res.status(401).json({ ok: false, error: "Wrong admin password." });
  }
  const token = crypto.randomBytes(32).toString("hex");
  db.prepare("DELETE FROM admin_sessions WHERE expires_at < ?").run(Date.now());
  db.prepare("INSERT INTO admin_sessions (token, expires_at) VALUES (?, ?)")
    .run(token, Date.now() + 24 * 60 * 60 * 1000);
  res.json({ ok: true, message: "Signed in to Admin Panel.", token });
});

app.get("/api/admin/me", requireAdmin, (req, res) => res.json({ ok: true }));

app.post("/api/admin/logout", (req, res) => {
  const token = getAdminToken(req);
  if (token) db.prepare("DELETE FROM admin_sessions WHERE token = ?").run(token);
  res.json({ ok: true });
});

app.get("/api/admin/dashboard", requireAdmin, (req, res) => {
  const products = db.prepare(`
    SELECT p.*,
      ROUND(COALESCE(AVG(r.rating), 0), 1) AS rating_avg,
      COUNT(r.id) AS review_count
    FROM products p
    LEFT JOIN reviews r ON r.product_id = p.id
    GROUP BY p.id
    ORDER BY p.id DESC
  `).all();
  const orders = db.prepare(
    "SELECT id, name, phone, address, payment, items, total, status FROM orders ORDER BY id DESC"
  ).all();
  const revenue = orders.reduce((s, o) => s + Number(o.total || 0), 0);
  const pending = orders.filter((o) => String(o.status).toLowerCase() !== "delivered").length;
  res.json({
    ok: true,
    statuses: ORDER_STATUSES,
    stats: { products: products.length, orders: orders.length, pending, revenue },
    orders,
    products,
  });
});

app.post("/api/admin/products", requireAdmin, (req, res) => {
  const name = String(req.body?.name ?? "").trim();
  const category = String(req.body?.category ?? "").trim();
  const price = Math.round(Number(req.body?.price));
  const mrpRaw = Number(req.body?.mrp);
  const mrp = Number.isFinite(mrpRaw) && mrpRaw >= price ? Math.round(mrpRaw) : price + 100;
  const info = String(req.body?.info ?? "").trim() || `${category} chocolate.`;
  const rawImg = String(req.body?.image ?? "").trim();

  if (name.length < 2 || name.length > 80) {
    return res.status(400).json({ ok: false, error: "Enter a product name (2–80 characters)." });
  }
  if (!category || category.length > 30) {
    return res.status(400).json({ ok: false, error: "Enter a valid category." });
  }
  if (!Number.isFinite(price) || price < 1 || price > 100000) {
    return res.status(400).json({ ok: false, error: "Enter a valid price in ₹." });
  }

  let image = "";
  if (rawImg) {
    if (/^\d+$/.test(rawImg)) {
      image = `photos/${rawImg}.jpg`;
    } else if (/^https?:\/\//i.test(rawImg) || /^photos\/[\w.-]+\.(jpg|jpeg|png|webp)$/i.test(rawImg)) {
      image = rawImg;
    } else {
      return res.status(400).json({ ok: false, error: "Image must be a photo number (e.g. 1), photos/1.jpg, or https:// URL." });
    }
  } else {
    image = "photos/1.jpg";
  }

  const result = db.prepare(
    "INSERT INTO products (name, category, price, mrp, info, image) VALUES (?, ?, ?, ?, ?, ?)"
  ).run(name, category, price, mrp, info, image);

  const product = db.prepare("SELECT * FROM products WHERE id = ?").get(Number(result.lastInsertRowid));
  res.status(201).json({ ok: true, message: `Added "${name}" (#${product.id}).`, product });
});

app.delete("/api/admin/products/:id", requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const info = db.prepare("DELETE FROM products WHERE id = ?").run(id);
  if (!info.changes) return res.status(404).json({ ok: false, error: "Product not found." });
  res.json({ ok: true, message: `Deleted product #${id}.` });
});

app.patch("/api/admin/orders/:id/status", requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const status = String(req.body?.status ?? "").trim();
  if (!ORDER_STATUSES.includes(status)) {
    return res.status(400).json({ ok: false, error: "Invalid order status." });
  }
  const info = db.prepare("UPDATE orders SET status = ? WHERE id = ?").run(status, id);
  if (!info.changes) return res.status(404).json({ ok: false, error: "Order not found." });
  const order = db.prepare("SELECT * FROM orders WHERE id = ?").get(id);
  res.json({ ok: true, message: `Order #${id} updated to "${status}".`, order });
});

app.get("/api/products", (req, res) => {
  const rows = db.prepare(`
    SELECT p.*,
      ROUND(COALESCE(AVG(r.rating), 0), 1) AS rating_avg,
      COUNT(r.id) AS review_count
    FROM products p
    LEFT JOIN reviews r ON r.product_id = p.id
    GROUP BY p.id
    ORDER BY p.id ASC
  `).all();
  res.json(rows);
});

const getProductReviewSummary = (productId) => {
  const reviews = db.prepare(
    "SELECT id, product_id, name, rating, comment, created_at FROM reviews WHERE product_id = ? ORDER BY id DESC"
  ).all(productId);
  const count = reviews.length;
  const avg = count ? Math.round((reviews.reduce((s, r) => s + r.rating, 0) / count) * 10) / 10 : 0;
  return { avg, count, reviews };
};

app.get("/api/reviews/:productId", (req, res) => {
  const pid = Number(req.params.productId);
  if (!Number.isInteger(pid) || pid < 1) {
    return res.status(400).json({ ok: false, error: "Invalid product ID." });
  }
  res.json({ ok: true, ...getProductReviewSummary(pid) });
});

app.post("/api/reviews/:productId", (req, res) => {
  const pid = Number(req.params.productId);
  const product = db.prepare("SELECT id FROM products WHERE id = ?").get(pid);
  if (!product) {
    return res.status(404).json({ ok: false, error: "Product not found." });
  }
  const name = String(req.body?.name ?? "").trim();
  const comment = String(req.body?.comment ?? "").trim();
  const rating = Number(req.body?.rating);

  if (name.length < 2 || name.length > 50) {
    return res.status(400).json({ ok: false, error: "Please enter your name (2–50 characters)." });
  }
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return res.status(400).json({ ok: false, error: "Please choose a star rating from 1 to 5." });
  }
  if (comment.length < 5 || comment.length > 500) {
    return res.status(400).json({ ok: false, error: "Review must be between 5 and 500 characters." });
  }

  db.prepare("INSERT INTO reviews (product_id, name, rating, comment) VALUES (?, ?, ?, ?)")
    .run(pid, name, rating, comment);

  res.status(201).json({
    ok: true,
    message: "Thank you! Your review has been posted.",
    ...getProductReviewSummary(pid),
  });
});

app.post("/api/orders", (req, res) => {
  const { name, phone, address, payment, coupon, items } = req.body ?? {};
  const bad = (msg = "Check your details and cart.") => res.status(400).json({ ok: false, error: msg });
  const filled = (v) => typeof v === "string" && v.trim();
  if (!filled(name) || !filled(address) || !/^\d{10}$/.test(String(phone ?? "").trim())) return bad();

  const payStr = String(payment ?? "").trim();
  const isValidPayment =
    ["Cash on Delivery", "UPI (demo)", "Card (demo)"].includes(payStr) ||
    (payStr.length <= 64 && (/^UPI\b/.test(payStr) || /^Card\b/.test(payStr)));
  if (!isValidPayment) return bad("Choose a valid payment method.");
  if (!Array.isArray(items) || !items.length) return bad("Your cart is empty.");

  let subtotal = 0;
  const lines = [];
  for (const item of items) {
    const p = db.prepare("SELECT * FROM products WHERE id = ?").get(Number(item?.id));
    const qty = Number(item?.qty);
    if (!p || !Number.isInteger(qty) || qty < 1 || qty > 20) return bad();
    subtotal += p.price * qty;
    lines.push(`${p.name} x ${qty}`);
  }
  const cleanCoupon = String(coupon ?? "").trim().toUpperCase();
  const appliedCoupon = cleanCoupon === "SWEET10" ? "SWEET10" : "";
  const total = appliedCoupon ? Math.round(subtotal * 0.9) : subtotal;
  const discount = subtotal - total;
  const cleanPhone = String(phone).trim();
  const cleanName = name.trim();
  const cleanAddress = address.trim();
  const itemsText = lines.join(", ");

  const result = db.prepare(
    "INSERT INTO orders (name, phone, address, payment, items, total) VALUES (?, ?, ?, ?, ?, ?)"
  ).run(cleanName, cleanPhone, cleanAddress, payStr, itemsText, total);

  const id = Number(result.lastInsertRowid);
  res.status(201).json({
    ok: true,
    message: `Order #${id} placed. Total ₹${total}`,
    order: {
      id,
      name: cleanName,
      phone: cleanPhone,
      address: cleanAddress,
      payment: payStr,
      items: itemsText,
      subtotal,
      discount,
      coupon: appliedCoupon,
      total,
      status: "Order received",
    },
  });
});

app.post("/api/track", (req, res) => {
  const { orderId, phone } = req.body ?? {};
  const order = db.prepare("SELECT id, name, address, payment, items, total, status FROM orders WHERE id = ? AND phone = ?")
    .get(Number(orderId), String(phone ?? "").trim());
  if (!order) {
    return res.status(404).json({ ok: false, message: "No order found with that order number and phone." });
  }
  res.json({
    ok: true,
    message: `${order.status}: ${order.items}, ₹${order.total}, ${order.payment}`,
    order,
  });
});

/* ---------- Razorpay Test Mode Integration (zero extra packages) ---------- */
const RAZORPAY_KEY_ID = String(process.env.RAZORPAY_KEY_ID || "").trim();
const RAZORPAY_KEY_SECRET = String(process.env.RAZORPAY_KEY_SECRET || "").trim();
const RAZORPAY_ENABLED = Boolean(RAZORPAY_KEY_ID && RAZORPAY_KEY_SECRET);

function computeCartTotals(items, coupon = "") {
  if (!Array.isArray(items) || !items.length) return { error: "Your cart is empty." };
  let subtotal = 0;
  const lines = [];
  for (const item of items) {
    const p = db.prepare("SELECT * FROM products WHERE id = ?").get(Number(item?.id));
    const qty = Number(item?.qty);
    if (!p || !Number.isInteger(qty) || qty < 1 || qty > 20) {
      return { error: "Check your details and cart." };
    }
    subtotal += p.price * qty;
    lines.push(`${p.name} x ${qty}`);
  }
  const cleanCoupon = String(coupon ?? "").trim().toUpperCase();
  const appliedCoupon = cleanCoupon === "SWEET10" ? "SWEET10" : "";
  const total = appliedCoupon ? Math.round(subtotal * 0.9) : subtotal;
  return {
    subtotal,
    discount: subtotal - total,
    coupon: appliedCoupon,
    total,
    itemsText: lines.join(", "),
  };
}

app.get("/api/payments/config", (req, res) => {
  res.json({
    ok: true,
    razorpayEnabled: RAZORPAY_ENABLED,
    keyId: RAZORPAY_ENABLED ? RAZORPAY_KEY_ID : "",
    isTestMode: RAZORPAY_KEY_ID.startsWith("rzp_test_"),
  });
});

app.post("/api/payments/razorpay/order", async (req, res) => {
  if (!RAZORPAY_ENABLED) {
    return res.status(503).json({
      ok: false,
      error: "Razorpay keys not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in PowerShell first.",
    });
  }
  const { name, phone, address, coupon, items } = req.body ?? {};
  const filled = (v) => typeof v === "string" && v.trim();
  if (!filled(name) || !filled(address) || !/^\d{10}$/.test(String(phone ?? "").trim())) {
    return res.status(400).json({ ok: false, error: "Fill in your name, 10-digit phone, and delivery address first." });
  }
  const calc = computeCartTotals(items, coupon);
  if (calc.error) return res.status(400).json({ ok: false, error: calc.error });

  try {
    const basicAuth = Buffer.from(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`).toString("base64");
    const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${basicAuth}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: calc.total * 100, // paise
        currency: "INR",
        receipt: `cocoa_${Date.now()}`,
        notes: { customer: name.trim(), phone: String(phone).trim(), coupon: calc.coupon || "none" },
      }),
    });
    const rzpOrder = await rzpRes.json();
    if (!rzpRes.ok || !rzpOrder?.id) {
      return res.status(502).json({ ok: false, error: rzpOrder?.error?.description || "Could not create Razorpay order." });
    }
    res.json({
      ok: true,
      keyId: RAZORPAY_KEY_ID,
      orderId: rzpOrder.id,
      amount: rzpOrder.amount,
      currency: rzpOrder.currency,
      total: calc.total,
      subtotal: calc.subtotal,
      discount: calc.discount,
      coupon: calc.coupon,
    });
  } catch {
    res.status(502).json({ ok: false, error: "Could not reach Razorpay API. Check your internet connection." });
  }
});

app.post("/api/payments/razorpay/verify", (req, res) => {
  if (!RAZORPAY_ENABLED) {
    return res.status(503).json({ ok: false, error: "Razorpay keys not configured." });
  }
  const {
    name, phone, address, coupon, items,
    razorpay_order_id, razorpay_payment_id, razorpay_signature,
  } = req.body ?? {};

  const filled = (v) => typeof v === "string" && v.trim();
  if (!filled(name) || !filled(address) || !/^\d{10}$/.test(String(phone ?? "").trim())) {
    return res.status(400).json({ ok: false, error: "Check your delivery details." });
  }
  if (!filled(razorpay_order_id) || !filled(razorpay_payment_id) || !filled(razorpay_signature)) {
    return res.status(400).json({ ok: false, error: "Missing Razorpay payment confirmation." });
  }

  const expected = crypto
    .createHmac("sha256", RAZORPAY_KEY_SECRET)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest("hex");
  const sigBuf = Buffer.from(String(razorpay_signature));
  const expBuf = Buffer.from(expected);
  const valid = sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf);
  if (!valid) {
    return res.status(400).json({ ok: false, error: "Payment signature verification failed." });
  }

  const calc = computeCartTotals(items, coupon);
  if (calc.error) return res.status(400).json({ ok: false, error: calc.error });

  const cleanName = name.trim();
  const cleanPhone = String(phone).trim();
  const cleanAddress = address.trim();
  const label = `Razorpay Test (${razorpay_payment_id})`.slice(0, 64);

  const result = db.prepare(
    "INSERT INTO orders (name, phone, address, payment, items, total) VALUES (?, ?, ?, ?, ?, ?)"
  ).run(cleanName, cleanPhone, cleanAddress, label, calc.itemsText, calc.total);

  const id = Number(result.lastInsertRowid);
  res.status(201).json({
    ok: true,
    message: `Order #${id} paid via Razorpay! Total ₹${calc.total}`,
    order: {
      id,
      name: cleanName,
      phone: cleanPhone,
      address: cleanAddress,
      payment: label,
      items: calc.itemsText,
      subtotal: calc.subtotal,
      discount: calc.discount,
      coupon: calc.coupon,
      total: calc.total,
      status: "Order received",
    },
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Open http://localhost:${PORT}`);
  console.log(`Razorpay Test Mode: ${RAZORPAY_ENABLED ? "ENABLED (" + RAZORPAY_KEY_ID.slice(0, 14) + "...)" : "not configured (demo UPI/Card/COD active)"}`);
});