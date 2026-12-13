/*
 * cloud.js: tiny Firebase client built on the public REST APIs (no SDK, no CDN).
 *   - Firestore: read documents (everyone) and write documents (shop owner only, see Firestore rules)
 *   - Auth: sign in with username + password, refresh the session, change the password
 *
 * Documents used:
 *   site/config     quickMode, quickMessage, announcements[], hours[], shop{}
 *   site/products   items[]               (product list; replaces data/products.json when present)
 *   photos/<id>     data                  (one resized JPEG data URL per uploaded product photo)
 *
 * Every read fails soft: if Firebase is unreachable the site keeps using the JSON files in data/.
 */
(function () {
  "use strict";

  var cfg = window.IRMAK_FIREBASE || {};
  var SESSION_KEY = "irmak_cloud_session";
  var enabled = !!(cfg.apiKey && cfg.projectId);

  var AUTH = cfg.authBase || "https://identitytoolkit.googleapis.com";
  var TOKEN = cfg.tokenBase || "https://securetoken.googleapis.com";
  var STORE = cfg.firestoreBase || "https://firestore.googleapis.com";

  /* ---------------------------------------------------------- Firestore value encoding */
  function encode(v) {
    if (v === null || v === undefined) { return { nullValue: null }; }
    if (typeof v === "boolean") { return { booleanValue: v }; }
    if (typeof v === "number") { return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v }; }
    if (typeof v === "string") { return { stringValue: v }; }
    if (Array.isArray(v)) { return { arrayValue: { values: v.map(encode) } }; }
    return { mapValue: { fields: encodeFields(v) } };
  }
  function encodeFields(obj) {
    var out = {};
    Object.keys(obj).forEach(function (k) { if (obj[k] !== undefined) { out[k] = encode(obj[k]); } });
    return out;
  }
  function decode(v) {
    if (!v) { return null; }
    if ("stringValue" in v) { return v.stringValue; }
    if ("integerValue" in v) { return Number(v.integerValue); }
    if ("doubleValue" in v) { return v.doubleValue; }
    if ("booleanValue" in v) { return v.booleanValue; }
    if ("nullValue" in v) { return null; }
    if ("timestampValue" in v) { return v.timestampValue; }
    if ("arrayValue" in v) { return (v.arrayValue.values || []).map(decode); }
    if ("mapValue" in v) { return decodeFields(v.mapValue.fields || {}); }
    return null;
  }
  function decodeFields(fields) {
    var out = {};
    Object.keys(fields).forEach(function (k) { out[k] = decode(fields[k]); });
    return out;
  }

  function docUrl(path) {
    return STORE + "/v1/projects/" + encodeURIComponent(cfg.projectId) + "/databases/(default)/documents/" + path;
  }

  function withTimeout(ms) {
    var ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = window.setTimeout(function () { if (ctl) { ctl.abort(); } }, ms);
    return { signal: ctl ? ctl.signal : undefined, done: function () { window.clearTimeout(timer); } };
  }

  /* ---------------------------------------------------------- reads (public) */
  /* Resolves to the decoded document, or null when it does not exist or Firebase is unreachable. */
  function getDoc(path, timeoutMs) {
    if (!enabled) { return Promise.resolve(null); }
    var t = withTimeout(timeoutMs || 3500);
    return fetch(docUrl(path) + "?key=" + encodeURIComponent(cfg.apiKey), { cache: "no-store", signal: t.signal })
      .then(function (r) { t.done(); getDoc.status[path] = r.status; return r.ok ? r.json() : null; })
      .then(function (j) { return j && j.fields ? decodeFields(j.fields) : null; })
      .catch(function () { t.done(); return null; });
  }

  getDoc.status = {};

  var photoCache = {};
  function getPhoto(id, version) {
    var key = "irmak_photo_" + id + "_" + (version || 0);
    if (photoCache[key]) { return Promise.resolve(photoCache[key]); }
    try {
      var hit = sessionStorage.getItem(key);
      if (hit) { photoCache[key] = hit; return Promise.resolve(hit); }
    } catch (e) { /* storage may be unavailable */ }
    return getDoc("photos/" + encodeURIComponent(id), 6000).then(function (d) {
      var data = d && d.data ? d.data : null;
      if (data) {
        photoCache[key] = data;
        try { sessionStorage.setItem(key, data); } catch (e) { /* quota: ignore */ }
      }
      return data;
    });
  }

  /* ---------------------------------------------------------- auth */
  function authError(res, body) {
    var code = (body && body.error && body.error.message) || ("HTTP " + res.status);
    var map = {
      INVALID_LOGIN_CREDENTIALS: "Kullanıcı adı veya şifre hatalı.",
      INVALID_PASSWORD: "Kullanıcı adı veya şifre hatalı.",
      EMAIL_NOT_FOUND: "Kullanıcı adı veya şifre hatalı.",
      INVALID_EMAIL: "Kullanıcı adı geçersiz.",
      USER_DISABLED: "Bu hesap devre dışı bırakılmış.",
      TOO_MANY_ATTEMPTS_TRY_LATER: "Çok fazla hatalı deneme. Lütfen biraz sonra tekrar deneyin.",
      WEAK_PASSWORD: "Yeni şifre en az 6 karakter olmalıdır.",
      CREDENTIAL_TOO_OLD_LOGIN_AGAIN: "Güvenlik için çıkış yapıp yeniden giriş yapın."
    };
    var key = String(code).split(" ")[0];
    var err = new Error(map[key] || ("Giriş yapılamadı (" + code + ")."));
    err.code = key;
    return err;
  }

  function post(url, body, asForm) {
    var opt = { method: "POST", headers: {} };
    if (asForm) {
      opt.headers["Content-Type"] = "application/x-www-form-urlencoded";
      opt.body = Object.keys(body).map(function (k) { return encodeURIComponent(k) + "=" + encodeURIComponent(body[k]); }).join("&");
    } else {
      opt.headers["Content-Type"] = "application/json";
      opt.body = JSON.stringify(body);
    }
    return fetch(url, opt).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (json) {
        if (!res.ok) { throw authError(res, json); }
        return json;
      });
    }, function () {
      var err = new Error("Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edin; reklam engelleyici, VPN veya okul/iş ağı Google bağlantılarını engelliyor olabilir.");
      err.code = "NETWORK";
      throw err;
    });
  }

  function emailFor(username) {
    return String(username || "").trim().toLowerCase() + "@" + (cfg.usernameDomain || "example.com");
  }

  var session = null; // { refreshToken, idToken, expiresAt, uid, user }
  function loadSession() {
    if (session) { return session; }
    try {
      var raw = sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY);
      session = raw ? JSON.parse(raw) : null;
    } catch (e) { session = null; }
    return session;
  }
  function saveSession(s, remember) {
    session = s;
    try {
      sessionStorage.removeItem(SESSION_KEY); localStorage.removeItem(SESSION_KEY);
      (remember ? localStorage : sessionStorage).setItem(SESSION_KEY, JSON.stringify(s));
    } catch (e) { /* ignore */ }
  }
  function clearSession() {
    session = null;
    try { sessionStorage.removeItem(SESSION_KEY); localStorage.removeItem(SESSION_KEY); } catch (e) { /* ignore */ }
  }

  function signIn(username, password, remember) {
    return post(AUTH + "/v1/accounts:signInWithPassword?key=" + encodeURIComponent(cfg.apiKey), {
      email: emailFor(username), password: password, returnSecureToken: true
    }).then(function (r) {
      saveSession({
        user: String(username).trim().toLowerCase(),
        uid: r.localId,
        idToken: r.idToken,
        refreshToken: r.refreshToken,
        expiresAt: Date.now() + (Number(r.expiresIn) || 3600) * 1000
      }, !!remember);
      return session;
    });
  }

  /* Resolves to a valid ID token, refreshing it when it is about to expire; null when not signed in. */
  function getToken() {
    var s = loadSession();
    if (!s) { return Promise.resolve(null); }
    if (s.idToken && s.expiresAt - Date.now() > 60000) { return Promise.resolve(s.idToken); }
    return post(TOKEN + "/v1/token?key=" + encodeURIComponent(cfg.apiKey),
      { grant_type: "refresh_token", refresh_token: s.refreshToken }, true)
      .then(function (r) {
        var remember = !!localStorage.getItem(SESSION_KEY);
        saveSession({
          user: s.user, uid: r.user_id || s.uid, idToken: r.id_token,
          refreshToken: r.refresh_token || s.refreshToken,
          expiresAt: Date.now() + (Number(r.expires_in) || 3600) * 1000
        }, remember);
        return session.idToken;
      })
      .catch(function () { clearSession(); return null; });
  }

  function changePassword(currentPassword, newPassword) {
    var s = loadSession();
    if (!s) { return Promise.reject(new Error("Önce giriş yapın.")); }
    // Re-check the current password, then set the new one.
    return post(AUTH + "/v1/accounts:signInWithPassword?key=" + encodeURIComponent(cfg.apiKey), {
      email: emailFor(s.user), password: currentPassword, returnSecureToken: true
    }).then(function (r) {
      return post(AUTH + "/v1/accounts:update?key=" + encodeURIComponent(cfg.apiKey), {
        idToken: r.idToken, password: newPassword, returnSecureToken: true
      });
    }).then(function (r) {
      var remember = !!localStorage.getItem(SESSION_KEY);
      saveSession({
        user: s.user, uid: s.uid, idToken: r.idToken, refreshToken: r.refreshToken,
        expiresAt: Date.now() + (Number(r.expiresIn) || 3600) * 1000
      }, remember);
    });
  }

  /* ---------------------------------------------------------- writes (owner only) */
  function writeError(res) {
    var e = new Error(res.status === 401 || res.status === 403
      ? "Kaydetme izni yok. Oturum süresi dolmuş olabilir; çıkış yapıp yeniden giriş yapın."
      : "Kaydedilemedi (HTTP " + res.status + ").");
    e.status = res.status;
    return e;
  }
  function authed(method, path, body) {
    return getToken().then(function (token) {
      if (!token) { var e = new Error("Oturum bulunamadı. Lütfen yeniden giriş yapın."); e.status = 401; throw e; }
      var opt = { method: method, headers: { "Authorization": "Bearer " + token } };
      if (body) { opt.headers["Content-Type"] = "application/json"; opt.body = JSON.stringify(body); }
      return fetch(docUrl(path) + "?key=" + encodeURIComponent(cfg.apiKey), opt);
    }).then(function (res) { if (!res.ok) { throw writeError(res); } return res; });
  }
  function setDoc(path, obj) { return authed("PATCH", path, { fields: encodeFields(obj) }); }
  function deleteDoc(path) { return authed("DELETE", path); }

  window.IrmakCloud = {
    enabled: enabled,
    getDoc: getDoc, getPhoto: getPhoto,
    signIn: signIn, signOut: clearSession, getToken: getToken, changePassword: changePassword,
    session: loadSession, setDoc: setDoc, deleteDoc: deleteDoc,
    _encode: encode, _decode: decode
  };
})();
