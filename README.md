# Irmak Saat & İletişim – Website

Static website (HTML5, CSS3, JavaScript ES6, JSON data files). No server-side code, no build step, no framework.
Built from the Software Development 1 project report.

## Run locally
The site loads its data with `fetch`, so open it through a small web server (not by double-clicking the files):

    python3 -m http.server 8000      # then open http://localhost:8000

## Publish
Push the folder to a GitHub repository and turn on **GitHub Pages** (Settings → Pages → branch `main`, folder `/root`). HTTPS is automatic.

## Before publishing – replace the placeholders
| What | Where |
|---|---|
| Address, phone, WhatsApp number (`90` + number, digits only), `phoneTel` (`+90…`) | `data/shop.json` |
| Map: put an address or place name into `mapQuery`, or `latitude`/`longitude` | `data/shop.json` |
| Real product photos and products | `data/products.json` + `assets/img/products/` (set `photoUrl`) |
| Shop story and real shop photo | `contact.html` |
| Site address in `sitemap.xml`, `robots.txt` and the JSON-LD block (`https://YOUR-SITE-URL`) | those files; JSON-LD in `index.html`, `contact.html`, `guide/*.html` |

The sample products, sample announcement and sample hours are only examples.

## Updating content (shopkeeper)
* **Working hours:** `data/working-hours.json` (`day` 0 = Sunday … 6 = Saturday; use `null` for a day off).
* **Announcement / holiday closure:** `data/announcements.json`: `message`, `startDate`, `endDate` (YYYY-MM-DD), `closesShop`. The banner shows only between the dates. With `closesShop: true` the live status also shows "Closed". Use `[]` for no announcement.
* **Products:** `data/products.json`. Categories: WATCH, STRAP, PHONE, PHONE_CASE, HEADPHONES, CHARGING_CABLE, KEYBOARD, FLASH_DRIVE, SPEAKER, OTHER_GADGET.
* **New guide article:** copy a file in `guide/`, edit its text, and add an entry to `data/posts.json` and a line to `sitemap.xml`.

## Testing (report Section 10)
Add `?now=YYYY-MM-DDTHH:MM` to any page address to simulate a date and time in the shop's time zone, e.g.

* T-01 `index.html?now=2027-05-10T12:00` → We're Open Now (Closes: 19:00)
* T-02 `index.html?now=2027-05-10T07:00` → Closed (Opens: 09:00)
* T-03 `index.html?now=2027-05-09T11:00` → Closed on Sunday, next open day shown
* T-11 / T-13 `index.html?now=2027-05-17T12:00` → banner above the navigation, status Closed (Reopens: …)
* T-12 `index.html?now=2027-05-19T10:00` → no banner

## Structure
    index.html catalog.html guide.html contact.html hours.html guide/<article>.html
    css/style.css
    js/shop.js     Shop, WorkingHours, Announcement classes (UML, Section 7.2)
    js/main.js     banner, live status, directions, WhatsApp, footer
    js/catalog.js  filters, sub-filters, Show More      js/home.js  home and guide lists
    data/*.json    shop, working hours, announcements, products, posts
