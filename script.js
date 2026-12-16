/* The profile icon (top right of every page) opens My Profile — the same profile as Member Lounge → My Profile. */
(function () {
  const point = () => document.querySelectorAll('.nav-icons a[href="account.html"], a[href="account.html"][aria-label="My Account"]').forEach((a) => {
    a.setAttribute("href", "profile.html"); a.setAttribute("aria-label", "My Profile"); a.setAttribute("title", "My Profile");
  });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", point); else point();
})();

/* Typography for the whole website: Inter everywhere, never italic.
   (Every page loads this file. For zero flash on load, the same rules can also be pasted into styles.css.) */
(function () {
  if (document.getElementById("vj-inter")) return;
  const st = document.createElement("style"); st.id = "vj-inter";
  st.textContent =
    "@font-face{font-family:'Inter';font-style:normal;font-weight:100 900;font-display:swap;src:local('Inter'),url('/fonts/InterVariable.woff2') format('woff2')}" +
    "*,*::before,*::after{font-family:'Inter',system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif !important;font-style:normal !important}";
  (document.head || document.documentElement).appendChild(st);
})();

/* Vie Jewels — Frontend <-> Supabase connector
   Powers: index.html, collections.html, product.html
   Reads the same Supabase tables that admin.html writes to.
*/

const SUPABASE_URL = "https://efiajmmxlrvyppdwwfug.supabase.co";
const SUPABASE_KEY = "sb_publishable_-VEloc-EI4CfRx4K9_si3g_E7QDIpfk";

// Neutral inline placeholder (no external host needed)
const PLACEHOLDER_IMG = "data:image/svg+xml;utf8," + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="500" height="500" viewBox="0 0 500 500">' +
  '<rect width="500" height="500" fill="#f0ece5"/>' +
  '<path d="M190 215l30-45h60l30 45-60 70z" fill="none" stroke="#b9b0a2" stroke-width="3" stroke-linejoin="round"/>' +
  '</svg>'
);

// ── IMAGE HOSTING: ImageKit ─────────────────────────────────────────────
// All product photos are hosted on ImageKit.
//
// IMAGEKIT_URL_ENDPOINT: your ImageKit URL endpoint, e.g.
//   "https://ik.imagekit.io/your_imagekit_id"
// Any image URL still stored in the database with an old Cloudinary address
// (https://res.cloudinary.com/<cloud>/image/upload/.../folder/file.jpg) is
// mapped on the fly to  <IMAGEKIT_URL_ENDPOINT>/folder/file.jpg  — so the
// folder path and file name must be the same on ImageKit as they were on
// Cloudinary. Once the product_media.url rows in Supabase have been updated
// to ImageKit URLs, this mapping is simply never triggered.
const IMAGEKIT_URL_ENDPOINT = "https://ik.imagekit.io/fr43kcknv";

function toImageKitUrl(url) {
  if (!url || typeof url !== "string") return url;
  // Safety net: links saved with the placeholder ID get the real ImageKit ID
  if (url.includes("YOUR_IMAGEKIT_ID")) url = url.replace("YOUR_IMAGEKIT_ID", IMAGEKIT_URL_ENDPOINT.split("/").pop());
  if (url.includes("ik.imagekit.io")) return url;
  if (!url.includes("res.cloudinary.com") || !url.includes("/upload/")) return url;
  if (!IMAGEKIT_URL_ENDPOINT || IMAGEKIT_URL_ENDPOINT.includes("YOUR_IMAGEKIT_ID")) return url; // endpoint not configured yet

  let path = url.split("/upload/")[1].split("?")[0];
  const segs = path.split("/");
  const vIdx = segs.findIndex((x) => /^v\d+$/.test(x));
  if (vIdx >= 0) {
    segs.splice(0, vIdx + 1);                 // drop transformations + version
  } else {
    while (segs.length > 1 && /(^[a-z]{1,4}_[^/]*$)|,/.test(segs[0])) segs.shift(); // drop transformation segments
  }
  return IMAGEKIT_URL_ENDPOINT.replace(/\/+$/, "") + "/" + segs.join("/");
}

// cldImg() (name kept so every call site keeps working) returns a correctly
// sized, high-quality ImageKit URL for the box the image is shown in:
//   w-<width>   → resize to the display width
//   q-90        → high-quality compression
//   f-auto      → AVIF/WebP where supported
//   c-at_max    → never upscale past the original, never distort
// Non-ImageKit URLs (e.g. the inline placeholder) are returned untouched.
function cldImg(url, width) {
  if (!url || typeof url !== "string") return url;
  url = toImageKitUrl(url);
  if (!url.includes("ik.imagekit.io")) return url;
  if (url.includes("tr=") || url.includes("/tr:")) return url; // already transformed
  const sep = url.includes("?") ? "&" : "?";
  return `${url}${sep}tr=w-${width},q-90,c-at_max,f-auto`;
}

// withUser=true sends the signed-in visitor's own login (used for Member Lounge private designs).
async function sbGet(path, withUser) {
  const auth = withUser && typeof vjAuth === "function" ? vjAuth() : null;
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: "Bearer " + (auth ? auth.access_token : SUPABASE_KEY),
    },
  });
  if (!res.ok) throw new Error("Supabase error " + res.status);
  return res.json();
}

