(function () {
  "use strict";
  var S = window.SHOP, SS = window.ShopSphere;
  var qty = document.getElementById("qty"), add = document.getElementById("add-detail"), buy = document.getElementById("buy-now");
  if (!qty || !add) return;
  var stock = parseInt(add.dataset.stock, 10), cap = Math.max(1, Math.min(S.max_qty, stock));
  function val() { var v = parseInt(qty.value, 10); return isNaN(v) ? 1 : Math.max(1, Math.min(cap, v)); }
  document.getElementById("qty-minus").addEventListener("click", function () { qty.value = Math.max(1, val() - 1); });
  document.getElementById("qty-plus").addEventListener("click", function () { qty.value = Math.min(cap, val() + 1); });
  qty.addEventListener("change", function () { qty.value = val(); });
  add.addEventListener("click", function () { qty.value = val(); SS.addFromButton(add, val()); });
  if (buy) buy.addEventListener("click", function () {
    var r = SS.Cart.add(parseInt(buy.dataset.id, 10), val(), stock);
    // already at max is fine - still go to checkout
    window.location.href = S.urls.checkout;
  });
})();
