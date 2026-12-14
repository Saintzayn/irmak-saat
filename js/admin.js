/*
 * admin.js: shopkeeper admin panel.
 * Sign in with the owner's username + password (Firebase Auth), then edit the open/closed mode,
 * holiday announcement, weekly hours, shop details and products with photos.
 * Everything is saved to Firestore, so all visitors see the change right away.
 */
(function () {
  "use strict";

  var Cloud = window.IrmakCloud;

  var DAY_LABELS = [
    { day: 1, name: "Pazartesi / Monday" },
    { day: 2, name: "Salı / Tuesday" },
    { day: 3, name: "Çarşamba / Wednesday" },
    { day: 4, name: "Perşembe / Thursday" },
    { day: 5, name: "Cuma / Friday" },
    { day: 6, name: "Cumartesi / Saturday" },
    { day: 0, name: "Pazar / Sunday" }
  ];

  var loginBox = document.getElementById("admin-login");
  var panelBox = document.getElementById("admin-panel");
  var loginForm = document.getElementById("login-form");
  var loginError = document.getElementById("login-error");
  var saveMsg = document.getElementById("save-msg");
  var hoursEditor = document.getElementById("hours-editor");
  var prodListEl = document.getElementById("product-editor-list");
  var prodFilterEl = document.getElementById("prod-filter-cat");

  var allCategories = [];
  var allProducts = [];
  var pendingPhotos = {};   // product id -> resized JPEG data URL, not saved yet
  var deletedPhotos = [];   // product ids whose uploaded photo should be removed on save
  var productsDirty = false;
  var saved = { quickMode: "auto", quickMessage: "", announcements: [], hours: [], shop: {} };

  /* ---------------------------------------------------------- views / login */
  function show(view) {
    loginBox.hidden = view !== "login";
    panelBox.hidden = view !== "panel";
  }

  function showView() {
    if (!Cloud || !Cloud.enabled) {
      loginError.textContent = "Bulut bağlantısı ayarlanmamış (js/firebase-config.js).";
      loginError.hidden = false;
      show("login");
      return;
    }
    if (!Cloud.session()) { show("login"); return; }
    Cloud.getToken().then(function (token) { show(token ? "panel" : "login"); });
  }

  loginForm.addEventListener("submit", function (e) {
    e.preventDefault();
    var btn = document.getElementById("login-btn");
    var u = document.getElementById("adm-user").value.trim();
    var p = document.getElementById("adm-pass").value;
    btn.disabled = true;
    loginError.hidden = true;
    Cloud.signIn(u, p, document.getElementById("adm-remember").checked).then(function () {
      document.getElementById("adm-pass").value = "";
      showView();
    }).catch(function (err) {
      loginError.textContent = err.message || "Giriş yapılamadı.";
      loginError.hidden = false;
    }).then(function () { btn.disabled = false; });
  });

  document.getElementById("logout-btn").addEventListener("click", function () {
    Cloud.signOut();
    showView();
  });

  document.querySelectorAll("[data-toggle-pass]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var input = document.getElementById(btn.getAttribute("data-toggle-pass"));
      if (!input) { return; }
      var showPass = input.type === "password";
      input.type = showPass ? "text" : "password";
      btn.textContent = showPass ? "Gizle" : "Göster";
    });
  });

  var changePassForm = document.getElementById("change-pass-form");
  var passMsg = document.getElementById("pass-msg");
  if (changePassForm) {
    changePassForm.addEventListener("submit", function (e) {
      e.preventDefault();
      var cur = document.getElementById("cur-pass").value;
      var np1 = document.getElementById("new-pass").value;
      var np2 = document.getElementById("new-pass2").value;
      function say(text, ok) {
        passMsg.textContent = text;
        passMsg.className = "alert " + (ok ? "alert--ok" : "alert--error");
        passMsg.hidden = false;
      }
      if (np1.length < 6) { say("Yeni şifre en az 6 karakter olmalıdır.", false); return; }
      if (np1 !== np2) { say("Yeni şifreler eşleşmiyor.", false); return; }
      Cloud.changePassword(cur, np1).then(function () {
        changePassForm.reset();
        say("Şifreniz başarıyla güncellendi!", true);
      }).catch(function (err) { say(err.message || "Şifre güncellenemedi.", false); });
    });
  }

  /* ---------------------------------------------------------- hours editor */
  function renderHoursEditor(hoursList) {
    var byDay = {};
    hoursList.forEach(function (h) { byDay[h.day] = h; });
    hoursEditor.textContent = "";

    DAY_LABELS.forEach(function (item) {
      var h = byDay[item.day] || { day: item.day, opening: null, closing: null };
      var isOff = !h.opening || !h.closing;
      var row = document.createElement("div");
      row.className = "admin-hours-row";
      row.setAttribute("data-edit-day", item.day);
      row.innerHTML =
        '<strong>' + item.name + '</strong>' +
        '<input type="time" class="h-open" value="' + (h.opening || "09:00") + '"' + (isOff ? " disabled" : "") + '>' +
        '<input type="time" class="h-close" value="' + (h.closing || "19:00") + '"' + (isOff ? " disabled" : "") + '>' +
        '<label style="display:flex;align-items:center;gap:.3rem;font-size:.85rem;cursor:pointer">' +
        '<input type="checkbox" class="h-off"' + (isOff ? " checked" : "") + '> Kapalı</label>';

      var offChk = row.querySelector(".h-off");
      var openIn = row.querySelector(".h-open");
      var closeIn = row.querySelector(".h-close");
      offChk.addEventListener("change", function () {
        openIn.disabled = offChk.checked;
        closeIn.disabled = offChk.checked;
      });
      hoursEditor.appendChild(row);
    });
  }

  function readHoursFromEditor() {
    var list = [];
    hoursEditor.querySelectorAll("[data-edit-day]").forEach(function (row) {
      var day = Number(row.getAttribute("data-edit-day"));
      var off = row.querySelector(".h-off").checked;
      list.push({
        day: day,
        opening: off ? null : (row.querySelector(".h-open").value || "09:00"),
        closing: off ? null : (row.querySelector(".h-close").value || "19:00")
      });
    });
    return list;
  }

  /* ---------------------------------------------------------- announcement / shop forms */
  function istanbulToday() {
    try { return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" }).format(new Date()); }
    catch (e) { return new Date().toISOString().slice(0, 10); }
  }
  function addDaysIso(iso, n) {
    var d = new Date(iso + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  /* Empty dates used to make the announcement silently disappear. Now they default to
     "from today, for 7 days" and the form shows the dates that were used. */
  function fillAnnouncementDates() {
    var startEl = document.getElementById("ann-start");
    var endEl = document.getElementById("ann-end");
    if (!startEl.value) { startEl.value = istanbulToday(); }
    if (!endEl.value || endEl.value < startEl.value) { endEl.value = addDaysIso(startEl.value, 7); }
  }
  function readAnnouncementsFromForm() {
    if (!document.getElementById("ann-enabled").checked) { return []; }
    var msg = document.getElementById("ann-msg").value.trim();
    if (!msg) { return []; }
    fillAnnouncementDates();
    return [{
      id: "ann-admin",
      message: msg,
      startDate: document.getElementById("ann-start").value,
      endDate: document.getElementById("ann-end").value,
      closesShop: document.getElementById("ann-closes").checked
    }];
  }

  function readShopFromForm() {
    var base = window.Irmak.rawShop || {};
    var phone = document.getElementById("shop-phone").value.trim();
    return Object.assign({}, base, {
      name: document.getElementById("shop-name").value.trim() || base.name,
      address: document.getElementById("shop-address").value.trim(),
      phone: phone,
      phoneTel: phone.replace(/[^+\d]/g, "") || base.phoneTel,
      whatsappNo: document.getElementById("shop-wa").value.trim(),
      mapQuery: document.getElementById("shop-map").value.trim()
    });
  }

  /* ---------------------------------------------------------- photos */
  /* Shrinks a photo to about 800 px wide so that it stays well below the 1 MB Firestore document limit. */
  function resizeImageFile(file, cb, onError) {
    var reader = new FileReader();
    reader.onload = function (ev) {
      var img = new Image();
      img.onload = function () {
        var maxW = 800;
        var scale = img.width > maxW ? (maxW / img.width) : 1;
        var w = Math.round(img.width * scale);
        var h = Math.round(img.height * scale);
        var canvas = document.createElement("canvas");
        canvas.width = w; canvas.height = h;
        canvas.getContext("2d").drawImage(img, 0, 0, w, h);
        var quality = 0.8, data = canvas.toDataURL("image/jpeg", quality);
        while (data.length > 600000 && quality > 0.4) {
          quality -= 0.1;
          data = canvas.toDataURL("image/jpeg", quality);
        }
        cb(data);
      };
      img.onerror = function () { if (onError) { onError(); } };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  }

  /* ---------------------------------------------------------- products editor */
  function categoryOptionsHtml(selectedId) {
    return allCategories.map(function (c) {
      return '<option value="' + c.id + '"' + (c.id === selectedId ? " selected" : "") + '>' + c.label + '</option>';
    }).join("");
  }

  function renderProductsEditor() {
    var filterCat = prodFilterEl.value;
    var catById = {};
    allCategories.forEach(function (c) { catById[c.id] = c; });
    prodListEl.textContent = "";

    allProducts.forEach(function (prod, idx) {
      if (filterCat !== "ALL" && prod.category !== filterCat) { return; }
      var placeholder = function () { return window.Irmak.base + (catById[allProducts[idx].category] || { image: "assets/img/placeholders/watch.svg" }).image; };

      var item = document.createElement("div");
      item.className = "admin-product-item";
      item.innerHTML =
        '<div>' +
          '<img class="admin-thumb" alt="">' +
          '<label class="btn btn--outline btn--small" style="width:110px;margin-top:.4rem;font-size:.78rem;padding:.25rem .4rem;min-height:32px">' +
            'Foto Seç<input type="file" accept="image/*" class="p-file" hidden>' +
          '</label>' +
        '</div>' +
        '<div class="admin-product-fields">' +
          '<div class="field" style="margin:0"><label>Ürün Adı</label><input type="text" class="p-name"></div>' +
          '<div class="field" style="margin:0"><label>Kategori</label><select class="p-cat">' + categoryOptionsHtml(prod.category) + '</select></div>' +
          '<div class="field full" style="margin:0"><label>Açıklama</label><input type="text" class="p-desc"></div>' +
          '<div class="field full" style="margin:0"><label>Fotoğraf Yolu (isteğe bağlı)</label><input type="text" class="p-photo" placeholder="assets/img/products/..."></div>' +
          '<label class="check-row" style="margin:0"><input type="checkbox" class="p-feat"> Ana sayfada öne çıkar</label>' +
        '</div>' +
        '<div><button type="button" class="btn btn--outline btn--small p-del" style="color:#991b1b;border-color:#fca5a5">Sil</button></div>';

      var thumb = item.querySelector(".admin-thumb");
      var nameIn = item.querySelector(".p-name");
      var catSel = item.querySelector(".p-cat");
      var descIn = item.querySelector(".p-desc");
      var photoIn = item.querySelector(".p-photo");
      var featChk = item.querySelector(".p-feat");
      var fileIn = item.querySelector(".p-file");

      nameIn.value = prod.name || "";
      descIn.value = prod.description || "";
      featChk.checked = !!prod.featured;

      // thumbnail + photo path field
      if (prod.cloudPhoto) {
        photoIn.value = "(Yüklenen fotoğraf)";
        thumb.src = pendingPhotos[prod.id] || placeholder();
        if (!pendingPhotos[prod.id]) {
          Cloud.getPhoto(prod.id, prod.photoVersion).then(function (d) { if (d) { thumb.src = d; } });
        }
      } else {
        photoIn.value = prod.photoUrl || "";
        thumb.src = prod.photoUrl ? window.Irmak.base + prod.photoUrl : placeholder();
      }

      function touch() { productsDirty = true; }
      nameIn.addEventListener("input", function () { allProducts[idx].name = nameIn.value; touch(); });
      catSel.addEventListener("change", function () { allProducts[idx].category = catSel.value; touch(); });
      descIn.addEventListener("input", function () { allProducts[idx].description = descIn.value; touch(); });
      featChk.addEventListener("change", function () { allProducts[idx].featured = featChk.checked; touch(); });
      photoIn.addEventListener("input", function () {
        var p = allProducts[idx];
        if (p.cloudPhoto) { deletedPhotos.push(p.id); delete pendingPhotos[p.id]; }
        p.cloudPhoto = false; p.photoVersion = null;
        p.photoUrl = photoIn.value.trim() || null;
        thumb.src = p.photoUrl ? window.Irmak.base + p.photoUrl : placeholder();
        touch();
      });
      fileIn.addEventListener("change", function () {
        if (!fileIn.files || !fileIn.files[0]) { return; }
        resizeImageFile(fileIn.files[0], function (dataUrl) {
          var p = allProducts[idx];
          pendingPhotos[p.id] = dataUrl;
          p.cloudPhoto = true; p.photoVersion = Date.now(); p.photoUrl = null;
          photoIn.value = "(Yüklenen fotoğraf)";
          thumb.src = dataUrl;
          touch();
        }, function () {
          window.alert("Bu dosya bir fotoğraf olarak okunamadı.");
        });
      });
      item.querySelector(".p-del").addEventListener("click", function () {
        var p = allProducts[idx];
        if (p.cloudPhoto) { deletedPhotos.push(p.id); delete pendingPhotos[p.id]; }
        allProducts.splice(idx, 1);
        touch();
        renderProductsEditor();
      });

      prodListEl.appendChild(item);
    });
  }

  function cleanProduct(p) {
    return {
      id: p.id, name: p.name || "", category: p.category, description: p.description || "",
      featured: !!p.featured,
      photoUrl: p.cloudPhoto ? null : (p.photoUrl || null),
      cloudPhoto: !!p.cloudPhoto,
      photoVersion: p.cloudPhoto ? (p.photoVersion || Date.now()) : null
    };
  }

  function downloadJson(filename, data) {
    var blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
  }

  /* ---------------------------------------------------------- saving */
  function say(text, ok) {
    saveMsg.textContent = text;
    saveMsg.className = "alert " + (ok === false ? "alert--error" : "alert--ok");
    saveMsg.hidden = false;
  }
  function setBusy(busy) {
    ["save-btn", "save-btn-top", "reset-btn", "quick-toggle-pill"].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) { el.disabled = busy; }
    });
  }
  document.getElementById("ann-enabled").addEventListener("change", function () {
    if (this.checked) { fillAnnouncementDates(); }
  });

  function reloadSoon(ms) { window.setTimeout(function () { window.location.reload(); }, ms); }
  function fail(err) {
    setBusy(false);
    if (err && err.status === 401) { Cloud.signOut(); showView(); }
    say((err && err.message) || "Kaydedilemedi.", false);
  }

  function saveConfig(cfg) {
    cfg.updatedAt = new Date().toISOString();
    return Cloud.setDoc("site/config", cfg).then(function () { saved = cfg; });
  }

  function saveAll() {
    if (document.getElementById("ann-enabled").checked && !document.getElementById("ann-msg").value.trim()) {
      say("Duyuru bandı açık ama duyuru metni boş. Metni yazın ya da bandı kapatın.", false);
      return;
    }
    var cfg = {
      quickMode: document.getElementById("quick-mode").value,
      quickMessage: document.getElementById("quick-msg").value.trim(),
      announcements: readAnnouncementsFromForm(),
      hours: readHoursFromEditor(),
      shop: readShopFromForm()
    };
    setBusy(true);
    say("Kaydediliyor...", true);

    // 1) uploaded photos, 2) product list, 3) configuration, 4) removed photos
    var photoIds = Object.keys(pendingPhotos);
    var chain = Promise.resolve();
    photoIds.forEach(function (id) {
      chain = chain.then(function () { return Cloud.setDoc("photos/" + encodeURIComponent(id), { data: pendingPhotos[id] }); });
    });
    chain = chain.then(function () {
      if (!productsDirty) { return null; }
      return Cloud.setDoc("site/products", { items: allProducts.map(cleanProduct), updatedAt: new Date().toISOString() });
    }).then(function () {
      return saveConfig(cfg);
    }).then(function () {
      return Promise.all(deletedPhotos.map(function (id) {
        return Cloud.deleteDoc("photos/" + encodeURIComponent(id)).catch(function () { /* best effort */ });
      }));
    });
    chain.then(function () {
      say("Tüm değişiklikler kaydedildi ve yayında! Sayfa yenileniyor...", true);
      reloadSoon(900);
    }).catch(fail);
  }

  /* ---------------------------------------------------------- startup */
  Promise.all([window.Irmak.ready, window.Irmak.loadProducts()]).then(function (res) {
    var prodData = res[1];
    var remote = window.Irmak.remote || {};
    allCategories = prodData.categories || [];
    allProducts = (prodData.products || []).map(function (p, i) {
      var copy = Object.assign({}, p);
      if (!copy.id) { copy.id = "p-" + Date.now() + "-" + i; productsDirty = true; }
      return copy;
    });

    allCategories.forEach(function (c) {
      var opt = document.createElement("option");
      opt.value = c.id; opt.textContent = c.label;
      prodFilterEl.appendChild(opt);
    });
    prodFilterEl.addEventListener("change", renderProductsEditor);
    renderProductsEditor();

    document.getElementById("add-prod-btn").addEventListener("click", function () {
      var cat = prodFilterEl.value !== "ALL" ? prodFilterEl.value : "WATCH";
      allProducts.unshift({
        id: "p-" + Date.now(),
        name: "Yeni Ürün",
        category: cat,
        description: "Ürün açıklaması...",
        photoUrl: null,
        featured: false
      });
      productsDirty = true;
      renderProductsEditor();
    });

    document.getElementById("quick-mode").value = remote.quickMode || "auto";
    document.getElementById("quick-msg").value = remote.quickMessage || "";

    // Only an announcement the owner saved is loaded into the form; the sample in data/announcements.json is not.
    var anns = Array.isArray(remote.announcements) ? remote.announcements : [];
    if (anns.length > 0) {
      document.getElementById("ann-enabled").checked = true;
      document.getElementById("ann-msg").value = anns[0].message || "";
      document.getElementById("ann-start").value = anns[0].startDate || "";
      document.getElementById("ann-end").value = anns[0].endDate || "";
      document.getElementById("ann-closes").checked = !!anns[0].closesShop;
    }

    var hours = window.Irmak.rawHours || [];
    renderHoursEditor(hours);

    var shop = window.Irmak.rawShop || {};
    document.getElementById("shop-name").value = shop.name || "";
    document.getElementById("shop-address").value = shop.address || "";
    document.getElementById("shop-phone").value = shop.phone || "";
    document.getElementById("shop-wa").value = shop.whatsappNo || "";
    document.getElementById("shop-map").value = shop.mapQuery || "";

    saved = {
      quickMode: remote.quickMode || "auto",
      quickMessage: remote.quickMessage || "",
      announcements: anns,
      hours: hours,
      shop: shop
    };

    document.getElementById("save-btn").addEventListener("click", saveAll);
    document.getElementById("save-btn-top").addEventListener("click", saveAll);

    // One tap: open <-> closed. Only the quick mode changes; other unsaved form edits are not sent.
    var pillBtn = document.getElementById("quick-toggle-pill");
    if (pillBtn) {
      pillBtn.addEventListener("click", function () {
        var isCurrentlyOpen = pillBtn.classList.contains("status--open");
        var nextMode = isCurrentlyOpen ? "closed" : "open";
        document.getElementById("quick-mode").value = nextMode;
        var cfg = Object.assign({}, saved, {
          quickMode: nextMode,
          quickMessage: document.getElementById("quick-msg").value.trim()
        });
        setBusy(true);
        say(isCurrentlyOpen ? "Mağaza KAPALI yapılıyor..." : "Mağaza AÇIK yapılıyor...", true);
        saveConfig(cfg).then(function () {
          say(isCurrentlyOpen ? "Mağaza KAPALI durumuna alındı! Sayfa yenileniyor..." : "Mağaza AÇIK durumuna alındı! Sayfa yenileniyor...", true);
          reloadSoon(700);
        }).catch(fail);
      });
    }

    // Back to the defaults in data/*.json (removes the saved copies; uploaded photos are removed too).
    document.getElementById("reset-btn").addEventListener("click", function () {
      if (!window.confirm("Buluttaki tüm kayıtlı değişiklikler silinip data/ klasöründeki varsayılan değerlere dönülecek. Emin misiniz?")) { return; }
      setBusy(true);
      var ids = allProducts.filter(function (p) { return p.cloudPhoto; }).map(function (p) { return p.id; });
      Promise.all(ids.map(function (id) { return Cloud.deleteDoc("photos/" + encodeURIComponent(id)).catch(function () {}); }))
        .then(function () { return Cloud.deleteDoc("site/products"); })
        .then(function () { return Cloud.deleteDoc("site/config"); })
        .then(function () {
          say("Varsayılan ayarlara dönüldü! Sayfa yenileniyor...", true);
          reloadSoon(800);
        }).catch(fail);
    });

    document.getElementById("dl-products").addEventListener("click", function () {
      downloadJson("products.json", { categories: allCategories, products: allProducts.map(cleanProduct) });
    });
    document.getElementById("dl-shop").addEventListener("click", function () {
      downloadJson("shop.json", readShopFromForm());
    });
    document.getElementById("dl-hours").addEventListener("click", function () {
      downloadJson("working-hours.json", readHoursFromEditor());
    });
    document.getElementById("dl-ann").addEventListener("click", function () {
      downloadJson("announcements.json", readAnnouncementsFromForm());
    });
  });

  showView();
})();