function esc(v) {
  return String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// ── DEFAULT FILTER-BAR SELECTIONS ───────────────────────────────────────
// What the top filter bar shows (and prices are worked out for) until the visitor changes it.
// A visitor's own changes are remembered for the rest of their browser session, so the gallery
// and the product page always agree. A new session starts from these defaults again.
const CATALOG_DEFAULTS = {
  metalType:      "Gold",
  metalQuality:   "14K",
  metalColor:     "White",
  stoneType:      "Lab Grown",     // shown as "Diamond Type"
  diamondColor:   "D-G",
  diamondQuality: "VVS-VS",
  currency:       "USD",
};
const _PREF_KEY = "vj_catalog_prefs_v2";
function _prefGet(name) {
  try {
    const o = JSON.parse(sessionStorage.getItem(_PREF_KEY) || "{}");
    if (Object.prototype.hasOwnProperty.call(o, name)) return o[name];
  } catch (e) {}
  return CATALOG_DEFAULTS[name];
}
function _prefSet(name, value) {
  try {
    const o = JSON.parse(sessionStorage.getItem(_PREF_KEY) || "{}");
    o[name] = value || "";
    sessionStorage.setItem(_PREF_KEY, JSON.stringify(o));
  } catch (e) {}
}
// Matches a default (for example "D-G") against the dropdown's real options even if the price list spells it a
// little differently: capital letters, spaces, "G - H", "G–H" (en dash) and similar all count as the same value.
const _normOpt = (v) => String(v == null ? "" : v).toLowerCase().replace(/[\s\-\u2010-\u2015_]/g, "");
function _findOption(list, want) {
  if (want === "" || want == null) return "";
  const n = _normOpt(want);
  const hit = list.find((x) => _normOpt(x) === n);
  return hit === undefined ? "" : hit;
}
// Puts every pricing selector in the top filter bar back to its default (used by "Clear All Filters").
function _resetCatalogToDefaults() {
  try { sessionStorage.removeItem(_PREF_KEY); } catch (e) {}
  // Dependency order: type -> quality, color -> quality. Firing "change" runs each control's own
  // handler so prices / images follow; the grid is redrawn once by the caller.
  const order = [
    ["[data-filter-metal-type]", "metalType"], ["[data-filter-metal-quality]", "metalQuality"],
    ["[data-filter-metal-color]", "metalColor"], ["[data-filter-stone-type]", "stoneType"],
    ["[data-filter-diamond-color]", "diamondColor"], ["[data-filter-diamond-quality]", "diamondQuality"],
    ["[data-filter-currency]", "currency"],
  ];
  const before = _suppressApply;
  _suppressApply = true;
  try {
    order.forEach(([sel, key]) => {
      const el = document.querySelector(sel);
      if (!el) return;
      const want = CATALOG_DEFAULTS[key];
      const opt = [...el.options].find((o) => o.value && _normOpt(o.value) === _normOpt(want));
      el.value = opt ? opt.value : "";
      el.dispatchEvent(new Event("change"));
    });
  } finally { _suppressApply = before; }
  _livePriceCache.clear();
}
// Diamond rows are Natural / Lab Grown (or the legacy word "Diamond"); everything else is a gemstone.
const _isDiamondStoneType = (t) => /^(diamond|natural|lab[\s-]*grown)$/i.test(String(t || "").trim());

// ── DISPLAY CURRENCY (set via top filter bar) ───────────────────────────
let _displayCurrency = null; // {code, symbol, rate_to_inr} or null = use product's native currency

function getBaseUSD(p) {
  if (p.price_usd != null && p.price_usd !== "") return Number(p.price_usd);
  if (p.currency === "USD" && p.price != null) return Number(p.price);
  if (p.price != null && p.currency === "INR") {
    const inrPerUsd = _inrPerUsd();
    if (inrPerUsd) return Number(p.price) / inrPerUsd;
  }
  return null;
}

function fmtPrice(p) {
  // Prefer live-computed price from the pricing engine (metal + stone + labour),
  // using whichever currency is currently selected in the top filter bar.
  if (_pmMetals) {
    const currencyCode = _displayCurrency?.code || "INR";
    const costs = computeLivePriceCosts(p, currencyCode);
    if (costs && costs.total > 0) return costs.fmtTotal;
  }

  // Fallback: static price fields on the product record (legacy / manual pricing)
  if (_displayCurrency) {
    const usd = getBaseUSD(p);
    if (usd == null) return "Price on request";
    if (_displayCurrency.code === "USD") {
      return "$ " + usd.toLocaleString("en-US", { maximumFractionDigits: 0 });
    }
    if (_displayCurrency.code === "INR") {
      const inrPerUsd = _inrPerUsd();
      if (inrPerUsd) {
        const inr = usd * inrPerUsd;
        return "₹ " + inr.toLocaleString("en-IN", { maximumFractionDigits: 0 });
      }
    } else if (_displayCurrency.rate_to_inr) {
      const inrPerUsd = _inrPerUsd();
      if (inrPerUsd) {
        const inr = usd * inrPerUsd;
        const converted = inr * _displayCurrency.rate_to_inr;
        return esc(_displayCurrency.symbol) + " " + converted.toLocaleString("en-US", { maximumFractionDigits: 0 });
      }
    }
    return "Price on request";
  }
  if (p.price_usd != null && p.price_usd !== "") {
    return "$ " + Number(p.price_usd).toLocaleString("en-US", { maximumFractionDigits: 0 });
  }
  if (p.currency === "USD" && p.price != null) {
    return "$ " + Number(p.price).toLocaleString("en-US", { maximumFractionDigits: 0 });
  }
  if (p.price != null) {
    const sym = p.currency === "AED" ? "AED " : p.currency === "INR" || !p.currency ? "₹ " : (p.currency + " ");
    return sym + Number(p.price).toLocaleString("en-IN", { maximumFractionDigits: 0 });
  }
  return "Price on request";
}

// Selected metal color (from top filter bar) — applies to product tile images only,
// never affects pricing or technical details.
let _selectedMetalColor = null;

// Maps Metal Color dropdown values to URL filename suffixes (e.g. SKU-W.jpg for White).
const METAL_COLOR_SUFFIXES = {
  "white":          ["-w"],
  "yellow":         ["-y"],
  "rose":           ["-r", "-rose"],
  "multi-tone":     ["-mt", "_mt", "-multi", "_multi"],
  "model showcase": ["-model"],
  "spotlight view": ["-spot"],
};

function _imageMatchesColor(url, colorKey) {
  if (!url || !colorKey) return false;
  const suffixes = METAL_COLOR_SUFFIXES[colorKey.toLowerCase()] || [];
  // Strip query-string and extension, compare end of path case-insensitively
  const base = url.split("?")[0].toLowerCase().replace(/\.[a-z0-9]+$/, "");
  return suffixes.some((s) => base.endsWith(s));
}

// True if the product has at least one (non-video) image tagged for this metal
// color — either via the admin metal_color field or the file-name suffix
// (e.g. SKU-MT.jpg for Multi-Tone).
function productHasColorImage(product, colorKey) {
  if (!product || !colorKey) return false;
  const key = colorKey.toLowerCase();
  return (product.product_media || []).some((m) =>
    m.media_type !== "video" &&
    m.url &&
    ((m.metal_color || "").toLowerCase() === key || _imageMatchesColor(m.url, key))
  );
}

function primaryImage(product) {
  const media = (product.product_media || []).slice().sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
  const images = media.filter((m) => m.media_type !== "video");

  // If a metal color is selected, match first by DB field then by URL suffix convention
  if (_selectedMetalColor) {
    const colorKey = _selectedMetalColor.toLowerCase();
    const colorMatch =
      images.find((m) => (m.metal_color || "").toLowerCase() === colorKey) ||
      images.find((m) => _imageMatchesColor(m.url, colorKey));
    if (colorMatch) return colorMatch.url;
  }

  const primary = images.find((m) => m.is_primary) || images[0] || media[0];
  return toImageKitUrl(primary?.url) || PLACEHOLDER_IMG;
}

function categoryLabel(p) {
  const jc = (p.product_jewel_cats || [])[0];
  if (jc) return [jc.jewel_type, jc.sub_type1, jc.sub_type2].filter(Boolean).join(" › ");
  return p.categories?.name || [p.metal, p.stone].filter(Boolean).join(" · ") || "Vie Jewels";
}

function productJewelType(p) {
  return (p.product_jewel_cats || [])[0]?.jewel_type || null;
}

// ── PRODUCT SELECT (shared) ────────────────────────────────────────────
const PRODUCT_SELECT =
  "*,categories(id,name,slug),product_media(id,url,media_type,is_primary,alt_text,sort_order,metal_color),product_tags(tags(id,name,slug)),product_jewel_cats(jewel_type,sub_type1,sub_type2),product_stones(stone_type,setting_type,shape,pcs,length_mm,width_mm),product_size_variants(id,size_label,net_weight_18k,net_weight_14k,net_weight_10k,net_weight_silver,sort_order,product_size_variant_stones(stone_type,setting_type,shape,pcs,length_mm,width_mm))";

// Same as PRODUCT_SELECT, plus "Matching Sets" — other products linked via
// the admin's "Part of a Set" picker (product_set_links table). Only used
// on the single-product detail fetch, not the collections grid, so the
// grid query doesn't pay for this extra nested embed on every tile.
const PRODUCT_SELECT_DETAIL =
  PRODUCT_SELECT +
  ",product_set_links!product_set_links_product_id_fkey(linked_product:products!product_set_links_linked_product_id_fkey(id,name,slug,sku,price,currency,is_active,product_media(url,is_primary,sort_order,metal_color)))";

let _allProducts = null;

// Designs that belong to the signed-in Member Lounge client only: ones assigned to them personally,
// plus ones assigned to any client group they are in. The database decides (RPC lounge_my_product_ids);
// anyone else — signed out, or signed in as somebody else — simply never receives these rows.
async function getMyExclusiveProducts() {
  const auth = typeof vjAuth === "function" ? vjAuth() : null;
  if (!auth) return [];
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/lounge_my_product_ids`, {
      method: "POST",
      headers: { apikey: SUPABASE_KEY, Authorization: "Bearer " + auth.access_token, "Content-Type": "application/json" },
      body: "{}",
    });
    if (!res.ok) return [];
    const ids = (await res.json()).filter((x) => /^[\w-]+$/.test(String(x)));
    if (!ids.length) return [];
    return await sbGet(`products?select=${PRODUCT_SELECT}&is_active=eq.true&id=in.(${ids.join(",")})`, true);
  } catch (e) {
    console.warn("Exclusive designs unavailable:", e.message);
    return [];
  }
}

// ── PRODUCT LIST: fast loading ───────────────────────────────────────────
// The whole catalogue is big (photos, stones, sizes for every design), so it is fetched ONCE and remembered in
// this browser: pages opened within 2 minutes reuse it instantly; for the next 30 minutes it is shown instantly
// while a fresh copy loads quietly in the background (used by the NEXT page); after that it is fetched again.
// Staff browsers (?staff=1) and signed-in members' private designs are never mixed up: the copy is kept per login.
const _PROD_KEY = "vj_products_v2", _PROD_FRESH = 2 * 60 * 1000, _PROD_STALE = 30 * 60 * 1000;
let _prodInflight = null;
function _prodWho() { try { const a = typeof vjAuth === "function" ? vjAuth() : null; return a && a.user ? a.user.id : "anon"; } catch (e) { return "anon"; } }
function _prodIsStaff() { try { return typeof vjIsStaffSync === "function" && vjIsStaffSync(); } catch (e) { return false; } }
function _readProdCache() {
  if (_prodIsStaff()) return null;
  try {
    const c = JSON.parse(localStorage.getItem(_PROD_KEY) || "null");
    return c && c.u === _prodWho() && Array.isArray(c.d) && Date.now() - c.t < _PROD_STALE ? c : null;
  } catch (e) { return null; }
}
function _writeProdCache(list) {
  if (_prodIsStaff() || !Array.isArray(list)) return;
  try { localStorage.setItem(_PROD_KEY, JSON.stringify({ t: Date.now(), u: _prodWho(), d: list })); }
  catch (e) { try { localStorage.removeItem(_PROD_KEY); } catch (x) {} }       // too big / blocked: simply do without
}
async function _fetchAllProductsFresh() {
  // the public catalogue and the member's own exclusive designs load at the same time
  const publicP = (async () => {
    try {
      return await sbGet(`products?select=${PRODUCT_SELECT}&is_active=eq.true&private_client_id=is.null&order=sort_order.asc,name.asc`);
    } catch (e) {
      // Member Lounge database setup not run yet (no private_client_id column): load products the old way
      return await sbGet(`products?select=${PRODUCT_SELECT}&is_active=eq.true&order=sort_order.asc,name.asc`);
    }
  })();
  const [list, mine] = await Promise.all([publicP, getMyExclusiveProducts()]);
  if (mine.length) {
    const have = new Set(list.map((p) => String(p.id)));
    mine.forEach((p) => { if (!have.has(String(p.id))) { p._exclusive = true; list.push(p); } });
    list.sort((a, b) => ((a.sort_order || 0) - (b.sort_order || 0)) || String(a.name || "").localeCompare(String(b.name || "")));
  }
  return list;
}
async function getAllProducts() {
  if (_allProducts) return _allProducts;
  if (_prodInflight) return _prodInflight;
  _prodInflight = (async () => {
    try {
      const c = _readProdCache(), age = c ? Date.now() - c.t : Infinity;
      if (c && age < _PROD_FRESH) return c.d;
      if (c) { _fetchAllProductsFresh().then(_writeProdCache).catch(() => {}); return c.d; }   // show now, refresh quietly
      const list = await _fetchAllProductsFresh();
      _writeProdCache(list);
      return list;
    } catch (e) {
      console.error("Failed to load products", e);
      return [];
    }
  })().then((l) => { _allProducts = l; _prodInflight = null; return l; });
  return _prodInflight;
}

// The home page only needs each jewel type's name, count and one picture — not the whole catalogue.
// So for visitors who are not signed in (and have no saved copy yet) it asks for just those few fields.
const _CATEGORY_GRID_SELECT = "id,name,category_id,sort_order,product_media(url,media_type,is_primary,sort_order,metal_color),product_jewel_cats(jewel_type,sub_type1,sub_type2)";
async function getProductsForCategoryGrid() {
  if (_allProducts) return _allProducts;
  const c = _readProdCache();
  if (c) return getAllProducts();                                   // a saved copy exists: use it
  if (typeof vjAuth === "function" && vjAuth()) return getAllProducts();   // signed in: the grid includes their exclusive designs
  try {
    return await sbGet(`products?select=${_CATEGORY_GRID_SELECT}&is_active=eq.true&private_client_id=is.null&order=sort_order.asc,name.asc`);
  } catch (e) { return getAllProducts(); }
}

let _allCategories = null;
async function getAllCategories() {
  if (_allCategories) return _allCategories;
  try {
    _allCategories = await sbGet("categories?select=id,name,slug&order=name.asc");
  } catch (e) {
    console.error("Failed to load categories", e);
    _allCategories = [];
  }
  return _allCategories;
}

let _allMetalTypes = null;
async function getAllMetalTypes() {
  if (_allMetalTypes) return _allMetalTypes;
  try {
    _allMetalTypes = await sbGet("metal_types?select=id,name,quality&order=name.asc");
  } catch (e) {
    console.error("Failed to load metal types", e);
    _allMetalTypes = [];
  }
  return _allMetalTypes;
}

// Derive the "color" portion of a metal name, e.g. "18K Yellow Gold" -> "Yellow Gold"
function metalColorFromName(name) {
  if (!name) return null;
  const stripped = name.replace(/\b(\d{1,2}K|925|999|Platinum|PT950)\b/gi, "").trim().replace(/\s+/g, " ");
  return stripped || null;
}

let _allCurrencies = null;
async function getAllCurrencies() {
  if (_allCurrencies) return _allCurrencies;
  try {
    _allCurrencies = await sbGet("currencies?select=id,code,symbol,rate_to_inr&order=code.asc");
  } catch (e) {
    console.error("Failed to load currencies", e);
    _allCurrencies = [];
  }
  return _allCurrencies;
}

// ── SIZE DATA ───────────────────────────────────────────────────────────
let _ringSizes = null, _bangleSizes = null;
async function getRingSizes() {
  if (_ringSizes) return _ringSizes;
  try { _ringSizes = await sbGet("ring_sizes?order=diameter_mm.asc"); }
  catch (e) { console.error("Failed to load ring sizes", e); _ringSizes = []; }
  return _ringSizes;
}
async function getBangleSizes() {
  if (_bangleSizes) return _bangleSizes;
  try { _bangleSizes = await sbGet("bangle_sizes?order=size_mm.asc"); }
  catch (e) { console.error("Failed to load bangle sizes", e); _bangleSizes = []; }
  return _bangleSizes;
}
async function getJewelCategory(jewel_cat_id) {
  if (!jewel_cat_id) return null;
  try {
    const rows = await sbGet("jewel_categories?id=eq." + jewel_cat_id + "&select=jewel_type,sub_type1,sub_type2");
    return rows[0] || null;
  } catch (e) { return null; }
}

// Returns "ring", "bangle", or null based on jewel category
function sizeTypeFromJewelCat(jc) {
  if (!jc) return null;
  const t = (jc.jewel_type || "").toLowerCase();
  if (t.includes("ring") || t.includes("band")) return "ring";
  if (t.includes("bangle") || t.includes("bracelet")) return "bangle";
  return null;
}

// ── SELECTED SIZE (shared across cart actions) ─────────────────
let _selectedSize = null;

// The admin-defined size variant currently selected on the product page
// (holds its own net weights + stone rows, so price is specific to size).
let _selectedSizeVariant = null;

// Returns a shallow-cloned product with metal net weights and stone rows
// swapped for the currently selected size variant's own data (if any),
// so the existing pricing engine (calcProductPrice / getAvailableMetalQualities)
// can be reused unchanged to price a specific size without any other code
// needing to know size variants exist.
function _effectiveProductForPricing(product) {
  if (!_selectedSizeVariant || !product) return product;
  const v = _selectedSizeVariant;
  return {
    ...product,
    net_weight_18k: v.net_weight_18k || 0,
    net_weight_14k: v.net_weight_14k || 0,
    net_weight_10k: v.net_weight_10k || 0,
    net_weight_silver: v.net_weight_silver || 0,
    product_stones: v.product_size_variant_stones || [],
  };
}


// ── CATEGORY GRID ───────────────────────────────────────────────────────
async function renderCategoryGrid() {
  const el = document.querySelector("[data-category-grid]");
  if (!el) return;
  const products = await getProductsForCategoryGrid();

  // Build distinct jewel types from product_jewel_cats, with counts + sample image
  const typeMap = new Map();
  products.forEach((p) => {
    const t = productJewelType(p);
    if (!t) return;
    if (!typeMap.has(t)) typeMap.set(t, { count: 0, sample: null });
    const entry = typeMap.get(t);
    entry.count++;
    if (!entry.sample) entry.sample = p;
  });

  if (!typeMap.size) {
    // Fallback to old categories table if no jewel categories exist yet
    const cats = await getAllCategories();
    if (!cats.length) {
      el.innerHTML = "<p>No categories yet.</p>";
      return;
    }
    el.innerHTML = cats
      .map((c) => {
        const count = products.filter((p) => p.category_id === c.id).length;
        const sample = products.find((p) => p.category_id === c.id);
        const img = sample ? primaryImage(sample) : PLACEHOLDER_IMG;
        return `<a class="category-card" href="collections.html?category=${encodeURIComponent(c.slug)}">
          <div class="category-card-media"><img src="${esc(cldImg(img, 700))}" alt="${esc(c.name)}" loading="lazy" /></div>
          <h3>${esc(c.name)}</h3>
          <p>${count} ${count === 1 ? "piece" : "pieces"}</p>
        </a>`;
      })
      .join("");
    return;
  }

  el.innerHTML = [...typeMap.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([type, entry]) => {
      const img = entry.sample ? primaryImage(entry.sample) : PLACEHOLDER_IMG;
      return `<a class="category-card" href="collections.html?jewelcat=${encodeURIComponent(type)}">
        <div class="category-card-media"><img src="${esc(cldImg(img, 700))}" alt="${esc(type)}" loading="lazy" /></div>
        <h3>${esc(type)}</h3>
        <p>${entry.count} ${entry.count === 1 ? "piece" : "pieces"}</p>
      </a>`;
    })
    .join("");
}

// ── DIAMONDS / GEMSTONES LINES ON GALLERY TILES ────────────────────────────
// Same split as the Price Breakdown on the product page: one small line for Diamonds and one
// for Gemstones, each with its carat weight. Only groups the product really has are shown, and
// nothing is shown when the price is "on request" (a stone that cannot be sized or priced).
(function () {
  if (document.getElementById("vj-tile-stone-css")) return;
  const st = document.createElement("style");
  st.id = "vj-tile-stone-css";
  st.textContent = `
    .product-card-stones { display:flex; flex-direction:column; gap:2px; margin-top:6px; }
    .product-card-stone-line { font-size:11px; letter-spacing:.02em; color:var(--text-light, #8a8176); line-height:1.4; }
    .product-card-stone-line b { font-weight:600; color:var(--text-muted, #6b645a); margin-right:4px; }`;
  document.head.appendChild(st);
})();
function productCardStonesHtml(p) {
  if (!_pmMetals) return "";                                   // pricing masters not loaded yet
  let costs = null;
  try { costs = computeLivePriceCosts(p, _displayCurrency?.code || "INR"); } catch (e) { return ""; }
  if (!costs || costs.stoneIncomplete || !(costs.stoneLines || []).length) return "";
  const line = ([cat, label]) => {
    const ct = costs.stoneLines.filter((l) => l.category === cat).reduce((a, l) => a + (l.totalCt || 0), 0);
    return ct > 0 ? `<span class="product-card-stone-line"><b>${label}</b>${ct.toFixed(3)} ct</span>` : "";
  };
  // Total diamond weight is not shown on gallery tiles (it stays on the product page); only the gemstone line is kept
  const html = [["Gem Stone", "Gemstones"]].map(line).join("");
  return html ? `<div class="product-card-stones">${html}</div>` : "";
}

// ── PRODUCT GRID ────────────────────────────────────────────────────────
// Tile image: the metal-colour image selected in the filter bar (White, "SKU-W", by default) and nothing else.
// Only while the mouse is over a tile is that same picture swapped for the product's Model image ("SKU-Model"); it goes back
// when the mouse leaves. There is a single <img> per tile, so both pictures can never show at once, whatever the stylesheet says.
// Touch screens have no hover, so they only ever see the default image.
function modelImageUrl(product) {
  const images = (product.product_media || [])
    .filter((m) => m.media_type !== "video" && m.url)
    .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
  const hit =
    images.find((m) => (m.metal_color || "").toLowerCase() === "model showcase") ||
    images.find((m) => _imageMatchesColor(m.url, "model showcase"));
  return hit ? hit.url : null;
}
(function () {
  if (window.__vjTileHover) return;
  window.__vjTileHover = true;
  const canHover = () => !!(window.matchMedia && window.matchMedia("(hover: hover)").matches);
  const tileImg = (card) => card.querySelector(".product-card-media img[data-hover]");
  document.addEventListener("mouseover", (e) => {
    const card = e.target.closest && e.target.closest(".product-card");
    if (!card || card.contains(e.relatedTarget) || !canHover()) return;     // only when the pointer arrives from outside the tile
    const img = tileImg(card);
    if (!img) return;
    const url = img.dataset.hover;
    if (img.dataset.hoverReady === url) { img.src = url; return; }
    const pre = new Image();                                                // swap only once the model picture has loaded, so the tile never goes blank
    pre.onload = () => { img.dataset.hoverReady = url; if (card.matches(":hover")) img.src = url; };
    pre.src = url;
  });
  document.addEventListener("mouseout", (e) => {
    const card = e.target.closest && e.target.closest(".product-card");
    if (!card || card.contains(e.relatedTarget)) return;                     // still inside the tile
    const img = tileImg(card);
    if (img && img.dataset.default && img.getAttribute("src") !== img.dataset.default) img.src = img.dataset.default;
  });
})();
function productCardHtml(p) {
  const orig = primaryImage(p);
  const optimized = cldImg(orig, 700);
  const model = modelImageUrl(p);
  const hover = model && toImageKitUrl(model) !== toImageKitUrl(orig) ? cldImg(model, 700) : "";
  return `<a class="product-card" data-pid="${esc(p.id)}" href="product.html?id=${encodeURIComponent(p.id)}">
    <div class="product-card-media"><img src="${esc(optimized)}" data-orig="${esc(orig)}" data-default="${esc(optimized)}"${hover ? ` data-hover="${esc(hover)}"` : ""} alt="${esc(p.name)}" loading="lazy" onerror="if(!this.dataset.fb){this.dataset.fb='1';this.src=this.dataset.orig;}else{this.onerror=null;this.src='${PLACEHOLDER_IMG}';}" /></div>
    <div class="product-card-body">
      <h3 class="product-card-name">${esc(p.name || "Untitled")}</h3>
      ${p.sku ? `<p class="product-card-sku">${esc(p.sku)}</p>` : ""}
      ${p.short_description ? `<p class="product-card-desc">${esc(p.short_description)}</p>` : ""}
      ${p._famCount > 1 ? `<p class="product-card-options">${p._famCount} options</p>` : ""}
      <p class="product-card-price">${fmtPrice(p)}</p>
      ${productCardStonesHtml(p)}
    </div>
  </a>`;
}

let _currentCategorySlug = null;
let _currentJewelCat = null;
let _checkedJewelCats = new Set();
let _checkedJewelSubCats = new Set(); // "jewel_type||sub_type1" keys
let _checkedJewelSubCats2 = new Set(); // "jewel_type||sub_type1||sub_type2" keys
let _allProductsCache = null;
let _currentSort = "newest";
let _selectedTags = new Set();

function getPriceUSD(p) {
  const live = getLivePriceUSD(p);
  if (live != null) return live;
  if (p.price_usd != null && p.price_usd !== "") return Number(p.price_usd);
  if (p.currency === "USD" && p.price != null) return Number(p.price);
  return null;
}

function numOrNull(v) {
  const n = parseFloat(v);
  return isNaN(n) ? null : n;
}

function productStoneFields(p) {
  const stones = p.product_stones || [];
  return {
    types: stones.map((s) => s.stone_type).filter(Boolean),
    shapes: stones.map((s) => s.shape).filter(Boolean),
    settings: stones.map((s) => s.setting_type).filter(Boolean),
  };
}

// ── METAL TYPE / QUALITY FILTER HELPERS ─────────────────────────────────
// Maps each karat/purity code to its broad "Metal Type" used in the top
// filter bar (Gold vs Silver).
const METAL_QUALITY_TYPE = { "18K": "Gold", "14K": "Gold", "10K": "Gold", "925": "Silver" };

// Which karat/purity qualities a product is actually available in, based on
// its "Metal Net Weights" fields (net_weight_18k/14k/10k/silver).
function productMetalQualities(p) {
  const out = [];
  if (Number(p.net_weight_18k)    > 0) out.push("18K");
  if (Number(p.net_weight_14k)    > 0) out.push("14K");
  if (Number(p.net_weight_10k)    > 0) out.push("10K");
  if (Number(p.net_weight_silver) > 0) out.push("925");
  return out;
}

// Resolves the set of {types, qualities} a product matches for the
// "Metal Type" (Gold/Silver) and "Metal Quality" (18K/14K/10K/925) filters.
// Prefers the structured net-weight fields; falls back to parsing the
// free-text `metal` field (e.g. "18K Yellow Gold", "925 Silver") for older
// records that don't have net-weight columns populated.
function parseMetal(p) {
  const qualities = productMetalQualities(p);
  if (qualities.length) {
    return {
      types: [...new Set(qualities.map((q) => METAL_QUALITY_TYPE[q]))],
      qualities,
    };
  }
  const s = String(p.metal || "");
  const qMatch = s.match(/\b(18K|14K|10K|22K|24K|925|999)\b/i);
  const quality = qMatch ? qMatch[0].toUpperCase() : null;
  let type = null;
  if (/silver/i.test(s)) type = "Silver";
  else if (/gold/i.test(s) || quality) type = "Gold";
  return { types: type ? [type] : [], qualities: quality ? [quality] : [] };
}

async function renderProductGrid() {
  const el = document.querySelector("[data-product-grid]");
  if (!el) return;
  // The grid is filled in after products load, so the browser's own scroll
  // restoration fires too early (page still short). We restore it ourselves.
  if (_isPaged()) { try { history.scrollRestoration = "manual"; } catch (e) {} }
  // needed for live price computation on tiles — all three load at the same time (not one after another)
  const [, , products] = await Promise.all([loadPricingMasters(), loadCollectionThemes(), getAllProducts()]);
  _allProductsCache = products;
  const params = new URLSearchParams(location.search);
  _currentCategorySlug = params.get("category");
  _currentJewelCat = params.get("jewelcat");
  if (_currentJewelCat) _checkedJewelCats.add(_currentJewelCat);
  // ?jewelcat=Ring&jewelsub=Bands (the product page breadcrumb) opens the page filtered to that sub-category
  const _urlJewelSub = params.get("jewelsub");
  if (_currentJewelCat && _urlJewelSub) {
    _checkedJewelCats.delete(_currentJewelCat);                      // a ticked sub-category replaces its parent type, as in the sidebar
    _checkedJewelSubCats.add(_currentJewelCat + "||" + _urlJewelSub);
  }
  // The URL category is now just a ticked sidebar checkbox, so it can be unticked or cleared.
  // (Kept as a plain heading only on pages with no sidebar.)
  if (document.querySelector("[data-jewelcat-filters]")) _currentJewelCat = null;
  // ?tag=Bridal (or ?tag=Bridal,Vintage) opens the page filtered to those Themes & Collections.
  // Matches a tag's name or slug, case-insensitive; unknown tags are ignored.
  const _rawTag = (params.get("tag") || "").trim().toLowerCase();
  if (_rawTag) {
    const _wantedTags = [_rawTag, ..._rawTag.split(",").map((x) => x.trim()).filter(Boolean)];
    products.forEach((p) => (p.product_tags || []).forEach((t) => {
      const n = t.tags?.name;
      const sl = t.tags?.slug ? String(t.tags.slug).toLowerCase() : "";
      if (n && (_wantedTags.includes(n.toLowerCase()) || (sl && _wantedTags.includes(sl)))) _selectedTags.add(n);
    }));
  }
  const _restoredState = _isPaged() ? loadCollectionsState() : null;
  applyRestoredFilters(_restoredState);

  // Build jewel category sidebar tree (only on pages that have the sidebar)
  const sidebarEl = document.querySelector("[data-jewelcat-filters]");
  if (sidebarEl) {
    // Build a hierarchy: jewel_type → { count, subs: Map<sub_type1, { pids, subs2: Map<sub_type2, pids> }> }
    const typeTree = new Map(); // type → { count, subs: Map<sub_type1, {...}> }
    products.forEach((p) => {
      (p.product_jewel_cats || []).forEach((jc) => {
        const t = jc.jewel_type;
        if (!t) return;
        if (!typeTree.has(t)) typeTree.set(t, { count: 0, subs: new Map() });
        const entry = typeTree.get(t);
        // Only count this product once per type
        if (!entry._seen) { entry._seen = new Set(); }
        if (!entry._seen.has(p.id)) { entry._seen.add(p.id); entry.count++; }
        const sub = jc.sub_type1;
        if (sub) {
          if (!entry.subs.has(sub)) entry.subs.set(sub, { pids: new Set(), subs2: new Map() });
          const subEntry = entry.subs.get(sub);
          subEntry.pids.add(p.id);
          const sub2 = jc.sub_type2;
          if (sub2) {
            if (!subEntry.subs2.has(sub2)) subEntry.subs2.set(sub2, new Set());
            subEntry.subs2.get(sub2).add(p.id);
          }
        }
      });
    });

    const renderTree = () => {
      sidebarEl.innerHTML = [...typeTree.entries()]
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([type, entry]) => {
          const isTypeChecked = _checkedJewelCats.has(type);
          const hasSubs = entry.subs.size > 0;
          const anySubChecked = hasSubs && [...entry.subs.keys()].some(s => _checkedJewelSubCats.has(type + "||" + s));
          const anySub2Checked = hasSubs && [...entry.subs.entries()].some(([s, subEntry]) =>
            [...subEntry.subs2.keys()].some(s2 => _checkedJewelSubCats2.has(type + "||" + s + "||" + s2))
          );
          const isOpen = isTypeChecked || anySubChecked || anySub2Checked || _currentJewelCat === type;

          const subHtml = hasSubs ? [...entry.subs.entries()]
            .sort((a, b) => a[0].localeCompare(b[0]))
            .map(([sub, subEntry]) => {
              const key = type + "||" + sub;
              const isSubChecked = _checkedJewelSubCats.has(key);
              const hasSubs2 = subEntry.subs2.size > 0;

              const sub2Html = hasSubs2 ? [...subEntry.subs2.entries()]
                .sort((a, b) => a[0].localeCompare(b[0]))
                .map(([sub2, pids2]) => {
                  const key2 = key + "||" + sub2;
                  const isSub2Checked = _checkedJewelSubCats2.has(key2);
                  return `<label class="filter-tree-sub-label filter-tree-sub2-label">
                    <input type="checkbox" data-jewelcat-sub2-cb data-type="${esc(type)}" data-sub1="${esc(sub)}" data-sub2="${esc(sub2)}" ${isSub2Checked ? "checked" : ""} />
                    <span>${esc(sub2)}</span>
                    <span class="filter-count">${pids2.size}</span>
                  </label>`;
                }).join("") : "";

              return `<div class="filter-tree-node">
                <div class="filter-tree-row">
                  <label class="filter-tree-sub-label">
                    <input type="checkbox" data-jewelcat-sub-cb data-type="${esc(type)}" data-sub="${esc(sub)}" ${isSubChecked ? "checked" : ""} />
                    <span>${esc(sub)}</span>
                    <span class="filter-count">${subEntry.pids.size}</span>
                  </label>
                </div>
                ${hasSubs2 ? `<div class="filter-tree-children" data-tree-children2="${esc(key)}">${sub2Html}</div>` : ""}
              </div>`;
            }).join("") : "";

          return `<div class="filter-tree-node">
            <div class="filter-tree-row">
              <label class="filter-tree-label">
                <input type="checkbox" data-jewelcat-cb value="${esc(type)}" ${isTypeChecked ? "checked" : ""} />
                <span class="filter-tree-name">${esc(type)}</span>
                <span class="filter-count">${entry.count}</span>
              </label>
              ${hasSubs ? `<button class="filter-tree-toggle" data-tree-toggle="${esc(type)}" aria-expanded="${isOpen}" type="button">${isOpen ? "▾" : "▸"}</button>` : ""}
            </div>
            ${hasSubs ? `<div class="filter-tree-children" data-tree-children="${esc(type)}" style="${isOpen ? "" : "display:none"}">${subHtml}</div>` : ""}
          </div>`;
        }).join("");

      // Wire top-level checkboxes
      sidebarEl.querySelectorAll("[data-jewelcat-cb]").forEach((cb) => {
        cb.addEventListener("change", () => {
          const type = cb.value;
          if (cb.checked) {
            _checkedJewelCats.add(type);
            // Clear any sub-selections for this type (both levels)
            [..._checkedJewelSubCats].forEach(k => { if (k.startsWith(type + "||")) _checkedJewelSubCats.delete(k); });
            [..._checkedJewelSubCats2].forEach(k => { if (k.startsWith(type + "||")) _checkedJewelSubCats2.delete(k); });
            // Uncheck all sub-checkboxes visually
            sidebarEl.querySelectorAll(`[data-jewelcat-sub-cb][data-type="${CSS.escape(type)}"]`).forEach(s => s.checked = false);
            sidebarEl.querySelectorAll(`[data-jewelcat-sub2-cb][data-type="${CSS.escape(type)}"]`).forEach(s => s.checked = false);
          } else {
            _checkedJewelCats.delete(type);
          }
          applyFilters();
        });
      });

      // Wire sub-type-1 checkboxes
      sidebarEl.querySelectorAll("[data-jewelcat-sub-cb]").forEach((cb) => {
        cb.addEventListener("change", () => {
          const key = cb.dataset.type + "||" + cb.dataset.sub;
          if (cb.checked) {
            _checkedJewelSubCats.add(key);
            // Uncheck parent type if a sub is selected
            const parentCb = sidebarEl.querySelector(`[data-jewelcat-cb][value="${CSS.escape(cb.dataset.type)}"]`);
            if (parentCb && parentCb.checked) { parentCb.checked = false; _checkedJewelCats.delete(cb.dataset.type); }
            // Clear any sub-type-2 selections nested under this sub-type-1
            [..._checkedJewelSubCats2].forEach(k => { if (k.startsWith(key + "||")) _checkedJewelSubCats2.delete(k); });
            sidebarEl.querySelectorAll(`[data-jewelcat-sub2-cb][data-type="${CSS.escape(cb.dataset.type)}"][data-sub1="${CSS.escape(cb.dataset.sub)}"]`).forEach(s => s.checked = false);
          } else {
            _checkedJewelSubCats.delete(key);
          }
          applyFilters();
        });
      });

      // Wire sub-type-2 checkboxes
      sidebarEl.querySelectorAll("[data-jewelcat-sub2-cb]").forEach((cb) => {
        cb.addEventListener("change", () => {
          const key1 = cb.dataset.type + "||" + cb.dataset.sub1;
          const key2 = key1 + "||" + cb.dataset.sub2;
          if (cb.checked) {
            _checkedJewelSubCats2.add(key2);
            // Uncheck parent type and parent sub-type-1 if this sub-type-2 is selected
            const parentCb = sidebarEl.querySelector(`[data-jewelcat-cb][value="${CSS.escape(cb.dataset.type)}"]`);
            if (parentCb && parentCb.checked) { parentCb.checked = false; _checkedJewelCats.delete(cb.dataset.type); }
            const parentSubCb = sidebarEl.querySelector(`[data-jewelcat-sub-cb][data-type="${CSS.escape(cb.dataset.type)}"][data-sub="${CSS.escape(cb.dataset.sub1)}"]`);
            if (parentSubCb && parentSubCb.checked) { parentSubCb.checked = false; _checkedJewelSubCats.delete(key1); }
          } else {
            _checkedJewelSubCats2.delete(key2);
          }
          applyFilters();
        });
      });

      // Wire expand/collapse toggles
      sidebarEl.querySelectorAll("[data-tree-toggle]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const type = btn.dataset.treeToggle;
          const children = sidebarEl.querySelector(`[data-tree-children="${CSS.escape(type)}"]`);
          const isOpen = btn.getAttribute("aria-expanded") === "true";
          btn.setAttribute("aria-expanded", String(!isOpen));
          btn.textContent = isOpen ? "▸" : "▾";
          if (children) children.style.display = isOpen ? "none" : "";
        });
      });
    };

    renderTree();
  }

  // Build tag / theme chips in sidebar
  const tagFilterEl = document.querySelector("[data-tag-filters]");
  if (tagFilterEl) {
    const tagCounts = new Map();
    products.forEach((p) => {
      (p.product_tags || []).forEach((t) => {
        const name = t.tags?.name;
        if (name) tagCounts.set(name, (tagCounts.get(name) || 0) + 1);
      });
    });
    tagFilterEl.innerHTML = [...tagCounts.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([name]) => `<button class="filter-tag-chip${_selectedTags.has(name) ? " active" : ""}" data-tag="${esc(name)}" type="button">${esc(name)}</button>`)
      .join("");
    tagFilterEl.querySelectorAll("[data-tag]").forEach((chip) => {
      chip.addEventListener("click", () => {
        const tag = chip.dataset.tag;
        if (_selectedTags.has(tag)) {
          _selectedTags.delete(tag);
          chip.classList.remove("active");
        } else {
          _selectedTags.add(tag);
          chip.classList.add("active");
        }
        applyFilters();
        _syncTagParam();
      });
    });
  }

  if (_currentJewelCat && !sidebarEl) {
    const heading = document.querySelector("[data-products-heading]");
    if (heading) heading.textContent = _currentJewelCat;
  } else if (_currentCategorySlug) {
    const cats = await getAllCategories();
    const cat = cats.find((c) => c.slug === _currentCategorySlug);
    const heading = document.querySelector("[data-products-heading]");
    if (heading && cat) heading.textContent = cat.name;
  }

  // Wire range filter inputs
  ["[data-price-min]", "[data-price-max]", "[data-weight-min]", "[data-weight-max]", "[data-diamond-min]", "[data-diamond-max]"].forEach((sel) => {
    const input = document.querySelector(sel);
    if (input) input.addEventListener("input", applyFilters);
  });

  const clearBtn = document.querySelector("[data-clear-filters]");
  if (clearBtn) {
    clearBtn.addEventListener("click", () => {
      _currentJewelCat = null; _currentCategorySlug = null;
      _checkedJewelCats.clear();
      _checkedJewelSubCats.clear();
      _checkedJewelSubCats2.clear();
      document.querySelectorAll("[data-jewelcat-cb]").forEach((cb) => (cb.checked = false));
      document.querySelectorAll("[data-jewelcat-sub-cb]").forEach((cb) => (cb.checked = false));
      document.querySelectorAll("[data-jewelcat-sub2-cb]").forEach((cb) => (cb.checked = false));
      _selectedTags.clear();
      document.querySelectorAll("[data-tag]").forEach((chip) => chip.classList.remove("active"));
      _syncTagParam();
      ["[data-price-min]", "[data-price-max]", "[data-weight-min]", "[data-weight-max]", "[data-diamond-min]", "[data-diamond-max]"].forEach((sel) => {
        const input = document.querySelector(sel);
        if (input) input.value = "";
      });
      // The pricing selectors (metal / diamond / currency) go back to the DEFAULTS, not to blank
      _resetCatalogToDefaults();
      const search = document.querySelector("[data-product-search]");
      if (search) search.value = "";
      applyFilters();
    });
  }

  initPagination();
  applyFilters();

  const search = document.querySelector("[data-product-search]");
  if (search) {
    search.addEventListener("input", applyFilters);
  }

  // ── SORT BUTTONS ──────────────────────────────────────────────────────
   document.querySelectorAll("[data-sort]").forEach((btn) => {
    btn.addEventListener("click", () => {
      _currentSort = btn.dataset.sort;
      document.querySelectorAll("[data-sort]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      applyFilters();
    });
  });

  if (!_restoredState || !_restoredState.sort) {
    document.querySelectorAll("[data-sort]").forEach((b) => b.classList.toggle("active", b.dataset.sort === _currentSort));
  }

  finishCollectionsRestore(_restoredState);
}

// ── SHARED TOP FILTER BAR ────────────────────────────────────────────────
// Metal Type / Metal Quality / Metal Color / Stone Type / Currency live in
// the shared header used across index.html, collections.html, and
// product.html. Populates those dropdowns from product + pricing data and
// wires their change handlers. Previously this only ran inside
// renderProductGrid(), so on product.html (which has no [data-product-grid])
// these controls were never populated or wired — meaning a "Stone Type"
// selection (e.g. "Lab Grown") on the product page had no effect at all.
// Running it independently of the grid fixes that, and onCatalogFilterChange()
// below makes sure a change re-renders whichever of (grid / product detail)
// is present on the current page.
async function setupCatalogFilterBar() {
  const metalQualitySel = document.querySelector("[data-filter-metal-quality]");
  const metalColorSel = document.querySelector("[data-filter-metal-color]");
  const stoneTypeSel = document.querySelector("[data-filter-stone-type]");
  const currencySel = document.querySelector("[data-filter-currency]");
  const metalTypeSel = document.querySelector("[data-filter-metal-type]");

  if (!(metalQualitySel || metalColorSel || stoneTypeSel || currencySel || metalTypeSel)) {
    // No shared filter bar on this page — still let Diamond Color/Quality
    // (if present on their own) populate.
    populateDiamondFilters();
    return;
  }

  await loadPricingMasters();

  // Stone types sourced from the Stone Prices master (_pmStoneTypes.type),
  // so any type added in admin automatically appears here.
  // The "Diamond Type" dropdown lists diamond types only (Natural / Lab Grown); if none can be
  // told apart, it falls back to every type so the dropdown is never empty.
  const _diamondRows = (_pmStoneTypes || []).filter(s => {
    const c = String(s.category || "").toLowerCase();
    return c ? c === "diamond" : _isDiamondStoneType(s.type);
  });
  const stoneTypesSet = new Set(
    (_diamondRows.length ? _diamondRows : (_pmStoneTypes || [])).map(s => s.type).filter(Boolean)
  );

  const fillSelect = (sel, values, placeholder) => {
    if (!sel) return;
    const cur = sel.value;
    sel.innerHTML = `<option value="">${esc(placeholder)}</option>` +
      [...values].sort().map((v) => `<option value="${esc(v)}">${esc(v)}</option>`).join("");
    sel.value = cur;
    sel.addEventListener("change", onCatalogFilterChange);
  };

  fillSelect(stoneTypeSel, stoneTypesSet, "Diamond Type");
  if (stoneTypeSel) {
    const wantType = _prefGet("stoneType");
    stoneTypeSel.value = [...stoneTypesSet].includes(wantType) ? wantType : "";
    _selectedCatalogStoneType = stoneTypeSel.value || null;
    stoneTypeSel.addEventListener("change", () => {
      _selectedCatalogStoneType = stoneTypeSel.value || null;
      _prefSet("stoneType", stoneTypeSel.value);
      _livePriceCache.clear();
      onCatalogFilterChange();
    });
  }

  // ── METAL TYPE: hardcoded Gold / Silver ──────────────────────────────
  if (metalTypeSel) {
    const cur = _prefGet("metalType");
    metalTypeSel.innerHTML = `<option value="">Metal Type</option>` +
      ["Gold", "Silver"].map(t => `<option value="${esc(t)}"${t === cur ? " selected" : ""}>${esc(t)}</option>`).join("");
  }

  // ── METAL QUALITY: drives live price calculation on tiles + product page ──
  // Options cascade based on the selected Metal Type:
  //   Gold   -> 18K Gold, 14K Gold, 10K Gold
  //   Silver -> 925 Silver
  //   (none) -> all qualities
  const ALL_QUALITIES = [
    { quality: "18K", label: "18K Gold",   type: "Gold" },
    { quality: "14K", label: "14K Gold",   type: "Gold" },
    { quality: "10K", label: "10K Gold",   type: "Gold" },
    { quality: "925", label: "925 Silver", type: "Silver" },
  ];

  const populateMetalQuality = (preferredValue) => {
    if (!metalQualitySel) return;
    const typeFilter = metalTypeSel?.value || "";
    const options = ALL_QUALITIES.filter(q => !typeFilter || q.type === typeFilter);

    metalQualitySel.innerHTML = `<option value="">Metal Quality</option>` +
      options.map(({ quality, label }) => `<option value="${esc(quality)}">${esc(label)}</option>`).join("");

    // Keep the preferred value only if it's still valid for this type
    const valid = options.some(o => o.quality === preferredValue);
    // If the old quality no longer fits the chosen Metal Type, pick that type's usual one
    // (Gold -> 14K, Silver -> 925) instead of leaving the dropdown blank.
    const fallback = typeFilter ? ((options.find(o => o.quality === "14K") || options[0] || {}).quality || "") : "";
    metalQualitySel.value = valid ? preferredValue : fallback;
    _selectedCatalogMetalQuality = metalQualitySel.value || null;
    try { localStorage.setItem("vj_metal_quality", _selectedCatalogMetalQuality || ""); } catch (e) {}
  };

  if (metalTypeSel) {
    metalTypeSel.addEventListener("change", () => {
      _prefSet("metalType", metalTypeSel.value);
      populateMetalQuality(_selectedCatalogMetalQuality || "");
      _prefSet("metalQuality", _selectedCatalogMetalQuality || "");
      onCatalogFilterChange();
    });
  }

  if (metalQualitySel) {
    // This session's choice, else the default (14K)
    const preferredValue = _selectedCatalogMetalQuality || _prefGet("metalQuality") || "";

    // If we have a preferred quality but no Metal Type selected yet, infer
    // the Metal Type from it so the dropdown opens already filtered.
    if (preferredValue && metalTypeSel && !metalTypeSel.value) {
      const match = ALL_QUALITIES.find(q => q.quality === preferredValue);
      if (match) metalTypeSel.value = match.type;
    }

    populateMetalQuality(preferredValue);

    metalQualitySel.addEventListener("change", () => {
      _selectedCatalogMetalQuality = metalQualitySel.value || null;
      _prefSet("metalQuality", metalQualitySel.value);
      try { localStorage.setItem("vj_metal_quality", _selectedCatalogMetalQuality || ""); } catch (e) {}
      onCatalogFilterChange();
    });
  }

  if (currencySel) {
    const currencies = await getAllCurrencies();
    const cur = _prefGet("currency");
    // INR is the base currency — always listed first, then all others from DB
    const inrFirst = [
      { code: "INR", symbol: "₹" },
      ...currencies.filter(c => c.code !== "INR"),
    ];
    currencySel.innerHTML = inrFirst
      .map(c => `<option value="${esc(c.code)}">${esc(c.symbol)} ${esc(c.code)}</option>`)
      .join("");
    currencySel.value = inrFirst.some(c => c.code === cur) ? cur : "INR";
    const findCur = code => currencies.find(c => c.code === code) || { code: "INR", symbol: "₹", rate_to_inr: 1 };
    _displayCurrency = findCur(currencySel.value);
    currencySel.addEventListener("change", () => {
      _displayCurrency = findCur(currencySel.value);
      _prefSet("currency", currencySel.value);
      onCatalogFilterChange();
    });
  }

  // ── METAL COLOR: display-only — selects which tagged product image to show ──
  // Does NOT affect pricing or technical details.
  if (metalColorSel) {
    const cur = _prefGet("metalColor");
    metalColorSel.innerHTML = `<option value="">Metal Color</option>` +
      ["White", "Yellow", "Rose", "Multi-Tone", "Model Showcase", "Spotlight View"]
        .map(c => `<option value="${esc(c)}"${c === cur ? " selected" : ""}>${esc(c)}</option>`).join("");
    _selectedMetalColor = metalColorSel.value || null;
    metalColorSel.addEventListener("change", () => {
      _selectedMetalColor = metalColorSel.value || null;
      _prefSet("metalColor", metalColorSel.value);
      onCatalogFilterChange();
    });
  }

  // ── DIAMOND COLOR / QUALITY: drive live price calculation (stone rate lookup) ──
  // Sourced from stone_types (Stone Price List), so every option corresponds to
  // a real pricing row. Quality options cascade from the selected Color.
  populateDiamondFilters();
}

// Called whenever any shared top-filter-bar control changes. Refreshes the
// catalog grid (if this page has one) and the product detail price
// breakdown (if this page has one) so the same selections drive pricing
// everywhere — e.g. picking "Lab Grown" updates Stone Charges on the
// product detail page too, not just collection tile prices.
function onCatalogFilterChange() {
  if (document.querySelector("[data-product-grid]")) applyFilters();
  if (document.querySelector("[data-product-detail]") && _lastLoadedProduct) {
    const effProduct = _effectiveProductForPricing(_lastLoadedProduct);
    const available = getAvailableMetalQualities(effProduct);
    renderProductPricingForSelection(effProduct, available);
    if (_updateProductGalleryColor) _updateProductGalleryColor();
  }
}


// ── WHICH STONES DOES THIS PRODUCT USE? ───────────────────────────────────
// Decides what the product page shows: diamond dropdowns only for products that have diamonds, gemstone
// dropdowns only for products that have gemstones, both for both, neither for plain metal pieces.
function productStoneKinds(product) {
  let diamond = false, gem = false;
  ((product && product.product_stones) || []).forEach((r) => {
    if (!r.stone_type || !Number(r.pcs || 0)) return;          // unpriced rows are ignored, as in the price calculation
    if (_isDiamondStoneType(r.stone_type)) diamond = true; else gem = true;
  });
  return { diamond, gem };
}

// Gemstone choices (product page only). A product can use several kinds of gemstone (for example Ruby and Emerald);
// each kind gets its own Type / Color / Quality dropdowns, pre-selected to that gemstone and to the price-list row the
// price already used, so nothing changes in the price until the client changes a dropdown.
let _gemSlots = null;               // { productId, slots: { <original type, lower case>: { orig, type, color, quality, reset? } } }
let _gemWired = false;
let _selectedCatalogGemType = null; // mirrors of the first gemstone, kept for older code paths
function gemSelectionFor(product) {
  if (!product || !_gemSlots || String(_gemSlots.productId) !== String(product.id)) return null;
  return { slots: _gemSlots.slots };
}
// "Ruby · Red · AA + Emerald · Green · A" (one entry per gemstone the client has selected)
function gemSummaryText() {
  if (!_gemSlots) return "";
  return Object.values(_gemSlots.slots).map((g) => [g.type, g.color, g.quality].filter(Boolean).join(" · ")).join(" + ");
}
// Values stored on the enquiry: gemType "Ruby, Emerald", gemstone "Ruby: Red · AA | Emerald: Green · A"
function gemOptionsSummary() {
  const slots = _gemSlots ? Object.values(_gemSlots.slots) : [];
  const multi = slots.length > 1;
  return {
    gemType: slots.map((g) => g.type).filter(Boolean).join(", "),
    gemstone: slots.map((g) => { const d = [g.color, g.quality].filter(Boolean).join(" · "); return multi ? (g.type + (d ? ": " + d : "")) : d; }).filter(Boolean).join(" | "),
  };
}
function populateGemFilters(product) {
  const box = document.querySelector("[data-gem-slots]");
  if (!box) return;
  const lc = (v) => String(v || "").toLowerCase();
  const gemRows = (product.product_stones || []).filter((r) => r.stone_type && Number(r.pcs || 0) && !_isDiamondStoneType(r.stone_type));
  if (!gemRows.length) return;

  // Every gemstone type the product uses, in order, with the shapes it is used in
  const own = new Map();
  gemRows.forEach((r) => {
    const k = lc(r.stone_type);
    if (!own.has(k)) own.set(k, { orig: r.stone_type, shapes: new Set() });
    own.get(k).shapes.add(lc(r.shape));
  });
  const allShapes = new Set(gemRows.map((r) => lc(r.shape)));
  const master = (_pmStoneTypes || []).filter((s) => s.type && !_isDiamondStoneType(s.type));
  const forShapes = master.filter((s) => allShapes.has(lc(s.shape)));
  const pool = forShapes.length ? forShapes : master;

  const typeMap = new Map();
  pool.forEach((s) => { if (!typeMap.has(lc(s.type))) typeMap.set(lc(s.type), s.type); });
  own.forEach((v, k) => { if (!typeMap.has(k)) typeMap.set(k, v.orig); });   // every gemstone of this product is always an option
  const types = [...typeMap.values()].sort();
  const rowsFor = (t) => pool.filter((s) => lc(s.type) === lc(t));
  const firstFor = (t, shapes) => rowsFor(t).find((s) => !shapes || shapes.has(lc(s.shape))) || rowsFor(t)[0] || {};

  if (!_gemSlots || String(_gemSlots.productId) !== String(product.id)) {
    _gemSlots = { productId: product.id, slots: {} };
    own.forEach((v, k) => {
      const f = firstFor(v.orig, v.shapes);                       // the row the price used before any choice
      _gemSlots.slots[k] = { orig: v.orig, type: v.orig, color: f.color || null, quality: f.quality || null };
    });
  }
  const slots = _gemSlots.slots;
  const multi = Object.keys(slots).length > 1;

  const html = Object.entries(slots).map(([key, g]) => {
    if (g.reset) {                                                // gemstone type was just changed: start from the new type's first row
      const f = firstFor(g.type, own.get(key)?.shapes);
      g.color = f.color || null; g.quality = f.quality || null; g.reset = false;
    }
    const typeRows = rowsFor(g.type);
    const colors = [...new Set(typeRows.map((s) => s.color).filter(Boolean))].sort();
    if (!colors.length) g.color = null; else if (!colors.includes(g.color)) g.color = colors[0];
    const qualities = [...new Set(typeRows.filter((s) => !g.color || s.color === g.color).map((s) => s.quality).filter(Boolean))].sort();
    if (!qualities.length) g.quality = null; else if (!qualities.includes(g.quality)) g.quality = qualities[0];
    const opts = (list, cur) => list.map((v) => `<option value="${esc(v)}"${v === cur ? " selected" : ""}>${esc(v)}</option>`).join("");
    return `<div class="pd-gem-slot" data-gem-slot="${esc(key)}">
      ${multi ? `<div class="pd-gem-slot-title">${esc(g.orig)}</div>` : ""}
      <div class="pd-card-row">
        <div class="pd-field"><label>Gemstone Type</label><select data-gem-field="type">${opts(types, g.type)}</select></div>
        ${colors.length ? `<div class="pd-field"><label>Gemstone Color</label><select data-gem-field="color">${opts(colors, g.color)}</select></div>` : ""}
      </div>
      ${qualities.length ? `<div class="pd-field"><label>Gemstone Quality</label><select data-gem-field="quality">${opts(qualities, g.quality)}</select></div>` : ""}
    </div>`;
  }).join("");
  box.innerHTML = html;                                           // a hidden empty dropdown is never shown: fields with no options are left out
  const first = Object.values(slots)[0];
  _selectedCatalogGemType = first.type; _selectedCatalogGemColor = first.color; _selectedCatalogGemQuality = first.quality;

  if (!_gemWired) {
    _gemWired = true;
    box.addEventListener("change", (e) => {
      const sel = e.target.closest && e.target.closest("select[data-gem-field]");
      const slot = sel && _gemSlots && _gemSlots.slots[sel.closest("[data-gem-slot]").dataset.gemSlot];
      if (!slot) return;
      const f = sel.dataset.gemField;
      if (f === "type") { slot.type = sel.value; slot.reset = true; }
      else if (f === "color") { slot.color = sel.value || null; slot.quality = null; }
      else if (f === "quality") { slot.quality = sel.value || null; }
      _livePriceCache.clear();
      onCatalogFilterChange();
    });
  }
}
// Shows or hides the Diamond and Gemstone cards (and their rows in the hidden details grid) for this product.
function syncStoneUI(product) {
  const kinds = productStoneKinds(product);
  const show = (sel, on) => { const el = document.querySelector(sel); if (el) el.style.display = on ? "" : "none"; };
  show("[data-pd-diamond-card]", kinds.diamond);
  show("[data-pd-diamond-row]", kinds.diamond);
  show("[data-pd-gem-card]", kinds.gem);
  show("[data-pd-gem-row]", kinds.gem);
  if (kinds.gem) populateGemFilters(product); else _gemSlots = null;
  return kinds;
}

// ── DIAMOND COLOR / QUALITY FILTERS ─────────────────────────────────────
// Populates "Diamond Color" and "Diamond Quality" from stone_types (Stone
// Price List in admin). Diamond Quality cascades from the selected Color.
// Both are price-display selectors (like Metal Quality) — they influence
// calcProductPrice()'s stone-rate lookup but never hide products that don't
// have a matching stone (graceful fallback to type+shape rate).
let _diamondFiltersWired = false;
let _diamondDefaultsApplied = false;   // the default Color / Quality are applied once, never over a later choice
function populateDiamondFilters() {
  const colorSel = document.querySelector("[data-filter-diamond-color]");
  const qualitySel = document.querySelector("[data-filter-diamond-quality]");
  if (!colorSel && !qualitySel) return;

  // Diamond Color / Quality list only colours and qualities of DIAMOND rows (Natural / Lab Grown / Diamond).
  // Gemstone rows (for example a gem colour such as Cream) belong to the gemstone dropdowns, never here.
  const _allStoneRows = _pmStoneTypes || [];
  const _diamondOnly = _allStoneRows.filter((s) => _isDiamondStoneType(s.type));
  const stoneTypes = _diamondOnly.length ? _diamondOnly : _allStoneRows;   // never leave the dropdown empty

  const firstRun = !_diamondDefaultsApplied && stoneTypes.length > 0;

  const refreshQualities = (forced) => {
    if (!qualitySel) return;
    const colorFilter = colorSel?.value || "";
    const qualities = [...new Set(
      stoneTypes
        .filter((s) => !colorFilter || s.color === colorFilter)
        .map((s) => s.quality)
        .filter(Boolean)
    )].sort();
    const cur = forced !== undefined ? forced : qualitySel.value;
    qualitySel.innerHTML = `<option value="">Diamond Quality</option>` +
      qualities.map((q) => `<option value="${esc(q)}">${esc(q)}</option>`).join("");
    qualitySel.value = _findOption(qualities, cur);
    _selectedCatalogDiamondQuality = qualitySel.value || null;
  };

  if (colorSel) {
    let colors = [...new Set(stoneTypes.map((s) => s.color).filter(Boolean))].sort();
    let cur = firstRun ? _prefGet("diamondColor") : colorSel.value;
    if (firstRun && cur) {
      let hit = _findOption(colors, cur);
      if (!hit) {
        // The default (D-G) is on a price-list row whose stone type is not spelled Natural / Lab Grown / Diamond:
        // still offer it, since it is a diamond colour grade.
        hit = _findOption([...new Set(_allStoneRows.map((s) => s.color).filter(Boolean))], cur);
        if (hit) colors = [...new Set([...colors, hit])].sort();
      }
      cur = hit || cur;
    }
    colorSel.innerHTML = `<option value="">Diamond Color</option>` +
      colors.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("");
    colorSel.value = _findOption(colors, cur);
    _selectedCatalogDiamondColor = colorSel.value || null;
  }

  refreshQualities(firstRun ? _prefGet("diamondQuality") : undefined);
  if (firstRun) _diamondDefaultsApplied = true;

  if (!_diamondFiltersWired) {
    if (colorSel) {
      colorSel.addEventListener("change", () => {
        _selectedCatalogDiamondColor = colorSel.value || null;
        _livePriceCache.clear();
        refreshQualities();
        _prefSet("diamondColor", colorSel.value);
        _prefSet("diamondQuality", qualitySel ? qualitySel.value : "");
        onCatalogFilterChange();
      });
    }
    if (qualitySel) {
      qualitySel.addEventListener("change", () => {
        _selectedCatalogDiamondQuality = qualitySel.value || null;
        _prefSet("diamondQuality", qualitySel.value);
        _livePriceCache.clear();
        onCatalogFilterChange();
      });
    }
    _diamondFiltersWired = true;
  }
}

// ── COLLECTION (TAG) THEMES ─────────────────────────────────────────────
// When exactly ONE Theme & Collection tag is selected and it has an entry below, the page hero and the
// catalog section take on that collection's look. With no tag, several tags, or a tag that has no entry
// here, the page returns to the default look.
//
// Key   = tag name exactly as it appears in "Themes & Collections" (case doesn't matter).
// Every field is optional:
//   title       hero heading (HTML allowed, e.g. "Bridal<br /><em>Collection</em>")
//   intro       hero paragraph
//   heroImage   hero background image          heroColor  hero background colour (fallback / overlay base)
//   heroOverlay darkening layer over the image, e.g. "rgba(0,0,0,.35)"
//   dark        true = use light text (for dark hero backgrounds)
//   gridImage / gridColor   background of the catalog (filters + products) section
//   gallery     array of image URLs shown as a strip between the hero and the catalog
const COLLECTION_THEMES = {
  // SAMPLE ENTRY - edit or replace with your own tags, images and wording
  "Bridal": {
    title: "Bridal<br /><em>Collection</em>",
    heroColor: "#f3e9e2",
    gridColor: "#fbf7f4",
    // heroImage: "/assets/themes/bridal-hero.jpg",
    // heroOverlay: "rgba(0,0,0,.25)",
    // dark: true,
    // gallery: ["/assets/themes/bridal-1.jpg", "/assets/themes/bridal-2.jpg", "/assets/themes/bridal-3.jpg"],
  },
};

// Loads the themes saved in Admin > Masters > Collection Themes and merges them over the built-in ones.
async function loadCollectionThemes() {
  try {
    const rows = await sbGet("collection_themes?select=*");
    rows.forEach((r) => {
      if (!r.tag_name) return;
      const t = {};
      if (r.title)        t.title = r.title;
      if (r.intro)        t.intro = r.intro;
      if (r.hero_image)   t.heroImage = r.hero_image;
      if (r.hero_color)   t.heroColor = r.hero_color;
      if (r.hero_overlay) t.heroOverlay = r.hero_overlay;
      if (r.dark)         t.dark = true;
      if (r.grid_image)   t.gridImage = r.grid_image;
      if (r.grid_color)   t.gridColor = r.grid_color;
      if (Array.isArray(r.gallery) && r.gallery.length) t.gallery = r.gallery;
      Object.keys(COLLECTION_THEMES).forEach((k) => { if (k.toLowerCase() === r.tag_name.toLowerCase()) delete COLLECTION_THEMES[k]; });
      COLLECTION_THEMES[r.tag_name] = t;
    });
  } catch (e) { console.warn("Collection themes not loaded", e); }
}

let _themeDefaults = null;   // the page's original hero text, captured once
let _activeThemeKey = null;

function _findCollectionTheme() {
  if (_selectedTags.size !== 1) return null;
  const name = [..._selectedTags][0];
  const key = Object.keys(COLLECTION_THEMES).find((k) => k.toLowerCase() === name.toLowerCase());
  return key ? { key, theme: COLLECTION_THEMES[key] } : null;
}

function _ensureThemeStyles() {
  if (document.getElementById("vj-theme-css")) return;
  const st = document.createElement("style");
  st.id = "vj-theme-css";
  st.textContent =
    ".vj-hero, .catalog-layout { transition: background-color .4s ease; }" +
    ".vj-hero.vj-theme-dark .vj-hero-title, .vj-hero.vj-theme-dark .vj-hero-title em, .vj-hero.vj-theme-dark .vj-hero-copy { color: #fff !important; }" +
    ".vj-theme-gallery { display: flex; gap: 12px; overflow-x: auto; padding: 16px 24px; }" +
    ".vj-theme-gallery[hidden] { display: none; }" +
    ".vj-theme-gallery img { height: 220px; width: auto; flex: 0 0 auto; object-fit: cover; border-radius: 2px; }";
  document.head.appendChild(st);
}

function _setBg(el, image, color, overlay) {
  if (!el) return;
  const set = (k, v) => (v ? el.style.setProperty(k, v, "important") : el.style.removeProperty(k));
  set("background-color", color || "");
  set("background-image", image ? (overlay ? `linear-gradient(${overlay}, ${overlay}), url("${image}")` : `url("${image}")`) : "");
  set("background-size", image ? "cover" : "");
  set("background-position", image ? "center" : "");
}

function applyCollectionTheme() {
  const hero = document.querySelector(".vj-hero");
  const grid = document.querySelector(".catalog-layout");
  if (!hero && !grid) return;
  const titleEl = hero?.querySelector(".vj-hero-title");
  const introEl = document.querySelector("[data-collection-intro]");
  if (!_themeDefaults) {
    _themeDefaults = { title: titleEl ? titleEl.innerHTML : null, intro: introEl ? introEl.textContent : null };
  }
  const hit = _findCollectionTheme();
  const key = hit ? hit.key : null;
  if (key === _activeThemeKey) return; // nothing changed
  _activeThemeKey = key;
  _ensureThemeStyles();

  const t = hit ? hit.theme : null;

  // Hero: background, text colour, heading, intro (defaults restored when there is no theme)
  _setBg(hero, t?.heroImage, t?.heroColor, t?.heroOverlay);
  if (hero) hero.classList.toggle("vj-theme-dark", !!t?.dark);
  if (titleEl && _themeDefaults.title != null) titleEl.innerHTML = t?.title || _themeDefaults.title;
  if (introEl && _themeDefaults.intro != null) introEl.textContent = t?.intro || _themeDefaults.intro;

  // Catalog section background
  _setBg(grid, t?.gridImage, t?.gridColor, null);

  // Optional gallery strip between hero and catalog
  let strip = document.querySelector("[data-theme-gallery]");
  const imgs = t?.gallery || [];
  if (imgs.length && hero) {
    if (!strip) {
      strip = document.createElement("section");
      strip.className = "vj-theme-gallery";
      strip.setAttribute("data-theme-gallery", "");
      hero.insertAdjacentElement("afterend", strip);
    }
    strip.innerHTML = imgs.map((u) => `<img src="${esc(u)}" alt="${esc(key)}" loading="lazy" />`).join("");
    strip.hidden = false;
    if (t.gridColor) strip.style.setProperty("background-color", t.gridColor, "important");
    else strip.style.removeProperty("background-color");
  } else if (strip) {
    strip.hidden = true;
    strip.innerHTML = "";
  }
}

function updateProductsHeading() {
  const heading = document.querySelector("[data-products-heading]");
  if (!heading) return;
  if (_checkedJewelSubCats2.size === 1) {
    const [key] = [..._checkedJewelSubCats2];
    const [type, sub1, sub2] = key.split("||");
    heading.textContent = [type, sub1, sub2].filter(Boolean).join(" › ");
  } else if (_checkedJewelSubCats2.size > 1) {
    heading.textContent = "Selected Categories";
  } else if (_checkedJewelSubCats.size === 1) {
    const [key] = [..._checkedJewelSubCats];
    const [type, sub1] = key.split("||");
    heading.textContent = [type, sub1].filter(Boolean).join(" › ");
  } else if (_checkedJewelSubCats.size > 1) {
    heading.textContent = "Selected Categories";
  } else if (_checkedJewelCats.size === 1) {
    heading.textContent = [..._checkedJewelCats][0];
  } else if (_checkedJewelCats.size > 1) {
    heading.textContent = "Selected Categories";
  } else if (_selectedTags.size === 1 && !_currentCategorySlug) {
    heading.textContent = [..._selectedTags][0];
  } else if (_selectedTags.size > 1 && !_currentCategorySlug) {
    heading.textContent = "Selected Themes";
  } else if (_currentJewelCat) {
    heading.textContent = _currentJewelCat;
  } else if (!_currentCategorySlug) {
    heading.textContent = "All Products";
  }
}

function applyFilters() {
  if (_suppressApply) return;
  updateProductsHeading();
  applyCollectionTheme();
  const products = _allProductsCache || [];
  const term = (document.querySelector("[data-product-search]")?.value || "").toLowerCase().trim();

  const priceMin = numOrNull(document.querySelector("[data-price-min]")?.value);
  const priceMax = numOrNull(document.querySelector("[data-price-max]")?.value);
  const weightMin = numOrNull(document.querySelector("[data-weight-min]")?.value);
  const weightMax = numOrNull(document.querySelector("[data-weight-max]")?.value);
  const diamondMin = numOrNull(document.querySelector("[data-diamond-min]")?.value);
  const diamondMax = numOrNull(document.querySelector("[data-diamond-max]")?.value);

  let list = products;

  if (_checkedJewelSubCats2.size) {
    // Sub-type-2 filtering: match products whose jewel_cats include any checked sub2
    list = list.filter((p) => {
      const jcats = p.product_jewel_cats || [];
      return jcats.some(jc => {
        const key = (jc.jewel_type || "") + "||" + (jc.sub_type1 || "") + "||" + (jc.sub_type2 || "");
        return _checkedJewelSubCats2.has(key);
      });
    });
  } else if (_checkedJewelSubCats.size) {
    // Sub-type filtering: match products whose jewel_cats include any checked sub
    list = list.filter((p) => {
      const jcats = p.product_jewel_cats || [];
      return jcats.some(jc => {
        const key = (jc.jewel_type || "") + "||" + (jc.sub_type1 || "");
        return _checkedJewelSubCats.has(key);
      });
    });
  } else if (_checkedJewelCats.size) {
    list = list.filter((p) => _checkedJewelCats.has(productJewelType(p)));
  } else if (_currentJewelCat) {
    list = list.filter((p) => productJewelType(p) === _currentJewelCat);
  } else if (_currentCategorySlug) {
    list = list.filter((p) => p.categories?.slug === _currentCategorySlug);
  }

  const metalType = document.querySelector("[data-filter-metal-type]")?.value;
  const metalQuality = document.querySelector("[data-filter-metal-quality]")?.value;
    if (metalType || metalQuality) {
    list = list.filter((p) => {
      const { types, qualities } = parseMetal(p);
      // A product with no metal data yet is never hidden by the metal filters
      if (!types.length && !qualities.length) return true;
      if (metalType && !types.includes(metalType)) return false;
      if (metalQuality && !qualities.includes(metalQuality)) return false;
      return true;
    });
  }

  // [data-filter-stone-type] is a pricing selector only — never hides products.
  const stoneShape = document.querySelector("[data-filter-stone-shape]")?.value;
  const stoneSetting = document.querySelector("[data-filter-stone-setting]")?.value;
  if (stoneShape || stoneSetting) {
    list = list.filter((p) => {
      const sf = productStoneFields(p);
      if (stoneShape && !sf.shapes.includes(stoneShape)) return false;
      if (stoneSetting && !sf.settings.includes(stoneSetting)) return false;
      return true;
    });
  }

  if (priceMin != null || priceMax != null) {
    list = list.filter((p) => {
      const price = getPriceUSD(p);
      if (price == null) return false;
      if (priceMin != null && price < priceMin) return false;
      if (priceMax != null && price > priceMax) return false;
      return true;
    });
  }

  if (weightMin != null || weightMax != null) {
    list = list.filter((p) => {
      const w = productMetalWeightG(p);
      if (w == null) return false;
      if (weightMin != null && w < weightMin) return false;
      if (weightMax != null && w > weightMax) return false;
      return true;
    });
  }

  if (diamondMin != null || diamondMax != null) {
    list = list.filter((p) => {
      const w = productDiamondCt(p);
      if (w == null) return false;
      if (diamondMin != null && w < diamondMin) return false;
      if (diamondMax != null && w > diamondMax) return false;
      return true;
    });
  }

  if (term) {
    list = list.filter((p) => {
      const hay = [p.name, p.sku, p.metal, p.stone, p.short_description, p.categories?.name, productJewelType(p)]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(term);
    });
  }

  // Metal Color = Multi-Tone: only show products that actually have a
  // Multi-Tone (-MT) image. Their tile shows that image (see primaryImage).
  if (_selectedMetalColor && _selectedMetalColor.toLowerCase() === "multi-tone") {
    list = list.filter((p) => productHasColorImage(p, "multi-tone"));
  }

  // Tag / theme filter
  if (_selectedTags.size) {
    list = list.filter((p) => {
      const pTags = (p.product_tags || []).map((t) => t.tags?.name).filter(Boolean);
      return [..._selectedTags].every((tag) => pTags.includes(tag));
    });
  }

  // Index page: only show a handful of highlights (no sidebar/search present)
  if (!document.querySelector("[data-product-search]")) {
    list = list.slice(0, 8);
  }

  // ── SORT ──────────────────────────────────────────────────────────────
  if (_currentSort === "newest") {
    list = list.slice().sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
  } else if (_currentSort === "oldest") {
    list = list.slice().sort((a, b) => new Date(a.created_at || 0) - new Date(b.created_at || 0));
  } else if (_currentSort === "sku") {
    list = list.slice().sort((a, b) => (a.sku || "").localeCompare(b.sku || ""));
  } else if (_currentSort === "price-asc") {
    list = list.slice().sort((a, b) => (getPriceUSD(a) ?? Infinity) - (getPriceUSD(b) ?? Infinity));
  } else if (_currentSort === "price-desc") {
    list = list.slice().sort((a, b) => (getPriceUSD(b) ?? -Infinity) - (getPriceUSD(a) ?? -Infinity));
  }

  applyProductList(list);
}

// ── REMEMBER PAGE STATE ACROSS REFRESH ───────────────────────────────────
// On refresh (or Back), the collections page returns to the same filters,
// sort, search, loaded pages and scroll position. Stored per tab in
// sessionStorage; a normal visit (clicking a link) always starts fresh.
const _STATE_KEY = "vj_collections_state";
let _suppressApply = false;
let _stateReady = false;
let _stateSaveWired = false;

// Keeps ?tag=... in the address bar in step with the selected Themes & Collections chips,
// so the current URL can always be copied and shared.
function _syncTagParam() {
  try {
    const u = new URL(location.href);
    if (_selectedTags.size) u.searchParams.set("tag", [..._selectedTags].join(","));
    else u.searchParams.delete("tag");
    history.replaceState(history.state, "", u);
    if (typeof saveCollectionsState === "function") saveCollectionsState();
  } catch (e) {}
}

function _navigationType() {
  try {
    const nav = performance.getEntriesByType("navigation")[0];
    return nav ? nav.type : "navigate";
  } catch (e) { return "navigate"; }
}

function collectCollectionsState() {
  const val = (sel) => document.querySelector(sel)?.value ?? "";
  let anchor = null;
  for (const c of document.querySelectorAll("[data-product-grid] .product-card")) {
    const r = c.getBoundingClientRect();
    if (r.bottom > 0 && r.top < window.innerHeight) { anchor = { pid: c.dataset.pid, offset: r.top }; break; }
  }
  return {
    v: 1,
    search: location.search,
    cats: [..._checkedJewelCats],
    subs: [..._checkedJewelSubCats],
    subs2: [..._checkedJewelSubCats2],
    tags: [..._selectedTags],
    sort: _currentSort,
    q: val("[data-product-search]"),
    ranges: {
      priceMin: val("[data-price-min]"), priceMax: val("[data-price-max]"),
      weightMin: val("[data-weight-min]"), weightMax: val("[data-weight-max]"),
      diamondMin: val("[data-diamond-min]"), diamondMax: val("[data-diamond-max]"),
    },
    selects: {
      metalType: val("[data-filter-metal-type]"),
      metalQuality: val("[data-filter-metal-quality]"),
      metalColor: val("[data-filter-metal-color]"),
      stoneType: val("[data-filter-stone-type]"),
      diamondColor: val("[data-filter-diamond-color]"),
      diamondQuality: val("[data-filter-diamond-quality]"),
      currency: val("[data-filter-currency]"),
    },
    pageStart: _pageStart,
    pageEnd: _pageEnd,
    y: window.scrollY,
    anchor,
  };
}

function saveCollectionsState() {
  if (!_stateReady) return; // never overwrite a good state while the page is still loading
  try { sessionStorage.setItem(_STATE_KEY, JSON.stringify(collectCollectionsState())); } catch (e) {}
}

function loadCollectionsState() {
  const type = _navigationType();
  if (type !== "reload" && type !== "back_forward") return null;
  try {
    const st = JSON.parse(sessionStorage.getItem(_STATE_KEY) || "null");
    return st && st.v === 1 && st.search === location.search ? st : null;
  } catch (e) { return null; }
}

// Step 1 (before the sidebar is built): put filters / sort / search back
function applyRestoredFilters(st) {
  if (!st) return;
  _suppressApply = true;
  try {
    (st.cats || []).forEach((c) => _checkedJewelCats.add(c));
    (st.subs || []).forEach((c) => _checkedJewelSubCats.add(c));
    (st.subs2 || []).forEach((c) => _checkedJewelSubCats2.add(c));
    (st.tags || []).forEach((t) => _selectedTags.add(t));

    if (st.sort) {
      _currentSort = st.sort;
      document.querySelectorAll("[data-sort]").forEach((b) => b.classList.toggle("active", b.dataset.sort === _currentSort));
    }
    const setVal = (sel, v) => { const el = document.querySelector(sel); if (el) el.value = v ?? ""; };
    setVal("[data-product-search]", st.q);
    const r = st.ranges || {};
    setVal("[data-price-min]", r.priceMin); setVal("[data-price-max]", r.priceMax);
    setVal("[data-weight-min]", r.weightMin); setVal("[data-weight-max]", r.weightMax);
    setVal("[data-diamond-min]", r.diamondMin); setVal("[data-diamond-max]", r.diamondMax);

    // Top-bar dropdowns, in dependency order (type → quality, color → quality).
    // Firing "change" runs the page's own handlers so prices / images follow.
    const sels = st.selects || {};
    [
      ["[data-filter-metal-type]", sels.metalType],
      ["[data-filter-metal-quality]", sels.metalQuality],
      ["[data-filter-metal-color]", sels.metalColor],
      ["[data-filter-stone-type]", sels.stoneType],
      ["[data-filter-diamond-color]", sels.diamondColor],
      ["[data-filter-diamond-quality]", sels.diamondQuality],
      ["[data-filter-currency]", sels.currency],
    ].forEach(([sel, v]) => {
      const el = document.querySelector(sel);
      if (!el || v == null || el.value === v) return;
      el.value = v;
      el.dispatchEvent(new Event("change"));
    });
  } finally {
    _suppressApply = false;
  }
}

// Step 2 (after the first render): put loaded pages and scroll position back
function finishCollectionsRestore(st) {
  if (!_isPaged()) return;
  if (st) {
    _pageStart = st.pageStart || 1;
    _pageEnd = st.pageEnd || _pageStart;
    renderProductPage();
    restoreCollectionsScroll(st);
  }
  _stateReady = true;
  if (_stateSaveWired) return;
  _stateSaveWired = true;
  window.addEventListener("pagehide", saveCollectionsState);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") saveCollectionsState(); });
  let t = null;
  window.addEventListener("scroll", () => { clearTimeout(t); t = setTimeout(saveCollectionsState, 200); }, { passive: true });
}

// Product photos load in after the cards exist, which shifts the layout.
// Re-align to the remembered card as each image loads, until the visitor
// scrolls themselves (or 4 seconds pass).
function restoreCollectionsScroll(st) {
  const place = () => {
    const pid = st.anchor && st.anchor.pid;
    if (pid) {
      const el = document.querySelector(`[data-product-grid] [data-pid="${CSS.escape(String(pid))}"]`);
      if (el) {
        window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - st.anchor.offset);
        return;
      }
    }
    window.scrollTo(0, st.y || 0);
  };
  place();

  const grid = document.querySelector("[data-product-grid]");
  let active = true;
  const onLoad = () => { if (active) place(); };
  const events = ["wheel", "touchstart", "keydown", "mousedown"];
  const stop = () => {
    active = false;
    if (grid) grid.removeEventListener("load", onLoad, true);
    events.forEach((ev) => window.removeEventListener(ev, stop));
  };
  if (grid) grid.addEventListener("load", onLoad, true); // "load" doesn't bubble, so capture
  events.forEach((ev) => window.addEventListener(ev, stop, { passive: true }));
  setTimeout(stop, 4000);
}

