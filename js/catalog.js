/*
 * catalog.js: product catalog with category filter, tech sub-filters and "Show More"
 * (FR-01, FR-02). Address parameters: catalog.html?cat=tech&sub=PHONE_CASE
 */
(function () {
  "use strict";

  var PAGE_SIZE = 8;
  var GROUPS = [
    { id: "all", label: "All" },
    { id: "watches", label: "Watches" },
    { id: "tech", label: "Tech Accessories" }
  ];

  var grid = document.getElementById("product-grid");
  if (!grid) { return; }
  var groupChips = document.getElementById("group-chips");
  var subChips = document.getElementById("sub-chips");
  var countEl = document.getElementById("result-count");
  var moreBtn = document.getElementById("show-more");

  var state = { group: "all", sub: null, shown: PAGE_SIZE };
  var categories = [], products = [], catById = {}, shop;

  function readUrl() {
    var q = new URLSearchParams(window.location.search);
    var g = q.get("cat");
    if (GROUPS.some(function (x) { return x.id === g; })) { state.group = g; }
    var s = q.get("sub");
    if (s && g === "tech") { state.sub = s; }
  }
  function writeUrl() {
    var q = new URLSearchParams(window.location.search);
    q.delete("cat"); q.delete("sub");
    if (state.group !== "all") { q.set("cat", state.group); }
    if (state.sub) { q.set("sub", state.sub); }
    var qs = q.toString();
    history.replaceState(null, "", window.location.pathname + (qs ? "?" + qs : ""));
  }

  function makeChip(label, pressed, onClick) {
    var li = document.createElement("li");
    var b = document.createElement("button");
    b.type = "button"; b.className = "chip"; b.textContent = label;
    b.setAttribute("aria-pressed", String(pressed));
    b.addEventListener("click", onClick);
    li.appendChild(b);
    return li;
  }

  function filtered() {
    return products.filter(function (p) {
      var c = catById[p.category];
      if (!c) { return false; }
      if (state.group !== "all" && c.group !== state.group) { return false; }
      if (state.group === "tech" && state.sub && p.category !== state.sub) { return false; }
      return true;
    });
  }

  function render() {
    // main chips
    groupChips.textContent = "";
    GROUPS.forEach(function (g) {
      groupChips.appendChild(makeChip(g.label, state.group === g.id, function () {
        state.group = g.id; state.sub = null; state.shown = PAGE_SIZE; writeUrl(); render();
      }));
    });

    // tech sub-chips: only when "Tech Accessories" is selected, so watches stay the main view
    subChips.textContent = "";
    subChips.hidden = state.group !== "tech";
    if (state.group === "tech") {
      subChips.appendChild(makeChip("All tech", state.sub === null, function () {
        state.sub = null; state.shown = PAGE_SIZE; writeUrl(); render();
      }));
      categories.filter(function (c) { return c.group === "tech" && products.some(function (p) { return p.category === c.id; }); }).forEach(function (c) {
        subChips.appendChild(makeChip(c.label, state.sub === c.id, function () {
          state.sub = c.id; state.shown = PAGE_SIZE; writeUrl(); render();
        }));
      });
    }

    // product grid
    var list = filtered();
    grid.textContent = "";
    list.slice(0, state.shown).forEach(function (p) {
      grid.appendChild(window.Irmak.productCard(p, catById[p.category], shop));
    });
    countEl.textContent = list.length === 0 ? "" : "Showing " + Math.min(state.shown, list.length) + " of " + list.length + " products";
    document.getElementById("empty").hidden = list.length !== 0;
    moreBtn.hidden = state.shown >= list.length;
    if (window.Irmak && window.Irmak.applyLang) { window.Irmak.applyLang(); }
  }

  moreBtn.addEventListener("click", function () {
    state.shown += PAGE_SIZE;
    render();
  });

  Promise.all([window.Irmak.ready, window.Irmak.loadProducts()]).then(function (r) {
    shop = r[0];
    categories = r[1].categories;
    products = r[1].products;
    categories.forEach(function (c) { catById[c.id] = c; });
    readUrl();
    render();
  }).catch(function (e) { console.warn(e); });
})();
