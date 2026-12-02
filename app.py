"""
ShopSphere - a small e-commerce demo built with Flask.

* No database: the catalogue lives in products.json and is loaded at start-up.
* The shopping cart lives in the browser's Local Storage (see static/js/main.js).
* Orders are validated and priced on the server, but never stored - the
  confirmation is returned to the browser, which shows it on the success page.

Run:
    pip install -r requirements.txt
    python app.py                # then open http://127.0.0.1:5000
"""
import json
import math
import os
import re
import secrets
from datetime import datetime, timedelta
from pathlib import Path

from flask import Flask, abort, jsonify, render_template, request

BASE_DIR = Path(__file__).resolve().parent

# --------------------------------------------------------------------------
# Store settings (change these to re-brand / re-price the shop)
# --------------------------------------------------------------------------
CURRENCY = "₹"
TAX_PERCENT = 18                 # GST, added on top of product prices
SHIPPING_FEE = 49                # flat fee ...
FREE_SHIPPING_THRESHOLD = 999    # ... waived when the subtotal reaches this
MAX_QTY_PER_ITEM = 10
PER_PAGE = 12
PAYMENT_METHODS = {"cod": "Cash on Delivery", "upi": "UPI (demo)", "card": "Card (demo)"}

SORT_OPTIONS = {
    "featured": "Featured",
    "price_asc": "Price: Low to High",
    "price_desc": "Price: High to Low",
    "rating": "Top Rated",
    "discount": "Biggest Discount",
    "name": "Name: A to Z",
}

app = Flask(__name__)
app.config["JSON_SORT_KEYS"] = False
app.config["MAX_CONTENT_LENGTH"] = 64 * 1024  # orders are tiny; reject big bodies


# --------------------------------------------------------------------------
# Catalogue
# --------------------------------------------------------------------------
def load_products():
    with open(BASE_DIR / "products.json", encoding="utf-8") as fh:
        items = json.load(fh)
    for p in items:
        p["discount"] = round((p["original_price"] - p["price"]) * 100 / p["original_price"])
    return items


PRODUCTS = load_products()
PRODUCTS_BY_ID = {p["id"]: p for p in PRODUCTS}
CATEGORIES = sorted({p["category"] for p in PRODUCTS})


def slugify(text):
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def indian_grouping(value):
    """12345678 -> '1,23,45,678' (Indian digit grouping)."""
    s = str(int(value))
    if len(s) <= 3:
        return s
    head, tail = s[:-3], s[-3:]
    head = re.sub(r"(\d)(?=(\d\d)+$)", r"\1,", head)
    return f"{head},{tail}"


@app.template_filter("money")
def money(value):
    return f"{CURRENCY}{indian_grouping(value)}"


@app.template_filter("slug")
def slug_filter(value):
    return slugify(value)


@app.template_global()
def without(params, key):
    """Copy of a query-string dict minus one key (used for removable filter chips)."""
    return {k: v for k, v in params.items() if k != key}


@app.context_processor
def inject_globals():
    return {
        "STORE": {
            "currency": CURRENCY,
            "tax_percent": TAX_PERCENT,
            "shipping_fee": SHIPPING_FEE,
            "free_shipping_threshold": FREE_SHIPPING_THRESHOLD,
            "max_qty": MAX_QTY_PER_ITEM,
        },
        "ALL_CATEGORIES": CATEGORIES,
        "year": datetime.now().year,
    }


@app.after_request
def security_headers(resp):
    resp.headers.setdefault("X-Content-Type-Options", "nosniff")
    resp.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
    resp.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    return resp


