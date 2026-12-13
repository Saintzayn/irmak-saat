/*
 * clocknav.js: the main menu as a watch dial.
 * A small dial button sits in the header. It opens a larger dial with Home (12), Catalog (3), Guide (6)
 * and Contact (9). Choosing an entry swings the hand to it, then the page opens.
 * The links are real <a> elements, so keyboard use, "open in new tab" and no-JS fallback keep working.
 */
(function () {
  "use strict";

  var NS = "http://www.w3.org/2000/svg";
  var STORE = "irmak_hand";
  var SWING_MS = 520;

  var ANGLE = { home: 0, catalog: 90, guide: 180, contact: 270 };

  function pageKey() {
    var p = location.pathname.toLowerCase();
    if (p.indexOf("/guide/") !== -1 || /guide\.html$/.test(p)) { return "guide"; }
    if (/catalog\.html$/.test(p)) { return "catalog"; }
    if (/(contact|hours)\.html$/.test(p)) { return "contact"; }
    if (/admin\.html$/.test(p)) { return null; }
    return "home";
  }

  function keyOfHref(href) {
    if (/catalog\.html/.test(href)) { return "catalog"; }
    if (/guide\.html/.test(href)) { return "guide"; }
    if (/contact\.html/.test(href)) { return "contact"; }
    return "home";
  }

  function ticks(r1, r2, big1, count) {
    var out = "";
    for (var i = 0; i < count; i++) {
      var a = (i * 360 / count) * Math.PI / 180;
      var major = i % (count / 4) === 0;
      var ra = major ? big1 : r1;
      out += '<line x1="' + (100 + Math.sin(a) * ra).toFixed(2) + '" y1="' + (100 - Math.cos(a) * ra).toFixed(2) +
        '" x2="' + (100 + Math.sin(a) * r2).toFixed(2) + '" y2="' + (100 - Math.cos(a) * r2).toFixed(2) +
        '" stroke="' + (major ? "#d4af5a" : "#8fa3bd") + '" stroke-width="' + (major ? 3 : 1.5) + '" stroke-linecap="round"/>';
    }
    return out;
  }

  function init() {
    var header = document.querySelector(".site-header .header-inner");
    var oldNav = document.getElementById("site-nav");
    if (!header || !oldNav) { return; }

    var current = pageKey();
    var links = Array.prototype.slice.call(oldNav.querySelectorAll("a")).filter(function (a) {
      return !/admin\.html/.test(a.getAttribute("href") || ""); // the dial only has four places
    });
    var homeLink = document.createElement("a");
    homeLink.setAttribute("href", (document.documentElement.getAttribute("data-base") || "") + "index.html");
    homeLink.textContent = "Home";
    links.unshift(homeLink);

    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // where the hand was on the previous page (cumulative degrees), so it keeps turning clockwise
    var startAngle = current !== null ? ANGLE[current] : 0;
    var carried = parseFloat(sessionStorage.getItem(STORE));
    var handAngle = isNaN(carried) ? startAngle : carried;
    var mod = function (a) { return ((a % 360) + 360) % 360; };
    if (current !== null && mod(handAngle) !== startAngle) { handAngle = handAngle + mod(startAngle - handAngle); }

    var wrap = document.createElement("div");
    wrap.className = "clocknav";

    // trigger: a small dial whose hand points at the current page
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "clocknav__btn";
    btn.setAttribute("aria-expanded", "false");
    btn.setAttribute("aria-controls", "clocknav-panel");
    btn.innerHTML =
      '<svg viewBox="0 0 200 200" aria-hidden="true" focusable="false">' +
      '<circle cx="100" cy="100" r="94" fill="#0c1b2e" stroke="#d4af5a" stroke-width="9"/>' +
      ticks(70, 84, 62, 12) +
      '<g class="clocknav__mini-hand" style="transform:rotate(' + handAngle + 'deg);transform-origin:100px 100px">' +
      '<line x1="100" y1="108" x2="100" y2="40" stroke="#f3e9cf" stroke-width="9" stroke-linecap="round"/></g>' +
      '<circle cx="100" cy="100" r="10" fill="#d4af5a"/></svg>' +
      '<span class="clocknav__btn-text">Menu</span>';
    wrap.appendChild(btn);

    // panel with the big dial
    var panel = document.createElement("div");
    panel.className = "clocknav__panel";
    panel.id = "clocknav-panel";
    panel.hidden = true;
    var face = document.createElement("div");
    face.className = "clocknav__face";
    face.innerHTML =
      '<svg class="clocknav__svg" viewBox="0 0 200 200" aria-hidden="true" focusable="false">' +
      '<circle cx="100" cy="100" r="97" fill="#10263f" stroke="#d4af5a" stroke-width="5"/>' +
      '<circle cx="100" cy="100" r="88" fill="none" stroke="rgba(212,175,90,.25)" stroke-width="1"/>' +
      ticks(82, 87, 80, 60) +
      '</svg>' +
      '<div class="clocknav__hand" style="transform:rotate(' + handAngle + 'deg)"><span></span></div>' +
      '<span class="clocknav__pin" aria-hidden="true"></span>';
    panel.appendChild(face);

    var nav = document.createElement("nav");
    nav.className = "clocknav__links";
    nav.setAttribute("aria-label", "Main");
    links.forEach(function (a) {
      var key = keyOfHref(a.getAttribute("href") || "");
      a.className = "clocknav__link clocknav__link--" + key;
      a.setAttribute("data-angle", String(ANGLE[key]));
      if (key === current) { a.setAttribute("aria-current", "page"); }
      nav.appendChild(a);
    });
    face.appendChild(nav);
    wrap.appendChild(panel);

    var miniHand = btn.querySelector(".clocknav__mini-hand");
    var bigHand = face.querySelector(".clocknav__hand");

    function setAngle(deg) {
      handAngle = deg;
      bigHand.style.transform = "rotate(" + deg + "deg)";
      miniHand.style.transform = "rotate(" + deg + "deg)";
      try { sessionStorage.setItem(STORE, String(deg)); } catch (e) { /* ignore */ }
    }

    function openPanel(open) {
      panel.hidden = !open;
      btn.setAttribute("aria-expanded", String(open));
      wrap.classList.toggle("is-open", open);
    }
    btn.addEventListener("click", function (e) { e.stopPropagation(); openPanel(panel.hidden); });
    document.addEventListener("click", function (e) { if (!panel.hidden && !wrap.contains(e.target)) { openPanel(false); } });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !panel.hidden) { openPanel(false); btn.focus(); }
    });

    nav.addEventListener("click", function (e) {
      var a = e.target.closest("a");
      if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) { return; }
      var target = parseFloat(a.getAttribute("data-angle"));
      var delta = mod(target - handAngle);
      a.classList.add("is-target");
      if (reduce) { setAngle(handAngle + delta); return; }
      e.preventDefault();
      if (delta === 0) { delta = 360; }          // same page: one full turn, then reload it
      setAngle(handAngle + delta);
      window.setTimeout(function () { window.location.href = a.href; }, SWING_MS);
    });

    // put the dial where the old menu button was; the old markup stays hidden
    var actions = header.querySelector(".header-actions");
    (actions || header).appendChild(wrap);
    document.querySelector(".site-header").classList.add("has-clocknav");
    oldNav.hidden = true;
  }

  if (document.readyState === "loading") { document.addEventListener("DOMContentLoaded", init); }
  else { init(); }
})();
