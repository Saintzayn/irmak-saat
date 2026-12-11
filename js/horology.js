/*
 * horology.js: watchmaking-inspired interactive enhancements faithful to the report.
 * 1) Live Hero Watch Upgrade: date window, Quartz vs Automatic (8-beat sweep + open-heart balance wheel), Lume mode.
 * 2) Working Hours 24h Watch-Bezel Dial & Countdown (hours.html, FR-03, ?now= compatible).
 * 3) Interactive Watch & Strap Style Previewer with one-tap WhatsApp inquiry (choosing-a-watch-strap.html & catalog Straps view).
 * 4) Chronograph Reading-Progress Bezel & Back-to-Top Crown (guide articles, FR-05).
 */
(function () {
  "use strict";

  var REDUCE_MOTION = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var DEMO_NOW = new URLSearchParams(window.location.search).get("now");

  function getLang() {
    return (document.documentElement.lang === "tr" || localStorage.getItem("irmak_lang") === "tr") ? "tr" : "en";
  }

  function txt(tr, en) {
    return getLang() === "tr" ? tr : en;
  }

  /* =========================================================================
     1. ENHANCED HERO WATCH (Date Window + Automatic/Quartz + Lume Mode)
     ========================================================================= */
  function initHeroWatch() {
    var existing = document.querySelector(".hero__clock, .hero__art");
    if (!existing) { return; }

    var stage = document.createElement("div");
    stage.className = "hero-watch-stage";

    var mode = "automatic"; // "automatic" | "quartz"
    var lumeOn = false;

    var ns = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(ns, "svg");
    svg.setAttribute("class", "hero__art hero__clock hero-watch-svg");
    svg.setAttribute("viewBox", "0 0 480 420");
    svg.setAttribute("width", "480");
    svg.setAttribute("height", "420");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", "Interactive analog wrist watch showing live time");

    // Generate 60 minute ticks + 12 luminous hour indices
    var tickMarkup = "";
    for (var i = 0; i < 60; i++) {
      var angle = (i * 6) * Math.PI / 180;
      var isHour = i % 5 === 0;
      var isThree = i === 15; // Date window sits at 3 o'clock
      if (isThree) { continue; }
      var rOuter = 88;
      var rInner = isHour ? 74 : 83;
      var x1 = (240 + Math.sin(angle) * rInner).toFixed(2);
      var y1 = (210 - Math.cos(angle) * rInner).toFixed(2);
      var x2 = (240 + Math.sin(angle) * rOuter).toFixed(2);
      var y2 = (210 - Math.cos(angle) * rOuter).toFixed(2);
      tickMarkup += '<line class="' + (isHour ? "hw-index" : "hw-tick") + '" x1="' + x1 + '" y1="' + y1 +
        '" x2="' + x2 + '" y2="' + y2 + '" stroke="' + (isHour ? "#f3e9cf" : "rgba(243,233,207,.45)") +
        '" stroke-width="' + (isHour ? "4.2" : "1.4") + '" stroke-linecap="round"/>';
    }

    // Generate small brass escapement gear teeth around open-heart center (210, 246)
    var gearPath = "";
    for (var g = 0; g < 10; g++) {
      var ga = (g * 36) * Math.PI / 180;
      var gx1 = (210 + Math.sin(ga) * 9).toFixed(2);
      var gy1 = (246 - Math.cos(ga) * 9).toFixed(2);
      var gx2 = (210 + Math.sin(ga) * 14.5).toFixed(2);
      var gy2 = (246 - Math.cos(ga) * 14.5).toFixed(2);
      gearPath += '<line x1="' + gx1 + '" y1="' + gy1 + '" x2="' + gx2 + '" y2="' + gy2 + '" stroke="#d4af5a" stroke-width="2.4" stroke-linecap="round"/>';
    }

    var todayDate = new Date().getDate();

    svg.innerHTML =
      '<defs>' +
        '<radialGradient id="hwDialGrad" cx="42%" cy="35%" r="65%">' +
          '<stop offset="0%" stop-color="#193b66"/>' +
          '<stop offset="100%" stop-color="#091627"/>' +
        '</radialGradient>' +
        '<linearGradient id="hwGoldGrad" x1="0%" y1="0%" x2="100%" y2="100%">' +
          '<stop offset="0%" stop-color="#f2d68d"/>' +
          '<stop offset="50%" stop-color="#d4af5a"/>' +
          '<stop offset="100%" stop-color="#9e7828"/>' +
        '</linearGradient>' +
        '<filter id="hwLumeGlow" filterUnits="userSpaceOnUse" x="100" y="70" width="280" height="280">' +
          '<feGaussianBlur stdDeviation="3.2" result="blur"/>' +
          '<feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>' +
        '</filter>' +
      '</defs>' +
      // Ambient horology halo
      '<circle cx="240" cy="210" r="176" fill="#1b4272" opacity=".38"/>' +
      '<circle cx="240" cy="210" r="146" fill="none" stroke="rgba(212,175,90,.24)" stroke-width="1.8" stroke-dasharray="3 7"/>' +
      // Leather strap top & bottom with stitching
      '<rect x="194" y="16" width="92" height="106" rx="14" fill="#233750" stroke="url(#hwGoldGrad)" stroke-width="4.5"/>' +
      '<line x1="205" y1="28" x2="205" y2="106" stroke="rgba(243,233,207,.35)" stroke-width="2" stroke-dasharray="5 5"/>' +
      '<line x1="275" y1="28" x2="275" y2="106" stroke="rgba(243,233,207,.35)" stroke-width="2" stroke-dasharray="5 5"/>' +
      '<rect x="194" y="298" width="92" height="106" rx="14" fill="#233750" stroke="url(#hwGoldGrad)" stroke-width="4.5"/>' +
      '<line x1="205" y1="314" x2="205" y2="392" stroke="rgba(243,233,207,.35)" stroke-width="2" stroke-dasharray="5 5"/>' +
      '<line x1="275" y1="314" x2="275" y2="392" stroke="rgba(243,233,207,.35)" stroke-width="2" stroke-dasharray="5 5"/>' +
      // Watch lugs
      '<path d="M180 112 L198 112 L194 146 L176 138 Z" fill="url(#hwGoldGrad)"/>' +
      '<path d="M300 112 L282 112 L286 146 L304 138 Z" fill="url(#hwGoldGrad)"/>' +
      '<path d="M180 308 L198 308 L194 274 L176 282 Z" fill="url(#hwGoldGrad)"/>' +
      '<path d="M300 308 L282 308 L286 274 L304 282 Z" fill="url(#hwGoldGrad)"/>' +
      // Interactive Crown at 3 o'clock
      '<g id="hw-crown" class="hw-crown" role="button" tabindex="0" aria-label="Toggle watch movement">' +
        '<rect x="342" y="195" width="18" height="30" rx="5" fill="url(#hwGoldGrad)" stroke="#7d5d17" stroke-width="1.5"/>' +
        '<line x1="347" y1="199" x2="347" y2="221" stroke="#7d5d17" stroke-width="1.4"/>' +
        '<line x1="352" y1="199" x2="352" y2="221" stroke="#7d5d17" stroke-width="1.4"/>' +
        '<line x1="357" y1="199" x2="357" y2="221" stroke="#7d5d17" stroke-width="1.4"/>' +
      '</g>' +
      // Watch Bezel & Case
      '<circle cx="240" cy="210" r="106" fill="url(#hwGoldGrad)"/>' +
      '<circle cx="240" cy="210" r="97" fill="url(#hwDialGrad)" stroke="#0c1b2e" stroke-width="2.5"/>' +
      '<circle cx="240" cy="210" r="91" fill="none" stroke="rgba(212,175,90,.28)" stroke-width="1"/>' +
      // Brand wordmark on dial
      '<text x="240" y="168" text-anchor="middle" fill="#e2c17a" font-family="Georgia, serif" font-size="11" font-weight="700" letter-spacing="2">IRMAK</text>' +
      '<text id="hw-caliber-label" x="240" y="180" text-anchor="middle" fill="rgba(243,233,207,.62)" font-family="sans-serif" font-size="6.8" letter-spacing="1.8">AUTOMATIC</text>' +
      // Open-heart mechanical escapement window (visible in Automatic mode)
      '<g id="hw-openheart" class="hw-openheart">' +
        '<circle cx="210" cy="246" r="22" fill="#07111e" stroke="#d4af5a" stroke-width="2.2"/>' +
        '<g id="hw-gear" style="transform-origin:210px 246px">' + gearPath + '<circle cx="210" cy="246" r="8.5" fill="none" stroke="#b8913c" stroke-width="2"/></g>' +
        '<g id="hw-balance" style="transform-origin:210px 246px">' +
          '<circle cx="210" cy="246" r="16" fill="none" stroke="#f2d68d" stroke-width="2.2"/>' +
          '<line x1="194" y1="246" x2="226" y2="246" stroke="#d4af5a" stroke-width="1.8"/>' +
        '</g>' +
        '<circle cx="210" cy="246" r="3.4" fill="#e11d48" stroke="#f2d68d" stroke-width="1"/>' +
      '</g>' +
      // Date window at 3 o'clock
      '<rect x="300" y="200" width="22" height="20" rx="3.5" fill="#f8f5ec" stroke="#d4af5a" stroke-width="1.8"/>' +
      '<text id="hw-date-num" x="311" y="214.2" text-anchor="middle" fill="#0c1b2e" font-family="sans-serif" font-size="11.5" font-weight="700">' + todayDate + '</text>' +
      // Ticks & Indices
      tickMarkup +
      // Hands
      '<g id="hw-hands">' +
        '<line id="hw-hour" class="hw-hand-lume" x1="240" y1="216" x2="240" y2="160" stroke="#d4af5a" stroke-width="7.4" stroke-linecap="round"/>' +
        '<line id="hw-min" class="hw-hand-lume" x1="240" y1="218" x2="240" y2="136" stroke="#f3e9cf" stroke-width="5" stroke-linecap="round"/>' +
        '<g id="hw-sec" style="transform-origin:240px 210px">' +
          '<line x1="240" y1="230" x2="240" y2="128" stroke="#e2c17a" stroke-width="2.1" stroke-linecap="round"/>' +
          '<circle class="hw-sec-pip" cx="240" cy="144" r="3.2" fill="#f3e9cf"/>' +
        '</g>' +
        '<circle cx="240" cy="210" r="6" fill="#d4af5a" stroke="#0c1b2e" stroke-width="1.5"/>' +
      '</g>';

    // Compact controls bar right below the watch
    var controls = document.createElement("div");
    controls.className = "hw-controls";
    controls.innerHTML =
      '<button type="button" class="hw-pill is-active" data-hw-mode="automatic" aria-pressed="true"></button>' +
      '<button type="button" class="hw-pill" data-hw-mode="quartz" aria-pressed="false"></button>' +
      '<button type="button" class="hw-pill hw-pill--lume" data-hw-lume aria-pressed="false"></button>';

    stage.appendChild(svg);
    stage.appendChild(controls);
    existing.parentNode.replaceChild(stage, existing);

    var hHand = svg.querySelector("#hw-hour");
    var mHand = svg.querySelector("#hw-min");
    var sHand = svg.querySelector("#hw-sec");
    var dateText = svg.querySelector("#hw-date-num");
    var openHeart = svg.querySelector("#hw-openheart");
    var balance = svg.querySelector("#hw-balance");
    var gear = svg.querySelector("#hw-gear");
    var caliberLabel = svg.querySelector("#hw-caliber-label");
    var crown = svg.querySelector("#hw-crown");

    function updateControlLabels() {
      var autoBtn = controls.querySelector('[data-hw-mode="automatic"]');
      var quartzBtn = controls.querySelector('[data-hw-mode="quartz"]');
      var lumeBtn = controls.querySelector("[data-hw-lume]");
      autoBtn.textContent = txt("⚙ Otomatik", "⚙ Automatic");
      quartzBtn.textContent = txt("⚡ Quartz", "⚡ Quartz");
      lumeBtn.textContent = lumeOn ? txt("✦ Fosfor: Açık", "✦ Lume: On") : txt("✦ Fosfor", "✦ Lume");
      svg.setAttribute("aria-label", txt("Canlı saati gösteren interaktif analog kol saati", "Interactive analog wrist watch showing live time"));
    }

    function setMode(nextMode) {
      mode = nextMode;
      openHeart.classList.toggle("is-hidden", mode !== "automatic");
      caliberLabel.textContent = mode === "automatic" ? "AUTOMATIC" : "QUARTZ";
      controls.querySelectorAll("[data-hw-mode]").forEach(function (b) {
        var active = b.getAttribute("data-hw-mode") === mode;
        b.classList.toggle("is-active", active);
        b.setAttribute("aria-pressed", String(active));
      });
    }

    function toggleLume() {
      lumeOn = !lumeOn;
      stage.classList.toggle("is-lume", lumeOn);
      var lumeBtn = controls.querySelector("[data-hw-lume]");
      lumeBtn.classList.toggle("is-active", lumeOn);
      lumeBtn.setAttribute("aria-pressed", String(lumeOn));
      updateControlLabels();
    }

    controls.addEventListener("click", function (e) {
      var mBtn = e.target.closest("[data-hw-mode]");
      if (mBtn) { setMode(mBtn.getAttribute("data-hw-mode")); return; }
      if (e.target.closest("[data-hw-lume]")) { toggleLume(); }
    });
    crown.addEventListener("click", function () {
      setMode(mode === "automatic" ? "quartz" : "automatic");
    });
    crown.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        setMode(mode === "automatic" ? "quartz" : "automatic");
      }
    });

    function renderFrame(ts) {
      var now = new Date();
      var ms = now.getMilliseconds();
      var secRaw = now.getSeconds();
      // Automatic: 8 beats/sec (28,800 vph) smooth sweep; Quartz: crisp 1-second tick
      var sec = (mode === "automatic" && !REDUCE_MOTION)
        ? secRaw + Math.floor(ms / 125) * 0.125
        : secRaw;
      var min = now.getMinutes() + secRaw / 60;
      var hr = (now.getHours() % 12) + min / 60;

      hHand.setAttribute("transform", "rotate(" + (hr * 30).toFixed(2) + " 240 210)");
      mHand.setAttribute("transform", "rotate(" + (min * 6).toFixed(2) + " 240 210)");
      sHand.style.transform = "rotate(" + (sec * 6).toFixed(2) + "deg)";
      if (dateText.textContent !== String(now.getDate())) {
        dateText.textContent = String(now.getDate());
      }

      if (mode === "automatic" && !REDUCE_MOTION) {
        // Oscillating balance wheel (4 Hz visual swing) & steady escape gear turn
        var swing = Math.sin((ts || Date.now()) * 0.015) * 42;
        var gearRot = ((ts || Date.now()) * 0.035) % 360;
        balance.style.transform = "rotate(" + swing.toFixed(1) + "deg)";
        gear.style.transform = "rotate(" + gearRot.toFixed(1) + "deg)";
      }

      if (!REDUCE_MOTION) {
        window.requestAnimationFrame(renderFrame);
      }
    }

    updateControlLabels();
    setMode("automatic");
    if (REDUCE_MOTION) {
      renderFrame(0);
      window.setInterval(function () { renderFrame(0); }, 1000);
    } else {
      window.requestAnimationFrame(renderFrame);
    }

    document.addEventListener("irmak:langchange", updateControlLabels);
  }

  /* =========================================================================
     2. WORKING HOURS 24H WATCH-BEZEL DIAL & LIVE COUNTDOWN (hours.html)
     ========================================================================= */
  function toMins(hhmm) {
    if (!hhmm) { return 0; }
    var p = hhmm.split(":").map(Number);
    return p[0] * 60 + p[1];
  }

  function formatDuration(totalMins) {
    var m = Math.max(0, Math.round(totalMins));
    var h = Math.floor(m / 60);
    var rem = m % 60;
    if (getLang() === "tr") {
      if (h > 0 && rem > 0) { return h + " sa " + rem + " dk"; }
      if (h > 0) { return h + " saat"; }
      return rem + " dk";
    }
    if (h > 0 && rem > 0) { return h + "h " + rem + "m"; }
    if (h > 0) { return h + "h"; }
    return rem + "m";
  }

  function polarPoint(cx, cy, r, deg) {
    var rad = (deg - 90) * Math.PI / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  }

  function describeArc(cx, cy, r, startDeg, endDeg) {
    var start = polarPoint(cx, cy, r, endDeg);
    var end = polarPoint(cx, cy, r, startDeg);
    var largeArc = (endDeg - startDeg) <= 180 ? "0" : "1";
    return "M " + start.x.toFixed(2) + " " + start.y.toFixed(2) +
      " A " + r + " " + r + " 0 " + largeArc + " 0 " + end.x.toFixed(2) + " " + end.y.toFixed(2);
  }

  function initHoursBezel(shop) {
    var hoursTable = document.querySelector("[data-hours-table]");
    if (!hoursTable || !shop) { return; }

    var mountBefore = document.querySelector("main .two-col");
    if (!mountBefore) { return; }

    var card = document.createElement("section");
    card.className = "panel hours-bezel-card";
    card.setAttribute("aria-label", "Daily working hours watch dial");
    mountBefore.parentNode.insertBefore(card, mountBefore);

    function renderBezel() {
      var clock = shop.now(DEMO_NOW);
      var status = shop.calculateStatus(clock);
      var todayWh = shop.hoursFor(clock.day);
      var isClosure = status.state === "closure";
      var isOpen = status.state === "open";

      var hh = String(Math.floor(clock.minutes / 60)).padStart(2, "0");
      var mm = String(clock.minutes % 60).padStart(2, "0");
      var nowDeg = (clock.minutes / 1440) * 360;
      var nowPos = polarPoint(100, 100, 74, nowDeg);

      // Build gold arc for today's working hours (if open day & not holiday closure)
      var arcMarkup = "";
      if (!isClosure && !todayWh.isDayOff) {
        var sDeg = (toMins(todayWh.opening) / 1440) * 360;
        var eDeg = (toMins(todayWh.closing) / 1440) * 360;
        arcMarkup = '<path d="' + describeArc(100, 100, 74, sDeg, eDeg) +
          '" fill="none" stroke="' + (isOpen ? "#d4af5a" : "#8fa3bd") + '" stroke-width="11" stroke-linecap="round"/>';
      }

      // 24 hour bezel tick marks
      var bezelTicks = "";
      for (var t = 0; t < 24; t++) {
        var td = t * 15;
        var major = t % 6 === 0;
        var p1 = polarPoint(100, 100, major ? 58 : 62, td);
        var p2 = polarPoint(100, 100, 66, td);
        bezelTicks += '<line x1="' + p1.x.toFixed(1) + '" y1="' + p1.y.toFixed(1) +
          '" x2="' + p2.x.toFixed(1) + '" y2="' + p2.y.toFixed(1) +
          '" stroke="' + (major ? "#d4af5a" : "rgba(243,233,207,.38)") + '" stroke-width="' + (major ? "2.4" : "1.2") + '"/>';
      }

      // Compute human-friendly countdown text
      var headline = "";
      var subline = "";
      if (isClosure) {
        headline = txt("Tatil nedeniyle bugün kapalıyız", "Closed today for holiday announcement");
        subline = txt("Yeniden açılış tarihi üstteki durum çubuğunda belirtilmiştir.", "See reopening date in the status bar above.");
      } else if (isOpen) {
        var leftMins = toMins(todayWh.closing) - clock.minutes;
        headline = txt("Kapanışa " + formatDuration(leftMins) + " kaldı", "Closes in " + formatDuration(leftMins));
        subline = txt("Bugünkü mesai: " + todayWh.opening + " – " + todayWh.closing, "Today's hours: " + todayWh.opening + " – " + todayWh.closing);
      } else if (!todayWh.isDayOff && clock.minutes < toMins(todayWh.opening)) {
        var untilOpen = toMins(todayWh.opening) - clock.minutes;
        headline = txt("Açılışa " + formatDuration(untilOpen) + " kaldı", "Opens in " + formatDuration(untilOpen));
        subline = txt("Bugünkü mesai: " + todayWh.opening + " – " + todayWh.closing, "Today's hours: " + todayWh.opening + " – " + todayWh.closing);
      } else {
        headline = todayWh.isDayOff
          ? txt("Bugün haftalık tatil günü", "Weekly day off today")
          : txt("Bugünkü mesai sona erdi", "Today's business hours have ended");
        subline = txt("Kataloğu 7/24 inceleyebilir veya WhatsApp'tan yazabilirsiniz.", "Browse the catalog 24/7 or message us on WhatsApp.");
      }

      card.innerHTML =
        '<div class="bezel-dial-wrap">' +
          '<svg class="bezel-dial-svg" viewBox="0 0 200 200" width="144" height="144" role="img" aria-label="' + txt("24 saatlik çalışma saati kadranı", "24-hour working schedule bezel dial") + '">' +
            '<circle cx="100" cy="100" r="92" fill="#0c1b2e" stroke="#d4af5a" stroke-width="3.5"/>' +
            '<circle cx="100" cy="100" r="74" fill="none" stroke="rgba(255,255,255,.14)" stroke-width="11"/>' +
            arcMarkup +
            bezelTicks +
            '<text x="100" y="45" text-anchor="middle" fill="#b9c5d6" font-size="9" font-weight="700">00</text>' +
            '<text x="153" y="103" text-anchor="middle" fill="#b9c5d6" font-size="9" font-weight="700">06</text>' +
            '<text x="100" y="162" text-anchor="middle" fill="#b9c5d6" font-size="9" font-weight="700">12</text>' +
            '<text x="47" y="103" text-anchor="middle" fill="#b9c5d6" font-size="9" font-weight="700">18</text>' +
            '<circle cx="' + nowPos.x.toFixed(1) + '" cy="' + nowPos.y.toFixed(1) + '" r="7" fill="' + (isOpen ? "#22c55e" : "#f8fafc") + '" stroke="#0c1b2e" stroke-width="2.5"/>' +
            '<text x="100" y="103" text-anchor="middle" fill="#ffffff" font-family="Georgia, serif" font-size="22" font-weight="700">' + hh + ':' + mm + '</text>' +
            '<text x="100" y="119" text-anchor="middle" fill="#d4af5a" font-size="8.5" font-weight="700" letter-spacing="1">' + txt("MAĞAZA SAATİ", "SHOP TIME") + '</text>' +
          '</svg>' +
        '</div>' +
        '<div class="bezel-dial-info">' +
          '<span class="bezel-kicker">' + txt("24 Saatlik Mesai Kadranı", "24-Hour Schedule Bezel") + '</span>' +
          '<h2>' + headline + '</h2>' +
          '<p class="meta" style="margin-bottom:.6rem">' + subline + '</p>' +
          '<div class="bezel-legend">' +
            '<span><i class="bezel-swatch bezel-swatch--open"></i>' + txt("Açık saat aralığı", "Open hours arc") + '</span>' +
            '<span><i class="bezel-swatch bezel-swatch--now"></i>' + txt("Şu anki saat", "Current time") + '</span>' +
          '</div>' +
        '</div>';
    }

    renderBezel();
    window.setInterval(renderBezel, 60000);
    document.addEventListener("irmak:langchange", renderBezel);
  }

  /* =========================================================================
     3. INTERACTIVE WATCH & STRAP MATCHER (Strap Guide + Catalog Straps View)
     ========================================================================= */
  var STRAP_OPTIONS = [
    { id: "brown-leather", tr: "Kahverengi Deri", en: "Brown Leather", fill: "#6b3e26", stitch: "#e7c9a9", kind: "leather" },
    { id: "tan-leather",   tr: "Taba Deri",       en: "Tan Leather",   fill: "#a96832", stitch: "#f6e5c7", kind: "leather" },
    { id: "black-silicone",tr: "Siyah Silikon",   en: "Black Silicone",fill: "#1f2937", stitch: "#374151", kind: "silicone" },
    { id: "steel-mesh",    tr: "Çelik Hasır",     en: "Steel Mesh",    fill: "#b8c2cc", stitch: "#7c8794", kind: "mesh" },
    { id: "nato-navy",     tr: "NATO Kumaş",      en: "NATO Nylon",    fill: "#16324f", stitch: "#d4af5a", kind: "nato" }
  ];

  var CASE_OPTIONS = [
    { id: "steel", tr: "Çelik",     en: "Steel",     stroke: "#c4cdd5", dark: "#7e8a97" },
    { id: "gold",  tr: "Altın",     en: "Gold",      stroke: "#d4af5a", dark: "#967223" },
    { id: "rose",  tr: "Rose Gold", en: "Rose Gold", stroke: "#d99b82", dark: "#9c624d" }
  ];

  var DIAL_OPTIONS = [
    { id: "navy",  tr: "Lacivert", en: "Navy",  fill: "#0f2540", mark: "#f3e9cf" },
    { id: "white", tr: "Beyaz",    en: "White", fill: "#faf8f2", mark: "#1c2430" },
    { id: "black", tr: "Siyah",    en: "Black", fill: "#141820", mark: "#e5e7eb" }
  ];

  var LUG_WIDTHS = [18, 20, 22];

  function buildStrapPreviewSvg(strap, watchCase, dial, lugMm) {
    // Scale strap visual width subtly by lug width (18->56, 20->64, 22->72)
    var sw = lugMm === 18 ? 56 : lugMm === 22 ? 72 : 64;
    var sx = 120 - sw / 2;

    var strapDetails = "";
    if (strap.kind === "leather") {
      strapDetails =
        '<line x1="' + (sx + 7) + '" y1="18" x2="' + (sx + 7) + '" y2="82" stroke="' + strap.stitch + '" stroke-width="1.6" stroke-dasharray="4 4"/>' +
        '<line x1="' + (sx + sw - 7) + '" y1="18" x2="' + (sx + sw - 7) + '" y2="82" stroke="' + strap.stitch + '" stroke-width="1.6" stroke-dasharray="4 4"/>' +
        '<line x1="' + (sx + 7) + '" y1="218" x2="' + (sx + 7) + '" y2="282" stroke="' + strap.stitch + '" stroke-width="1.6" stroke-dasharray="4 4"/>' +
        '<line x1="' + (sx + sw - 7) + '" y1="218" x2="' + (sx + sw - 7) + '" y2="282" stroke="' + strap.stitch + '" stroke-width="1.6" stroke-dasharray="4 4"/>';
    } else if (strap.kind === "mesh") {
      for (var my = 18; my <= 80; my += 6) {
        strapDetails += '<line x1="' + (sx + 2) + '" y1="' + my + '" x2="' + (sx + sw - 2) + '" y2="' + my + '" stroke="' + strap.stitch + '" stroke-width="1" stroke-dasharray="3 2"/>';
      }
      for (var my2 = 220; my2 <= 282; my2 += 6) {
        strapDetails += '<line x1="' + (sx + 2) + '" y1="' + my2 + '" x2="' + (sx + sw - 2) + '" y2="' + my2 + '" stroke="' + strap.stitch + '" stroke-width="1" stroke-dasharray="3 2"/>';
      }
    } else if (strap.kind === "silicone") {
      strapDetails =
        '<rect x="' + (sx + 10) + '" y="24" width="' + (sw - 20) + '" height="54" rx="4" fill="rgba(255,255,255,.06)"/>' +
        '<rect x="' + (sx + 10) + '" y="222" width="' + (sw - 20) + '" height="54" rx="4" fill="rgba(255,255,255,.06)"/>' +
        '<circle cx="120" cy="242" r="2.6" fill="#0f172a"/><circle cx="120" cy="256" r="2.6" fill="#0f172a"/><circle cx="120" cy="270" r="2.6" fill="#0f172a"/>';
    } else if (strap.kind === "nato") {
      strapDetails =
        '<rect x="' + (120 - 8) + '" y="10" width="16" height="280" fill="' + strap.stitch + '" opacity=".85"/>' +
        '<rect x="' + (sx - 3) + '" y="46" width="' + (sw + 6) + '" height="7" rx="3" fill="' + watchCase.stroke + '" stroke="' + watchCase.dark + '" stroke-width="1"/>' +
        '<rect x="' + (sx - 3) + '" y="246" width="' + (sw + 6) + '" height="7" rx="3" fill="' + watchCase.stroke + '" stroke="' + watchCase.dark + '" stroke-width="1"/>';
    }

    var hourTicks = "";
    for (var i = 0; i < 12; i++) {
      var a = (i * 30) * Math.PI / 180;
      var x1 = (120 + Math.sin(a) * 44).toFixed(1);
      var y1 = (150 - Math.cos(a) * 44).toFixed(1);
      var x2 = (120 + Math.sin(a) * 52).toFixed(1);
      var y2 = (150 - Math.cos(a) * 52).toFixed(1);
      hourTicks += '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="' + dial.mark + '" stroke-width="' + (i % 3 === 0 ? "3" : "1.6") + '" stroke-linecap="round"/>';
    }

    return '<svg viewBox="0 0 240 300" width="200" height="250" role="img" aria-label="' + strap.en + ' on ' + watchCase.en + ' watch">' +
      // Top & bottom strap
      '<rect x="' + sx + '" y="10" width="' + sw + '" height="88" rx="8" fill="' + strap.fill + '" stroke="rgba(0,0,0,.22)" stroke-width="1.5"/>' +
      '<rect x="' + sx + '" y="202" width="' + sw + '" height="88" rx="8" fill="' + strap.fill + '" stroke="rgba(0,0,0,.22)" stroke-width="1.5"/>' +
      strapDetails +
      // Buckle hint at top
      '<rect x="' + (sx - 2) + '" y="16" width="' + (sw + 4) + '" height="8" rx="3" fill="none" stroke="' + watchCase.stroke + '" stroke-width="2.5"/>' +
      // Lugs
      '<rect x="' + (sx - 7) + '" y="84" width="9" height="28" rx="3" fill="' + watchCase.stroke + '"/>' +
      '<rect x="' + (sx + sw - 2) + '" y="84" width="9" height="28" rx="3" fill="' + watchCase.stroke + '"/>' +
      '<rect x="' + (sx - 7) + '" y="188" width="9" height="28" rx="3" fill="' + watchCase.stroke + '"/>' +
      '<rect x="' + (sx + sw - 2) + '" y="188" width="9" height="28" rx="3" fill="' + watchCase.stroke + '"/>' +
      // Crown
      '<rect x="182" y="142" width="10" height="16" rx="3" fill="' + watchCase.stroke + '" stroke="' + watchCase.dark + '" stroke-width="1.2"/>' +
      // Case & Dial
      '<circle cx="120" cy="150" r="65" fill="' + watchCase.stroke + '" stroke="' + watchCase.dark + '" stroke-width="2"/>' +
      '<circle cx="120" cy="150" r="57" fill="' + dial.fill + '"/>' +
      hourTicks +
      '<text x="120" y="128" text-anchor="middle" fill="' + watchCase.stroke + '" font-family="Georgia, serif" font-size="8" font-weight="700" letter-spacing="1.6">IRMAK</text>' +
      // Classic 10:10 display hands
      '<line x1="120" y1="150" x2="96" y2="132" stroke="' + watchCase.stroke + '" stroke-width="4.5" stroke-linecap="round"/>' +
      '<line x1="120" y1="150" x2="152" y2="128" stroke="' + dial.mark + '" stroke-width="3.2" stroke-linecap="round"/>' +
      '<circle cx="120" cy="150" r="4" fill="' + watchCase.stroke + '"/>' +
      // Lug width indicator pill
      '<rect x="92" y="82" width="56" height="16" rx="8" fill="#0c1b2e" stroke="#d4af5a" stroke-width="1"/>' +
      '<text x="120" y="93.5" text-anchor="middle" fill="#f3e9cf" font-family="sans-serif" font-size="9.5" font-weight="700">' + lugMm + ' mm</text>' +
    '</svg>';
  }

  function createStrapStudioElement(shop) {
    var st = {
      strap: STRAP_OPTIONS[0],
      watchCase: CASE_OPTIONS[0],
      dial: DIAL_OPTIONS[0],
      lug: 20
    };

    var box = document.createElement("section");
    box.className = "panel strap-studio";
    box.setAttribute("aria-label", "Watch strap matcher");

    function render() {
      var strapName = getLang() === "tr" ? st.strap.tr : st.strap.en;
      var caseName = getLang() === "tr" ? st.watchCase.tr : st.watchCase.en;
      var dialName = getLang() === "tr" ? st.dial.tr : st.dial.en;

      var waMsg = getLang() === "tr"
        ? "Merhaba! " + st.lug + " mm " + strapName + " kayış hakkında bilgi almak istiyorum (" + caseName + " kasa / " + dialName + " kadran saatim için)."
        : "Hello! I would like to ask about a " + st.lug + " mm " + strapName + " strap (for my " + caseName + " case / " + dialName + " dial watch).";
      var waHref = shop ? shop.whatsappUrl(waMsg) : "#";

      box.innerHTML =
        '<div class="strap-studio__head">' +
          '<span class="bezel-kicker">' + txt("İnteraktif Kayış Önizleyici", "Interactive Strap Matcher") + '</span>' +
          '<h2>' + txt("Saatinize En Yakışan Kayışı Deneyin", "Preview a Strap on Your Watch") + '</h2>' +
          '<p class="meta" style="margin:0">' + txt("Kasa, kadran, kayış ve pim ölçüsünü seçin; mağazaya gelmeden kombini görün ve WhatsApp'tan sorun.", "Pick your case, dial, strap and lug width to preview the look before messaging us on WhatsApp.") + '</p>' +
        '</div>' +
        '<div class="strap-studio__grid">' +
          '<div class="strap-studio__preview">' + buildStrapPreviewSvg(st.strap, st.watchCase, st.dial, st.lug) + '</div>' +
          '<div class="strap-studio__controls">' +
            '<div class="studio-group">' +
              '<span class="studio-label">' + txt("Kayış Malzemesi", "Strap Material") + '</span>' +
              '<div class="studio-pills">' +
                STRAP_OPTIONS.map(function (o) {
                  return '<button type="button" class="studio-pill' + (o.id === st.strap.id ? " is-active" : "") + '" data-st-strap="' + o.id + '">' +
                    '<i class="studio-dot" style="background:' + o.fill + '"></i>' + (getLang() === "tr" ? o.tr : o.en) + '</button>';
                }).join("") +
              '</div>' +
            '</div>' +
            '<div class="studio-group">' +
              '<span class="studio-label">' + txt("Kasa & Kadran Rengi", "Case & Dial") + '</span>' +
              '<div class="studio-pills">' +
                CASE_OPTIONS.map(function (o) {
                  return '<button type="button" class="studio-pill' + (o.id === st.watchCase.id ? " is-active" : "") + '" data-st-case="' + o.id + '">' +
                    '<i class="studio-dot" style="background:' + o.stroke + '"></i>' + (getLang() === "tr" ? o.tr : o.en) + '</button>';
                }).join("") +
                DIAL_OPTIONS.map(function (o) {
                  return '<button type="button" class="studio-pill' + (o.id === st.dial.id ? " is-active" : "") + '" data-st-dial="' + o.id + '">' +
                    '<i class="studio-dot" style="background:' + o.fill + ';border:1px solid #94a3b8"></i>' + (getLang() === "tr" ? o.tr : o.en) + '</button>';
                }).join("") +
              '</div>' +
            '</div>' +
            '<div class="studio-group">' +
              '<span class="studio-label">' + txt("Pim Aralığı (Lug Width)", "Lug Width") + '</span>' +
              '<div class="studio-pills">' +
                LUG_WIDTHS.map(function (w) {
                  return '<button type="button" class="studio-pill' + (w === st.lug ? " is-active" : "") + '" data-st-lug="' + w + '">' + w + ' mm</button>';
                }).join("") +
              '</div>' +
            '</div>' +
            '<div class="strap-studio__footer">' +
              '<a class="btn btn--wa btn--small" href="' + waHref + '" target="_blank" rel="noopener">' +
                txt("Bu Kayışı WhatsApp'tan Sor (" + st.lug + " mm)", "Ask About This Strap on WhatsApp (" + st.lug + " mm)") +
              '</a>' +
            '</div>' +
          '</div>' +
        '</div>';
    }

    box.addEventListener("click", function (e) {
      var b;
      if ((b = e.target.closest("[data-st-strap]"))) {
        st.strap = STRAP_OPTIONS.filter(function (x) { return x.id === b.getAttribute("data-st-strap"); })[0] || st.strap;
        render();
      } else if ((b = e.target.closest("[data-st-case]"))) {
        st.watchCase = CASE_OPTIONS.filter(function (x) { return x.id === b.getAttribute("data-st-case"); })[0] || st.watchCase;
        render();
      } else if ((b = e.target.closest("[data-st-dial]"))) {
        st.dial = DIAL_OPTIONS.filter(function (x) { return x.id === b.getAttribute("data-st-dial"); })[0] || st.dial;
        render();
      } else if ((b = e.target.closest("[data-st-lug]"))) {
        st.lug = Number(b.getAttribute("data-st-lug")) || 20;
        render();
      }
    });

    render();
    document.addEventListener("irmak:langchange", render);
    return box;
  }

  function initStrapStudio(shop) {
    // 1) Embedded directly in the "Choosing a Watch Strap" guide article
    if (/choosing-a-watch-strap\.html$/i.test(window.location.pathname)) {
      var cta = document.querySelector(".article .cta-box");
      if (cta && cta.parentNode) {
        cta.parentNode.insertBefore(createStrapStudioElement(shop), cta);
      }
      return;
    }

    // 2) Unobtrusive toggleable previewer on catalog.html ONLY when Straps filter is active
    var grid = document.getElementById("product-grid");
    var groupChips = document.getElementById("group-chips");
    if (!grid || !groupChips) { return; }

    var host = document.createElement("div");
    host.className = "catalog-strap-host";
    host.hidden = true;

    var toggleBtn = document.createElement("button");
    toggleBtn.type = "button";
    toggleBtn.className = "btn btn--gold btn--small";
    toggleBtn.setAttribute("aria-expanded", "false");

    var studioWrap = document.createElement("div");
    studioWrap.hidden = true;
    studioWrap.style.marginTop = ".9rem";
    studioWrap.appendChild(createStrapStudioElement(shop));

    var expanded = false;
    function syncToggleText() {
      toggleBtn.textContent = expanded
        ? txt("✕ Kayış Önizleyiciyi Kapat", "✕ Hide Strap Previewer")
        : txt("⌚ Kayış & Saat Önizleyiciyi Aç", "⌚ Try Strap Previewer");
    }
    toggleBtn.addEventListener("click", function () {
      expanded = !expanded;
      studioWrap.hidden = !expanded;
      toggleBtn.setAttribute("aria-expanded", String(expanded));
      syncToggleText();
    });

    host.appendChild(toggleBtn);
    host.appendChild(studioWrap);
    grid.parentNode.insertBefore(host, grid);

    function syncVisibility() {
      var isStraps = new URLSearchParams(window.location.search).get("cat") === "straps";
      host.hidden = !isStraps;
      syncToggleText();
    }

    groupChips.addEventListener("click", function () {
      window.setTimeout(syncVisibility, 30);
    });
    document.addEventListener("irmak:langchange", syncToggleText);
    window.setTimeout(syncVisibility, 120);
  }

  /* =========================================================================
     4. CHRONOGRAPH READING-PROGRESS BEZEL & CROWN TOP BUTTON (guide/*.html)
     ========================================================================= */
  function initReadingProgress() {
    var article = document.querySelector(".article");
    if (!article) { return; }

    var bar = document.createElement("div");
    bar.className = "chrono-progress";
    bar.setAttribute("aria-hidden", "true");
    bar.innerHTML = '<div class="chrono-progress__fill"></div>';
    document.body.appendChild(bar);
    var fill = bar.querySelector(".chrono-progress__fill");

    var topBtn = document.createElement("button");
    topBtn.type = "button";
    topBtn.className = "crown-top-btn";
    topBtn.hidden = true;
    topBtn.innerHTML = '<span aria-hidden="true">↑</span>';
    function updateTopLabel() {
      topBtn.setAttribute("aria-label", txt("Yukarı dön", "Back to top"));
      topBtn.title = txt("Yukarı dön", "Back to top");
    }
    updateTopLabel();
    topBtn.addEventListener("click", function () {
      window.scrollTo({ top: 0, behavior: REDUCE_MOTION ? "auto" : "smooth" });
    });
    document.body.appendChild(topBtn);

    function onScroll() {
      var scrollTop = window.scrollY || document.documentElement.scrollTop;
      var maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      var pct = Math.min(100, Math.max(0, (scrollTop / maxScroll) * 100));
      fill.style.width = pct.toFixed(1) + "%";
      topBtn.hidden = scrollTop < 320;
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    document.addEventListener("irmak:langchange", updateTopLabel);
  }

  /* =========================================================================
     BOOT
     ========================================================================= */
  document.addEventListener("DOMContentLoaded", function () {
    // Run hero watch upgrade right after main.js DOMContentLoaded handler
    window.setTimeout(initHeroWatch, 0);
    initReadingProgress();
  });

  if (window.Irmak && window.Irmak.ready) {
    window.Irmak.ready.then(function (shop) {
      initHoursBezel(shop);
      initStrapStudio(shop);
    }).catch(function () { /* fallback handled by main.js */ });
  }
})();
