/*
 * home.js: featured products, tech accessories strip and guide teasers on the home page,
 * plus the guide list on guide.html. Everything is read from the JSON data files.
 */
(function () {
  "use strict";

  function guideCard(post, base) {
    var a = document.createElement("a");
    a.className = "card guide-card";
    a.href = base + post.url;

    var media = document.createElement("div");
    media.className = "card__media";
    var img = document.createElement("img");
    img.src = base + post.image; img.alt = ""; img.width = 800; img.height = 400; img.loading = "lazy";
    media.appendChild(img);

    var body = document.createElement("div");
    body.className = "card__body";
    var h = document.createElement("h3"); h.textContent = post.title;
    var s = document.createElement("p"); s.textContent = post.summary;
    var more = document.createElement("span"); more.className = "more"; more.textContent = "Read more →";
    body.appendChild(h); body.appendChild(s); body.appendChild(more);
    a.appendChild(media); a.appendChild(body);
    return a;
  }

  function byDateDesc(a, b) { return a.date < b.date ? 1 : -1; }

  var featured = document.getElementById("featured-grid");
  var strip = document.getElementById("tech-chips");
  var teasers = document.getElementById("guide-teasers");
  var guideList = document.getElementById("guide-list");
  if (!featured && !teasers && !guideList) { return; }

  var needsProducts = !!(featured || strip);
  Promise.all([
    window.Irmak.ready,
    needsProducts ? window.Irmak.loadProducts() : Promise.resolve(null),
    (teasers || guideList) ? window.Irmak.fetchJson("posts.json") : Promise.resolve(null)
  ]).then(function (r) {
    var shop = r[0], prod = r[1], posts = r[2];
    var base = window.Irmak.base;

    if (prod) {
      var catById = {};
      prod.categories.forEach(function (c) { catById[c.id] = c; });
      if (featured) {
        prod.products.filter(function (p) { return p.featured; }).slice(0, 3).forEach(function (p) {
          featured.appendChild(window.Irmak.productCard(p, catById[p.category], shop));
        });
      }
      if (strip) {
        prod.categories.filter(function (c) { return c.group === "tech" && prod.products.some(function (p) { return p.category === c.id; }); }).forEach(function (c) {
          var li = document.createElement("li");
          var a = document.createElement("a");
          a.className = "chip"; a.href = base + "catalog.html?cat=tech&sub=" + c.id; a.textContent = c.label;
          li.appendChild(a); strip.appendChild(li);
        });
      }
    }
    if (posts) {
      var sorted = posts.slice().sort(byDateDesc);
      if (teasers) { sorted.slice(0, 2).forEach(function (p) { teasers.appendChild(guideCard(p, base)); }); }
      if (guideList) { sorted.forEach(function (p) { guideList.appendChild(guideCard(p, base)); }); }
    }
    if (window.Irmak && window.Irmak.applyLang) { window.Irmak.applyLang(); }
  }).catch(function (e) { console.warn(e); });
})();
