/*
 * shop.js: content-layer model (see UML class diagram, Section 7.2 of the report).
 * Classes: Shop, WorkingHours, Announcement.
 * No DOM code here, so the same file can be tested in Node.
 */
(function (root) {
  "use strict";

  var DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  var MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July",
    "August", "September", "October", "November", "December"];

  function pad(n) { return String(n).padStart(2, "0"); }
  function toMinutes(hhmm) { var p = hhmm.split(":"); return Number(p[0]) * 60 + Number(p[1]); }

  function parseDate(dateStr) {
    var p = dateStr.split("-").map(Number);
    return { y: p[0], m: p[1], d: p[2] };
  }
  function dayOfWeek(dateStr) {
    var p = parseDate(dateStr);
    return new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay();
  }
  function addDays(dateStr, n) {
    var p = parseDate(dateStr);
    var t = new Date(Date.UTC(p.y, p.m - 1, p.d + n));
    return t.getUTCFullYear() + "-" + pad(t.getUTCMonth() + 1) + "-" + pad(t.getUTCDate());
  }
  function formatDate(dateStr) {
    var p = parseDate(dateStr);
    return DAY_NAMES[dayOfWeek(dateStr)] + " " + p.d + " " + MONTH_NAMES[p.m - 1];
  }

  /* Current date and time in the shop's own time zone, so a visitor abroad
     still sees the right status. */
  function clockInZone(timeZone, date) {
    var parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: timeZone, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hourCycle: "h23"
    }).formatToParts(date || new Date());
    function get(type) { return parts.filter(function (p) { return p.type === type; })[0].value; }
    var dateStr = get("year") + "-" + get("month") + "-" + get("day");
    return { dateStr: dateStr, day: dayOfWeek(dateStr), minutes: Number(get("hour")) * 60 + Number(get("minute")) };
  }

  /* Test helper: "2027-05-17T12:30" is read as shop-local time. */
  function clockFromString(str) {
    var m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/.exec(str || "");
    if (!m) return null;
    return { dateStr: m[1], day: dayOfWeek(m[1]), minutes: Number(m[2]) * 60 + Number(m[3]) };
  }

  /* ---------------------------------------------------------------- Announcement */
  function Announcement(o) {
    this.id = o.id;
    this.message = o.message;
    this.startDate = o.startDate;
    this.endDate = o.endDate;
    this.closesShop = !!o.closesShop;
  }
  Announcement.prototype.isActive = function (dateStr) {
    // ISO dates (YYYY-MM-DD) compare correctly as strings
    return this.startDate <= dateStr && dateStr <= this.endDate;
  };

  /* ---------------------------------------------------------------- WorkingHours */
  function WorkingHours(o) {
    this.day = o.day;
    this.opening = o.opening || null;
    this.closing = o.closing || null;
  }
  Object.defineProperty(WorkingHours.prototype, "isDayOff", {
    get: function () { return !this.opening || !this.closing; }
  });
  WorkingHours.prototype.isOpen = function (minutes) {
    if (this.isDayOff) return false;
    return toMinutes(this.opening) <= minutes && minutes < toMinutes(this.closing);
  };

  /* ---------------------------------------------------------------- Shop */
  function Shop(info, hoursList, announcementList) {
    Object.assign(this, info);
    this.workingHours = hoursList.map(function (h) { return new WorkingHours(h); });
    this.announcements = announcementList.map(function (a) { return new Announcement(a); });
  }

  Shop.prototype.now = function (override) {
    return clockFromString(override) || clockInZone(this.timezone || "Europe/Istanbul");
  };

  Shop.prototype.hoursFor = function (day) {
    return this.workingHours.filter(function (h) { return h.day === day; })[0] ||
      new WorkingHours({ day: day });
  };

  /* First announcement whose dates cover the given day (drives the banner). */
  Shop.prototype.currentAnnouncement = function (dateStr) {
    return this.announcements.filter(function (a) { return a.isActive(dateStr); })[0] || null;
  };

  /* Announcement that closes the shop on the given day, if any. */
  Shop.prototype.closureOn = function (dateStr) {
    return this.announcements.filter(function (a) { return a.closesShop && a.isActive(dateStr); })[0] || null;
  };

  /* Next day and time the shop opens. Closure announcements are checked first. */
  Shop.prototype.nextOpening = function (clock, skipToday) {
    for (var i = 0; i < 400; i++) {
      if (i === 0 && skipToday) continue;
      var dateStr = addDays(clock.dateStr, i);
      if (this.closureOn(dateStr)) continue;
      var wh = this.hoursFor(dayOfWeek(dateStr));
      if (wh.isDayOff) continue;
      if (i === 0 && clock.minutes >= toMinutes(wh.opening)) continue;
      return { dateStr: dateStr, time: wh.opening, daysAhead: i };
    }
    return null;
  };

  /* Returns { state: "open" | "closed" | "dayoff" | "closure", text }. */
  Shop.prototype.calculateStatus = function (clock) {
    clock = clock || this.now();
    var next;

    // 1) A closure announcement wins over the normal working hours (FR-09).
    if (this.closureOn(clock.dateStr)) {
      next = this.nextOpening(clock, true);
      return {
        state: "closure",
        text: next ? "Closed (Reopens: " + formatDate(next.dateStr) + ", " + next.time + ")" : "Closed"
      };
    }

    // 2) Normal working hours (FR-03).
    var wh = this.hoursFor(clock.day);
    if (wh.isOpen(clock.minutes)) {
      return { state: "open", text: "We’re Open Now (Closes: " + wh.closing + ")" };
    }

    next = this.nextOpening(clock, false);
    var state = wh.isDayOff ? "dayoff" : "closed";
    if (!next) return { state: state, text: "Closed" };
    if (next.daysAhead === 0) return { state: state, text: "Closed (Opens: " + next.time + ")" };
    if (next.daysAhead === 1) return { state: state, text: "Closed (Opens: tomorrow " + next.time + ")" };
    return { state: state, text: "Closed (Opens: " + DAY_NAMES[dayOfWeek(next.dateStr)] + " " + next.time + ")" };
  };

  /* One-tap directions in the visitor's map app (FR-04). */
  Shop.prototype.directionsUrl = function () {
    var dest = (this.latitude != null && this.longitude != null)
      ? this.latitude + "," + this.longitude
      : (this.mapQuery || this.address);
    return "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(dest);
  };

  /* WhatsApp link with a ready-made message (FR-06). */
  Shop.prototype.whatsappUrl = function (message) {
    var number = String(this.whatsappNo || "").replace(/\D/g, "");
    return "https://wa.me/" + number + "?text=" + encodeURIComponent(message || "");
  };

  /* Weekly hours grouped for the footer, Monday first: [{label, value}] */
  Shop.prototype.hoursSummary = function () {
    var order = [1, 2, 3, 4, 5, 6, 0], groups = [], self = this;
    order.forEach(function (d) {
      var wh = self.hoursFor(d);
      var value = wh.isDayOff ? "Closed" : wh.opening + " – " + wh.closing;
      var last = groups[groups.length - 1];
      if (last && last.value === value) { last.days.push(d); } else { groups.push({ days: [d], value: value }); }
    });
    return groups.map(function (g) {
      var first = DAY_NAMES[g.days[0]].slice(0, 3);
      var label = g.days.length === 1 ? first : first + "–" + DAY_NAMES[g.days[g.days.length - 1]].slice(0, 3);
      return { label: label, value: g.value };
    });
  };

  var api = {
    Shop: Shop, WorkingHours: WorkingHours, Announcement: Announcement,
    DAY_NAMES: DAY_NAMES, formatDate: formatDate, addDays: addDays, dayOfWeek: dayOfWeek,
    clockFromString: clockFromString
  };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; }
  root.IrmakModel = api;
})(typeof window !== "undefined" ? window : globalThis);
