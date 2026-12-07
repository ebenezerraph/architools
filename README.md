# Architools

A curated directory of modern architectural tools and resources, built with Astro (static output), deployed on Cloudflare Pages, and managed without touching code via Pages CMS.

---

## 1. Connecting Cloudflare Pages (First-Time Setup)

1. Go to [dash.cloudflare.com](https://dash.cloudflare.com/) and sign in (or create a free account).
2. In the left sidebar, click **Workers & Pages**, then click **Create**.
3. Switch to the **Pages** tab and click **Connect to Git**.
4. Authorize Cloudflare to access your GitHub account, then select the **`ebenezerraph/architools`** repository.
5. Click **Begin setup** and fill in the build settings:
   - **Project name:** `architools` (or any name you like)
   - **Production branch:** `main`
   - **Framework preset:** `Astro`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
6. Click **Save and Deploy**. Cloudflare will build the site and give you a live `*.pages.dev` URL (and you can attach a custom domain later under **Custom domains**).

From now on, every time you save a change in Pages CMS, it commits to `main` and Cloudflare Pages automatically rebuilds and publishes the site in about a minute.

---

## 2. Logging into Pages CMS

1. Open [app.pagescms.org](https://app.pagescms.org/).
2. Click **Sign in with GitHub** and authorize Pages CMS to access your `ebenezerraph/architools` repository.
3. Select **`ebenezerraph/architools`** (branch `main`).
4. You will see three sections in the left sidebar: **Tools**, **Categories**, and **Site Settings**.

---

## 3. How-Tos (No Code Needed)

### Add a tool
1. Open **Tools** in Pages CMS and click **Add an entry**.
2. Fill in **Name**, **URL** (must start with `https://` or `http://`), and **Description** (aim for one sentence, about 20–22 words).
3. Under **Categories**, select one or more categories.
4. Choose **Pricing** (`Free`, `Freemium`, or `Paid`).
5. Optionally upload a **Thumbnail** image (if left empty, the card shows the tool's first letter).
6. Confirm **Added Date** (newest dates appear first in the grid).
7. Click **Save**. The site updates automatically in about a minute.

### Add a category with its icon
1. Open **Categories** in Pages CMS and click **Add an entry**.
2. Enter **Display Name** (for example, `Rendering`).
3. Choose an **Icon (Lucide)** from the dropdown list.
4. *(Optional)* To use a custom SVG instead, upload an SVG file in **Custom Icon (SVG)**.
   - **Important:** Custom icons should be **simple line icons** (paths/shapes without filled backgrounds). Icons are styled automatically with a `1.5px` stroke, no fill, and the current text color so hover and active states match the rest of the sidebar.
5. Set **Sidebar Order** (smaller numbers appear higher in the sidebar).
6. Click **Save**. The new category automatically appears in the sidebar, gets its own `/category/<slug>` page, and becomes selectable on tool forms.

### Change the "Submit a tool" link, "Advertise with us" link, or footer text
1. Open **Site Settings** in Pages CMS.
2. Update **Submit a tool URL** or **Advertise with us URL** with your form or page link (e.g., a Tally, Typeform, or Google Form URL).
3. Update **Footer text** to change the copyright line at the bottom of every page.
4. Click **Save**.

### Set or remove the AD banner
1. Open **Site Settings** in Pages CMS and scroll to **Ad Banner**.
2. To **enable** the banner: toggle **Show Ad Banner** on, upload a **Banner Image**, and optionally enter a **Banner Link URL**.
3. To **remove** the banner: toggle **Show Ad Banner** off (or clear the image) and click **Save**. When disabled or empty, the ad slot is not rendered at all.

---

## Local Development

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```
