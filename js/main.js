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

  /* Plain JSON from data/ (the defaults and the fallback when Firebase is unreachable). */
  function fetchJson(file) {
    return fetch(BASE + "data/" + file, { cache: "no-cache" }).then(function (r) {
      if (!r.ok) { throw new Error(file + ": HTTP " + r.status); }
      return r.json();
    });
  }

  var Cloud = window.IrmakCloud || { getDoc: function () { return Promise.resolve(null); }, getPhoto: function () { return Promise.resolve(null); } };

  /* Shared object other page scripts use. */
  var Irmak = window.Irmak = { base: BASE, fetchJson: fetchJson, cloud: Cloud };

  /* Start both requests at once; the cloud copy (edited by the shop owner) wins when it exists. */
  /* Pages used to wait for Firebase on every click. Now the last copy is kept in localStorage and
     used straight away; the fresh copy is fetched in the background and the page reloads once
     if the shop owner has changed something since. First-ever visit still waits for the network. */
  function cloudCached(path) {
    var key = "irmak_cloud_" + path, cached = null;
    try { var raw = localStorage.getItem(key); if (raw) { cached = JSON.parse(raw); } } catch (e) { cached = null; }
    var net = Cloud.getDoc(path).then(function (fresh) {
      var status = Cloud.getDoc.status && Cloud.getDoc.status[path];
      try {
        if (fresh) { localStorage.setItem(key, JSON.stringify(fresh)); }
        else if (status === 404) { localStorage.removeItem(key); }
      } catch (e) { /* storage unavailable */ }
      var changed = cached ? (fresh ? JSON.stringify(fresh) !== JSON.stringify(cached) : status === 404) : false;
      if (changed) {
        try {
          var last = Number(sessionStorage.getItem("irmak_reload_at") || 0);
          if (Date.now() - last > 15000) { sessionStorage.setItem("irmak_reload_at", String(Date.now())); window.location.reload(); }
        } catch (e) { /* ignore */ }
      }
      return fresh;
    });
    return (cached && !/admin\.html$/.test(window.location.pathname)) ? Promise.resolve(cached) : net;
  }
  var cloudConfig = cloudCached("site/config");
  var cloudProducts = cloudCached("site/products");

  Irmak.ready = Promise.all([
    fetchJson("shop.json"), fetchJson("working-hours.json"), fetchJson("announcements.json"), cloudConfig
  ]).then(function (d) {
    var remote = d[3] || {};
    // Ignore leftover template placeholders saved to the cloud earlier (e.g. "0 xxx xxx xx xx").
    var cloudShop = {};
    Object.keys(remote.shop || {}).forEach(function (k) {
      var v = remote.shop[k];
      if (typeof v === "string" && /x{3,}|\[Neighborhood/i.test(v)) { return; }
      cloudShop[k] = v;
    });
    var shopData = Object.assign({}, d[0], cloudShop);
    var hoursData = (Array.isArray(remote.hours) && remote.hours.length === 7) ? remote.hours : d[1];
    var annData = Array.isArray(remote.announcements) ? remote.announcements : d[2];
    var quickMode = remote.quickMode || "auto";
    var quickMsg = remote.quickMessage || "";

    // Raw values are what the admin panel edits (before the quick-mode tricks below).
    Irmak.remote = remote;
    Irmak.rawShop = shopData;
    Irmak.rawHours = hoursData;
    Irmak.rawAnnouncements = annData;

    if (quickMode === "closed") {
      annData = [{
        id: "admin-force-closed",
        message: quickMsg || "Dükkânımız şu an geçici olarak kapalıdır.",
        startDate: "2000-01-01",
        endDate: "2099-12-31",
        closesShop: true
      }].concat(annData);
    } else if (quickMode === "open") {
      hoursData = [0, 1, 2, 3, 4, 5, 6].map(function (day) {
        return { day: day, opening: "00:00", closing: "23:59" };
      });
    }
    Irmak.shop = new Model.Shop(shopData, hoursData, annData);
    return Irmak.shop;
  });

  /* Categories always come from data/products.json; the product list comes from the cloud when
     the shop owner has saved one, otherwise from the same JSON file. */
  Irmak.loadProducts = function () {
    return Promise.all([fetchJson("products.json"), cloudProducts]).then(function (r) {
      var items = r[1] && Array.isArray(r[1].items) ? r[1].items : r[0].products;
      return { categories: r[0].categories, products: items, fromCloud: !!(r[1] && Array.isArray(r[1].items)) };
    });
  };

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
    img.src = BASE + (product.cloudPhoto ? category.image : (product.photoUrl || category.image));
    img.alt = product.name + " (" + category.alt + ")";
    img.width = 400; img.height = 300; img.loading = "lazy";
    media.appendChild(img);
    if (product.cloudPhoto && product.id) {
      Cloud.getPhoto(product.id, product.photoVersion).then(function (data) { if (data) { img.src = data; } });
    }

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

  /* ---------------------------------------------------------- live hero watch */
  function setupHeroClock() {
    var img = document.querySelector(".hero__art");
    if (!img) { return; }
    var ns = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(ns, "svg");
    svg.setAttribute("class", "hero__art hero__clock");
    svg.setAttribute("viewBox", "0 0 480 400");
    svg.setAttribute("width", "480");
    svg.setAttribute("height", "400");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", img.getAttribute("alt") || "Analog wrist watch");
    svg.innerHTML =
      '<circle cx="240" cy="200" r="170" fill="#1b4272" opacity=".45"/>' +
      '<circle cx="240" cy="200" r="138" fill="none" stroke="rgba(212,175,90,.22)" stroke-width="2" stroke-dasharray="4 8"/>' +
      '<rect x="199.5" y="17.75" width="81" height="108" rx="16.2" fill="none" stroke="#d4af5a" stroke-linecap="round" stroke-linejoin="round" stroke-width="8.1"/>' +
      '<rect x="199.5" y="274.25" width="81" height="108" rx="16.2" fill="none" stroke="#d4af5a" stroke-linecap="round" stroke-linejoin="round" stroke-width="8.1"/>' +
      '<circle cx="240" cy="200" r="86.4" fill="#0f2540" fill-opacity=".65" stroke="#d4af5a" stroke-linecap="round" stroke-linejoin="round" stroke-width="10.8"/>' +
      '<rect x="323.7" y="187.85" width="16.2" height="24.3" rx="4.05" fill="#d4af5a"/>' +
      '<line x1="240" y1="140.6" x2="240" y2="129.8" stroke="#f3e9cf" stroke-width="4.05"/>' +
      '<line x1="269.7" y1="148.6" x2="272.4" y2="143.9" stroke="#f3e9cf" stroke-width="4.05"/>' +
      '<line x1="291.4" y1="170.3" x2="296.1" y2="167.6" stroke="#f3e9cf" stroke-width="4.05"/>' +
      '<line x1="299.4" y1="200" x2="310.2" y2="200" stroke="#f3e9cf" stroke-width="4.05"/>' +
      '<line x1="291.4" y1="229.7" x2="296.1" y2="232.4" stroke="#f3e9cf" stroke-width="4.05"/>' +
      '<line x1="269.7" y1="251.4" x2="272.4" y2="256.1" stroke="#f3e9cf" stroke-width="4.05"/>' +
      '<line x1="240" y1="259.4" x2="240" y2="270.2" stroke="#f3e9cf" stroke-width="4.05"/>' +
      '<line x1="210.3" y1="251.4" x2="207.6" y2="256.1" stroke="#f3e9cf" stroke-width="4.05"/>' +
      '<line x1="188.6" y1="229.7" x2="183.9" y2="232.4" stroke="#f3e9cf" stroke-width="4.05"/>' +
      '<line x1="180.6" y1="200" x2="169.8" y2="200" stroke="#f3e9cf" stroke-width="4.05"/>' +
      '<line x1="188.6" y1="170.3" x2="183.9" y2="167.6" stroke="#f3e9cf" stroke-width="4.05"/>' +
      '<line x1="210.3" y1="148.6" x2="207.6" y2="143.9" stroke="#f3e9cf" stroke-width="4.05"/>' +
      '<line id="hero-hour" x1="240" y1="200" x2="240" y2="156" stroke="#d4af5a" stroke-width="8.1" stroke-linecap="round"/>' +
      '<line id="hero-min" x1="240" y1="200" x2="240" y2="138" stroke="#f3e9cf" stroke-width="5.6" stroke-linecap="round"/>' +
      '<line id="hero-sec" x1="240" y1="214" x2="240" y2="132" stroke="#e2c17a" stroke-width="2.4" stroke-linecap="round"/>' +
      '<circle cx="240" cy="200" r="6.75" fill="#d4af5a"/>';
    img.parentNode.replaceChild(svg, img);

    var hHand = svg.querySelector("#hero-hour");
    var mHand = svg.querySelector("#hero-min");
    var sHand = svg.querySelector("#hero-sec");
    function tick() {
      var now = new Date();
      var sec = now.getSeconds();
      var min = now.getMinutes() + sec / 60;
      var hr = (now.getHours() % 12) + min / 60;
      hHand.setAttribute("transform", "rotate(" + (hr * 30) + " 240 200)");
      mHand.setAttribute("transform", "rotate(" + (min * 6) + " 240 200)");
      sHand.setAttribute("transform", "rotate(" + (sec * 6) + " 240 200)");
    }
    tick();
    window.setInterval(tick, 1000);
  }

  /* ---------------------------------------------------------- TR / EN language switcher */
  var TR_MAP = {
    "Skip to content": "İçeriğe geç",
    "Weekly working hours": "Haftalık çalışma saatleri",
    "Related content": "İlgili içerikler",
    "See watches in the catalog →": "Katalogda saatleri gör →",
    "Water-resistance test guide →": "Su geçirmezlik testi rehberi →",
    "Mechanical vs quartz →": "Mekanik ve quartz →",
    "Automatic watch servicing →": "Otomatik saat bakımı →",
    "Battery replacement guide →": "Pil değişimi rehberi →",
    "Automatic Watch Serviced": "Otomatik Saatin Bakımı Nasıl Yapılır",
    "How Should a Strap Be Chosen": "Saat Kayışı Nasıl Seçilmelidir",
    "When Should a Watch Battery Be Replaced": "Saat Pili Ne Zaman Değiştirilmelidir",
    "What Is a Water-Resistance Test": "Su Geçirmezlik Testi Nedir",
    "An automatic watch winds itself from the movement of your wrist. A small rotor swings as you move and winds the mainspring, which powers a few hundred tiny parts. Like any engine, it needs clean oil and a regular check-up.": "Otomatik saat, bileğinizin hareketiyle kendi kendine kurulur. Siz hareket ettikçe küçük bir rotor sallanır ve birkaç yüz küçük parçayı çalıştıran ana yayı kurar. Her motor gibi temiz yağa ve düzenli kontrole ihtiyaç duyar.",
    "Why servicing matters": "Bakım neden önemlidir",
    "The oils inside the movement slowly thicken and dry out, and tiny particles of metal can collect. Worn oil means more friction, and more friction means the watch loses accuracy and wears its own parts faster. Makers suggest different intervals, often somewhere between three and ten years, so check the guidance for your brand and model.": "Mekanizmanın içindeki yağlar zamanla koyulaşır ve kurur, küçük metal parçacıkları birikebilir. Yıpranmış yağ daha fazla sürtünme demektir; sürtünme arttıkça saat hassasiyetini kaybeder ve kendi parçalarını daha hızlı aşındırır. Üreticiler farklı aralıklar önerir, çoğunlukla üç ile on yıl arasındadır; bu yüzden markanızın ve modelinizin önerisine bakın.",
    "What happens during a service": "Bakım sırasında neler yapılır",
    "Check-in and timing test.": "Teslim alma ve hassasiyet testi.",
    "The watch is inspected and its accuracy is measured before anything is touched.": "Saate dokunmadan önce incelenir ve hassasiyeti ölçülür.",
    "Disassembly.": "Sökme.",
    "The case is opened and the movement is taken apart.": "Kasa açılır ve mekanizma parçalarına ayrılır.",
    "Cleaning.": "Temizlik.",
    "The parts are cleaned and dried.": "Parçalar temizlenir ve kurutulur.",
    "Inspection.": "Kontrol.",
    "Each part is examined and worn parts are replaced.": "Her parça incelenir, aşınmış parçalar değiştirilir.",
    "Reassembly and oiling.": "Yeniden montaj ve yağlama.",
    "The movement is rebuilt and lubricated at the right points.": "Mekanizma yeniden kurulur ve doğru noktalardan yağlanır.",
    "Regulation.": "Ayar.",
    "The timekeeping is adjusted in different positions.": "Zaman ayarı farklı pozisyonlarda yapılır.",
    "Case care and sealing.": "Kasa bakımı ve sızdırmazlık.",
    "Gaskets are renewed where needed and the water resistance is tested.": "Gerekli yerlerde contalar yenilenir ve su geçirmezlik test edilir.",
    "Signs your watch may need a service": "Saatinizin bakıma ihtiyacı olabileceğini gösteren işaretler",
    "It gains or loses much more time than it used to.": "Eskisine göre çok daha fazla ileri veya geri gidiyor.",
    "It stops even though you wear it every day.": "Her gün takmanıza rağmen duruyor.",
    "The power reserve is shorter than before.": "Güç rezervi eskisinden daha kısa.",
    "You hear grinding or rattling, or see moisture under the crystal.": "Sürtünme veya tıkırdama sesi duyuyorsunuz ya da camın altında nem görüyorsunuz.",
    "Looking after it between services": "Bakımlar arasında saatinize nasıl bakmalı",
    "Wear it regularly or keep it on a watch winder, keep it away from strong magnets such as speakers and phone cases with magnetic clasps, and avoid knocks. If you are unsure about the condition of your watch, bring it to the shop or ask us on WhatsApp.": "Düzenli olarak takın veya saat kurma kutusunda tutun, hoparlör ve mıknatıslı telefon kılıfı gibi güçlü mıknatıslardan uzak tutun, darbelerden kaçının. Saatinizin durumundan emin değilseniz dükkâna getirin veya WhatsApp'tan bize sorun.",
    "A new strap is the quickest way to change the look and comfort of a watch. Three checks will save you from buying the wrong one.": "Yeni bir kayış, saatin görünümünü ve rahatlığını değiştirmenin en hızlı yoludur. Üç kontrol, yanlış kayış almanızı önler.",
    "1. Measure the lug width": "1. Pim aralığını ölçün",
    "The lugs are the two small arms where the strap attaches. The distance between them, in millimetres, is the strap width you need. Common sizes are 18 mm, 20 mm and 22 mm. Measure between the lugs, not the width of the old strap, and if you are unsure, bring the watch to the shop.": "Kulplar, kayışın takıldığı iki küçük koldur. Aralarındaki mesafe, milimetre cinsinden ihtiyacınız olan kayış genişliğidir. Yaygın ölçüler 18 mm, 20 mm ve 22 mm'dir. Eski kayışın genişliğini değil, kulpların arasını ölçün; emin değilseniz saati dükkâna getirin.",
    "2. Pick a material": "2. Malzeme seçin",
    "Leather:": "Deri:",
    "classic and comfortable, good for dress and everyday watches. It does not like water and wears out over time.": "klasik ve rahattır, şık ve günlük saatlere uygundur. Suyu sevmez ve zamanla yıpranır.",
    "Silicone:": "Silikon:",
    "easy to clean and comfortable in the heat. A good choice for sports and swimming.": "temizlemesi kolaydır ve sıcakta rahattır. Spor ve yüzme için iyi bir seçimdir.",
    "Steel (bracelet or mesh):": "Çelik (metal bilezik veya hasır):",
    "strong and long-lasting, and it suits both formal and casual watches. It is heavier than other options.": "dayanıklı ve uzun ömürlüdür, hem şık hem günlük saatlere yakışır. Diğer seçeneklerden daha ağırdır.",
    "Nylon (NATO style):": "Naylon (NATO tarzı):",
    "light, cheap and available in many colours. It dries quickly.": "hafif ve ucuzdur, birçok renkte bulunur. Çabuk kurur.",
    "3. Check the fit": "3. Bilek uyumunu kontrol edin",
    "Measure your wrist and compare it with the strap’s length range. Most straps have several holes, so aim for the strap to sit on a middle hole. Women and people with small wrists often prefer a slimmer strap, and people with large wrists may need a longer one.": "Bileğinizi ölçün ve kayışın uzunluk aralığıyla karşılaştırın. Çoğu kayışta birkaç delik vardır; kayışın orta deliklerden birine oturmasını hedefleyin. Kadınlar ve ince bilekliler çoğunlukla daha ince bir kayışı tercih eder, kalın bilekliler ise daha uzun bir kayışa ihtiyaç duyabilir.",
    "Small details": "Küçük ayrıntılar",
    "Quick-release spring bars let you change a strap without tools. Match the buckle colour to your case, and think about when you will wear the watch: office, sports, or every day. If you are buying as a gift, a neutral brown or black leather strap is a safe choice.": "Çabuk çıkarılabilir yaylı pimler, kayışı alet kullanmadan değiştirmenizi sağlar. Tokanın rengini kasayla uyumlu seçin ve saati ne zaman takacağınızı düşünün: ofis, spor veya her gün. Hediye alıyorsanız sade kahverengi veya siyah bir deri kayış güvenli bir seçimdir.",
    "There are two main ways to power a watch. Both tell the time well, but they feel different on the wrist and need different care.": "Bir saati çalıştırmanın iki temel yolu vardır. İkisi de saati iyi gösterir, ancak bilekte farklı hissettirir ve farklı bakım ister.",
    "How a mechanical watch works": "Mekanik saat nasıl çalışır",
    "A mechanical watch is driven by a coiled spring called the mainspring. A wheel train and an escapement release the energy in tiny, regular steps, and a balance wheel keeps the beat. You wind it by hand, or, in an automatic watch, by the movement of your wrist. The second hand glides in a smooth sweep.": "Mekanik saat, ana yay denilen sarmal bir yayla çalışır. Dişli takımı ve eşapman enerjiyi küçük, düzenli adımlarla serbest bırakır, denge çarkı ritmi tutar. Elle kurarsınız; otomatik saatte ise bileğinizin hareketiyle kurulur. Saniye ibresi akıcı bir şekilde süzülür.",
    "How a quartz watch works": "Quartz saat nasıl çalışır",
    "A quartz watch uses a battery and a small quartz crystal. The crystal vibrates 32,768 times a second, and a circuit counts those vibrations to move the hands. The second hand usually ticks once a second.": "Quartz saat bir pil ve küçük bir kuvars kristali kullanır. Kristal saniyede 32.768 kez titreşir, bir devre bu titreşimleri sayarak ibreleri hareket ettirir. Saniye ibresi genellikle saniyede bir kez tık atar.",
    "Side by side": "Yan yana karşılaştırma",
    "Accuracy:": "Hassasiyet:",
    "quartz is usually accurate to within about fifteen seconds a month. A good mechanical watch is more likely to vary by several seconds a day.": "quartz saat genellikle ayda yaklaşık on beş saniye sapar. İyi bir mekanik saat ise günde birkaç saniye sapabilir.",
    "Upkeep:": "Bakım:",
    "quartz needs a new battery every few years. Mechanical needs a full service every few years.": "quartz saatin birkaç yılda bir yeni pile ihtiyacı vardır. Mekanik saatin birkaç yılda bir tam bakıma ihtiyacı vardır.",
    "Price:": "Fiyat:",
    "quartz watches are generally cheaper. Mechanical watches cost more because of the craft involved.": "quartz saatler genellikle daha uygundur. Mekanik saatler, işçiliğinden dolayı daha pahalıdır.",
    "Feel:": "His:",
    "mechanical watches are often thicker and need winding or regular wear, and many people enjoy their craftsmanship.": "mekanik saatler çoğunlukla daha kalındır, kurulmaya veya düzenli takılmaya ihtiyaç duyar; birçok kişi de işçiliklerinden keyif alır.",
    "Which one is right for you?": "Hangisi size uygun?",
    "Choose quartz if you want a reliable, low-fuss watch for every day. Choose mechanical if you like the craft behind a watch and are happy to look after it. If you are not sure, come to the shop, try a few on, and ask us on WhatsApp.": "Her gün için güvenilir ve sorunsuz bir saat istiyorsanız quartz seçin. Saatin ardındaki işçiliği seviyorsanız ve bakımıyla ilgilenmekten memnunsanız mekanik seçin. Emin değilseniz dükkâna gelin, birkaçını deneyin ve WhatsApp'tan bize sorun.",
    "Most everyday watches are quartz watches, which run on a small button cell. It is a simple part, but leaving it too long can cause real damage.": "Günlük saatlerin çoğu, küçük bir düğme pille çalışan quartz saatlerdir. Basit bir parçadır ama çok uzun süre değiştirilmezse ciddi zarar verebilir.",
    "How long does a battery last?": "Pil ne kadar dayanır?",
    "A typical watch battery lasts between about one and a half and three years. Watches with extra functions such as backlights, alarms or chronographs use more power, and some low-drain models run for much longer.": "Ortalama bir saat pili yaklaşık bir buçuk ile üç yıl arasında dayanır. Arka ışık, alarm veya kronograf gibi ek işlevleri olan saatler daha fazla enerji harcar; bazı düşük tüketimli modeller ise çok daha uzun çalışır.",
    "Warning signs": "Uyarı işaretleri",
    "The watch runs slow, or stops and starts again.": "Saat yavaş çalışıyor ya da duruyor ve tekrar çalışıyor.",
    "On many models the second hand starts to jump in steps of about four seconds. This is a built-in low-battery warning.": "Birçok modelde saniye ibresi yaklaşık dört saniyelik adımlarla atlamaya başlar. Bu, pilin zayıfladığını gösteren yerleşik bir uyarıdır.",
    "A digital display looks faint, or the backlight is weak.": "Dijital ekran soluk görünüyor ya da arka ışık zayıf.",
    "Do not wait until it dies": "Pilin bitmesini beklemeyin",
    "A flat battery can leak and corrode the movement. Replace it soon after you see the warning signs, and do not leave a dead battery in a watch that you are not wearing.": "Bitmiş bir pil sızdırabilir ve mekanizmayı paslandırabilir. Uyarı işaretlerini gördükten sonra en kısa sürede değiştirin ve takmadığınız bir saatin içinde bitmiş pil bırakmayın.",
    "Why the shop is a good place to do it": "Neden dükkânda değiştirmek iyi bir fikir",
    "Changing the battery means opening the case. A careful change uses the correct cell type (the code is printed on the old battery), avoids scratching the case back and replaces or checks the gasket. If your watch is water resistant, it should be sealed and tested again afterwards.": "Pil değişimi kasanın açılması demektir. Özenli bir değişimde doğru pil tipi kullanılır (kodu eski pilin üzerinde yazar), kasa kapağı çizilmez ve conta değiştirilir veya kontrol edilir. Saatiniz su geçirmezse sonrasında yeniden kapatılmalı ve test edilmelidir.",
    "When you are not sure whether the battery is the problem, ask us. Other causes, such as moisture or a worn movement, need a different repair.": "Sorunun pilden kaynaklanıp kaynaklanmadığından emin değilseniz bize sorun. Nem veya yıpranmış mekanizma gibi diğer nedenler farklı bir onarım gerektirir.",
    "Most watches carry a water-resistance marking, but “water resistant” does not mean “waterproof”. The marking tells you how well the case was sealed when it was new. It is not a promise that the watch will survive every swim.": "Çoğu saatin üzerinde su geçirmezlik işareti bulunur, ancak “su geçirmez” ifadesi “su almaz” anlamına gelmez. İşaret, kasanın yeni olduğunda ne kadar iyi kapatıldığını gösterir. Saatin her yüzmeden sağ çıkacağının sözü değildir.",
    "What the markings mean": "İşaretler ne anlama gelir",
    "You will see 30 m, 50 m or 100 m, or the same values written as 3, 5 or 10 ATM (or bar). These are laboratory pressure ratings, not the depth you can dive to. As a general guide, 3 ATM copes with splashes and rain, 5 ATM with showers and brief swims, and 10 ATM with swimming and snorkelling. Always follow the guidance of your watch’s maker.": "30 m, 50 m veya 100 m, ya da aynı değerlerin 3, 5 veya 10 ATM (veya bar) olarak yazıldığını görürsünüz. Bunlar laboratuvar basınç değerleridir, dalabileceğiniz derinlik değildir. Genel olarak 3 ATM sıçrama ve yağmura, 5 ATM duş ve kısa yüzmelere, 10 ATM yüzme ve şnorkelle yüzmeye dayanır. Her zaman saatin üreticisinin önerilerine uyun.",
    "How a watch is tested": "Saat nasıl test edilir",
    "Dry test.": "Kuru test.",
    "The watch is placed in a chamber and air pressure is applied. A sensor shows whether the case leaks.": "Saat bir odacığa yerleştirilir ve hava basıncı uygulanır. Bir sensör kasanın sızdırıp sızdırmadığını gösterir.",
    "Wet test.": "Islak test.",
    "The watch is placed under water and pressure is changed. Bubbles or moisture show where it leaks.": "Saat suyun altına konur ve basınç değiştirilir. Kabarcıklar veya nem, nereden sızdırdığını gösterir.",
    "Why gaskets matter": "Contalar neden önemlidir",
    "The rubber gaskets around the case back, crown and crystal harden and crack with age, sweat, soap and heat. A watch that was water resistant when new may not be after a few years.": "Kasa kapağı, kurma kolu ve camın etrafındaki lastik contalar; yaş, ter, sabun ve sıcaktan sertleşir ve çatlar. Yeni olduğunda su geçirmez olan bir saat birkaç yıl sonra olmayabilir.",
    "When to test again": "Ne zaman yeniden test edilmeli",
    "After the battery has been changed or the case has been opened.": "Pil değiştirildikten veya kasa açıldıktan sonra.",
    "Once a year if you swim or shower with your watch.": "Saatinizle yüzüyor veya duş alıyorsanız yılda bir kez.",
    "After a hard knock, or if you see fog under the crystal.": "Sert bir darbeden sonra ya da camın altında buğu görürseniz.",
    "Always make sure the crown is pushed in or screwed down, and never press buttons under water unless your watch is designed for it. Hot water and steam are especially hard on gaskets.": "Kurma kolunun içeri itildiğinden veya vidalandığından her zaman emin olun; saatiniz buna uygun tasarlanmadıkça suyun altında düğmelere basmayın. Sıcak su ve buhar contalara özellikle zarar verir.",
    "Catalog": "Katalog",
    "Guide": "Rehber",
    "Contact": "İletişim",
    "Menu": "Menü",
    "Watches, straps and everyday tech, right around the corner.": "Saatler, kayışlar ve günlük teknoloji ürünleri hemen yanı başınızda.",
    "Browse our collection, check whether we are open, and message us on WhatsApp.": "Koleksiyonumuzu inceleyin, açık olup olmadığımızı görün ve WhatsApp'tan bize yazın.",
    "Browse the catalog": "Kataloğu incele",
    "Ask on WhatsApp": "WhatsApp'tan sor",
    "Get Directions": "Yol Tarifi Al",
    "Working hours": "Çalışma saatleri",
    "Featured watches": "Öne çıkan saatler",
    "See all watches": "Tüm saatleri gör",
    "Ask via WhatsApp": "WhatsApp ile sor",
    "Tech accessories": "Teknoloji aksesuarları",
    "Tech Accessories": "Teknoloji Aksesuarları",
    "From our guide": "Rehberimizden",
    "From Our Guide": "Rehberimizden",
    "All guide articles": "Tüm rehber yazıları",
    "Read more →": "Devamını oku →",
    "Quick links": "Hızlı bağlantılar",
    "Hours": "Çalışma Saatleri",
    "Home": "Ana Sayfa",
    "All": "Tümü",
    "Watches": "Saatler",
    "Straps": "Kayışlar",
    "All tech": "Tüm teknoloji",
    "Show more": "Daha fazla göster",
    "Show More": "Daha fazla göster",
    "Product Catalog": "Ürün Kataloğu",
    "About Us & Contact": "Hakkımızda & İletişim",
    "About the shop": "Mağaza Hakkında",
    "Address and phone": "Adres ve telefon",
    "Working hours and directions": "Çalışma saatleri ve yol tarifi",
    "Working Hours & Directions": "Çalışma Saatleri & Yol Tarifi",
    "Maintenance Guide & Articles": "Bakım Rehberi & Yazılar",
    "Our Product Groups": "Ürün Gruplarımız",
    "Call": "Ara",
    "WhatsApp": "WhatsApp",
    "Closed": "Kapalı",
    "Opening hours: see below": "Çalışma saatleri: aşağıya bakın",
    "Watches and straps are our main range, with a small selection of tech accessories. We do not show prices or stock: tap": "Saatler ve kayışlar ana ürün grubumuzdur; yanında seçili teknoloji aksesuarları da sunuyoruz. Fiyat veya stok göstermiyoruz: herhangi bir ürün için",
    "on any product.": "butonuna dokunabilirsiniz.",
    "Watches and straps are our main range, with a small selection of tech accessories. We do not show prices or stock: tap Ask via WhatsApp on any product.": "Saatler ve kayışlar ana ürün grubumuzdur; yanında seçili teknoloji aksesuarları da sunuyoruz. Fiyat veya stok göstermiyoruz: herhangi bir ürün için WhatsApp ile sorabilirsiniz.",
    "No products in this group yet. Ask us on WhatsApp.": "Bu grupta henüz ürün yok. WhatsApp'tan bize sorabilirsiniz.",
    "Watches, straps and a small range of tech accessories.": "Saatler, kayışlar ve seçili teknoloji aksesuarları.",
    "Prices and stock change often, so please ask us on WhatsApp.": "Fiyatlar ve stok sık değiştiği için lütfen WhatsApp'tan bize sorun.",
    "Want to see our tech accessories too?": "Teknoloji aksesuarlarımızı da görmek ister misiniz?",
    "Phones, phone cases, headphones, charging cables, keyboards, USB drives, speakers and more.": "Telefonlar, kılıflar, kulaklıklar, şarj kabloları, klavyeler, USB bellekler, hoparlörler ve daha fazlası.",
    "Watch Straps": "Saat Kayışları",
    "Phones": "Telefonlar",
    "Phone Cases": "Telefon Kılıfları",
    "Headphones": "Kulaklıklar",
    "Charging Cables": "Şarj Kabloları",
    "Keyboards": "Klavyeler",
    "USB Flash Drives": "USB Bellekler",
    "Speaker Systems": "Hoparlör Sistemleri",
    "Other Gadgets": "Diğer Aksesuarlar",
    "Classic Quartz Watch, Steel": "Klasik Quartz Saat, Çelik",
    "38 mm round steel case, white dial and a date window. Reliable quartz movement for every day.": "38 mm yuvarlak çelik kasa, beyaz kadran ve tarih penceresi. Günlük kullanım için güvenilir quartz mekanizma.",
    "Automatic Dress Watch, Navy Dial": "Otomatik Klasik Saat, Lacivert Kadran",
    "40 mm self-winding watch with a navy dial and a see-through case back.": "Lacivert kadranlı ve şeffaf arka kapaklı 40 mm otomatik kurmalı saat.",
    "Minimalist Leather Watch": "Minimalist Deri Kordonlu Saat",
    "Slim case, clean dial and a soft leather strap. Light enough to forget you are wearing it.": "İnce kasa, sade kadran ve yumuşak deri kayış. Bileğinizde varlığını hissettirmeyecek kadar hafif.",
    "Casio G-Shock Full Metal Watch": "Casio G-Shock Tam Metal Saat",
    "Full-metal G-Shock with Tough Solar charging and Bluetooth. Ask us on WhatsApp for the current model.": "Tough Solar şarj ve Bluetooth özellikli tam metal G-Shock. Güncel model için WhatsApp'tan sorun.",
    "Casio World Time Digital Watch, Leather Strap": "Casio World Time Dijital Saat, Deri Kordon",
    "Digital watch with world time, alarm, chronograph and 100 m water resistance.": "Dünya saati, alarm, kronometre ve 100 m su geçirmezlik özellikli dijital saat.",
    "Quantum Sapphire Chronograph, Green Dial": "Quantum Safir Kronograf, Yeşil Kadran",
    "Steel chronograph with a green dial, black bezel and 100 m water resistance.": "Yeşil kadranlı, siyah çerçeveli çelik kronograf saat. 100 m su geçirmez.",
    "Quantum Q-Master Skeleton Watch, Blue Silicone Strap": "Quantum Q-Master İskelet Saat, Mavi Silikon Kordon",
    "Skeleton dial with a visible movement, rose-gold coloured bezel and a blue silicone strap.": "Mekanizması görünen iskelet kadran, rose gold renkli çerçeve ve mavi silikon kordon.",
    "Slazenger Chronograph Watch, Blue Bezel": "Slazenger Kronograf Saat, Mavi Çerçeve",
    "Steel bracelet chronograph with a blue dial, tachymeter bezel, date window and dual time.": "Mavi kadranlı, takimetre çerçeveli çelik kordonlu kronograf. Tarih ve çift saat dilimi.",
    "Slazenger Chronograph Watch, Silver Dial": "Slazenger Kronograf Saat, Gümüş Kadran",
    "Steel bracelet chronograph with a silver dial, date window and dual time.": "Gümüş kadranlı, çelik kordonlu kronograf. Tarih ve çift saat dilimi.",
    "Samsung Galaxy A57 5G": "Samsung Galaxy A57 5G",
    "Samsung 5G smartphone. Stock and price change often, so please ask us on WhatsApp.": "Samsung 5G akıllı telefon. Stok ve fiyat sık değiştiği için WhatsApp'tan sorun.",
    "Samsung Galaxy A35 5G": "Samsung Galaxy A35 5G",
    "Leopard Pattern Phone Case": "Leopar Desenli Telefon Kılıfı",
    "Metal-look frame with a leopard print back. Ask which models are in stock.": "Metal görünümlü çerçeve ve leopar desenli arka yüzey. Hangi modellerin stokta olduğunu sorun.",
    "Butterfly Case with MagSafe Ring": "MagSafe Halkalı Kelebek Desenli Kılıf",
    "Clear case with holographic butterflies and a magnetic charging ring. Ask which models are in stock.": "Hologram kelebek desenli, manyetik şarj halkalı şeffaf kılıf. Hangi modellerin stokta olduğunu sorun.",
    "Carbon-Look Case with Stand": "Standlı Karbon Desenli Kılıf",
    "Carbon-look back with a built-in kickstand for watching videos. Ask which models are in stock.": "Videoları rahat izlemek için dahili standlı, karbon görünümlü kılıf. Hangi modellerin stokta olduğunu sorun.",
    "White Leather-Look Case": "Beyaz Deri Görünümlü Kılıf",
    "Soft leather-look case with a metal camera frame. Ask which models are in stock.": "Metal kamera çerçeveli, yumuşak deri görünümlü kılıf. Hangi modellerin stokta olduğunu sorun.",
    "Syrox K6 Stereo In-Ear Headphones": "Syrox K6 Stereo Kulak İçi Kulaklık",
    "Wired stereo in-ear headphones with a built-in microphone.": "Mikrofonlu kablolu stereo kulak içi kulaklık.",
    "Digital Sports Watch": "Dijital Spor Saat",
    "Backlight, stopwatch and alarm in a tough resin case with a comfortable strap.": "Dayanıklı reçine kasada arka aydınlatma, kronometre, alarm ve rahat kayış.",
    "Ladies' Bracelet Watch": "Kadın Bilezik Saat",
    "Small rose-tone case on a fine metal bracelet. Good as a gift.": "Zarif metal bilezik üzerinde küçük rose-gold tonlu kasa. Hediye için ideal.",
    "Pocket Watch, Antique Style": "Antika Stil Cep Saati",
    "Classic open-face pocket watch with a chain. Wind-up movement.": "Zincirli klasik açık kadranlı cep saati. Kurmalı mekanizma.",
    "Leather Strap, Brown, 20 mm": "Deri Kayış, Kahverengi, 20 mm",
    "Genuine leather with a soft lining and stainless steel buckle. Fits 20 mm lug width.": "Yumuşak astarlı ve paslanmaz çelik tokalı hakiki deri. 20 mm pim aralığına uygundur.",
    "Leather Strap, Tan, 22 mm": "Deri Kayış, Taba, 22 mm",
    "Padded tan leather strap with contrast stitching. Fits 22 mm lug width.": "Kontrast dikişli dolgulu taba deri kayış. 22 mm pim aralığına uygundur.",
    "Silicone Strap, Black, 22 mm": "Silikon Kayış, Siyah, 22 mm",
    "Water-friendly and easy to clean. Quick-release spring bars. Fits 22 mm.": "Suya dayanıklı ve kolay temizlenir. Hızlı tak-çıkar pimli, 22 mm uyumlu.",
    "Steel Mesh Strap, 18 mm": "Çelik Hasır Kayış, 18 mm",
    "Adjustable mesh bracelet with a magnetic clasp. Fits 18 mm lug width.": "Mıknatıslı tokalı ayarlanabilir hasır bilezik. 18 mm pim aralığına uygundur.",
    "NATO Nylon Strap, 20 mm": "NATO Naylon Kayış, 20 mm",
    "Durable woven nylon that slides under the case. Several colours. Fits 20 mm.": "Kasanın altından geçen dayanıklı dokuma naylon. Farklı renk seçenekleriyle, 20 mm uyumlu.",
    "Entry-Level Smartphone": "Giriş Seviyesi Akıllı Telefon",
    "Everyday smartphone for calls, messages and the web. Ask us on WhatsApp for current models.": "Arama, mesaj ve internet için günlük akıllı telefon. Güncel modeller için WhatsApp'tan sorun.",
    "Mid-Range Smartphone": "Orta Segment Akıllı Telefon",
    "Larger screen and a better camera. Ask us on WhatsApp for current models.": "Daha geniş ekran ve daha iyi kamera. Güncel modeller için WhatsApp'tan sorun.",
    "Basic Button Phone": "Tuşlu Cep Telefonu",
    "Simple phone with long battery life and large keys.": "Uzun pil ömürlü ve büyük tuşlu sade cep telefonu.",
    "Clear Protective Case": "Şeffaf Koruyucu Kılıf",
    "Transparent shock-absorbing case. Compatible model: [phone model].": "Şeffaf darbe emici kılıf. Uyumlu model: [telefon modeli].",
    "Silicone Case, Black": "Silikon Kılıf, Siyah",
    "Soft-touch silicone case with a microfibre lining. Compatible model: [phone model].": "Mikrofiber iç astarlı yumuşak dokulu silikon kılıf. Uyumlu model: [telefon modeli].",
    "Wallet Case with Card Slots": "Kartlıklı Cüzdan Kılıf",
    "Flip cover with space for cards. Compatible model: [phone model].": "Kart bölmeli kapaklı kılıf. Uyumlu model: [telefon modeli].",
    "Wired In-Ear Headphones": "Kablolu Kulak İçi Kulaklık",
    "In-ear, wired, with an inline microphone and 3.5 mm plug.": "Kablolu, dahili mikrofonlu ve 3.5 mm jak girişli kulak içi kulaklık.",
    "Wireless Earbuds": "Kablosuz Bluetooth Kulaklık",
    "In-ear, wireless Bluetooth earbuds with a charging case.": "Şarj kutulu, kulak içi kablosuz Bluetooth kulaklık.",
    "Over-Ear Headphones": "Kulak Üstü Kulaklık",
    "Over-ear, wired headphones with soft ear cushions.": "Yumuşak kulak yastıklı kablolu kulak üstü kulaklık.",
    "USB-A to USB-C Cable, 1 m": "USB-A - USB-C Kablo, 1 m",
    "Connector: USB-C. Length: 1 m. Charges and transfers data.": "Uç: USB-C. Uzunluk: 1 m. Şarj ve veri aktarımı sağlar.",
    "USB-A to Micro-USB Cable, 1 m": "USB-A - Micro-USB Kablo, 1 m",
    "Connector: micro-USB. Length: 1 m. For older phones and accessories.": "Uç: micro-USB. Uzunluk: 1 m. Eski telefon ve aksesuarlar için.",
    "USB-C to USB-C Cable, 2 m": "USB-C - USB-C Kablo, 2 m",
    "Connector: USB-C on both ends. Length: 2 m. Long enough to reach the bed.": "İki ucu USB-C. Uzunluk: 2 m. Yatağa veya masaya rahatça ulaşır.",
    "Wired Full-Size Keyboard": "Kablolu Tam Boy Klavye",
    "Type: wired. Layout: Turkish Q, full size with number pad.": "Tip: kablolu. Düzen: Türkçe Q, sayısal tuş takımlı tam boy.",
    "Wireless Compact Keyboard": "Kablosuz Kompakt Klavye",
    "Type: wireless. Layout: Turkish Q, compact. Good for students and small desks.": "Tip: kablosuz. Düzen: Türkçe Q, kompakt. Öğrenciler ve küçük masalar için ideal.",
    "USB Flash Drive, 32 GB": "USB Bellek, 32 GB",
    "Capacity: 32 GB. Connector: USB-A.": "Kapasite: 32 GB. Bağlantı: USB-A.",
    "USB Flash Drive, 64 GB": "USB Bellek, 64 GB",
    "Capacity: 64 GB. Connector: USB-A.": "Kapasite: 64 GB. Bağlantı: USB-A.",
    "Dual USB Flash Drive, 128 GB": "Çift Uçlu USB Bellek, 128 GB",
    "Capacity: 128 GB. Connectors: USB-A and USB-C. Works with phones and computers.": "Kapasite: 128 GB. Bağlantı: USB-A ve USB-C. Telefon ve bilgisayarlarla uyumlu.",
    "Portable Bluetooth Speaker": "Taşınabilir Bluetooth Hoparlör",
    "Type: portable. Small, rechargeable, easy to carry.": "Tip: taşınabilir. Küçük, şarjlı ve taşıması kolay.",
    "Desktop Speaker Set": "Masaüstü Hoparlör Seti",
    "Type: desktop. Two speakers for a computer or TV.": "Tip: masaüstü. Bilgisayar veya TV için ikili hoparlör.",
    "Phone Stand for Desk": "Masaüstü Telefon Standı",
    "Foldable desk stand that holds a phone upright for video calls.": "Görüntülü görüşmeler için telefonu dik tutan katlanabilir masa standı.",
    "Small Power Bank": "Taşınabilir Şarj Cihazı (Powerbank)",
    "Pocket-size portable charger for phones and earbuds.": "Telefon ve kulaklıklar için cep boyu taşınabilir şarj cihazı.",
    "How Is an Automatic Watch Serviced?": "Otomatik Saatin Bakımı Nasıl Yapılır?",
    "What happens inside your watch during a service, why it matters and how to tell when it is due.": "Bakım sırasında saatinizin içinde neler olur, neden önemlidir ve bakım zamanının geldiğini nasıl anlarsınız?",
    "What Is a Water-Resistance Test?": "Su Geçirmezlik Testi Nedir?",
    "Water resistant is not waterproof. See what the ratings mean and how a watch is tested.": "Su geçirmezlik sınırsız koruma değildir. ATM değerlerinin anlamını ve saatin nasıl test edildiğini görün.",
    "How Should a Strap Be Chosen?": "Saat Kayışı Nasıl Seçilmelidir?",
    "Lug width, material and fit: the three things to check before you buy a new strap.": "Pim aralığı, malzeme ve bilek uyumu: yeni bir kayış almadan önce kontrol etmeniz gereken üç nokta.",
    "When Should a Watch Battery Be Replaced?": "Saat Pili Ne Zaman Değiştirilmelidir?",
    "Typical battery life, the warning signs and why you should not wait until the watch stops.": "Ortalama pil ömrü, zayıflama belirtileri ve saatin tamamen durmasını neden beklememeniz gerektiği.",
    "Difference Between Mechanical and Quartz Watches": "Mekanik ve Quartz Saatler Arasındaki Fark",
    "Two ways of keeping time: how they work, how accurate they are and which one suits you.": "Zamanı ölçmenin iki yolu: nasıl çalışırlar, ne kadar hassastırlar ve hangisi size daha uygundur?",
    "We also carry a small range of everyday tech. Pick a group to see what is in the shop.": "Günlük teknoloji ürünlerinden de seçili bir koleksiyon sunuyoruz. Dükkânda neler olduğunu görmek için bir grup seçin.",
    "[Neighborhood, Street, No], [District / City]": "[Mahalle, Cadde/Sokak, No], [İlçe / İl]",
    "Mon–Sat: 09:00 – 19:00": "Pzt–Cmt: 09:00 – 19:00",
    "Sun: Closed": "Paz: Kapalı",
    "Irmak Saat & İletişim is a local shop for watches and watch straps. We also keep a small range of tech accessories such as phones, phone cases, headphones, charging cables, keyboards, USB flash drives and speakers.": "Irmak Saat & İletişim; saat ve saat kayışı üzerine hizmet veren yerel bir dükkândır. Ayrıca telefonlar, kılıflar, kulaklıklar, şarj kabloları, klavyeler, USB bellekler ve hoparlörler gibi seçili teknoloji aksesuarları da bulunduruyoruz.",
    "Come in, call us, or send a message on WhatsApp. We are happy to help you choose.": "Dükkânımıza uğrayın, bizi arayın veya WhatsApp'tan mesaj atın. Seçim yapmanıza memnuniyetle yardımcı oluruz.",
    "[Shop owner: add a short story about the shop and a real photo of the front here.]": "[Dükkân sahibi: buraya dükkân hakkında kısa bir hikâye ve gerçek ön cephe fotoğrafı ekleyebilirsiniz.]",
    "Contact details": "İletişim bilgileri",
    "Address:": "Adres:",
    "Phone:": "Telefon:",
    "Local time · İzmir": "Yerel saat · İzmir",
    "Mobile / WhatsApp:": "Cep / WhatsApp:",
    "Open now?": "Şu an açık mı?",
    "See weekly hours and the map": "Haftalık saatleri ve haritayı gör",
    "Our product groups": "Ürün gruplarımız",
    "Monday": "Pazartesi",
    "Tuesday": "Salı",
    "Wednesday": "Çarşamba",
    "Thursday": "Perşembe",
    "Friday": "Cuma",
    "Saturday": "Cumartesi",
    "Sunday": "Pazar",
    "On holidays we may be closed. Closures are shown in the banner at the top of every page.": "Resmi tatillerde kapalı olabiliriz. Tatil kapanışları her sayfanın en üstündeki duyuru bandında gösterilir.",
    "Map preview of the shop location.": "Dükkân konumunun harita önizlemesi.",
    "Use the button below to open directions in your map app.": "Harita uygulamanızda yol tarifi açmak için aşağıdaki butonu kullanın.",
    "Short, plain-language articles about looking after your watch and choosing the right strap.": "Saatinize nasıl bakacağınız ve doğru kayışı nasıl seçeceğiniz hakkında kısa, anlaşılır rehber yazıları.",
    "Want information about your watch?": "Saatiniz hakkında bilgi mi almak istiyorsunuz?",
    "Message on WhatsApp": "WhatsApp'tan Yazın",
    "Related Content": "İlgili İçerikler",
    "Strap Models": "Kayış Modelleri",
    "See in Catalog →": "Katalogda gör →",
    "Water-Resistance Test Guide →": "Su Geçirmezlik Testi Rehberi →",
    "Admin Panel": "Yönetici Paneli",
    "Admin": "Yönetici",
    "Admin Login": "Yönetici Girişi",
    "Username": "Kullanıcı Adı",
    "Password": "Şifre",
    "Log in": "Giriş Yap",
    "Log out": "Çıkış Yap",
    "Quick Status Control": "Hızlı Açık / Kapalı Kontrolü",
    "Announcement & Holiday Banner": "Duyuru & Tatil Bandı",
    "Weekly Working Hours": "Haftalık Çalışma Saatleri",
    "Save & Apply": "Kaydet ve Uygula",
    "Reset to Default": "Varsayılana Sıfırla"
  };
  var EN_MAP = {};
  Object.keys(TR_MAP).forEach(function (k) { EN_MAP[TR_MAP[k]] = k; });


  var MONTHS_EN = ["January","February","March","April","May","June","July","August","September","October","November","December"];
  var MONTHS_TR = ["Ocak","Şubat","Mart","Nisan","Mayıs","Haziran","Temmuz","Ağustos","Eylül","Ekim","Kasım","Aralık"];
  function translatePattern(trimmed, lang) {
    var m;
    if (lang === "tr") {
      m = trimmed.match(/^(January|February|March|April|May|June|July|August|September|October|November|December) (\d{1,2}), (\d{4})$/);
      if (m) { return m[2] + " " + MONTHS_TR[MONTHS_EN.indexOf(m[1])] + " " + m[3]; }
      m = trimmed.match(/^•\s*(\d+) min read$/);
      if (m) { return "• " + m[1] + " dk okuma"; }
    } else {
      m = trimmed.match(/^(\d{1,2}) (Ocak|Şubat|Mart|Nisan|Mayıs|Haziran|Temmuz|Ağustos|Eylül|Ekim|Kasım|Aralık) (\d{4})$/);
      if (m) { return MONTHS_EN[MONTHS_TR.indexOf(m[2])] + " " + parseInt(m[1], 10) + ", " + m[3]; }
      m = trimmed.match(/^•\s*(\d+) dk okuma$/);
      if (m) { return "• " + m[1] + " min read"; }
    }
    return null;
  }

  var DAYS_EN = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
  var DAYS_TR = ["Pazar","Pazartesi","Salı","Çarşamba","Perşembe","Cuma","Cumartesi"];
  function swapDates(str, lang) {
    var from = lang === "tr" ? DAYS_EN.concat(MONTHS_EN, ["tomorrow"]) : DAYS_TR.concat(MONTHS_TR, ["yarın"]);
    var to = lang === "tr" ? DAYS_TR.concat(MONTHS_TR, ["yarın"]) : DAYS_EN.concat(MONTHS_EN, ["tomorrow"]);
    from.forEach(function (w, i) { str = str.replace(new RegExp("(^|[^A-Za-z\u00C0-\u017F])" + w + "(?![A-Za-z\u00C0-\u017F])", "g"), function (m, pre) { return pre + to[i]; }); });
    return str;
  }

  function translateText(text, lang) {
    var trimmed = text.trim();
    if (!trimmed) { return text; }
    var map = lang === "tr" ? TR_MAP : EN_MAP;
    if (map[trimmed]) { return text.replace(trimmed, map[trimmed]); }
    var pat = translatePattern(trimmed, lang);
    if (pat) { return text.replace(trimmed, pat); }
    if (lang === "tr") {
      if (trimmed.indexOf("We’re Open Now") === 0 || trimmed.indexOf("We're Open Now") === 0) {
        return trimmed.replace(/We[’']re Open Now/, "Şu An Açığız").replace("Closes:", "Kapanış:");
      }
      if (trimmed.indexOf("Closed") === 0) {
        return swapDates(trimmed.replace("Closed", "Kapalı").replace("Opens:", "Açılış:").replace("Reopens:", "Yeniden Açılış:"), "tr");
      }
      var mEn = trimmed.match(/^Showing (\d+) of (\d+) products$/);
      if (mEn) { return mEn[2] + " üründen " + mEn[1] + " tanesi gösteriliyor"; }
    } else {
      if (trimmed.indexOf("Şu An Açığız") === 0) {
        return trimmed.replace("Şu An Açığız", "We’re Open Now").replace("Kapanış:", "Closes:");
      }
      if (trimmed.indexOf("Kapalı") === 0) {
        return swapDates(trimmed.replace("Kapalı", "Closed").replace("Yeniden Açılış:", "Reopens:").replace("Açılış:", "Opens:"), "en");
      }
      var mTr = trimmed.match(/^(\d+) üründen (\d+) tanesi gösteriliyor$/);
      if (mTr) { return "Showing " + mTr[2] + " of " + mTr[1] + " products"; }
    }
    return text;
  }

  function applyLanguage(lang) {
    document.documentElement.lang = lang;
    var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
    var node;
    while ((node = walker.nextNode())) {
      if (!node.parentElement) { continue; }
      var tag = node.parentElement.tagName;
      if (tag === "SCRIPT" || tag === "STYLE") { continue; }
      var next = translateText(node.nodeValue, lang);
      if (next !== node.nodeValue) { node.nodeValue = next; }
    }
    document.querySelectorAll(".lang-switch__btn").forEach(function (btn) {
      btn.classList.toggle("is-active", btn.getAttribute("data-lang") === lang);
    });
  }

  function setupLanguage() {
    var headerInner = document.querySelector(".header-inner");
    var toggleBtn = document.querySelector(".menu-toggle");
    if (!headerInner) { return; }

    var wrap = headerInner.querySelector(".lang-switch");
    if (!wrap) {
      wrap = document.createElement("div");
      wrap.className = "lang-switch";
      wrap.setAttribute("role", "group");
      wrap.setAttribute("aria-label", "Language");
      wrap.innerHTML =
        '<button type="button" class="lang-switch__btn" data-lang="tr">TR</button>' +
        '<button type="button" class="lang-switch__btn" data-lang="en">EN</button>';

      if (toggleBtn) {
        var actions = document.createElement("div");
        actions.className = "header-actions";
        headerInner.insertBefore(actions, toggleBtn);
        actions.appendChild(wrap);
        actions.appendChild(toggleBtn);
      } else {
        headerInner.appendChild(wrap);
      }
    }

    var current = localStorage.getItem("irmak_lang") || "en";
    var translating = false;
    function syncLang() {
      if (translating) { return; }
      translating = true;
      try { applyLanguage(current); } finally { translating = false; }
    }

    wrap.addEventListener("click", function (e) {
      var b = e.target.closest("[data-lang]");
      if (!b) { return; }
      current = b.getAttribute("data-lang");
      localStorage.setItem("irmak_lang", current);
      syncLang();
    });

    if (window.MutationObserver) {
      var obs = new MutationObserver(function () {
        if (current === "tr") { syncLang(); }
      });
      obs.observe(document.body, { childList: true, subtree: true });
    }

    Irmak.applyLang = syncLang;
    syncLang();
  }

  document.addEventListener("DOMContentLoaded", function () {
    setupMenu();
    setupHeroClock();
    setupLanguage();
  });

  Irmak.ready.then(function (shop) {
    fillFields(shop);
    renderBanner(shop);
    renderStatus(shop);
    if (Irmak.applyLang) { Irmak.applyLang(); }
    window.setTimeout(function () { if (Irmak.applyLang) { Irmak.applyLang(); } }, 350);
    // "Re-evaluated every 60 seconds" (state diagram, Section 7.3)
    window.setInterval(function () {
      renderBanner(shop);
      renderStatus(shop);
      if (Irmak.applyLang) { Irmak.applyLang(); }
    }, 60000);
  }).catch(function (err) {
    console.warn("Could not load site data. Open the site through a web server, not file://.", err);
  });
})();
