/* "Cool" layer: live clock, hero spotlight, scroll progress fallback. Purely decorative; the site works without it. */
(function () {
  "use strict";
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Scroll progress bar (CSS scroll-timeline drives it where supported; JS fallback elsewhere).
  var bar = document.createElement("div");
  bar.className = "cool-progress"; bar.setAttribute("aria-hidden", "true");
  document.body.appendChild(bar);
  if (!(window.CSS && CSS.supports && CSS.supports("animation-timeline: scroll()"))) {
    var tick = function () {
      var h = document.documentElement.scrollHeight - window.innerHeight;
      bar.style.transform = "scaleX(" + (h > 0 ? Math.min(1, window.scrollY / h) : 0) + ")";
    };
    window.addEventListener("scroll", tick, { passive: true }); tick();
  }

  // Live shop-local time (Istanbul) in the hero.
  var out = document.querySelector("[data-live-time]");
  if (out) {
    var fmt;
    try { fmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Istanbul", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }); } catch (e) { fmt = null; }
    var paint = function () {
      var p = fmt ? fmt.format(new Date()).split(":") : (function () { var d = new Date(); return [d.getHours(), d.getMinutes(), d.getSeconds()].map(function (n) { return ("0" + n).slice(-2); }); })();
      out.innerHTML = p[0] + '<span class="colon">:</span>' + p[1] + '<span class="colon">:</span>' + p[2];
    };
    paint(); setInterval(paint, 1000);
  }

  // Hero: cursor spotlight (desktop pointers only).
  var hero = document.querySelector(".hero");
  if (hero && !reduce && window.matchMedia("(hover: hover)").matches) {
    var glow = document.createElement("div"); glow.className = "hero__glow"; glow.setAttribute("aria-hidden", "true");
    hero.insertBefore(glow, hero.firstChild);
    hero.addEventListener("pointermove", function (e) {
      var r = hero.getBoundingClientRect();
      glow.style.setProperty("--mx", ((e.clientX - r.left) / r.width * 100) + "%");
      glow.style.setProperty("--my", ((e.clientY - r.top) / r.height * 100) + "%");
    });
  }
})();
