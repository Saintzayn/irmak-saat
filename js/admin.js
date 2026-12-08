/*
 * admin.js: shopkeeper admin panel for login, open/closed override,
 * holiday announcements, weekly working hours, shop info and products/images.
 */
(function () {
  "use strict";

  var ACCOUNT_KEY = "irmak_admin_account";
  var SESSION_KEY = "irmak_admin_auth";
  var OVERRIDE_KEY = "irmak_admin_overrides";

  var DAY_LABELS = [
    { day: 1, name: "Pazartesi / Monday" },
    { day: 2, name: "Salı / Tuesday" },
    { day: 3, name: "Çarşamba / Wednesday" },
    { day: 4, name: "Perşembe / Thursday" },
    { day: 5, name: "Cuma / Friday" },
    { day: 6, name: "Cumartesi / Saturday" },
    { day: 0, name: "Pazar / Sunday" }
  ];

  var setupBox = document.getElementById("admin-setup");
  var setupForm = document.getElementById("setup-form");
  var setupError = document.getElementById("setup-error");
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

  function getAdminAccount() {
    try {
      var raw = localStorage.getItem(ACCOUNT_KEY);
      if (!raw) { return null; }
      var acc = JSON.parse(raw);
      return (acc && acc.user && acc.pass) ? acc : null;
    } catch (e) { return null; }
  }

  function loadOverrides() {
    try { return JSON.parse(localStorage.getItem(OVERRIDE_KEY) || "{}"); }
    catch (e) { return {}; }
  }

  function showView() {
    var acc = getAdminAccount();
    var isAuth = sessionStorage.getItem(SESSION_KEY) === "1" && !!acc;
    if (!acc) {
      setupBox.hidden = false;
      loginBox.hidden = true;
      panelBox.hidden = true;
    } else if (!isAuth) {
      setupBox.hidden = true;
      loginBox.hidden = false;
      panelBox.hidden = true;
    } else {
      setupBox.hidden = true;
      loginBox.hidden = true;
      panelBox.hidden = false;
    }
  }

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

  function readAnnouncementsFromForm() {
    if (!document.getElementById("ann-enabled").checked) { return []; }
    var msg = document.getElementById("ann-msg").value.trim();
    var start = document.getElementById("ann-start").value;
    var end = document.getElementById("ann-end").value;
    if (!msg || !start || !end) { return []; }
    return [{
      id: "ann-admin",
      message: msg,
      startDate: start,
      endDate: end,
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

  function resizeImageFile(file, cb) {
    var reader = new FileReader();
    reader.onload = function (ev) {
      var img = new Image();
      img.onload = function () {
        var maxW = 640;
        var scale = img.width > maxW ? (maxW / img.width) : 1;
        var w = Math.round(img.width * scale);
        var h = Math.round(img.height * scale);
        var canvas = document.createElement("canvas");
        canvas.width = w; canvas.height = h;
        canvas.getContext("2d").drawImage(img, 0, 0, w, h);
        cb(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  }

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
      var cat = catById[prod.category] || { image: "assets/img/placeholders/watch.svg" };
      var imgSrc = prod.photoUrl || cat.image;

      var item = document.createElement("div");
      item.className = "admin-product-item";
      item.innerHTML =
        '<div>' +
          '<img class="admin-thumb" src="' + imgSrc + '" alt="">' +
          '<label class="btn btn--outline btn--small" style="width:110px;margin-top:.4rem;font-size:.78rem;padding:.25rem .4rem;min-height:32px">' +
            'Foto Seç<input type="file" accept="image/*" class="p-file" hidden>' +
          '</label>' +
        '</div>' +
        '<div class="admin-product-fields">' +
          '<div class="field" style="margin:0"><label>Ürün Adı</label><input type="text" class="p-name"></div>' +
          '<div class="field" style="margin:0"><label>Kategori</label><select class="p-cat">' + categoryOptionsHtml(prod.category) + '</select></div>' +
          '<div class="field full" style="margin:0"><label>Açıklama</label><input type="text" class="p-desc"></div>' +
          '<div class="field full" style="margin:0"><label>Fotoğraf Yolu / URL</label><input type="text" class="p-photo" placeholder="assets/img/products/..."></div>' +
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
      photoIn.value = prod.photoUrl || "";
      featChk.checked = !!prod.featured;

      nameIn.addEventListener("input", function () { allProducts[idx].name = nameIn.value; });
      catSel.addEventListener("change", function () { allProducts[idx].category = catSel.value; });
      descIn.addEventListener("input", function () { allProducts[idx].description = descIn.value; });
      featChk.addEventListener("change", function () { allProducts[idx].featured = featChk.checked; });
      photoIn.addEventListener("input", function () {
        allProducts[idx].photoUrl = photoIn.value.trim() || null;
        thumb.src = allProducts[idx].photoUrl || (catById[allProducts[idx].category] || cat).image;
      });
      fileIn.addEventListener("change", function () {
        if (!fileIn.files || !fileIn.files[0]) { return; }
        resizeImageFile(fileIn.files[0], function (dataUrl) {
          allProducts[idx].photoUrl = dataUrl;
          photoIn.value = "(Yüklenen Fotoğraf)";
          thumb.src = dataUrl;
        });
      });
      item.querySelector(".p-del").addEventListener("click", function () {
        allProducts.splice(idx, 1);
        renderProductsEditor();
      });

      prodListEl.appendChild(item);
    });
  }

  function downloadJson(filename, data) {
    var blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
  }

  setupForm.addEventListener("submit", function (e) {
    e.preventDefault();
    if (getAdminAccount()) {
      setupError.textContent = "Kayıt kapalıdır: zaten 1 yönetici hesabı mevcut.";
      setupError.hidden = false;
      showView();
      return;
    }
    var u = document.getElementById("setup-user").value.trim();
    var p1 = document.getElementById("setup-pass").value;
    var p2 = document.getElementById("setup-pass2").value;
    if (u.length < 3 || p1.length < 4) {
      setupError.textContent = "Kullanıcı adı en az 3, şifre en az 4 karakter olmalıdır.";
      setupError.hidden = false;
      return;
    }
    if (p1 !== p2) {
      setupError.textContent = "Şifreler eşleşmiyor.";
      setupError.hidden = false;
      return;
    }
    localStorage.setItem(ACCOUNT_KEY, JSON.stringify({ user: u, pass: p1 }));
    sessionStorage.setItem(SESSION_KEY, "1");
    setupError.hidden = true;
    showView();
  });

  loginForm.addEventListener("submit", function (e) {
    e.preventDefault();
    var acc = getAdminAccount();
    var u = document.getElementById("adm-user").value.trim();
    var p = document.getElementById("adm-pass").value;
    if (acc && u === acc.user && p === acc.pass) {
      sessionStorage.setItem(SESSION_KEY, "1");
      loginError.hidden = true;
      showView();
    } else {
      loginError.textContent = "Kullanıcı adı veya şifre hatalı.";
      loginError.hidden = false;
    }
  });

  document.getElementById("logout-btn").addEventListener("click", function () {
    sessionStorage.removeItem(SESSION_KEY);
    showView();
  });

  showView();

  document.querySelectorAll("[data-toggle-pass]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var input = document.getElementById(btn.getAttribute("data-toggle-pass"));
      if (!input) { return; }
      var show = input.type === "password";
      input.type = show ? "text" : "password";
      btn.textContent = show ? "Gizle" : "Göster";
    });
  });

  var changePassForm = document.getElementById("change-pass-form");
  var passMsg = document.getElementById("pass-msg");
  if (changePassForm) {
    changePassForm.addEventListener("submit", function (e) {
      e.preventDefault();
      var acc = getAdminAccount();
      var cur = document.getElementById("cur-pass").value;
      var np1 = document.getElementById("new-pass").value;
      var np2 = document.getElementById("new-pass2").value;

      function showPassMsg(text, ok) {
        passMsg.textContent = text;
        passMsg.className = "alert " + (ok ? "alert--ok" : "alert--error");
        passMsg.hidden = false;
      }

      if (!acc || cur !== acc.pass) {
        showPassMsg("Mevcut şifre yanlış!", false);
        return;
      }
      if (np1.length < 4) {
        showPassMsg("Yeni şifre en az 4 karakter olmalıdır.", false);
        return;
      }
      if (np1 !== np2) {
        showPassMsg("Yeni şifreler eşleşmiyor.", false);
        return;
      }
      localStorage.setItem(ACCOUNT_KEY, JSON.stringify({ user: acc.user, pass: np1 }));
      changePassForm.reset();
      showPassMsg("Şifreniz başarıyla güncellendi!", true);
    });
  }

  Promise.all([window.Irmak.ready, window.Irmak.fetchJson("products.json")]).then(function (res) {
    var ov = loadOverrides();
    var prodData = res[1];
    allCategories = prodData.categories || [];
    allProducts = (Array.isArray(ov.products) ? ov.products : prodData.products).map(function (p) {
      return Object.assign({}, p);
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
      renderProductsEditor();
    });

    document.getElementById("quick-mode").value = ov.quickMode || "auto";
    document.getElementById("quick-msg").value = ov.quickMessage || "";

    var anns = Array.isArray(ov.announcements) ? ov.announcements : (window.Irmak.rawAnnouncements || []);
    if (anns.length > 0) {
      document.getElementById("ann-enabled").checked = true;
      document.getElementById("ann-msg").value = anns[0].message || "";
      document.getElementById("ann-start").value = anns[0].startDate || "";
      document.getElementById("ann-end").value = anns[0].endDate || "";
      document.getElementById("ann-closes").checked = !!anns[0].closesShop;
    }

    var hours = Array.isArray(ov.hours) && ov.hours.length === 7 ? ov.hours : (window.Irmak.rawHours || []);
    renderHoursEditor(hours);

    var shop = window.Irmak.rawShop || {};
    document.getElementById("shop-name").value = shop.name || "";
    document.getElementById("shop-address").value = shop.address || "";
    document.getElementById("shop-phone").value = shop.phone || "";
    document.getElementById("shop-wa").value = shop.whatsappNo || "";
    document.getElementById("shop-map").value = shop.mapQuery || "";

    function saveAll() {
      var next = {
        quickMode: document.getElementById("quick-mode").value,
        quickMessage: document.getElementById("quick-msg").value.trim(),
        announcements: readAnnouncementsFromForm(),
        hours: readHoursFromEditor(),
        shop: readShopFromForm(),
        products: allProducts
      };
      localStorage.setItem(OVERRIDE_KEY, JSON.stringify(next));
      saveMsg.textContent = "Tüm ayarlar, ürünler ve fotoğraflar kaydedildi! Sayfa yenileniyor...";
      saveMsg.hidden = false;
      window.setTimeout(function () { window.location.reload(); }, 650);
    }

    document.getElementById("save-btn").addEventListener("click", saveAll);
    document.getElementById("save-btn-top").addEventListener("click", saveAll);

    var pillBtn = document.getElementById("quick-toggle-pill");
    if (pillBtn) {
      pillBtn.addEventListener("click", function () {
        var isCurrentlyOpen = pillBtn.classList.contains("status--open");
        var nextMode = isCurrentlyOpen ? "closed" : "open";
        document.getElementById("quick-mode").value = nextMode;
        var curOv = loadOverrides();
        curOv.quickMode = nextMode;
        curOv.quickMessage = document.getElementById("quick-msg").value.trim();
        localStorage.setItem(OVERRIDE_KEY, JSON.stringify(curOv));
        saveMsg.textContent = isCurrentlyOpen
          ? "Mağaza KAPALI durumuna alındı! Sayfa yenileniyor..."
          : "Mağaza AÇIK durumuna alındı! Sayfa yenileniyor...";
        saveMsg.hidden = false;
        window.setTimeout(function () { window.location.reload(); }, 450);
      });
    }

    document.getElementById("reset-btn").addEventListener("click", function () {
      localStorage.removeItem(OVERRIDE_KEY);
      saveMsg.textContent = "Varsayılan ayarlara dönüldü! Sayfa yenileniyor...";
      saveMsg.hidden = false;
      window.setTimeout(function () { window.location.reload(); }, 650);
    });

    document.getElementById("dl-products").addEventListener("click", function () {
      downloadJson("products.json", { categories: allCategories, products: allProducts });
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
})();
