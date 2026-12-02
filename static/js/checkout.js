(function () {
  "use strict";
  var S = window.SHOP, SS = window.ShopSphere, Cart = SS.Cart, money = SS.money;
  var $ = function (id) { return document.getElementById(id); };
  var form = $("checkout-form"), alertBox = $("form-alert");
  var FIELDS = ["name", "email", "phone", "address", "city", "state", "pincode"];

  function view(w) {
    $("checkout-loading").hidden = w !== "loading";
    $("checkout-empty").hidden = w !== "empty";
    $("checkout-content").hidden = w !== "content";
  }

  var items = Cart.items();
  if (!items.length) { view("empty"); return; }

  fetch(S.urls.byIds + "?ids=" + items.map(function (i) { return i.id; }).join(","))
    .then(function (r) { return r.json(); })
    .then(function (data) {
      var cat = {}; (data.products || []).forEach(function (p) { cat[p.id] = p; });
      var ul = $("co-items"), subtotal = 0;
      items.forEach(function (i) {
        var p = cat[i.id]; if (!p) return;
        var qty = Math.min(i.qty, S.max_qty, p.stock); if (qty < 1) return;
        subtotal += p.price * qty;
        var li = document.createElement("li"); li.className = "d-flex align-items-center gap-2 mb-2";
        var im = document.createElement("img"); im.src = SS.imgUrl(p.image); im.alt = ""; im.width = 48; im.height = 48; im.className = "rounded";
        var nm = document.createElement("div"); nm.className = "flex-grow-1 small"; nm.textContent = p.name + " × " + qty;
        var pr = document.createElement("div"); pr.className = "small fw-semibold"; pr.textContent = money(p.price * qty);
        li.appendChild(im); li.appendChild(nm); li.appendChild(pr); ul.appendChild(li);
      });
      if (!subtotal) { view("empty"); return; }
      var T = SS.totals(subtotal);
      $("sum-subtotal").textContent = money(T.subtotal);
      $("sum-shipping").textContent = T.shipping ? money(T.shipping) : "FREE";
      $("sum-tax").textContent = money(T.tax);
      $("sum-total").textContent = money(T.total);
      view("content");
    })
    .catch(function () { view("content"); showAlert("Could not load your order summary. Please refresh."); });

  function showAlert(msg) { alertBox.hidden = false; alertBox.textContent = msg; alertBox.scrollIntoView({ block: "center", behavior: "smooth" }); }

  function setInvalid(id, bad, msg) {
    var el = $(id); if (!el) return;
    el.classList.toggle("is-invalid", bad);
    if (bad && msg) { var f = el.parentElement.querySelector(".invalid-feedback"); if (f) f.textContent = msg; }
  }

  FIELDS.forEach(function (id) {
    $(id).addEventListener("input", function () { $(id).classList.remove("is-invalid"); });
  });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    alertBox.hidden = true;
    var ok = true;
    FIELDS.forEach(function (id) {
      var el = $(id); el.value = el.value.trim();
      var bad = !el.checkValidity();
      setInvalid(id, bad); if (bad) ok = false;
    });
    if (!ok) { var first = form.querySelector(".is-invalid"); if (first) first.focus(); return; }

    var payload = { items: Cart.items().map(function (i) { return { id: i.id, qty: i.qty }; }),
                    customer: {}, payment: form.querySelector("input[name=payment]:checked").value };
    FIELDS.forEach(function (id) { payload.customer[id] = $(id).value; });

    var submit = $("place-order"); submit.disabled = true; $("order-spinner").hidden = false;
    fetch(S.urls.orders, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) })
      .then(function (r) { return r.json().then(function (d) { return { status: r.status, data: d }; }); })
      .then(function (res) {
        if (res.status === 201 && res.data.order) {
          try { sessionStorage.setItem("shopsphere_last_order", JSON.stringify(res.data.order)); } catch (e) {}
          try { localStorage.setItem("shopsphere_last_order", JSON.stringify(res.data.order)); } catch (e) {}
          Cart.clear();
          window.location.href = S.urls.success;
          return;
        }
        var errs = res.data.errors || {}, general = [];
        Object.keys(errs).forEach(function (k) {
          if (FIELDS.indexOf(k) >= 0) setInvalid(k, true, errs[k]); else general.push(errs[k]);
        });
        showAlert(general.length ? general.join(" ") : "Please fix the highlighted fields.");
        submit.disabled = false; $("order-spinner").hidden = true;
      })
      .catch(function () {
        showAlert("Network error - your order was not placed. Please try again.");
        submit.disabled = false; $("order-spinner").hidden = true;
      });
  });
})();
