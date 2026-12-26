const $ = (s) => document.querySelector(s);
let products = [];
let category = "All";
const cart = new Map();

function tilt(el) {
  el.onpointermove = (e) => {
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    el.style.transform = `perspective(700px) rotateY(${x * 14}deg) rotateX(${-y * 14}deg)`;
  };
  el.onpointerleave = () => (el.style.transform = "");
}

function drawProducts() {
  const word = $("#search").value.toLowerCase();
  $("#products").innerHTML = "";
  products
    .filter((p) => (category === "All" || p.category === category) && p.name.toLowerCase().includes(word))
    .forEach((p) => {
      const off = Math.round((1 - p.price / p.mrp) * 100);
      const card = document.createElement("article");
      card.className = "tilt";
      card.innerHTML = `${off ? `<span class="badge">${off}% off</span>` : ""}
        <div class="photo"><img src="images/${p.image}" alt="${p.name}" onerror="this.remove()"></div>
        <h3>${p.name}</h3>
        <p><b>₹${p.price}</b> ${off ? `<s>₹${p.mrp}</s>` : ""}</p>
        <button>Add to cart</button>`;
      card.querySelector("button").onclick = () => {
        cart.set(p.id, Math.min((cart.get(p.id) || 0) + 1, 20));
        drawCart();
      };
      tilt(card);
      $("#products").append(card);
    });
}

function drawCart() {
  let total = 0;
  let count = 0;
  $("#items").innerHTML = "";
  cart.forEach((qty, id) => {
    const p = products.find((x) => x.id === id);
    total += p.price * qty;
    count += qty;
    const li = document.createElement("li");
    li.textContent = `${p.name} x ${qty} `;
    const remove = document.createElement("button");
    remove.textContent = "Remove";
    remove.onclick = () => { cart.delete(id); drawCart(); };
    li.append(remove);
    $("#items").append(li);
  });
  $("#count").textContent = count;
  $("#total").textContent = `Total: ₹${total}`;
}

async function start() {
  products = await (await fetch("/api/products")).json();
  for (const name of ["All", ...new Set(products.map((p) => p.category))]) {
    const button = document.createElement("button");
    button.textContent = name;
    button.onclick = () => { category = name; drawProducts(); };
    $("#filters").append(button);
  }
  drawProducts();
  drawCart();
}

$("#search").oninput = drawProducts;
tilt($(".hero .tilt"));

$("#orderForm").onsubmit = async (e) => {
  e.preventDefault();
  const form = e.target;
  const items = [...cart].map(([id, qty]) => ({ id, qty }));
  const res = await fetch("/api/orders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...Object.fromEntries(new FormData(form)), items }),
  });
  const data = await res.json();
  $("#status").textContent = data.message || data.error;
  if (res.ok) { cart.clear(); drawCart(); form.reset(); }
};

start();