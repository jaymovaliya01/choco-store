const fs = require("node:fs");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const dbPath = process.env.DB_PATH || path.join(__dirname, "photos.db");
fs.mkdirSync(path.dirname(dbPath), { recursive: true });
const db = new DatabaseSync(dbPath);

db.exec(`
  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY, name TEXT, category TEXT, price INTEGER, mrp INTEGER, info TEXT);
  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY, name TEXT, phone TEXT, address TEXT, payment TEXT,
    items TEXT, total INTEGER, status TEXT DEFAULT 'Order received');
  CREATE TABLE IF NOT EXISTS reviews (
    id INTEGER PRIMARY KEY,
    product_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
    comment TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    phone TEXT DEFAULT '',
    password_hash TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    expires_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS admin_sessions (
    token TEXT PRIMARY KEY,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    expires_at INTEGER NOT NULL
  );
`);

/* Safely add optional image column for admin-created products */
const prodCols = db.prepare("PRAGMA table_info(products)").all().map((c) => c.name);
if (!prodCols.includes("image")) {
  db.exec("ALTER TABLE products ADD COLUMN image TEXT DEFAULT ''");
}

const revCount = db.prepare("SELECT COUNT(*) AS c FROM reviews").get().c;
if (revCount === 0) {
  const seedRev = db.prepare("INSERT INTO reviews (product_id, name, rating, comment) VALUES (?, ?, ?, ?)");
  const starterReviews = [
    [1, "Aarav S.", 5, "Rich balance of dark, milk, and white bars. Arrived perfectly packed with zero melting!"],
    [1, "Meera K.", 4, "Lovely assortment for family movie night. Smooth texture and not overly sweet."],
    [14, "Rohan P.", 5, "Crunchy toasted almonds in every bite. Easily my favorite bar from Cocoa Lane."],
    [16, "Priya N.", 5, "Proper deep cacao snap without bitterness. Feels truly handcrafted."],
    [20, "Kabir M.", 5, "Bought these pralines as a gift and everyone loved the presentation and creamy center."],
    [21, "Ananya R.", 5, "Melt-in-the-mouth truffles with fun toppings. Worth every rupee!"],
    [27, "Sneha D.", 5, "Stunning royal tray — looked gorgeous on the table and tasted even better."],
  ];
  for (const [pid, name, rating, comment] of starterReviews) {
    seedRev.run(pid, name, rating, comment);
  }
}

const list = `Trio Bars|Assorted|499
Marble Bar Mix|Assorted|549
Classic Bar Collection|Assorted|599
Dark and White Pieces|Assorted|349
Milk Crumble Bar|Milk|299
Dark and White Shavings|Dark|329
Broken White and Dark|White|279
Milk Shaving Bar|Milk|319
Cacao Milk and White|White|399
Paper Wrapped Dark|Dark|449
Cocoa Nib Bar|White|429
Sharing Pieces|Milk|379
Dark Crumb Bar|Dark|359
Almond Bar Selection|Nuts|649
Stacked Dark Bar|Dark|399
Gourmet Dark Bar|Dark|499
Designer Dark Squares|Dark|529
Rustic Broken Pieces|Dark|249
Cream Wafer Bar|Wafer|199
White Plate Pralines|Praline|699
Topped Truffle Mix|Truffle|799
Black Plate Praline|Praline|649
Paper Cup Pralines|Praline|749
Cocoa Dusted Truffles|Truffle|599
Boxed Truffles|Truffle|999
Nut Sprinkle Truffles|Nuts|699
Royal Truffle Tray|Truffle|1299`.split("\n");

const add = db.prepare("INSERT OR REPLACE INTO products (id, name, category, price, mrp, info) VALUES (?, ?, ?, ?, ?, ?)");
list.forEach((line, i) => {
  const [name, category, price] = line.split("|");
  if (!fs.existsSync(path.join(__dirname, "public/photos", `${i + 1}.jpg`))) return;
  add.run(i + 1, name, category, Number(price), Number(price) + 100, `${category} chocolate.`);
});

module.exports = db;