// ── PAGINATION (collections page) ───────────────────────────────────────
// Page size (24 / 48 / 99 / All), clickable page numbers, and a "Load more"
// button that appends the next set. Only active on pages that have a
// [data-page-size] selector; other pages (e.g. the home page) are unchanged.
let _filteredList = [];
let _pageSize = 24;
try {
  const savedSize = localStorage.getItem("vj_page_size");
  if (savedSize === "all") _pageSize = "all";
  else if (["24", "48", "99"].includes(savedSize)) _pageSize = parseInt(savedSize, 10);
} catch (e) {}
let _pageStart = 1; // first page currently shown
let _pageEnd = 1;   // last page currently shown (Load more increases this)

const _isPaged = () => !!document.querySelector("[data-page-size]");
const _effectivePageSize = (total) => (_pageSize === "all" ? Math.max(total, 1) : _pageSize);
const _totalPages = (total) => Math.max(1, Math.ceil(total / _effectivePageSize(total)));

function _pageList(pages) {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const set = new Set([1, pages]);
  for (let p = _pageStart - 1; p <= _pageEnd + 1; p++) if (p >= 1 && p <= pages) set.add(p);
  const arr = [...set].sort((a, b) => a - b);
  const out = [];
  arr.forEach((p, i) => {
    if (i && p - arr[i - 1] > 1) out.push("…");
    out.push(p);
  });
  return out;
}

