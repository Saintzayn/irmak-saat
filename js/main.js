/*
 * main.js: loads the JSON data, then drives the parts every page shares:
 * announcement banner (FR-09), live open/closed status (FR-03), directions (FR-04),
 * WhatsApp links (FR-06) and the contact / hours blocks (FR-07).
 *
 * Testing tip: add ?now=2027-05-17T12:00 to any page address to pretend it is that
 * date and time in the shop's time zone (see README, "Testing").
 */
(function () {
  "use strict";

  var BASE = document.documentElement.getAttribute("data-base") || "";
  var DEMO_NOW = new URLSearchParams(window.location.search).get("now");
  var Model = window.IrmakModel;

  function fetchJson(file) {
    return fetch(BASE + "data/" + file).then(function (r) {
      if (!r.ok) { throw new Error(file + ": HTTP " + r.status); }
      return r.json();
    });
  }

  /* Shared object other page scripts use. */
  var Irmak = window.Irmak = { base: BASE, fetchJson: fetchJson };

  Irmak.ready = Promise.all([
    fetchJson("shop.json"), fetchJson("working-hours.json"), fetchJson("announcements.json")
  ]).then(function (d) {
    Irmak.shop = new Model.Shop(d[0], d[1], d[2]);
    return Irmak.shop;
  });

  Irmak.whatsappMessage = function (about) {
    return about ? "Hello! I would like to ask about: " + about : "Hello! I found your website and would like some information.";
  };

  /* Product card used on the home page and in the catalog (FR-01, FR-06). */
  Irmak.productCard = function (product, category, shop) {
    var card = document.createElement("article");
    card.className = "card product-card";

    var media = document.createElement("div");
    media.className = "card__media";
    var img = document.createElement("img");
    img.src = BASE + (product.photoUrl || category.image);
    img.alt = product.name + " (" + category.alt + ")";
    img.width = 400; img.height = 300; img.loading = "lazy";
    media.appendChild(img);

    var body = document.createElement("div");
    body.className = "card__body";
    var tag = document.createElement("span");
    tag.className = "tag"; tag.textContent = category.label;
    var h = document.createElement("h3");
    h.textContent = product.name;
    var p = document.createElement("p");
    p.textContent = product.description;
    var a = document.createElement("a");
    a.className = "btn btn--wa btn--small";
    a.href = shop.whatsappUrl(Irmak.whatsappMessage(product.name));
    a.target = "_blank"; a.rel = "noopener";
    a.textContent = "Ask via WhatsApp";
    a.setAttribute("aria-label", "Ask via WhatsApp about " + product.name);

    body.appendChild(tag); body.appendChild(h); body.appendChild(p); body.appendChild(a);
    card.appendChild(media); card.appendChild(body);
    return card;
  };

  /* ---------------------------------------------------------- navigation */
  function setupMenu() {
    var btn = document.querySelector(".menu-toggle");
    var nav = document.getElementById("site-nav");
    if (!btn || !nav) { return; }
    btn.addEventListener("click", function () {
      var open = nav.classList.toggle("is-open");
      btn.setAttribute("aria-expanded", String(open));
    });
  }

  /* ---------------------------------------------------------- banner (FR-09) */
  function renderBanner(shop) {
    var old = document.querySelector(".announcement");
    if (old) { old.remove(); }
    var a = shop.currentAnnouncement(shop.now(DEMO_NOW).dateStr);
    if (!a) { return; }
    var bar = document.createElement("div");
    bar.className = "announcement";
    bar.setAttribute("role", "region");
    bar.setAttribute("aria-label", "Announcement");
    bar.textContent = a.message;
    document.body.insertBefore(bar, document.body.firstChild);
  }

  /* ---------------------------------------------------------- status (FR-03) */
  function renderStatus(shop) {
    var status = shop.calculateStatus(shop.now(DEMO_NOW));
    document.querySelectorAll("[data-status]").forEach(function (el) {
      var textEl = el.querySelector(".status__text");
      if (textEl.textContent !== status.text) { textEl.textContent = status.text; }
      el.classList.toggle("status--open", status.state === "open");
    });
    // highlight today's row in the weekly table
    var today = shop.now(DEMO_NOW).day;
    document.querySelectorAll("[data-day]").forEach(function (row) {
      row.classList.toggle("is-today", Number(row.getAttribute("data-day")) === today);
    });
  }

  /* ---------------------------------------------------------- static fields (FR-07) */
  function fillFields(shop) {
    document.querySelectorAll("[data-shop]").forEach(function (el) {
      var value = shop[el.getAttribute("data-shop")];
      if (value != null) { el.textContent = value; }
    });
    document.querySelectorAll("[data-tel]").forEach(function (el) { el.href = "tel:" + shop.phoneTel; });
    document.querySelectorAll("[data-directions]").forEach(function (el) {
      el.href = shop.directionsUrl(); el.target = "_blank"; el.rel = "noopener";
    });
    document.querySelectorAll("[data-whatsapp]").forEach(function (el) {
      el.href = shop.whatsappUrl(Irmak.whatsappMessage(el.getAttribute("data-about")));
      el.target = "_blank"; el.rel = "noopener";
    });
    document.querySelectorAll("[data-hours-summary]").forEach(function (ul) {
      ul.textContent = "";
      shop.hoursSummary().forEach(function (g) {
        var li = document.createElement("li");
        li.textContent = g.label + ": " + g.value;
        ul.appendChild(li);
      });
    });
    document.querySelectorAll("[data-hours-table]").forEach(function (tbody) {
      tbody.textContent = "";
      [1, 2, 3, 4, 5, 6, 0].forEach(function (d) {
        var wh = shop.hoursFor(d);
        var tr = document.createElement("tr");
        tr.setAttribute("data-day", d);
        var th = document.createElement("th"); th.scope = "row"; th.textContent = Model.DAY_NAMES[d];
        var td = document.createElement("td");
        td.textContent = wh.isDayOff ? "Closed" : wh.opening + " – " + wh.closing;
        tr.appendChild(th); tr.appendChild(td); tbody.appendChild(tr);
      });
    });
    var map = document.querySelector("[data-map]");
    if (map && shop.mapQuery) {
      var src = (shop.latitude != null && shop.longitude != null) ? shop.latitude + "," + shop.longitude : shop.mapQuery;
      var frame = document.createElement("iframe");
      frame.title = "Map showing the location of " + shop.name;
      frame.loading = "lazy";
      frame.src = "https://www.google.com/maps?q=" + encodeURIComponent(src) + "&output=embed";
      map.textContent = ""; map.appendChild(frame);
    }
  }

  document.addEventListener("DOMContentLoaded", setupMenu);

  Irmak.ready.then(function (shop) {
    fillFields(shop);
    renderBanner(shop);
    renderStatus(shop);
    // "Re-evaluated every 60 seconds" (state diagram, Section 7.3)
    window.setInterval(function () { renderBanner(shop); renderStatus(shop); }, 60000);
  }).catch(function (err) {
    console.warn("Could not load site data. Open the site through a web server, not file://.", err);
  });
})();
