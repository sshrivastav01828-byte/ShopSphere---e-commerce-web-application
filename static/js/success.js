(function () {
  "use strict";
  var SS = window.ShopSphere, money = SS.money;
  var $ = function (id) { return document.getElementById(id); };
  var order = null;
  try { order = JSON.parse(sessionStorage.getItem("shopsphere_last_order") || localStorage.getItem("shopsphere_last_order") || "null"); } catch (e) {}
  if (!order || !order.order_id) { $("no-order").hidden = false; return; }

  var PAY = { cod: "Cash on Delivery", upi: "UPI", card: "Credit / Debit Card" };
  function set(id, v) { $(id).textContent = v; }
  function fmt(iso) { var d = new Date(iso); return isNaN(d) ? iso : d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }); }
  function fmtDate(iso) { var d = new Date(iso); return isNaN(d) ? iso : d.toLocaleDateString("en-IN", { dateStyle: "full" }); }

  var c = order.customer || {};
  set("o-name", (c.name || "").split(" ")[0]);
  set("o-id", order.order_id);
  set("o-address", [c.name, c.address, c.city + ", " + c.state + " - " + c.pincode].join(", "));
  set("o-email", c.email); set("o-phone", c.phone);
  set("o-eta", fmtDate(order.estimated_delivery));
  set("o-payment", PAY[order.payment] || order.payment);
  set("o-date", fmt(order.placed_at));

  var ul = $("o-items");
  (order.items || []).forEach(function (i) {
    var li = document.createElement("li"); li.className = "d-flex align-items-center gap-2 mb-2";
    var im = document.createElement("img"); im.src = SS.imgUrl(i.image); im.alt = ""; im.width = 48; im.height = 48; im.className = "rounded";
    var nm = document.createElement("div"); nm.className = "flex-grow-1 small"; nm.textContent = i.name + " × " + i.qty;
    var pr = document.createElement("div"); pr.className = "small fw-semibold"; pr.textContent = money(i.line_total);
    li.appendChild(im); li.appendChild(nm); li.appendChild(pr); ul.appendChild(li);
  });
  set("o-subtotal", money(order.subtotal));
  set("o-shipping", order.shipping ? money(order.shipping) : "FREE");
  set("o-tax", money(order.tax));
  set("o-total", money(order.total));
  $("order").hidden = false;
})();