function renderPager() {
  const box = document.querySelector("[data-pagination]");
  if (!box) return;
  const total = _filteredList.length;
  if (!total || !_isPaged()) { box.innerHTML = ""; return; }
  const size = _effectivePageSize(total);
  const pages = _totalPages(total);
  const from = (_pageStart - 1) * size;
  const to = Math.min(_pageEnd * size, total);

  let html = `<p class="pager-status">Showing ${from + 1}–${to} of ${total} ${total === 1 ? "style" : "styles"}</p>`;
  if (pages > 1) {
    html += `<nav class="pager-pages" aria-label="Pages"><span class="pager-label">Page</span>` +
      _pageList(pages).map((p) =>
        p === "…"
          ? `<span class="pager-gap">…</span>`
          : `<button type="button" class="pager-btn${p >= _pageStart && p <= _pageEnd ? " active" : ""}" data-page="${p}"${p >= _pageStart && p <= _pageEnd ? ' aria-current="page"' : ""}>${p}</button>`
      ).join("") +
      `<span class="pager-label">of ${pages}</span></nav>`;
    if (_pageEnd < pages) {
      const next = Math.min(size, total - _pageEnd * size);
      html += `<button type="button" class="load-more-btn" data-load-more>Load more <span>(${next} more)</span></button>`;
    }
  }
  box.innerHTML = html;
}

