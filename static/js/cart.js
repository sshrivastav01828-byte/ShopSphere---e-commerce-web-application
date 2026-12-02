(function () {
  "use strict";
  var S = window.SHOP, SS = window.ShopSphere, Cart = SS.Cart, money = SS.money;
  var $ = function (id) { return document.getElementById(id); };
  var catalog = {};

  function show(which) {
    $("cart-loading").hidden = which !== "loading";
    $("cart-empty").hidden = which !== "empty";
    $("cart-content").hidden = which !== "content";
  }

  function load() {
    var items = Cart.items();
    if (!items.length) return show("empty");
    fetch(S.urls.byIds + "?ids=" + items.map(function (i) { return i.id; }).join(","))
      .then(function (r) { return r.json(); })
      .then(function (data) {
        catalog = {};
        (data.products || []).forEach(function (p) { catalog[p.id] = p; });
        render();
      })
      .catch(function () {
        show("content");
        var n = $("cart-notice"); n.hidden = false; n.textContent = "Could not load product details. Check your connection and refresh.";
      });
  }

  function render() {
    // drop items that no longer exist, cap to stock
    var notes = [];
    Cart.items().forEach(function (i) {
      var p = catalog[i.id];
      if (!p) { Cart.remove(i.id); notes.push("An unavailable item was removed from your cart."); return; }
      var cap = Math.min(S.max_qty, p.stock);
      if (cap === 0) { Cart.remove(i.id); notes.push(p.name + " is out of stock and was removed."); }
      else if (i.qty > cap) { Cart.set(i.id, cap); notes.push(p.name + " quantity reduced to " + cap + "."); }
    });
    var items = Cart.items();
    if (!items.length) return show("empty");
    show("content");
    var n = $("cart-notice");
    n.hidden = !notes.length; n.textContent = notes.join(" ");

    var ul = $("cart-items"); ul.textContent = "";
    var subtotal = 0, count = 0;
    items.forEach(function (i) {
      var p = catalog[i.id], line = p.price * i.qty; subtotal += line; count += i.qty;
      var cap = Math.min(S.max_qty, p.stock);

      var li = document.createElement("li"); li.className = "list-group-item py-3";
      var row = document.createElement("div"); row.className = "row g-3 align-items-center";

      var c1 = document.createElement("div"); c1.className = "col-4 col-sm-2";
      var img = document.createElement("img"); img.src = SS.imgUrl(p.image); img.alt = p.name;
      img.className = "img-fluid rounded"; c1.appendChild(img);

      var c2 = document.createElement("div"); c2.className = "col-8 col-sm-5";
      var a = document.createElement("a"); a.href = S.urls.product + p.id; a.className = "fw-semibold text-decoration-none d-block";
      a.textContent = p.name;
      var br = document.createElement("div"); br.className = "small text-muted"; br.textContent = p.brand + " · " + money(p.price) + " each";
      c2.appendChild(a); c2.appendChild(br);

      var c3 = document.createElement("div"); c3.className = "col-6 col-sm-3";
      var g = document.createElement("div"); g.className = "input-group input-group-sm ss-qty";
      var m = btn("−", "Decrease quantity", function () { Cart.set(p.id, i.qty - 1); render(); });
      var inp = document.createElement("input"); inp.type = "number"; inp.className = "form-control text-center";
      inp.min = 1; inp.max = cap; inp.value = i.qty; inp.setAttribute("aria-label", "Quantity");
      inp.addEventListener("change", function () {
        var v = parseInt(inp.value, 10); if (isNaN(v)) v = i.qty;
        Cart.set(p.id, Math.max(1, Math.min(cap, v))); render();
      });
      var pl = btn("+", "Increase quantity", function () { if (i.qty < cap) { Cart.set(p.id, i.qty + 1); render(); } else SS.toast("Only " + cap + " available per order", "warning"); });
      g.appendChild(m); g.appendChild(inp); g.appendChild(pl); c3.appendChild(g);

      var c4 = document.createElement("div"); c4.className = "col-6 col-sm-2 text-end";
      var t = document.createElement("div"); t.className = "fw-bold"; t.textContent = money(line);
      var rm = document.createElement("button"); rm.type = "button"; rm.className = "btn btn-link btn-sm text-danger p-0";
      rm.textContent = "Remove"; rm.addEventListener("click", function () { Cart.remove(p.id); render(); });
      c4.appendChild(t); c4.appendChild(rm);

      row.appendChild(c1); row.appendChild(c2); row.appendChild(c3); row.appendChild(c4);
      li.appendChild(row); ul.appendChild(li);
    });

    var T = SS.totals(subtotal);
    $("sum-count").textContent = count;
    $("sum-subtotal").textContent = money(T.subtotal);
    $("sum-shipping").textContent = T.shipping ? money(T.shipping) : "FREE";
    $("sum-tax").textContent = money(T.tax);
    $("sum-total").textContent = money(T.total);
    $("ship-hint").textContent = T.shipping
      ? "Add " + money(S.free_shipping_threshold - subtotal) + " more for free shipping"
      : "You've got free shipping!";
  }

  function btn(label, aria, fn) {
    var b = document.createElement("button"); b.type = "button"; b.className = "btn btn-outline-secondary";
    b.textContent = label; b.setAttribute("aria-label", aria); b.addEventListener("click", fn); return b;
  }

  $("clear-cart").addEventListener("click", function () {
    if (confirm("Remove all items from your cart?")) { Cart.clear(); show("empty"); }
  });
  load();
})();
