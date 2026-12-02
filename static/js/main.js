/* ShopSphere - shared helpers + cart (Local Storage) */
(function () {
  "use strict";
  var KEY = "shopsphere_cart_v1";
  var S = window.SHOP;

  function esc(s) { return String(s); }

  // Indian digit grouping: 1234567 -> 12,34,567
  function money(n) {
    var neg = n < 0; n = Math.abs(Math.round(n));
    var s = String(n), last3 = s.slice(-3), rest = s.slice(0, -3);
    if (rest) last3 = "," + last3;
    rest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ",");
    return (neg ? "-" : "") + S.currency + rest + last3;
  }

  function totals(subtotal) {
    var shipping = (subtotal === 0 || subtotal >= S.free_shipping_threshold) ? 0 : S.shipping_fee;
    var tax = Math.floor((subtotal * S.tax_percent + 50) / 100);
    return { subtotal: subtotal, shipping: shipping, tax: tax, total: subtotal + shipping + tax };
  }

  function read() {
    try {
      var raw = JSON.parse(localStorage.getItem(KEY) || "[]");
      if (!Array.isArray(raw)) return [];
      return raw.filter(function (i) {
        return i && Number.isInteger(i.id) && Number.isInteger(i.qty) && i.qty > 0;
      });
    } catch (e) { return mem; }
  }
  var mem = [];
  function write(items) {
    mem = items;
    try { localStorage.setItem(KEY, JSON.stringify(items)); } catch (e) { /* storage blocked */ }
    updateBadge();
    document.dispatchEvent(new CustomEvent("cart:change"));
  }

  var Cart = {
    items: read,
    count: function () { return read().reduce(function (a, i) { return a + i.qty; }, 0); },
    qtyOf: function (id) {
      var f = read().filter(function (i) { return i.id === id; })[0];
      return f ? f.qty : 0;
    },
    add: function (id, qty, stock) {
      qty = qty || 1;
      var cap = Math.min(S.max_qty, stock || S.max_qty);
      var items = read(), f = items.filter(function (i) { return i.id === id; })[0];
      var have = f ? f.qty : 0;
      var next = Math.min(have + qty, cap);
      if (next === have) return { ok: false, capped: true, cap: cap };
      if (f) f.qty = next; else items.push({ id: id, qty: next });
      write(items);
      return { ok: true, capped: have + qty > cap, cap: cap, qty: next };
    },
    set: function (id, qty) {
      var items = read();
      items.forEach(function (i) { if (i.id === id) i.qty = qty; });
      write(items.filter(function (i) { return i.qty > 0; }));
    },
    remove: function (id) { write(read().filter(function (i) { return i.id !== id; })); },
    clear: function () { write([]); }
  };

  function updateBadge() {
    var b = document.getElementById("cart-count");
    if (!b) return;
    var c = Cart.count();
    b.textContent = c > 99 ? "99+" : c;
    b.hidden = c === 0;
  }

  function toast(msg, type) {
    var box = document.getElementById("toast-container");
    if (!box || !window.bootstrap) return;
    var el = document.createElement("div");
    el.className = "toast align-items-center text-bg-" + (type || "dark") + " border-0";
    el.setAttribute("role", "status");
    var wrap = document.createElement("div"); wrap.className = "d-flex";
    var body = document.createElement("div"); body.className = "toast-body"; body.textContent = msg;
    var btn = document.createElement("button");
    btn.type = "button"; btn.className = "btn-close btn-close-white me-2 m-auto";
    btn.setAttribute("data-bs-dismiss", "toast"); btn.setAttribute("aria-label", "Close");
    wrap.appendChild(body); wrap.appendChild(btn); el.appendChild(wrap); box.appendChild(el);
    var t = new bootstrap.Toast(el, { delay: 2600 });
    el.addEventListener("hidden.bs.toast", function () { el.remove(); });
    t.show();
  }

  function addFromButton(btn, qty) {
    var id = parseInt(btn.dataset.id, 10), stock = parseInt(btn.dataset.stock, 10);
    var r = Cart.add(id, qty || 1, stock);
    if (!r.ok) toast("Maximum quantity (" + r.cap + ") already in your cart", "warning");
    else if (r.capped) toast("Added - limited to " + r.cap + " per order", "warning");
    else toast((btn.dataset.name || "Item") + " added to cart", "success");
    return r;
  }

  document.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-add-to-cart]");
    if (btn && !btn.disabled) addFromButton(btn, 1);
  });

  // auto-submit filter controls
  document.addEventListener("change", function (e) {
    if (e.target.matches("[data-autosubmit]") && e.target.form) e.target.form.submit();
  });

  // other tabs changing the cart
  window.addEventListener("storage", function (e) { if (e.key === KEY) { updateBadge(); document.dispatchEvent(new CustomEvent("cart:change")); } });

  window.ShopSphere = { Cart: Cart, money: money, totals: totals, toast: toast, addFromButton: addFromButton, imgUrl: function (p) { return S.imageBase + p; } };
  updateBadge();
})();