function _updateCountText() {
  const countEl = document.querySelector("[data-product-count]");
  if (!countEl) return;
  const total = _filteredList.length;
  const size = _effectivePageSize(total);
  const from = (_pageStart - 1) * size;
  const to = Math.min(_pageEnd * size, total);
  countEl.textContent = to - from < total
    ? `${from + 1}–${to} of ${total} styles`
    : total + (total === 1 ? " style" : " styles");
}

// Re-draws the grid for the current page range (used on first load and page jumps)
function renderProductPage() {
  const el = document.querySelector("[data-product-grid]");
  if (!el) return;
  const total = _filteredList.length;
  const size = _effectivePageSize(total);
  const pages = _totalPages(total);
  _pageStart = Math.min(Math.max(1, _pageStart), pages);
  _pageEnd = Math.min(Math.max(_pageStart, _pageEnd), pages);
  const from = (_pageStart - 1) * size;
  const to = Math.min(_pageEnd * size, total);
  el.innerHTML = _filteredList.slice(from, to).map(productCardHtml).join("");
  _updateCountText();
  renderPager();
}

// "Load more": appends the next set under what's already shown
function loadMoreProducts() {
  const el = document.querySelector("[data-product-grid]");
  const total = _filteredList.length;
  const size = _effectivePageSize(total);
  const pages = _totalPages(total);
  if (!el || _pageEnd >= pages) return;
  const from = _pageEnd * size;
  _pageEnd++;
  const to = Math.min(_pageEnd * size, total);
  el.insertAdjacentHTML("beforeend", _filteredList.slice(from, to).map(productCardHtml).join(""));
  _updateCountText();
  renderPager();
}

function goToProductPage(p) {
  _pageStart = _pageEnd = p;
  renderProductPage();
  const el = document.querySelector("[data-product-grid]");
  if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
}

function initPagination() {
  const sizeSel = document.querySelector("[data-page-size]");
  if (sizeSel) {
    sizeSel.value = String(_pageSize);
    sizeSel.addEventListener("change", () => {
      _pageSize = sizeSel.value === "all" ? "all" : parseInt(sizeSel.value, 10);
      try { localStorage.setItem("vj_page_size", String(_pageSize)); } catch (e) {}
      _pageStart = _pageEnd = 1;
      renderProductPage();
    });
  }
  const box = document.querySelector("[data-pagination]");
  if (box) {
    box.addEventListener("click", (e) => {
      const pageBtn = e.target.closest("[data-page]");
      if (pageBtn) { goToProductPage(parseInt(pageBtn.dataset.page, 10)); return; }
      if (e.target.closest("[data-load-more]")) loadMoreProducts();
    });
  }
}

// Remembers the products in the exact order the gallery shows them (current filters, search and sort), so the
// Previous / Next buttons on a product page move through the same list.
function storeGalleryOrder(list) {
  try {
    if (!list || !list.length) { sessionStorage.removeItem("vj_gallery_nav"); return; }
    sessionStorage.setItem("vj_gallery_nav", JSON.stringify({
      url: (location.pathname.split("/").pop() || "collections.html") + location.search,
      ids: list.map((p) => p.id),
      names: list.map((p) => p.name || ""),
    }));
  } catch (e) {}
}

// ── DESIGN FAMILIES ─────────────────────────────────────────────────────
// Products that share a Design Family (same design, different band width / thickness / stones)
// are shown as ONE card in the gallery. The product marked "Main Product" in the admin represents
// the family (the first member if none is marked); the product page then offers the other options. Products with no family are untouched.
function _famKey(p) { return String(p.design_family || "").trim().toLowerCase() || null; }
function collapseDesignFamilies(list) {
  const counts = new Map();
  (list || []).forEach((p) => { const k = _famKey(p); if (k) counts.set(k, (counts.get(k) || 0) + 1); });
  // the admin's "Main Product" represents its family; with none chosen (or filtered out), the first one does
  const rep = new Map();
  (list || []).forEach((p) => {
    const k = _famKey(p); p._famCount = k ? counts.get(k) : 0;
    if (!k) return;
    if (!rep.has(k) || (p.is_family_main && !rep.get(k).is_family_main)) rep.set(k, p);
  });
  return (list || []).filter((p) => { const k = _famKey(p); return !k || rep.get(k) === p; });
}

function applyProductList(list) {
  list = collapseDesignFamilies(list);
  const el = document.querySelector("[data-product-grid]");
  const countEl = document.querySelector("[data-product-count]");
  _filteredList = list;
  storeGalleryOrder(list);
  if (!list.length) {
    if (countEl) countEl.textContent = "0 styles";
    el.innerHTML = "<p>No products found.</p>";
    renderPager();
    return;
  }
  if (!_isPaged()) {
    if (countEl) countEl.textContent = list.length + (list.length === 1 ? " style" : " styles");
    el.innerHTML = list.map(productCardHtml).join("");
    return;
  }
  // Filters / sort / search changed → start again from page 1
  _pageStart = _pageEnd = 1;
  renderProductPage();
}

// ── SIZE SELECTOR ───────────────────────────────────────────────────────
async function renderSizeSelector(product) {
  const section = document.querySelector("[data-product-sizes]");
  const optionsEl = document.querySelector("[data-size-options]");
  if (!section || !optionsEl) return;

  // Reset on every call — without this, a size picked while viewing one
  // product (or even just this module-level state existing at all) could
  // leak into the next product's spec grid via `_selectedSize || product.size`
  // in renderProductDetailsGrid, showing a stale size that has nothing to
  // do with the product actually on screen.
  _selectedSize = null;
  _selectedSizeVariant = null;

  // The interactive, price-aware Select Size picker (admin-selected sizes
  // with their own metal/stone details) shows whenever the admin has
  // actually entered size variants for this product (product_size_variants
  // — each carries its own metal net weights + stone rows, so picking one
  // changes the computed price), regardless of which jewel category the
  // product is filed under.
  //
  // Previously this was gated on sizeTypeFromJewelCat(firstJc) — i.e. only
  // shown for products whose FIRST assigned jewel category text-matched
  // "ring"/"band"/"bangle"/"bracelet". That silently dropped size variants
  // for: (a) any product with multiple jewel categories where the ring/
  // bangle one wasn't listed first, and (b) any jewel_type spelled outside
  // those exact keywords (e.g. "Toe Ring" matches, but a differently-named
  // taxonomy entry might not). If the admin bothered to add size variants,
  // trust that and show them — there's nothing to gate on.
  const extraVariants = (product.product_size_variants || [])
    .slice()
    .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));

  if (extraVariants.length) {
    // The product's own default size/metal/stone details (entered on the
    // main product form) are always shown first — the "Sizes" button in
    // admin only adds MORE sizes alongside this default, it never hides it.
    const masterOption = { isMaster: true, size_label: product.size || "Default" };
    const options = [masterOption, ...extraVariants];

    section.style.display = "";
    optionsEl.innerHTML = options
      .map((v, i) => `<button class="size-btn" data-variant-index="${i}" type="button">${esc(v.size_label || "—")}</button>`)
      .join("");

    const buttons = [...optionsEl.querySelectorAll(".size-btn")];
    buttons.forEach((btn, i) => {
      btn.addEventListener("click", async () => {
        buttons.forEach((b) => b.classList.remove("selected"));
        btn.classList.add("selected");
        const opt = options[i];
        _selectedSize = opt.size_label;
        // Master option → no override (null tells _effectiveProductForPricing
        // to use the product's own net weights/stones, unchanged).
        _selectedSizeVariant = opt.isMaster ? null : opt;
        if (_lastLoadedProduct) await runProductPricing(_lastLoadedProduct);
      });
    });

    // Auto-select the master (default) option so it — not an admin-added
    // extra size — is what shows first on page load.
    if (buttons[0]) {
      buttons[0].classList.add("selected");
      _selectedSize = options[0].size_label;
      _selectedSizeVariant = null;
    }
    return;
  }

  // Fallback: no admin-selected sizes (either not a Ring/Bangle, or a
  // Ring/Bangle with none configured). If the product at least has a
  // manually typed custom size, show that as a single, already-selected
  // entry — it doesn't carry its own pricing override (there's nothing
  // to pick between), it's just a display of the one size that applies.
  if (product.size) {
    section.style.display = "";
    optionsEl.innerHTML = `<button class="size-btn selected" data-size="${esc(product.size)}" type="button">${esc(product.size)}</button>`;
    _selectedSize = product.size;
    _selectedSizeVariant = null;
    return;
  }

  // Nothing at all to show — not a Ring/Bangle with sizes, and no custom
  // size typed either.
  section.style.display = "none";
  optionsEl.innerHTML = "";
}

// ── PRODUCT DETAIL PAGE ─────────────────────────────────────────────────
async function _renderProductDetailBase() {
  const root = document.querySelector("[data-product-detail]");
  if (!root) return;
  const params = new URLSearchParams(location.search);
  const id = params.get("id") || params.get("slug");
  if (!id) {
    root.innerHTML = "<p>Product not found.</p>";
    return;
  }

  let product;
  try {
    const filter = params.get("id") ? `id=eq.${encodeURIComponent(id)}` : `slug=eq.${encodeURIComponent(id)}`;
    let rows = await sbGet(`products?select=${PRODUCT_SELECT_DETAIL}&${filter}`);
    // A Member Lounge client's private design is only returned when they are signed in
    if (!rows.length && vjAuth()) rows = await sbGet(`products?select=${PRODUCT_SELECT_DETAIL}&${filter}`, true);
    product = rows[0];
  } catch (e) {
    console.error(e);
  }

  if (!product) {
    root.innerHTML = "<p>Sorry, we couldn't find that product.</p>";
    return;
  }

  _lastLoadedProduct = product;
  vjTrack("product_view", product);
  document.title = `${product.name || "Product"} | Vie Jewels`;

  // Category / eyebrow
  const catEl = document.querySelector("[data-product-category]");
  if (catEl) catEl.textContent = categoryLabel(product);

  // Name
  const nameEl = document.querySelector("[data-product-name]");
  if (nameEl) nameEl.textContent = product.name || "Untitled Design";

  // Price
  const priceEl = document.querySelector("[data-product-price]");
  if (priceEl) priceEl.textContent = fmtPrice(product);

  // Description
  const descEl = document.querySelector("[data-product-description]");
  if (descEl) descEl.textContent = product.description || product.short_description || "";

  // Gallery
  const media = (product.product_media || []).slice().sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
  const images = media.filter((m) => m.media_type !== "video");
  const mediaEl = document.querySelector("[data-product-media]");
  const showcaseEl = document.querySelector("[data-product-showcase]");

  const showImage = (url) => {
    if (mediaEl) mediaEl.innerHTML = `<img src="${esc(cldImg(url, 1400))}" data-full="${esc(cldImg(url, 2400))}" alt="${esc(product.name || "")}" />`;
  };

  // Model Showcase / Spotlight View are their own fixed slots (below) and
  // must never be picked as the main swappable color image — e.g. if a
  // product has no white shot and the fallback logic reaches for
  // `images[0]`, it should still skip past a model/spotlight shot rather
  // than accidentally showing that as "the white one".
  const isShowcaseShot = (m) =>
    ["model showcase", "spotlight view"].includes((m.metal_color || "").toLowerCase()) ||
    _imageMatchesColor(m.url, "model showcase") ||
    _imageMatchesColor(m.url, "spotlight view");
  const colorImages = images.filter((m) => !isShowcaseShot(m));

  const bestImageForColor = () => {
    if (!colorImages.length) return images[0] || null;
    if (_selectedMetalColor) {
      const colorKey = _selectedMetalColor.toLowerCase();
      return (
        colorImages.find((m) => (m.metal_color || "").toLowerCase() === colorKey) ||
        colorImages.find((m) => _imageMatchesColor(m.url, colorKey)) ||
        colorImages.find((m) => m.is_primary) ||
        colorImages[0]
      );
    }
    return colorImages.find((m) => m.is_primary) || colorImages[0];
  };

  // Model Showcase / Spotlight View: found once, shown always, and never
  // touched again by a metal color change — unlike the main image, these
  // don't have per-color variants.
  const findShowcase = (key) =>
    images.find((m) => (m.metal_color || "").toLowerCase() === key) ||
    images.find((m) => _imageMatchesColor(m.url, key)) ||
    null;

  const renderShowcaseRow = () => {
    if (!showcaseEl) return;
    const items = [
      { label: "Model Showcase", media: findShowcase("model showcase") },
      { label: "Spotlight View", media: findShowcase("spotlight view") },
    ].filter((it) => it.media);
    showcaseEl.innerHTML = items
      .map(
        (it) => `<div class="showcase-item">
          <img src="${esc(cldImg(it.media.url, 900))}" data-full="${esc(cldImg(it.media.url, 2400))}" alt="${esc(product.name || "")} — ${esc(it.label)}" />
          <span class="showcase-label">${esc(it.label)}</span>
        </div>`
      )
      .join("");
    showcaseEl.style.display = items.length ? "" : "none";
  };

  if (images.length) {
    const best = bestImageForColor();
    showImage(best?.url || images[0].url);
    renderShowcaseRow();

    // Called by onCatalogFilterChange when a Metal Color swatch is clicked.
    // Only re-picks the main color image — Model Showcase / Spotlight View
    // stay exactly as they are.
    _updateProductGalleryColor = () => {
      if (!images.length) return;
      const best = bestImageForColor();
      showImage(best?.url || images[0].url);
    };
  } else {
    showImage(PLACEHOLDER_IMG);
    if (showcaseEl) showcaseEl.style.display = "none";
  }

  // Specs
  const specsEl = document.querySelector("[data-product-specs]");
  if (specsEl) {
    const specs = [
      ["SKU", product.sku],
      ["Metal", product.metal],
      ["Stone", product.stone],
      ["Size", product.size],
      ["Gross Weight", product.gross_weight],
      ["Dimensions", product.dimensions],
      ["Availability", product.stock_status],
    ].filter(([, v]) => v);
    const tags = (product.product_tags || []).map((t) => t.tags?.name).filter(Boolean);
    if (tags.length) specs.push(["Tags", tags.join(", ")]);
    const jewelCats = (product.product_jewel_cats || [])
      .map((c) => [c.jewel_type, c.sub_type1, c.sub_type2].filter(Boolean).join(" › "))
      .filter(Boolean);
    if (jewelCats.length) specs.push(["Category", jewelCats.join(", ")]);
    const stoneDetails = (product.product_stones || [])
      .map((s) => {
        const parts = [s.stone_type, s.shape, s.setting_type].filter(Boolean);
        const dims = [s.pcs ? s.pcs + " pcs" : null, s.length_mm && s.width_mm ? `${s.length_mm}×${s.width_mm}mm` : null].filter(Boolean);
        return [parts.join(" "), dims.join(", ")].filter(Boolean).join(" — ");
      })
      .filter(Boolean);
    if (stoneDetails.length) specs.push(["Stone Details", stoneDetails.join("; ")]);
    specsEl.innerHTML = specs.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("");
  }

  // Size selector
  await renderSizeSelector(product);

  // Actions — inquiry cart
  const cartBtn = document.querySelector("[data-add-cart]");
  if (cartBtn) {
    refreshCartBtn(cartBtn, product.id);
    cartBtn.addEventListener("click", () => {
      const notesEl = document.querySelector("[data-product-notes]");
      const notes = notesEl ? notesEl.value.trim() : "";
      toggleStored("vj_cart", product, "cart", notes);
      refreshCartBtn(cartBtn, product.id);
      updateNavBadges();
    });
  }
}