def filter_products(q="", category="", sort="featured", min_price=None, max_price=None):
    """Shared by the HTML listing and the JSON API."""
    results = PRODUCTS

    if category in CATEGORIES:
        results = [p for p in results if p["category"] == category]

    terms = [t for t in q.lower().split() if t]
    if terms:
        def haystack(p):
            return " ".join(
                [p["name"], p["brand"], p["category"], p["description"], *p["highlights"]]
            ).lower()
        results = [p for p in results if all(t in haystack(p) for t in terms)]

    if min_price is not None:
        results = [p for p in results if p["price"] >= min_price]
    if max_price is not None:
        results = [p for p in results if p["price"] <= max_price]

    if sort == "price_asc":
        results = sorted(results, key=lambda p: p["price"])
    elif sort == "price_desc":
        results = sorted(results, key=lambda p: -p["price"])
    elif sort == "rating":
        results = sorted(results, key=lambda p: (-p["rating"], -p["reviews"]))
    elif sort == "discount":
        results = sorted(results, key=lambda p: -p["discount"])
    elif sort == "name":
        results = sorted(results, key=lambda p: p["name"].lower())
    return list(results)


def int_arg(name):
    """Read an optional non-negative integer query parameter."""
    raw = request.args.get(name, "").strip()
    return int(raw) if raw.isdigit() else None


# --------------------------------------------------------------------------
# Pages
# --------------------------------------------------------------------------
@app.route("/")
def index():
    featured = [p for p in PRODUCTS if p.get("featured")]
    deals = sorted(PRODUCTS, key=lambda p: -p["discount"])[:4]
    counts = {c: sum(1 for p in PRODUCTS if p["category"] == c) for c in CATEGORIES}
    return render_template("index.html", featured=featured, deals=deals, counts=counts)


@app.route("/products")
def products():
    q = request.args.get("q", "").strip()[:80]
    category = request.args.get("category", "").strip()
    sort = request.args.get("sort", "featured")
    if sort not in SORT_OPTIONS:
        sort = "featured"
    min_price, max_price = int_arg("min_price"), int_arg("max_price")

    results = filter_products(q, category, sort, min_price, max_price)

    total = len(results)
    pages = max(1, math.ceil(total / PER_PAGE))
    page = min(max(int_arg("page") or 1, 1), pages)
    start = (page - 1) * PER_PAGE

    # Query string reused by the pagination links (everything except "page")
    keep = {k: v for k, v in
            {"q": q, "category": category if category in CATEGORIES else "",
             "sort": sort if sort != "featured" else "",
             "min_price": min_price, "max_price": max_price}.items()
            if v not in ("", None)}

    return render_template(
        "products.html",
        products=results[start:start + PER_PAGE],
        total=total, page=page, pages=pages, keep=keep,
        q=q, category=category, sort=sort, sort_options=SORT_OPTIONS,
        min_price=min_price, max_price=max_price,
    )


@app.route("/product/<int:product_id>")
def product(product_id):
    p = PRODUCTS_BY_ID.get(product_id)
    if p is None:
        abort(404)
    related = [x for x in PRODUCTS if x["category"] == p["category"] and x["id"] != p["id"]][:4]
    return render_template("product.html", p=p, related=related)


@app.route("/cart")
def cart():
    return render_template("cart.html")


@app.route("/checkout")
def checkout():
    return render_template("checkout.html", payment_methods=PAYMENT_METHODS)


@app.route("/success")
def success():
    return render_template("success.html")


@app.route("/about")
def about():
    return render_template("about.html")


@app.errorhandler(404)
def not_found(_err):
    if request.path.startswith("/api/"):
        return jsonify(error="Not found"), 404
    return render_template("404.html"), 404


# --------------------------------------------------------------------------
# JSON API
# --------------------------------------------------------------------------
@app.route("/api/products")
def api_products():
    results = filter_products(
        request.args.get("q", "").strip()[:80],
        request.args.get("category", "").strip(),
        request.args.get("sort", "featured"),
        int_arg("min_price"), int_arg("max_price"),
    )
    return jsonify(count=len(results), products=results)


@app.route("/api/products/by-ids")
def api_products_by_ids():
    """Used by the cart page to turn the ids stored in Local Storage into products."""
    ids = []
    for part in request.args.get("ids", "").split(","):
        part = part.strip()
        if part.isdigit() and int(part) in PRODUCTS_BY_ID and int(part) not in ids:
            ids.append(int(part))
    return jsonify(products=[PRODUCTS_BY_ID[i] for i in ids[:100]])


EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def clean(value, limit):
    return value.strip()[:limit] if isinstance(value, str) else ""


def totals_for(subtotal):
    shipping = 0 if subtotal >= FREE_SHIPPING_THRESHOLD or subtotal == 0 else SHIPPING_FEE
    tax = (subtotal * TAX_PERCENT + 50) // 100          # integer maths, rounds half up
    return {"subtotal": subtotal, "shipping": shipping, "tax": tax,
            "total": subtotal + shipping + tax}


@app.route("/api/orders", methods=["POST"])
def create_order():
    """Validate the cart + customer details, price everything from products.json
    (never trusting prices sent by the browser) and return an order confirmation."""
    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        return jsonify(errors={"form": "Invalid request."}), 400

    errors = {}

    # ---- cart items -----------------------------------------------------
    items, subtotal = [], 0
    raw_items = body.get("items")
    if not isinstance(raw_items, list) or not raw_items:
        errors["items"] = "Your cart is empty."
    else:
        seen = set()
        for row in raw_items[:100]:
            pid = row.get("id") if isinstance(row, dict) else None
            qty = row.get("qty") if isinstance(row, dict) else None
            if (not isinstance(pid, int) or isinstance(pid, bool) or pid not in PRODUCTS_BY_ID
                    or pid in seen or not isinstance(qty, int) or isinstance(qty, bool)
                    or qty < 1):
                errors["items"] = "Your cart contains an invalid item. Please review your cart."
                break
            seen.add(pid)
            p = PRODUCTS_BY_ID[pid]
            if p["stock"] <= 0:
                errors["items"] = f"“{p['name']}” is out of stock. Please remove it from your cart."
                break
            qty = min(qty, MAX_QTY_PER_ITEM, p["stock"])
            line = p["price"] * qty
            subtotal += line
            items.append({"id": pid, "name": p["name"], "image": p["image"],
                          "price": p["price"], "qty": qty, "line_total": line})

    # ---- customer details ----------------------------------------------
    c = body.get("customer") if isinstance(body.get("customer"), dict) else {}
    customer = {
        "name": clean(c.get("name"), 80),
        "email": clean(c.get("email"), 120),
        "phone": re.sub(r"[\s-]", "", clean(c.get("phone"), 20)),
        "address": clean(c.get("address"), 200),
        "city": clean(c.get("city"), 60),
        "state": clean(c.get("state"), 60),
        "pincode": clean(c.get("pincode"), 10),
    }
    if len(customer["name"]) < 2:
        errors["name"] = "Please enter your full name."
    if not EMAIL_RE.match(customer["email"]):
        errors["email"] = "Please enter a valid email address."
    if not re.fullmatch(r"(\+91)?[6-9]\d{9}", customer["phone"]):
        errors["phone"] = "Enter a valid 10-digit mobile number."
    if len(customer["address"]) < 5:
        errors["address"] = "Please enter your street address."
    if len(customer["city"]) < 2:
        errors["city"] = "Please enter your city."
    if len(customer["state"]) < 2:
        errors["state"] = "Please enter your state."
    if not re.fullmatch(r"\d{6}", customer["pincode"]):
        errors["pincode"] = "Enter a valid 6-digit PIN code."

    payment = body.get("payment")
    if payment not in PAYMENT_METHODS:
        errors["payment"] = "Please choose a payment method."

    if errors:
        return jsonify(errors=errors), 400

    now = datetime.now()
    order = {
        "order_id": f"SS-{now:%y%m%d}-{secrets.token_hex(3).upper()}",
        "placed_at": now.isoformat(timespec="seconds"),
        "estimated_delivery": (now + timedelta(days=5)).date().isoformat(),
        "customer": customer,
        "payment": PAYMENT_METHODS[payment],
        "items": items,
        **totals_for(subtotal),
    }
    return jsonify(order=order), 201


if __name__ == "__main__":
    # Debug mode exposes an interactive debugger, so it is opt-in: set FLASK_DEBUG=1.
    app.run(host="127.0.0.1", port=5000, debug=os.environ.get("FLASK_DEBUG") == "1")
