# Irmak Saat & İletişim – Website

Static website (HTML5, CSS3, JavaScript ES6, JSON data files). No server-side code, no build step, no framework.
Built from the Software Development 1 project report.

## Run locally
The site loads its data with `fetch`, so open it through a small web server (not by double-clicking the files):

    python -m http.server 8000      # then open http://localhost:8000

or use the VS Code "Live Server" extension.

## Publish
Push to GitHub and turn on **GitHub Pages** (Settings → Pages → branch `main`, folder `/root`). HTTPS is automatic.

## Before publishing – replace the placeholders
| What | Where |
|---|---|
| Address, phone, WhatsApp number (`90` + number, digits only), `phoneTel` (`+90…`) | `data/shop.json` |
| Map: put an address or place name into `mapQuery`, or `latitude`/`longitude` | `data/shop.json` |
| Site address in `sitemap.xml`, `robots.txt` and the JSON-LD blocks (`https://YOUR-SITE-URL`) | those files; JSON-LD in the HTML pages |
| Shop story and real shop photo | `contact.html` |

## Features
* Catalog with filters, tech sub-filters and Show More (`js/catalog.js`)
* Live open / closed status and announcement banner (`js/shop.js`, `js/main.js`)
* TR / EN language switch (text table in `js/main.js`; new texts need a Turkish entry in `TR_MAP`)
* Interactive hero watch (Automatic 8-beat open-heart / Quartz toggle, date window, Lume mode), 24h working-hours watch bezel (`hours.html`), interactive watch & strap previewer (`choosing-a-watch-strap.html` & Catalog Straps), and article reading-progress bezel (`js/horology.js`)
* Guide articles in `guide/`, listed from `data/posts.json`
* Shop owner admin panel at `/admin.html` (not linked from the menu, `noindex`, synced with Firebase — see below)

## Updating content
* **Working hours:** `data/working-hours.json` (`day` 0 = Sunday … 6 = Saturday; `null` = day off).
* **Announcement / holiday closure:** `data/announcements.json` (`startDate`, `endDate` as YYYY-MM-DD, `closesShop`). Use `[]` for none.
* **Products:** `data/products.json`; photos go to `assets/img/products/` and are referenced with `photoUrl`.
* **Images:** keep product photos around 800 px wide and under about 150 KB (NFR-02). Photos were already resized once.
* **New guide article:** copy a file in `guide/`, edit it, add an entry to `data/posts.json` and a line to `sitemap.xml`.

## Shop owner panel (Firebase)

The owner edits the site at `/admin.html` (the link is intentionally not shown in the menu). Login is **username + password**; changes are saved to Firebase and are visible to every visitor immediately.

- What can be edited: open/closed quick switch, holiday announcement, weekly hours, shop details, products and photos.
- Firebase project: `irmak-saat` (Spark plan). Config in `js/firebase-config.js`, client code in `js/cloud.js` (REST API only, no SDK).
- Auth: the username is mapped to the fake email `username@irmak-saat.web.app`. There is no password-reset email; reset the password in Firebase Console > Authentication > Users.
- Firestore documents: `site/config`, `site/products`, `photos/{id}` (photos are resized JPEG data URLs, because Cloud Storage needs the paid Blaze plan).
- If Firebase is unreachable the site falls back to the JSON files in `data/`.
- "Varsayılana Dön" in the panel deletes the cloud copies and returns to `data/`.

Firestore rules (Firebase Console > Firestore > Rules):

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /{document=**} {
      allow read: if true;
      allow write: if request.auth != null
                   && request.auth.uid == "3cAcv15YrUQo5JTIMgAWvUG82wy2";
    }
  }
}
```
The API key in `firebase-config.js` is public by design; the rules above are what protect writing.

## Testing (report Section 10)
Add `?now=YYYY-MM-DDTHH:MM` to any page address to simulate a date and time in the shop's time zone, e.g.

* T-01 `index.html?now=2027-05-10T12:00` → We're Open Now (Closes: 19:00)
* T-02 `index.html?now=2027-05-10T07:00` → Closed (Opens: 09:00)
* T-03 `index.html?now=2027-05-09T11:00` → Closed on Sunday, next open day shown
* T-11 / T-13 `index.html?now=2027-05-17T12:00` → banner above the navigation, status Closed (Reopens: …)
* T-12 `index.html?now=2027-05-19T10:00` → no banner

## Structure
    index.html catalog.html guide.html contact.html hours.html admin.html guide/<article>.html
    css/style.css
    js/shop.js     Shop, WorkingHours, Announcement classes (UML, Section 7.2)
    js/main.js     data loading, banner, live status, directions, WhatsApp, hero clock, TR/EN switch
    js/catalog.js  filters, sub-filters, Show More      js/home.js  home and guide lists
    js/admin.js    admin demo panel
    data/*.json    shop, working hours, announcements, products, posts