function refreshCartBtn(btn, id) {
  const list = getStored("vj_cart");
  btn.textContent = list.some((x) => String(x.id) === String(id)) ? "Added to Enquiry" : "Add to Enquiry";
}

// ── LOCAL STORAGE: INQUIRY CART ────────────────────────────────
function getStored(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || "[]");
  } catch {
    return [];
  }
}
function setStored(key, list) {
  localStorage.setItem(key, JSON.stringify(list));
}

// Splits a formatted price string like "$ 1,234.56" or "₹ 12,345" into a
// leading currency symbol/code and a numeric value, so cart line totals and
// the grand total can be computed. Returns value:null for non-numeric
// strings such as "Price on request".
function parseCartPrice(str) {
  const s = String(str || "").trim();
  const m = s.match(/^([^\d]*)([\d,]+(?:\.\d+)?)/);
  if (!m) return { symbol: "", value: null };
  const value = parseFloat(m[2].replace(/,/g, ""));
  return { symbol: m[1].trim(), value: isNaN(value) ? null : value };
}

function toggleStored(key, product, label, notes, options) {
  let list = getStored(key);
  const exists = list.some((x) => String(x.id) === String(product.id));
  if (exists) {
    list = list.filter((x) => String(x.id) !== String(product.id));
  } else {
    const priceDisplay = fmtPrice(product);
    const { symbol, value } = parseCartPrice(priceDisplay);
    list.push({
      id: product.id,
      name: product.name,
      sku: product.sku,
      price: priceDisplay,       // formatted unit rate, e.g. "$ 1,234.56"
      priceValue: value,         // numeric unit rate, or null if "Price on request"
      priceSymbol: symbol,       // currency symbol/code as shown
      image: primaryImage(product),
      size: _selectedSize || null,
      notes: notes || null,
      qty: 1,
      options: options || null,  // selected metal/color/stone/diamond/size summary
    });
    if (key === "vj_cart") vjTrack("add_to_enquiry", product, null, options || (_selectedSize ? { size: _selectedSize } : null));
  }
  setStored(key, list);
}

function updateNavBadges() {
  const cartItems = getStored("vj_cart");
  const cartCount = cartItems.reduce((sum, i) => sum + (parseInt(i.qty, 10) || 1), 0);
  document.querySelectorAll("[data-cart-count]").forEach((el) => {
    el.textContent = cartCount;
    el.style.display = cartCount ? "" : "none";
  });
}

// ── CART PAGE ────────────────────────────────────────────────────────
function updateCartItemQty(id, qty) {
  qty = Math.max(1, parseInt(qty, 10) || 1);
  const list = getStored("vj_cart");
  const item = list.find((x) => String(x.id) === String(id));
  if (item) {
    item.qty = qty;
    setStored("vj_cart", list);
  }
  updateNavBadges();
  renderCartPage();
}

function cartItemRowHtml(item) {
  const qty = Math.max(1, parseInt(item.qty, 10) || 1);
  const hasRate = item.priceValue != null;
  const lineTotal = hasRate ? item.priceValue * qty : null;
  const sym = item.priceSymbol || "";
  const fmtAmt = (n) => Number(n).toLocaleString("en-US", { maximumFractionDigits: 0 });

  const opts = item.options || {};
  const summaryParts = [
    opts.metalQuality,
    opts.metalColor,
    opts.stoneType,
    opts.diamond,
    opts.certification ? opts.certification + (opts.certificationAmount ? " (" + opts.certificationAmount + " included)" : "") : null,
    opts.size || item.size ? "Size: " + (opts.size || item.size) : null,
  ].filter(Boolean);
  const summaryLine = summaryParts.length
    ? `<p class="cart-row-options">${summaryParts.map(esc).join(" &middot; ")}</p>`
    : "";

  return `<div class="cart-row" data-cart-item="${esc(item.id)}">
    <div class="cart-row-media">
      <img src="${esc(cldImg(item.image || PLACEHOLDER_IMG, 200))}" alt="${esc(item.name || '')}" loading="lazy" />
    </div>

    <div class="cart-row-info">
      <span class="cart-row-name">${esc(item.name || "Untitled")}</span>
      <p class="cart-row-meta">${esc(item.sku || "")}</p>
      ${summaryLine}
      ${item.notes ? `<p class="cart-row-notes">${esc(item.notes)}</p>` : ""}
      <div class="cart-row-actions">
        <a class="cart-row-modify" href="product.html?id=${encodeURIComponent(item.id)}">Modify</a>
        <button class="cart-row-remove" type="button" data-remove-cart-item="${esc(item.id)}">Remove</button>
      </div>
    </div>

    <div class="cart-row-col cart-row-rate">
      <span class="cart-row-col-label">Rate</span>
      <span class="cart-row-col-value">${hasRate ? esc(item.price) : "Price on request"}</span>
    </div>

    <div class="cart-row-col cart-row-qty">
      <span class="cart-row-col-label">Qty</span>
      <div class="qty-stepper">
        <button type="button" class="qty-btn" data-qty-decrease="${esc(item.id)}" aria-label="Decrease quantity">&minus;</button>
        <input type="number" min="1" step="1" class="qty-input" value="${qty}" data-qty-input="${esc(item.id)}" aria-label="Quantity" />
        <button type="button" class="qty-btn" data-qty-increase="${esc(item.id)}" aria-label="Increase quantity">+</button>
      </div>
    </div>

    <div class="cart-row-col cart-row-total">
      <span class="cart-row-col-label">Total</span>
      <span class="cart-row-col-value cart-row-total-value">${hasRate ? esc(sym + " " + fmtAmt(lineTotal)) : "&mdash;"}</span>
    </div>
  </div>`;
}

function renderCartPage() {
  const grid = document.querySelector("[data-cart-grid]");
  if (!grid) return; // not on cart.html

  const items = getStored("vj_cart").map((i) => ({ ...i, qty: Math.max(1, parseInt(i.qty, 10) || 1) }));

  grid.innerHTML = items.length
    ? items.map(cartItemRowHtml).join("")
    : `<p style="padding:48px;color:var(--text-light);font-size:13px;">
        Your enquiry list is empty. <a href="collections.html" style="text-decoration:underline;color:var(--text);">Browse Collections</a>
      </p>`;

  grid.querySelectorAll("[data-remove-cart-item]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.removeCartItem;
      const list = getStored("vj_cart").filter((x) => String(x.id) !== String(id));
      setStored("vj_cart", list);
      updateNavBadges();
      renderCartPage();
    });
  });

  grid.querySelectorAll("[data-qty-increase]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.qtyIncrease;
      const item = items.find((x) => String(x.id) === String(id));
      updateCartItemQty(id, (item?.qty || 1) + 1);
    });
  });
  grid.querySelectorAll("[data-qty-decrease]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.qtyDecrease;
      const item = items.find((x) => String(x.id) === String(id));
      updateCartItemQty(id, (item?.qty || 1) - 1);
    });
  });
  grid.querySelectorAll("[data-qty-input]").forEach((input) => {
    input.addEventListener("change", () => {
      updateCartItemQty(input.dataset.qtyInput, input.value);
    });
  });

  renderCartSummary(items);
  renderCartActions(items);
}

function renderCartSummary(items) {
  const summaryEl = document.querySelector("[data-cart-summary]");
  if (!summaryEl) return;

  if (!items.length) {
    summaryEl.innerHTML = "";
    return;
  }

  const itemCount = items.reduce((sum, i) => sum + i.qty, 0);
  const fmtAmt = (n) => Number(n).toLocaleString("en-US", { maximumFractionDigits: 0 });

  // Group priced items by currency symbol so mixed-currency carts (rare,
  // e.g. items added while a different currency was selected) still total
  // correctly instead of silently mixing amounts.
  const totalsBySymbol = {};
  let unpricedCount = 0;
  items.forEach((i) => {
    if (i.priceValue == null) { unpricedCount++; return; }
    const sym = i.priceSymbol || "";
    totalsBySymbol[sym] = (totalsBySymbol[sym] || 0) + i.priceValue * i.qty;
  });
  const symbols = Object.keys(totalsBySymbol);

  const totalLines = symbols.length
    ? symbols.map((sym) => `
        <div class="cart-summary-row cart-summary-grand">
          <span>Grand Total${symbols.length > 1 ? " (" + esc(sym) + ")" : ""}</span>
          <span>${esc(sym)} ${fmtAmt(totalsBySymbol[sym])}</span>
        </div>`).join("")
    : `<div class="cart-summary-row cart-summary-grand"><span>Grand Total</span><span>Price on request</span></div>`;

  summaryEl.innerHTML = `
    <div class="cart-summary-row">
      <span>Items (${itemCount})</span>
      <span></span>
    </div>
    ${totalLines}
    ${unpricedCount ? `<p class="cart-summary-note">${unpricedCount} item${unpricedCount > 1 ? "s" : ""} priced on request &mdash; final total confirmed at checkout.</p>` : ""}
  `;
}

function renderCartActions(items) {
  const actionsEl = document.querySelector("[data-cart-actions]");
  if (!actionsEl) return;

  if (!items.length) {
    actionsEl.innerHTML = `<a class="primary-btn" href="collections.html">Continue Shopping</a>`;
    return;
  }

  actionsEl.innerHTML = `
    <button class="secondary-btn" type="button" data-clear-cart>Clear All</button>
    <a class="secondary-btn" href="collections.html" data-continue-shopping>Continue Shopping</a>
    <a class="primary-btn" href="checkout.html" data-checkout>Proceed to Checkout</a>
  `;

  actionsEl.querySelector("[data-clear-cart]")?.addEventListener("click", () => {
    setStored("vj_cart", []);
    updateNavBadges();
    renderCartPage();
  });
}

// ── PRICING ENGINE ─────────────────────────────────────────────────────
// Caches for pricing master data (only loaded on product detail page)
let _pmMetals      = null;  // metal_types rows
let _pmDiamSizes   = null;  // diamond_sizes rows
let _pmStoneTypes  = null;  // stone_types rows
let _pmLabour      = null;  // labour_charges rows
let _pmDiamQuality = null;  // diamond_quality rows
// currencies already cached in _allCurrencies

async function loadPricingMasters() {
  const [metals, diamSizes, stoneTypes, labour, diamQuality, currencies] = await Promise.all([
    _pmMetals      || sbGet("metal_types?select=id,name,quality,price_per_gram,currency&order=name.asc"),
    _pmDiamSizes   || sbGet("diamond_sizes?select=id,stone_type,shape,mm_length,mm_width,avg_weight_ct,size_basis&order=stone_type.asc,shape.asc"),
    _pmStoneTypes  || sbGet("stone_types?select=id,type,shape,color,quality,size_basis,rate_inr,price_inr,rate_usd,price_usd&order=type.asc"),
    _pmLabour      || sbGet("labour_charges?select=id,category,description,charge,currency&order=category.asc"),
    _pmDiamQuality || sbGet("diamond_quality?select=id,color,label,sort_order&order=sort_order.asc,label.asc"),
    getAllCurrencies(),
  ]);
  _pmMetals      = metals;
  _pmDiamSizes   = diamSizes;
  _pmStoneTypes  = stoneTypes;
  _pmLabour      = labour;
  _pmDiamQuality = diamQuality;
}

// Return the USD→INR exchange rate (how many INR per 1 USD)
function _inrPerUsd() {
  const usdRec = (_allCurrencies || []).find(c => c.code === "USD");
  // USD's rate_to_inr is entered directly as "how many INR per 1 USD" (e.g. 90)
  return usdRec?.rate_to_inr ? Number(usdRec.rate_to_inr) : 83;
}

// Convert a USD amount to the selected display currency
// Returns { amount, symbol, formatted }
function _convertFromUsd(usdAmount, currencyCode) {
  const currencies = _allCurrencies || [];
  if (currencyCode === "USD") {
    return { amount: usdAmount, symbol: "$", formatted: _fmtNum(usdAmount, "en-US", 0) };
  }
  const inrPerUSD = _inrPerUsd();
  const inrAmount = usdAmount * inrPerUSD;
  if (currencyCode === "INR") {
    return { amount: inrAmount, symbol: "₹", formatted: _fmtNum(inrAmount, "en-IN", 0) };
  }
  const rec = currencies.find(c => c.code === currencyCode);
  if (rec?.rate_to_inr) {
    // rate_to_inr = how many currencyCode per 1 INR → converted = inrAmount × rate_to_inr
    const converted = inrAmount * rec.rate_to_inr;
    return { amount: converted, symbol: rec.symbol || currencyCode, formatted: _fmtNum(converted, "en-US", 0) };
  }
  return { amount: inrAmount, symbol: "₹", formatted: _fmtNum(inrAmount, "en-IN", 0) };
}

// Convert an INR amount to the selected display currency
function _convertFromInr(inrAmount, currencyCode) {
  const currencies = _allCurrencies || [];
  if (currencyCode === "INR") {
    return { amount: inrAmount, symbol: "₹", formatted: _fmtNum(inrAmount, "en-IN", 0) };
  }
  const inrPerUSD = _inrPerUsd();
  const usdAmount = inrAmount / inrPerUSD;
  if (currencyCode === "USD") {
    return { amount: usdAmount, symbol: "$", formatted: _fmtNum(usdAmount, "en-US", 0) };
  }
  const rec = currencies.find(c => c.code === currencyCode);
  if (rec?.rate_to_inr) {
    const converted = inrAmount * rec.rate_to_inr;
    return { amount: converted, symbol: rec.symbol || currencyCode, formatted: _fmtNum(converted, "en-US", 0) };
  }
  return { amount: usdAmount, symbol: "$", formatted: _fmtNum(usdAmount, "en-US", 0) };
}

function _fmtNum(n, locale, decimals) {
  return Number(n || 0).toLocaleString(locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

// ── CORE CALCULATION ────────────────────────────────────────────────────
// selectedMetal:   { type, quality }   e.g. { type: "Yellow Gold", quality: "18K" }
// selectedDiamond: { color, quality }  e.g. { color: "D-G", quality: "VVS-VS" }
// currencyCode:    "INR" | "USD" | "AED" etc.
// product must include product_stones[], net_weight_18k/14k/10k/silver

function calcProductPrice(product, selectedMetal, selectedDiamond, currencyCode) {
  const metals     = _pmMetals     || [];
  const diamSizes  = _pmDiamSizes  || [];
  const stoneTypes = _pmStoneTypes || [];
  const labour     = _pmLabour     || [];
  const inrPerUSD  = _inrPerUsd();
  const cur        = currencyCode || "INR";

  // ── 1. METAL COST ─────────────────────────────────────────────────────
  let metalCostNative = 0;  // in metal_types.currency (USD)
  let netWeightG = 0;

  if (selectedMetal?.quality) {
    // Primary: match by quality field exactly
    const metalRec = metals.find(m =>
      (m.quality || "").trim().toUpperCase() === selectedMetal.quality.toUpperCase()
    ) || metals.find(m =>
      // Fallback: quality keyword appears anywhere in name
      (m.name || "").toUpperCase().includes(selectedMetal.quality.toUpperCase())
    );

    // Pick the right net weight field by quality keyword
    const q = selectedMetal.quality.toLowerCase();
    if (q.includes("18k"))                              netWeightG = Number(product.net_weight_18k    || 0);
    else if (q.includes("14k"))                         netWeightG = Number(product.net_weight_14k    || 0);
    else if (q.includes("10k"))                         netWeightG = Number(product.net_weight_10k    || 0);
    else if (q.includes("925") || q.includes("silver")) netWeightG = Number(product.net_weight_silver || 0);

    if (metalRec?.price_per_gram && netWeightG) {
      metalCostNative = Number(metalRec.price_per_gram) * netWeightG; // USD
    }
  }

  // ── 2. STONE COST ─────────────────────────────────────────────────────
  let stoneCostINR = 0;
  let totalStoneCtWt = 0;
  let diamondCtWt = 0;            // diamonds only: the basis for the optional EGL certification
  const stoneDebug = [];          // one entry per product stone row, explaining how it was treated (see ?debugstones=1)
  const stoneLines = [];          // one entry per stone row: { category, type, color, quality, pcs, totalCt, cost (INR), unpriced? }
  let stoneIncomplete = false;    // true if any stone row could not be sized or priced

  const stoneRows = product.product_stones || [];
  stoneRows.forEach(row => {
    const pcs       = Number(row.pcs || 0);
    const lenMm     = Number(row.length_mm || 0);
    const widMm     = Number(row.width_mm  || 0);
    const shape     = (row.shape || "").toLowerCase();
    const stoneType = row.stone_type || "";

    const _rowCat = _isDiamondStoneType(stoneType) ? "Diamond" : "Gem Stone";
    const _dbg = { type: stoneType, category: stoneType ? _rowCat : "", shape: row.shape || "", pcs, length_mm: lenMm, width_mm: widMm, avgWtCt: 0, note: "" };
    stoneDebug.push(_dbg);
    if (!pcs || !stoneType) { _dbg.note = "skipped: needs a stone type and pcs above 0"; return; }

    // Step 1+2: Find avg weight from diamond_sizes (match shape + dims)
    let avgWtCt = 0;
    let sizeBasis = "";
    const dimMatch = diamSizes.find(d =>
      (d.shape || "").toLowerCase() === shape &&
      (lenMm ? Math.abs(Number(d.mm_length || 0) - lenMm) < 0.05 : true) &&
      (widMm ? Math.abs(Number(d.mm_width  || 0) - widMm) < 0.05 : true)
    );
    if (dimMatch) {
      avgWtCt   = Number(dimMatch.avg_weight_ct || 0);
      sizeBasis = dimMatch.size_basis || "";
    }

    const totalWtCt = pcs * avgWtCt;
    _dbg.avgWtCt = avgWtCt;
    totalStoneCtWt += totalWtCt;
    if (_rowCat === "Diamond") diamondCtWt += totalWtCt;

    if (!totalWtCt) {                               // no size match: keep the stone visible in the breakup as "not priced"
      stoneIncomplete = true;
      _dbg.note = "not priced: no matching shape + mm size in Stone Sizes";
      stoneLines.push({ category: _rowCat, type: stoneType, shape: row.shape || "", lenMm, widMm, color: "", quality: "", pcs, totalCt: 0, cost: 0, unpriced: true });
      return;
    }

    // Step 3+4: Find price from stone_types (match type + shape + color + quality + size_basis)
    // "Natural" and "Lab Grown" are separate rows in stone_types with their own rates.
    // Technical details (avg wt, size basis) come from diamond_sizes which is shared (matched by shape+dims only).
    // If the user has selected a stone type override (e.g. "Lab Grown"), use that instead of
    // the product's stored stone_type so the price reflects the chosen material.
    const rowIsDiamond = _isDiamondStoneType(stoneType);
    // Gemstone choices made on the product page, one per kind of gemstone the product uses (keyed by the row's own type)
    const gemSel = rowIsDiamond ? null : ((selectedDiamond?.gem?.slots || {})[stoneType.toLowerCase()] || null);
    const selStoneType = rowIsDiamond ? (selectedDiamond?.stoneType || "").toLowerCase() : (gemSel?.type || "").toLowerCase();
    const lookupType = selStoneType || stoneType.toLowerCase();

    const selColor   = rowIsDiamond ? (selectedDiamond?.color   || "").toLowerCase() : (gemSel?.color   || "").toLowerCase();
    const selQuality = rowIsDiamond ? (selectedDiamond?.quality || "").toLowerCase() : (gemSel?.quality || "").toLowerCase();

    const stoneRec = stoneTypes.find(s =>
      (s.type  || "").toLowerCase() === lookupType &&
      (s.shape || "").toLowerCase() === shape &&
      (!sizeBasis || (s.size_basis || "").toLowerCase() === sizeBasis.toLowerCase()) &&
      (!selColor   || (s.color   || "").toLowerCase() === selColor) &&
      (!selQuality || (s.quality || "").toLowerCase() === selQuality)
    ) || stoneTypes.find(s =>
      // Fallback: match type + shape only
      (s.type  || "").toLowerCase() === lookupType &&
      (s.shape || "").toLowerCase() === shape
    );

    if (stoneRec) {
      // Use price_inr / price_usd (margin-included) not rate_inr / rate_usd (base rate)
      const _lineInr = totalWtCt * Number(stoneRec.price_inr || stoneRec.rate_inr || 0);
      stoneCostINR += _lineInr;
      // Category comes from the stone's own name (Natural / Lab Grown / Diamond = Diamond; anything
      // else = Gem Stone) so a gemstone can never be filed under Diamonds by a stray master value.
      _dbg.note = "priced";
      stoneLines.push({ category: _rowCat, type: stoneRec.type || stoneType, shape: row.shape || "", lenMm, widMm, color: stoneRec.color || "", quality: stoneRec.quality || "", pcs, totalCt: totalWtCt, cost: _lineInr });
    } else {
      stoneIncomplete = true;                       // no rate in the price list for this stone
      _dbg.note = "not priced: no rate for this type + shape in Stone Price List";
      stoneLines.push({ category: _rowCat, type: stoneType, shape: row.shape || "", lenMm, widMm, color: "", quality: "", pcs, totalCt: totalWtCt, cost: 0, unpriced: true });
    }
  });

  // ── 3. LABOUR COST ────────────────────────────────────────────────────
  // 3a. Stone setting: PCS × rate matched by setting_type = labour description
  let settingCostUSD = 0;
  stoneRows.forEach(row => {
    const pcs         = Number(row.pcs || 0);
    const settingType = (row.setting_type || "").toLowerCase();
    if (!pcs || !settingType) return;
    const labRec = labour.find(l =>
      !String(l.category || "").startsWith("__cost_") &&          // internal cost rows are never used in a customer price
      (l.description || l.category || "").toLowerCase() === settingType
    );
    if (labRec) settingCostUSD += pcs * Number(labRec.charge || 0);
  });

  // 3b. Making charges: MAX(netWeight × rate, minFlat)
  // Use Gold rate for 18K/14K/10K, Silver rate for 925 Silver
  const qualityLower = (selectedMetal?.quality || "").toLowerCase();
  const metalIsSilver = qualityLower.includes("925") || qualityLower.includes("silver");
  const makingRateRec = metalIsSilver
    ? (labour.find(l => l.category === "__making_rate_silver__") || labour.find(l => l.category === "__making_rate__"))
    : (labour.find(l => l.category === "__making_rate_gold__")   || labour.find(l => l.category === "__making_rate__"));
  const makingMinRec  = metalIsSilver
    ? (labour.find(l => l.category === "__making_min_silver__")  || labour.find(l => l.category === "__making_min__"))
    : (labour.find(l => l.category === "__making_min_gold__")    || labour.find(l => l.category === "__making_min__"));
  // Admin stores making rate / minimum in INR, separately for gold and silver, each for products with stones and plain metal:
  //   __making_rate_inr_gold__ / __making_rate_inr_silver__            (with diamonds / stones)
  //   __making_rate_inr_gold_plain__ / __making_rate_inr_silver_plain__ (plain metal, no stones)
  //   __making_min_inr_gold__  / __making_min_inr_silver__  and the same two with _plain
  // INR ÷ USD rate gives USD. Falls back to the old single INR keys (__making_rate_inr__ /
  // __making_min_inr__), then to the legacy USD-entered keys, so existing data keeps working.
  // Products with NO stones use their own "plain metal" rate (__making_rate_inr_gold_plain__ etc.) when the admin has
  // set one; otherwise, and for every product that has stones, the with-stones rate above applies.
  const hasStones = stoneRows.some(r => Number(r.pcs || 0) > 0 && r.stone_type);
  const _mk = (suffix) => {
    const metal     = metalIsSilver ? "silver" : "gold";
    const plainKey  = "__making_" + suffix + "_inr_" + metal + "_plain__";
    const metalKey  = "__making_" + suffix + "_inr_" + metal + "__";
    const sharedKey = "__making_" + suffix + "_inr__";
    return (!hasStones && labour.find(l => l.category === plainKey))
        || labour.find(l => l.category === metalKey)
        || labour.find(l => l.category === sharedKey);
  };
  const makingRateInrRec = _mk("rate");
  const makingMinInrRec  = _mk("min");
  const makingRateUSD = makingRateInrRec
    ? Number(makingRateInrRec.charge || 0) / inrPerUSD
    : Number(makingRateRec?.charge || 0);
  const makingMinUSD  = makingMinInrRec
    ? Number(makingMinInrRec.charge || 0) / inrPerUSD
    : Number(makingMinRec?.charge  || 0);
  const makingCalc    = makingRateUSD * netWeightG;
  const makingCostUSD = makingCalc > 0 ? Math.max(makingCalc, makingMinUSD) : 0;

  // 3c. Certification (EGL) is an OPTIONAL add-on the customer ticks on the product page,
  // so it is NOT part of labour or the base total. Rate and minimum are stored in INR;
  // INR ÷ USD rate = USD. Cost = rate × total DIAMOND ct (gemstones excluded), raised to the minimum if lower.
  const certRateInr = Number(labour.find(l => l.category === "__cert_rate_inr__")?.charge || 0);
  const certMinInr  = Number(labour.find(l => l.category === "__cert_min_inr__")?.charge  || 0);
  const certCalcUSD = (certRateInr / inrPerUSD) * diamondCtWt;   // diamonds only, gemstones are not certified
  const certCostUSD = certCalcUSD > 0 ? Math.max(certCalcUSD, certMinInr / inrPerUSD) : 0;

  const labourCostUSD = settingCostUSD + makingCostUSD;

  // ── 4. TOTALS (convert everything to display currency) ─────────────────
  const metalOut   = _convertFromUsd(metalCostNative, cur);
  const stoneOut   = _convertFromInr(stoneCostINR, cur);
  const labourOut  = _convertFromUsd(labourCostUSD, cur);
  const certOut    = _convertFromUsd(certCostUSD, cur);
  const totalAmt   = metalOut.amount + stoneOut.amount + labourOut.amount;
  const sym        = metalOut.symbol;
  const locale     = cur === "INR" ? "en-IN" : "en-US";
  const decimals   = 0;                      // prices are always shown as whole numbers

  return {
    metalCost:   metalOut.amount,
    stoneCost:   stoneOut.amount,
    labourCost:  labourOut.amount,
    total:       totalAmt,
    symbol:      sym,
    currency:    cur,
    // formatted strings
    fmtMetal:   sym + " " + _fmtNum(metalOut.amount, locale, decimals),
    fmtStone:   sym + " " + _fmtNum(stoneOut.amount, locale, decimals),
    fmtLabour:  sym + " " + _fmtNum(labourOut.amount, locale, decimals),
    // optional EGL certification (not included in total)
    certAvailable: certCostUSD > 0,
    certCost:      certOut.amount,
    fmtCert:       sym + " " + _fmtNum(certOut.amount, locale, decimals),
    locale, decimals,
    fmtTotal:   sym + " " + _fmtNum(Math.round(metalOut.amount) + Math.round(stoneOut.amount) + Math.round(labourOut.amount), locale, decimals),
    // raw data for detail display
    netWeightG,
    totalStoneCtWt,
    stoneLines,
    stoneDebug,
    stoneIncomplete,
  };
}

// ── AVAILABLE METAL QUALITIES FOR A PRODUCT ─────────────────────────────
// Returns an array of { quality, label, netWeightG, ratePerGram } for every
// karat/alloy the product actually has a net weight for, AND for which a
// matching metal_types record (with price_per_gram) exists in pricing masters.
// Order: 18K, 14K, 10K, 925 Silver.
const METAL_QUALITY_DEFS = [
  { quality: "18K", field: "net_weight_18k",    displayLabel: "18K Gold",   defaultType: "Gold"   },
  { quality: "14K", field: "net_weight_14k",    displayLabel: "14K Gold",   defaultType: "Gold"   },
  { quality: "10K", field: "net_weight_10k",    displayLabel: "10K Gold",   defaultType: "Gold"   },
  { quality: "925", field: "net_weight_silver", displayLabel: "925 Silver", defaultType: "Silver" },
];

function getAvailableMetalQualities(product) {
  const metals = _pmMetals || [];
  const out = [];
  METAL_QUALITY_DEFS.forEach(def => {
    const netWeightG = Number(product?.[def.field] || 0);
    if (!netWeightG) return;
    const metalRec = metals.find(m => (m.quality || "").trim().toUpperCase() === def.quality)
      || metals.find(m => (m.name || "").toUpperCase().includes(def.quality));
    // Include even without price_per_gram — dropdown must show; metal cost will be 0 until rate is set
    const ratePerGram = metalRec?.price_per_gram ? Number(metalRec.price_per_gram) : 0;
    out.push({
      quality: def.quality,
      type: def.defaultType,
      label: def.displayLabel,
      netWeightG,
      ratePerGram,
    });
  });
  return out;
}

// ── LIVE PRICE FOR CATALOG TILES ────────────────────────────────────────
// Globally selected metal quality on the collections page (e.g. "18K"), or
// null to use each product's first available quality.
let _selectedCatalogMetalQuality = null;

// Globally selected diamond color/quality (from stone_types.color / .quality
// via the "Diamond Color" / "Diamond Quality" filters), or null to use each
// product's stone rate without a color/quality match (type+shape fallback).
let _selectedCatalogDiamondColor = null;
let _selectedCatalogDiamondQuality = null;

// Colour / quality shown against the Gemstones line of the Price Breakdown (gem rows are priced by
// type + shape + size, so these are display-only and stay null unless a gem selector sets them).
let _selectedCatalogGemColor = null;
let _selectedCatalogGemQuality = null;

// Globally selected stone type override (e.g. "Natural", "Lab Grown").
// When set, substitutes product_stones.stone_type in the pricing lookup so
// users can see what the same piece costs in Natural vs Lab Grown stones.
let _selectedCatalogStoneType = null;

// Computes the full price breakdown for a product using calcProductPrice,
// selecting the metal quality from the global catalog dropdown if available
// for this product, else falling back to the product's first available quality.
// Returns null if the product has no usable metal weight/rate at all.
// Memoized per (product, quality selection, currency) to avoid recomputing
// the full pricing engine repeatedly during render/sort/filter passes.
const _livePriceCache = new Map();
function computeLivePriceCosts(product, currencyCode) {
  const cur = currencyCode || "USD";
  const cacheKey = `${product.id}|${cur}|${_selectedCatalogMetalQuality || ""}|${_selectedCatalogDiamondColor || ""}|${_selectedCatalogDiamondQuality || ""}|${_selectedCatalogStoneType || ""}|${(() => { const g = gemSelectionFor(product); return g ? JSON.stringify(g.slots) : ""; })()}`;
  if (_livePriceCache.has(cacheKey)) return _livePriceCache.get(cacheKey);

  const available = getAvailableMetalQualities(product);
  if (!available.length) {
    _livePriceCache.set(cacheKey, null);
    return null;
  }

  let selected = _selectedCatalogMetalQuality
    ? available.find(a => a.quality === _selectedCatalogMetalQuality)
    : null;
  if (!selected) selected = available[0];

  const selectedMetal = { quality: selected.quality, type: selected.type };
  const selectedDiamond = {
    color: _selectedCatalogDiamondColor || "",
    quality: _selectedCatalogDiamondQuality || "",
    stoneType: _selectedCatalogStoneType || "",
    gem: gemSelectionFor(product),
  };

  const result = calcProductPrice(product, selectedMetal, selectedDiamond, cur);
  _livePriceCache.set(cacheKey, result);
  return result;
}
// ── WEIGHTS FOR THE SIDEBAR FILTERS ─────────────────────────────────────
// "Metal Weight" = net metal weight in grams for the metal quality currently selected in the
// top filter bar (else the product's first available quality).
// "Diamond Weight" = total stone carat weight, worked out exactly as the price is: every
// product stone's pcs × average carat weight from the Stone Sizes master.
// Both come from the same calculation that prices the tile, so the filter always agrees with
// what the tile shows. Returns null when a weight cannot be determined.
function _filterCosts(p) {
  if (!_pmMetals) return null;                       // pricing masters not loaded yet
  try { return computeLivePriceCosts(p, "USD"); } catch (e) { return null; }
}
function productMetalWeightG(p) {
  const c = _filterCosts(p);
  if (c && Number(c.netWeightG) > 0) return Number(c.netWeightG);
  // Fallback (masters not ready): net weight of the selected quality, else the first one the product has
  const f = { "18K": "net_weight_18k", "14K": "net_weight_14k", "10K": "net_weight_10k", "925": "net_weight_silver" };
  const sel = _selectedCatalogMetalQuality && Number(p[f[_selectedCatalogMetalQuality]]) > 0 ? _selectedCatalogMetalQuality : null;
  const q = sel || productMetalQualities(p)[0];
  const w = q ? Number(p[f[q]]) : 0;
  return w > 0 ? w : null;
}
function productDiamondCt(p) {
  const c = _filterCosts(p);
  if (c) return Number(c.totalStoneCtWt) || 0;       // 0 = no sized stones on this product
  return null;
}

// Returns the live total price in USD for sorting/filtering, or null if unavailable.
function getLivePriceUSD(product) {
  if (!_pmMetals) return null; // pricing masters not loaded yet
  const costs = computeLivePriceCosts(product, "USD");
  return costs ? costs.total : null;
}


async function runProductPricing(rawProduct) {
  await loadPricingMasters();

  // Substitute in the selected size variant's own metal weights + stones
  // (if one is selected) so the metal-quality dropdown and price both
  // reflect that specific size rather than the master product's defaults.
  const product = _effectiveProductForPricing(rawProduct);

  const available = getAvailableMetalQualities(product);

  // Carry over the metal quality selected on the Collections page (if this
  // product is available in that quality). Only applies on first render.
  if (_selectedProductMetalQuality === null) {
    let storedQuality = null;
    storedQuality = _prefGet("metalQuality") || null;
    if (!storedQuality) { try { storedQuality = localStorage.getItem("vj_metal_quality"); } catch (e) {} }
    if (storedQuality && available.some(a => a.quality === storedQuality)) {
      _selectedProductMetalQuality = storedQuality;
    }
  }

  const wrap = document.querySelector("[data-metal-quality-wrap]");
  const typeSel    = document.querySelector("[data-metal-type-select]");
  const qualitySel = document.querySelector("[data-metal-quality-select]");
  const qualityLabel = document.querySelector("[data-metal-quality-label]");

  if (!typeSel || !qualitySel) {
    // Fallback: page has no cascade selectors
    if (available.length) _selectedProductMetalQuality = available[0].quality;
    renderProductPricingForSelection(product, available);
    return;
  }

  // The Metal Type/Quality row and the Metal Color swatches live in the
  // same card (data-metal-quality-wrap) but are independent: Type/Quality
  // drives pricing (needs net-weight data), Color only picks which tagged
  // product photo to show. Previously, any product missing net weights
  // (net_weight_18k/14k/10k/silver all zero — a data-entry gap, not
  // necessarily "this product has no colors") had its ENTIRE card hidden,
  // silently taking the color picker down with it. Now only the Type/
  // Quality row is hidden in that case; the card itself, and the Color
  // field within it, stay visible as long as a color selector with real
  // options exists.
  const metalCardRow = wrap ? wrap.querySelector(".pd-card-row") : null;
  const metalColorSel = document.querySelector("[data-filter-metal-color]");
  const hasColorOptions = !!metalColorSel && metalColorSel.options.length > 1;

  if (!available.length) {
    if (metalCardRow) metalCardRow.style.display = "none";
    wrap?.style.setProperty("display", hasColorOptions ? "" : "none");
    renderProductPricingForSelection(product, available);
    return;
  }

  if (metalCardRow) metalCardRow.style.removeProperty("display");
  wrap?.style.removeProperty("display");

  // Derive the Metal Type options from available qualities
  // Gold covers 18K / 14K / 10K; Silver covers 925
  const typeMap = { "18K": "Gold", "14K": "Gold", "10K": "Gold", "925": "Silver" };
  const availableTypes = [...new Set(available.map(a => typeMap[a.quality]).filter(Boolean))];

  // Determine initial selected type from persisted quality
  const qualityToType = q => typeMap[q] || "Gold";
  let selectedType = qualityToType(_selectedProductMetalQuality || available[0].quality);
  if (!availableTypes.includes(selectedType)) selectedType = availableTypes[0];

  // Helper: populate quality dropdown filtered by current type selection
  const populateQualities = (type) => {
    const filtered = available.filter(a => typeMap[a.quality] === type);
    // Ensure selected quality is valid for this type; if not, pick first
    if (!filtered.some(a => a.quality === _selectedProductMetalQuality)) {
      _selectedProductMetalQuality = filtered[0]?.quality || null;
    }
    qualitySel.innerHTML = filtered.map(a =>
      `<option value="${esc(a.quality)}"${a.quality === _selectedProductMetalQuality ? " selected" : ""}>${esc(a.label)}</option>`
    ).join("");
    // Show/hide quality row — only needed when multiple qualities exist for this type
    const showQuality = filtered.length > 1;
    qualitySel.style.display = showQuality ? "" : "none";
    if (qualityLabel) qualityLabel.style.display = showQuality ? "" : "none";
    // If only one quality, auto-select it silently
    if (!showQuality && filtered.length === 1) {
      _selectedProductMetalQuality = filtered[0].quality;
    }
  };

  // Populate Metal Type dropdown
  typeSel.innerHTML = availableTypes.map(t =>
    `<option value="${esc(t)}"${t === selectedType ? " selected" : ""}>${esc(t)}</option>`
  ).join("");

  populateQualities(selectedType);
  renderProductPricingForSelection(product, available);

  // Wire Metal Type change → repopulate quality + reprice
  typeSel.onchange = () => {
    selectedType = typeSel.value;
    populateQualities(selectedType);
    renderProductPricingForSelection(product, available);
  };

  // Wire Metal Quality change → reprice
  qualitySel.onchange = () => {
    _selectedProductMetalQuality = qualitySel.value;
    try { localStorage.setItem("vj_metal_quality", _selectedProductMetalQuality || ""); } catch (e) {}
    renderProductPricingForSelection(product, available);
  };
}

function renderProductPricingForSelection(product, available) {
  const selected = available.find(a => a.quality === _selectedProductMetalQuality) || available[0] || null;
  const selectedMetal = selected ? { quality: selected.quality, type: selected.type } : null;

  // Diamond color / quality / stone-type come from the shared top filter
  // bar (Diamond Color, Diamond Quality, Stone Type dropdowns — same ones
  // used on the collections page). This lets a "Lab Grown" stone-type
  // selection (or a Diamond Color/Quality selection) update the Stone
  // Charges line here too, not just catalog tile prices.
  const selectedDiamond = {
    color: _selectedCatalogDiamondColor || "",
    quality: _selectedCatalogDiamondQuality || "",
    stoneType: _selectedCatalogStoneType || "",
    gem: gemSelectionFor(product),
  };

  const currency = _displayCurrency?.code || "INR";

  const costs = calcProductPrice(product, selectedMetal, selectedDiamond, currency);
  renderPriceBreakdown(costs);
  renderProductDetailsGrid(product, selectedMetal, selectedDiamond, costs);
}

// ── RENDER: PRICE BREAKDOWN ────────────────────────────────────────────
function renderPriceBreakdown(costs) {
  const el = document.querySelector("[data-price-breakdown]");
  if (!el) return;

  if (!costs || costs.total === 0) {
    el.innerHTML = `<p class="price-breakdown-loading">Price on request — contact us for details.</p>`;
    return;
  }

  const dot = `<span class="price-line-dots"></span>`;

  el.innerHTML = `
    <div class="price-line">
      <span class="price-line-label">Metal Charges</span>${dot}
      <span class="price-line-value">${esc(costs.fmtMetal)}</span>
    </div>
    <div class="price-line">
      <span class="price-line-label">Stone Charges</span>${dot}
      <span class="price-line-value">${esc(costs.fmtStone)}</span>
    </div>
    <div class="price-line">
      <span class="price-line-label">Labour Charges</span>${dot}
      <span class="price-line-value">${esc(costs.fmtLabour)}</span>
    </div>
    <div class="price-total-row">
      <span class="price-total-label">Total Price</span>
      <span class="price-total-value">${esc(costs.fmtTotal)}</span>
    </div>`;
}

// ── RENDER: PRODUCT DETAILS GRID ───────────────────────────────────────
function renderProductDetailsGrid(product, selectedMetal, selectedDiamond, costs) {
  const section = document.querySelector("[data-product-details-section]");
  if (!section) return;
  section.style.display = "";

  // Category
  const catEl = document.querySelector("[data-pd-category]");
  if (catEl) {
    const jc = (product.product_jewel_cats || [])[0];
    catEl.textContent = jc
      ? [jc.jewel_type, jc.sub_type1, jc.sub_type2].filter(Boolean).join(" › ")
      : "—";
  }

  // SKU
  const skuEl = document.querySelector("[data-pd-sku]");
  if (skuEl) skuEl.textContent = product.sku || "—";

  // Metal display: "18K Gold · 3.50g"  (no color word)
  const metalEl = document.querySelector("[data-pd-metal-display]");
  if (metalEl) {
    if (selectedMetal?.quality) {
      const def = METAL_QUALITY_DEFS.find(d => d.quality === selectedMetal.quality);
      const baseLabel = def?.displayLabel || selectedMetal.quality;
      const wt = costs?.netWeightG ? ` · ${Number(costs.netWeightG).toFixed(2)}g` : "";
      metalEl.textContent = `${baseLabel}${wt}`;
    } else {
      metalEl.textContent = product.metal || "—";
    }
  }

  // Diamond display: "D-G · VVS-VS · 0.50ct"
  const _kinds = productStoneKinds(product);
  const diamEl = document.querySelector("[data-pd-diamond-display]");
  if (diamEl && !_kinds.diamond) {
    diamEl.textContent = "";                         // no diamonds on this product
  } else if (diamEl) {
    const parts = [selectedDiamond?.color, selectedDiamond?.quality].filter(Boolean);
    // Diamond carats only (gemstone carats are shown on their own line in the price breakdown)
    const ctWt  = costs?.stoneLines
      ? costs.stoneLines.filter(l => l.category === "Diamond").reduce((a, l) => a + (l.totalCt || 0), 0)
      : costs?.totalStoneCtWt;
    if (ctWt) parts.push(Number(ctWt).toFixed(3) + " ct");
    diamEl.textContent = parts.length ? parts.join(" · ") : (product.stone || "—");
  }

  // Gemstone display: "Ruby · Red · AA · 0.40 ct"
  const gemEl = document.querySelector("[data-pd-gem-display]");
  if (gemEl) {
    if (!_kinds.gem) { gemEl.textContent = ""; }
    else {
      const gemCt = (costs?.stoneLines || []).filter(l => l.category === "Gem Stone").reduce((a, l) => a + (l.totalCt || 0), 0);
      const fallbackType = [...new Set((costs?.stoneLines || []).filter(l => l.category === "Gem Stone").map(l => l.type).filter(Boolean))].join(" + ");
      const gParts = [gemSummaryText() || fallbackType];
      if (gemCt) gParts.push(Number(gemCt).toFixed(3) + " ct");
      gemEl.textContent = gParts.filter(Boolean).join(" · ") || "—";
    }
  }

  // Size
  const sizeRow = document.querySelector("[data-pd-size-row]");
  const sizeEl  = document.querySelector("[data-pd-size-display]");
  const sizeVal = _selectedSize || product.size;
  if (sizeRow) sizeRow.style.display = sizeVal ? "" : "none";
  if (sizeEl)  sizeEl.textContent = sizeVal || "—";

  // SKU + size line under title
  const skuSizeLine = document.querySelector("[data-product-sku-size]");
  if (skuSizeLine) {
    const parts = [product.sku, sizeVal].filter(Boolean);
    skuSizeLine.textContent = parts.join(" · ");
  }

  // Short description box
  const shortDescEl = document.querySelector("[data-product-short-desc]");
  if (shortDescEl) {
    if (product.short_description) {
      shortDescEl.textContent = product.short_description;
      shortDescEl.style.display = "";
    } else {
      shortDescEl.style.display = "none";
    }
  }

  // Product story
  const storySection = document.querySelector("[data-product-story-section]");
  const storyText    = document.querySelector("[data-product-description]");
  if (storyText) storyText.textContent = product.description || product.short_description || "";
  if (storySection) storySection.style.display = (product.description || product.short_description) ? "" : "none";
}

// ── HOOK INTO renderProductDetail ──────────────────────────────────────
let _lastLoadedProduct = null;

// Metal quality currently selected on THIS product page (e.g. "18K").
let _selectedProductMetalQuality = null;

// Set by _renderProductDetailBase() once the gallery is built.
// Switches main image + active thumb when Metal Color changes.
let _updateProductGalleryColor = null;

async function renderProductDetail() {
  await _renderProductDetailBase();

  // Only run pricing on product detail page
  if (!document.querySelector("[data-product-detail]")) return;
  if (!_lastLoadedProduct) return;

  await runProductPricing(_lastLoadedProduct);
}

// ── INIT ───────────────────────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", async () => {
  initImageProtection();
  updateNavBadges();
  await setupCatalogFilterBar();
  renderCategoryGrid();
  renderProductGrid();
  renderProductDetail();
  renderCartPage();
  initHeroCarousel();
  initHeaderScrollState();
  initBackToTop();
});

// Blocks the browser's "Save Image As" / "Copy Image" right-click menu on
// every <img> sitewide. Delegated on document (not attached per-image) so
// it also covers images rendered later — product tiles, gallery swaps,
// hero slides, anything injected after this runs once at page load.
// Does not, and cannot, block OS-level screenshots or dev-tools access to
// the image bytes — see the CSS comment in styles.css for the same note.
function initImageProtection() {
  document.addEventListener("contextmenu", (e) => {
    if (e.target.tagName === "IMG") e.preventDefault();
  });
  // CSS -webkit-user-drag:none (styles.css) covers Chrome/Safari; Firefox
  // ignores that property, so block the drag start directly here too.
  document.addEventListener("dragstart", (e) => {
    if (e.target.tagName === "IMG") e.preventDefault();
  });
}


// ── HERO CAROUSEL (fade in/out, images + video) ──────────────────────────
function initHeroCarousel() {
  const hero = document.querySelector("[data-hero-carousel]");
  if (!hero) return;
  const slides = [...hero.querySelectorAll(".hero-slide")];
  const dots = [...hero.querySelectorAll(".hero-dots button")];
  if (slides.length < 2) return;

  let current = Math.max(0, slides.findIndex((s) => s.classList.contains("active")));
  const DURATION = 6500;
  let timer = null;

  const playVideo = (slide) => {
    const v = slide.querySelector("video");
    if (v) { v.currentTime = 0; v.play().catch(() => {}); }
  };
  const pauseVideo = (slide) => {
    const v = slide.querySelector("video");
    if (v) v.pause();
  };

  function goTo(index) {
    slides[current].classList.remove("active");
    pauseVideo(slides[current]);
    dots[current]?.classList.remove("active");
    current = (index + slides.length) % slides.length;
    slides[current].classList.add("active");
    dots[current]?.classList.add("active");
    playVideo(slides[current]);
  }

  const next = () => goTo(current + 1);
  const start = () => { stop(); timer = setInterval(next, DURATION); };
  const stop = () => { if (timer) clearInterval(timer); };

  dots.forEach((dot, i) => dot.addEventListener("click", () => { goTo(i); start(); }));

  playVideo(slides[current]);
  start();
}

// ── BACK TO TOP ARROW (collections page + every Knowledge Lounge page) ──
// Appears after scrolling down; clicking it scrolls smoothly back to the top.
// Collections page: uses its own [data-back-to-top] button.
// Knowledge Lounge pages (nav link marked as current): the arrow is added automatically.
function initBackToTop() {
  let btn = document.querySelector("[data-back-to-top]");

  if (!btn) {
    const onLounge = document.querySelector('.nav-links a[href="knowledge-lounge.html"][aria-current="page"]');
    if (!onLounge) return;
    if (!document.getElementById("vj-top-css")) {
      const st = document.createElement("style");
      st.id = "vj-top-css";
      st.textContent =
        ".vj-top{position:fixed;right:22px;bottom:32px;z-index:900;width:46px;height:46px;border-radius:50%;border:1px solid #c9b27c;background:#fff;color:#8f7236;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0;box-shadow:0 6px 18px rgba(22,20,18,.12);opacity:0;visibility:hidden;transform:translateY(8px);transition:opacity .25s ease,transform .25s ease,visibility .25s,background .2s,color .2s}" +
        ".vj-top.visible{opacity:1;visibility:visible;transform:none}" +
        ".vj-top:hover{background:#1a1a1a;color:#e7d4a0;border-color:#1a1a1a}" +
        ".vj-top:focus-visible{outline:2px solid #1a1a1a;outline-offset:3px}" +
        ".vj-top svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}" +
        "@media(max-width:640px){.vj-top{right:14px;bottom:20px;width:42px;height:42px}}";
      document.head.appendChild(st);
    }
    btn = document.createElement("button");
    btn.type = "button";
    btn.className = "vj-top";
    btn.setAttribute("data-back-to-top", "");
    btn.setAttribute("aria-label", "Back to top");
    btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';
    document.body.appendChild(btn);
  }

  const update = () => btn.classList.toggle("visible", window.scrollY > 400);
  window.addEventListener("scroll", update, { passive: true });
  update();
  btn.addEventListener("click", () => {
    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  });
}

// ── OVERLAY HEADER: transparent over hero, solid after scrolling past it ──
function initHeaderScrollState() {
  const header = document.querySelector(".site-header.header-overlay");
  if (!header) return;
  const hero = document.querySelector(".hero-fullscreen");

  const update = () => {
    const threshold = hero ? hero.offsetHeight - 90 : 80;
    header.classList.toggle("scrolled", window.scrollY > threshold);
  };
  update();
  window.addEventListener("scroll", update, { passive: true });
  window.addEventListener("resize", update);
}


// ── VISITOR ACTIVITY (recorded only after the visitor accepts) ───────────────────────────
// What is recorded: a random visitor ID, which products were viewed / clicked / added to the enquiry
// list, and when. Nothing is recorded until the visitor presses Accept on the banner. Once the visitor
// registers and logs in, their earlier activity is attached to their account.
const VJ_CONSENT_KEY = "vj_consent";          // "granted" | "declined" (absent = not asked yet)
const VJ_VISITOR_KEY = "vj_visitor";
const VJ_NOTICE_VERSION = "2026-11";          // change this to ask everyone again after the notice changes
const VJ_PRIVACY_URL = "privacy-policy.html"; // TODO: point this at your real privacy policy page

function vjConsent() { try { return localStorage.getItem(VJ_CONSENT_KEY); } catch { return null; } }
function vjUuid() {
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0; return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}
function vjVisitorId() {
  try {
    let v = localStorage.getItem(VJ_VISITOR_KEY);
    if (!v) { v = vjUuid(); localStorage.setItem(VJ_VISITOR_KEY, v); }
    return v;
  } catch { return null; }
}
function vjAuth() {
  try {
    const a = JSON.parse(localStorage.getItem("vj_auth") || "null");
    if (!a || !a.access_token || !a.user) return null;
    if (a.expires_at && Math.floor(Date.now() / 1000) > a.expires_at) return null;   // expired: treat as logged out
    return a;
  } catch { return null; }
}
function vjPost(table, row) {
  const a = vjAuth();
  return fetch(SUPABASE_URL + "/rest/v1/" + table, {
    method: "POST",
    keepalive: true,
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: "Bearer " + (a ? a.access_token : SUPABASE_KEY),
      "Content-Type": "application/json",
      Prefer: "return=minimal",
    },
    body: JSON.stringify(row),
  }).catch(() => {});
}
// Staff are never tracked: a browser flagged with ?staff=1, or a login that the database says is an admin.
function vjIsStaffSync() { try { return localStorage.getItem("vj_staff") === "1"; } catch { return false; } }
let _vjStaffCheck = null;
function vjCheckStaff() {                              // resolves true when this visitor is staff
  if (vjIsStaffSync()) return Promise.resolve(true);
  const a = vjAuth(); if (!a) return Promise.resolve(false);
  const key = "vj_staff_chk_" + a.user.id;
  const cached = sessionStorage.getItem(key);
  if (cached !== null) return Promise.resolve(cached === "1");
  if (!_vjStaffCheck) {
    _vjStaffCheck = fetch(SUPABASE_URL + "/rest/v1/rpc/is_admin", {
      method: "POST",
      headers: { apikey: SUPABASE_KEY, Authorization: "Bearer " + a.access_token, "Content-Type": "application/json" },
      body: "{}",
    }).then((r) => (r.ok ? r.json() : false)).then((v) => {
      sessionStorage.setItem(key, v === true ? "1" : "0");
      if (v === true) localStorage.setItem("vj_staff", "1");     // remember this browser as staff
      return v === true;
    }).catch(() => false);
  }
  return _vjStaffCheck;
}
function vjTrack(type, product, page, options) {
  try {
    if (vjConsent() !== "granted") return;
    const visitor = vjVisitorId(); if (!visitor) return;
    vjCheckStaff().then((staff) => {
      if (staff) return;                                // ignore staff visits
      const a = vjAuth();
      vjPost("product_events", {
        visitor_id: visitor,
        user_id: a ? a.user.id : null,
        event_type: type,
        product_id: product && product.id != null ? String(product.id) : null,
        sku: (product && product.sku) || null,
        product_name: (product && product.name) || null,
        page: page || location.pathname,                // path only; the query string is never stored
        options: options || null,                       // selections made when adding to the enquiry list
      });
    });
  } catch (e) { /* tracking must never break the page */ }
}
function vjLogConsent(granted) {
  const visitor = vjVisitorId(); if (!visitor) return;
  const a = vjAuth();
  vjPost("consents", { visitor_id: visitor, user_id: a ? a.user.id : null, purpose: "activity_tracking", granted, notice_version: VJ_NOTICE_VERSION });
}
// Attach this browser's earlier anonymous activity to the logged-in customer (once per visitor + account).
function vjLinkEvents() {
  try {
    if (vjConsent() !== "granted") return;
    const a = vjAuth(), visitor = localStorage.getItem(VJ_VISITOR_KEY);
    if (!a || !visitor) return;
    const flag = "vj_linked_" + a.user.id;
    if (localStorage.getItem(flag) === visitor) return;
    fetch(SUPABASE_URL + "/rest/v1/rpc/link_visitor_events", {
      method: "POST",
      headers: { apikey: SUPABASE_KEY, Authorization: "Bearer " + a.access_token, "Content-Type": "application/json" },
      body: JSON.stringify({ p_visitor: visitor }),
    }).then((r) => { if (r.ok) localStorage.setItem(flag, visitor); }).catch(() => {});
  } catch (e) {}
}

function vjSetConsent(granted) {
  try {
    if (!granted) {
      vjLogConsent(false);                       // log the withdrawal first, while the visitor ID still exists
      localStorage.removeItem(VJ_VISITOR_KEY);   // then stop identifying this browser
    }
    localStorage.setItem(VJ_CONSENT_KEY, granted ? "granted" : "declined");
    if (granted) { vjLogConsent(true); vjLinkEvents(); }
  } catch (e) {}
  const el = document.getElementById("vj-consent"); if (el) el.remove();
}
function vjShowConsentBanner() {
  if (document.getElementById("vj-consent")) return;
  const bar = document.createElement("div");
  bar.id = "vj-consent";
  bar.setAttribute("role", "dialog");
  bar.setAttribute("aria-label", "Privacy choices");
  bar.style.cssText = "position:fixed;left:16px;right:16px;bottom:16px;z-index:9999;max-width:760px;margin:0 auto;background:#fff;color:#1a1a1a;border:1px solid #d9d9d9;border-radius:12px;box-shadow:0 10px 40px rgba(0,0,0,.18);padding:18px 20px;font:14px/1.55 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;display:flex;gap:16px;align-items:center;flex-wrap:wrap";
  bar.innerHTML =
    '<p style="margin:0;flex:1 1 320px">We would like to remember which jewelry you view on this site so we can help you better when you send an enquiry. ' +
    'This is optional. You can change your mind at any time using the link at the bottom of every page. ' +
    '<a href="' + VJ_PRIVACY_URL + '" style="color:#1a1a1a;text-decoration:underline">Privacy policy</a></p>' +
    '<div style="display:flex;gap:10px;flex:0 0 auto">' +
    '<button type="button" id="vj-decline" style="padding:10px 18px;border:1px solid #1a1a1a;background:#fff;color:#1a1a1a;border-radius:8px;cursor:pointer;font:inherit">No thanks</button>' +
    '<button type="button" id="vj-accept" style="padding:10px 18px;border:1px solid #1a1a1a;background:#1a1a1a;color:#fff;border-radius:8px;cursor:pointer;font:inherit">Accept</button></div>';
  document.body.appendChild(bar);
  document.getElementById("vj-accept").addEventListener("click", () => vjSetConsent(true));
  document.getElementById("vj-decline").addEventListener("click", () => vjSetConsent(false));
}
function vjInitTracking() {
  if (location.pathname.endsWith("admin.html")) return;                 // never track the admin area
  // Staff: open the shop once on each device/browser with ?staff=1 to switch tracking off there (?staff=0 switches it back on)
  try {
    const sp = new URLSearchParams(location.search).get("staff");
    if (sp === "1") localStorage.setItem("vj_staff", "1");
    else if (sp === "0") { localStorage.removeItem("vj_staff"); sessionStorage.clear(); }
  } catch (e) {}
  if (vjIsStaffSync()) return;                                          // staff browser: no banner, no tracking
  vjCheckStaff().then((staff) => {                                      // staff logged in: remove the banner if it was shown
    if (staff) { const b = document.getElementById("vj-consent"); if (b) b.remove(); const l = document.getElementById("vj-prefs-link"); if (l) l.remove(); }
  });
  if (vjConsent() === null) vjShowConsentBanner();
  const footer = document.querySelector(".site-footer");
  if (footer && !document.getElementById("vj-prefs-link")) {
    const a = document.createElement("a");
    a.id = "vj-prefs-link"; a.href = "#"; a.textContent = "Privacy choices";
    a.style.cssText = "display:inline-block;margin-top:12px;font-size:12px;text-decoration:underline;color:inherit;opacity:.8";
    a.addEventListener("click", (e) => { e.preventDefault(); vjShowConsentBanner(); });
    footer.appendChild(a);
  }
  vjLinkEvents();
  // Which products were clicked on listing pages (links that open product.html?id=...)
  document.addEventListener("click", (e) => {
    const link = e.target.closest && e.target.closest('a[href*="product.html"]');
    if (!link || vjConsent() !== "granted") return;
    try {
      const u = new URL(link.getAttribute("href"), location.href);
      const id = u.searchParams.get("id") || u.searchParams.get("slug");
      if (!id) return;
      const card = link.closest("article, li, div") || link;
      const nameEl = card.querySelector("h2, h3, h4, [data-name]");
      vjTrack("product_click", { id, name: nameEl ? nameEl.textContent.trim().slice(0, 200) : null }, location.pathname);
    } catch (err) {}
  }, true);
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", vjInitTracking);
else vjInitTracking();


// ── MEMBER LOUNGE: menu link shown to every visitor ──────────────────────
// The link is added to every page's menu (normal pages: .nav-links; homepage: its own header + off-canvas menu).
// What a visitor sees on member-lounge.html (sign-in prompt, "not activated", or their private lounge) is decided there.
function vjLoungeNav() {
  document.querySelectorAll(".nav-links, .slider-nav-desktop, .site-menu-links").forEach((nav) => {
    if (nav.querySelector('a[href="member-lounge.html"]')) return;
    const link = document.createElement("a");
    link.href = "member-lounge.html";
    link.textContent = "Member Lounge";
    if (/member-lounge\.html$/.test(location.pathname)) link.setAttribute("aria-current", "page");
    const kl = nav.querySelector('a[href="knowledge-lounge.html"]');
    if (kl) kl.after(link); else nav.appendChild(link);
  });
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", vjLoungeNav);
else vjLoungeNav();
