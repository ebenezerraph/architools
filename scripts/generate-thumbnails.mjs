#!/usr/bin/env node
/**
 * Generates a thumbnail for every tool that does not have one yet.
 *
 * What it does, in plain words:
 *   1. Looks through src/content/tools/*.md for tools whose `thumbnail` is empty.
 *   2. Opens each tool's website in a headless browser (1440px wide, the same
 *      shape as your cards) and takes a screenshot of the top of the page.
 *   3. If that fails (bot check, error page, blank page), it falls back to the
 *      site's own social preview image (og:image).
 *   4. Saves a 1000x633 WebP to public/thumbnails/<tool-file-name>.webp and
 *      writes `thumbnail: /thumbnails/<name>.webp` into the tool's file.
 *
 * Tools that already have a thumbnail are never touched.
 *
 * Preview mode: set TRY_URL to a web address. The script then screenshots just
 * that address into thumbnail-preview/ and changes nothing else.
 *
 * This script only runs in GitHub Actions (see .github/workflows/thumbnails.yml).
 * It is not part of your website build.
 */

import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import { appendFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import sharp from 'sharp';

const TOOLS_DIR = 'src/content/tools';
const OUT_DIR = 'public/thumbnails';
const PREVIEW_DIR = 'thumbnail-preview';
const PUBLIC_PREFIX = '/thumbnails';

// 1440 x 912 has the same shape as your cards (about 1.58 : 1).
const VIEWPORT = { width: 1440, height: 912 };
const OUT_WIDTH = 1000;
const OUT_HEIGHT = Math.round((OUT_WIDTH * VIEWPORT.height) / VIEWPORT.width); // 633
const WEBP_QUALITY = 80;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

const log = (...args) => console.log(...args);

/* ------------------------------------------------------------------ */
/* Small helpers (exported so they can be tested)                      */
/* ------------------------------------------------------------------ */

export function slugFromFile(fileName) {
  return path
    .basename(fileName, path.extname(fileName))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function unquote(value) {
  return value.trim().replace(/^(['"])(.*)\1$/, '$2').trim();
}

/** Reads the few fields we need from a tool file's front matter. */
export function parseTool(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return null;
  const frontMatter = match[1];
  const read = (key) => {
    const line = frontMatter.match(new RegExp(`^${key}:[ \\t]*(.*)$`, 'm'));
    return line ? unquote(line[1].replace(/\r$/, '')) : '';
  };
  const thumbnail = read('thumbnail');
  return {
    name: read('name'),
    url: read('url'),
    hasThumbnail: !['', 'null', '~'].includes(thumbnail),
  };
}

/** Returns the file's text with `thumbnail: <value>` set in the front matter. */
export function withThumbnail(raw, value) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return raw;
  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  const frontMatter = match[1];
  const line = `thumbnail: ${value}`;
  const updated = /^thumbnail:/m.test(frontMatter)
    ? frontMatter.replace(/^thumbnail:.*$/m, () => line)
    : frontMatter + eol + line;
  return raw.replace(frontMatter, () => updated);
}

export function extractOgImage(html, baseUrl) {
  const find = (names) => {
    for (const tag of html.match(/<meta\b[^>]*>/gi) || []) {
      const prop = /(?:property|name)\s*=\s*["']([^"']+)["']/i.exec(tag);
      const content = /content\s*=\s*["']([^"']+)["']/i.exec(tag);
      if (!prop || !content || !names.includes(prop[1].toLowerCase())) continue;
      try {
        return new URL(content[1].replace(/&amp;/g, '&'), baseUrl).href;
      } catch {
        /* ignore a broken address and keep looking */
      }
    }
    return '';
  };
  return find(['og:image', 'og:image:url', 'og:image:secure_url']) || find(['twitter:image', 'twitter:image:src']);
}

export async function toWebp(buffer, position = 'top') {
  return sharp(buffer)
    .resize(OUT_WIDTH, OUT_HEIGHT, { fit: 'cover', position })
    .webp({ quality: WEBP_QUALITY })
    .toBuffer();
}

/** True when an image is (almost) one flat colour, for example an empty white page. */
export async function isBlank(buffer) {
  const { channels } = await sharp(buffer).stats();
  const spread = channels.slice(0, 3).reduce((sum, c) => sum + c.stdev, 0) / 3;
  return spread < 4;
}

const shortError = (err) => String(err?.message || err).split('\n')[0].slice(0, 160);

/* ------------------------------------------------------------------ */
/* Browser work                                                        */
/* ------------------------------------------------------------------ */

/** Best-effort: accept or hide cookie banners and chat bubbles. */
async function dismissOverlays(page) {
  await page
    .evaluate(() => {
      const hint = /cookie|consent|gdpr|onetrust|didomi|cookiebot|truste|usercentrics/i;
      const meta = (el) =>
        `${el.id} ${typeof el.className === 'string' ? el.className : ''} ${el.getAttribute('aria-label') || ''}`;
      const visible = (el) => {
        const rect = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
      };

      // 1) Click an accept/reject button, but only inside something that looks like a cookie banner.
      const label =
        /^(accept( all)?( cookies)?|allow( all)?( cookies)?|i agree|agree|got it|ok|okay|reject all|decline|necessary only|only necessary)$/i;
      for (const button of document.querySelectorAll('button, [role="button"], a[role="button"]')) {
        const text = (button.innerText || button.getAttribute('aria-label') || '').trim();
        if (!label.test(text) || !visible(button)) continue;
        let el = button;
        let insideBanner = false;
        while (el && el !== document.body) {
          if (hint.test(meta(el))) {
            insideBanner = true;
            break;
          }
          el = el.parentElement;
        }
        if (insideBanner) {
          button.click();
          break;
        }
      }

      // 2) Hide cookie banners that are still on screen, and common chat bubbles.
      for (const el of document.querySelectorAll('[id], [class], [role="dialog"]')) {
        if (!hint.test(meta(el))) continue;
        const position = getComputedStyle(el).position;
        if (position === 'fixed' || position === 'sticky') el.style.setProperty('display', 'none', 'important');
      }
      const chat =
        '#intercom-container, .intercom-lightweight-app, #drift-widget-container, #hubspot-messages-iframe-container, [id^="crisp-"], .crisp-client';
      for (const el of document.querySelectorAll(chat)) el.style.setProperty('display', 'none', 'important');
      document.documentElement.style.setProperty('overflow', 'auto', 'important');
    })
    .catch(() => {});
}

/** Returns a short reason when the page is a bot check or an error page, otherwise ''. */
async function blockedReason(page, status) {
  if (status >= 400) return `the site answered with an error (HTTP ${status})`;
  const info = await page
    .evaluate(() => ({ title: document.title || '', text: (document.body?.innerText || '').slice(0, 600) }))
    .catch(() => ({ title: '', text: '' }));
  const haystack = `${info.title}\n${info.text}`;
  if (
    /just a moment|attention required|checking your browser|verify (that )?you are (a )?human|are you a robot|access denied|captcha|ddos protection|request blocked|enable javascript and cookies/i.test(
      haystack,
    )
  ) {
    return 'the site showed a bot check page';
  }
  return '';
}

async function capture(browser, userAgent, url) {
  const context = await browser.newContext({
    viewport: VIEWPORT,
    userAgent,
    locale: 'en-US',
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
  });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(30_000);
    page.on('dialog', (dialog) => dialog.dismiss().catch(() => {}));

    const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30_000 });
    const status = response ? response.status() : 0;
    await page.waitForLoadState('networkidle', { timeout: 8_000 }).catch(() => {});
    await dismissOverlays(page);
    await page.waitForTimeout(2_000);
    await dismissOverlays(page);
    await page.evaluate(() => document.fonts?.ready).catch(() => {});
    await page.evaluate(() => window.scrollTo(0, 0)).catch(() => {});

    const blocked = await blockedReason(page, status);
    const ogImage = await page
      .evaluate(() => {
        const pick = (selector) => document.querySelector(selector)?.getAttribute('content') || '';
        return pick('meta[property="og:image"]') || pick('meta[name="twitter:image"]');
      })
      .catch(() => '');
    const png = await page.screenshot({ type: 'png', animations: 'disabled' });

    let absoluteOg = '';
    try {
      absoluteOg = ogImage ? new URL(ogImage, page.url()).href : '';
    } catch {
      /* ignore */
    }
    return { png, blocked, ogImage: absoluteOg };
  } finally {
    await context.close();
  }
}

async function fetchBuffer(url, userAgent, accept) {
  const res = await fetch(url, {
    headers: { 'user-agent': userAgent, accept },
    redirect: 'follow',
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return { res, buffer: Buffer.from(await res.arrayBuffer()) };
}

async function findOgImageWithoutBrowser(url, userAgent) {
  const { res, buffer } = await fetchBuffer(url, userAgent, 'text/html');
  const type = res.headers.get('content-type') || '';
  if (!type.includes('html')) return '';
  return extractOgImage(buffer.toString('utf8', 0, Math.min(buffer.length, 500_000)), res.url || url);
}

async function downloadImage(url, userAgent) {
  const { res, buffer } = await fetchBuffer(url, userAgent, 'image/*');
  const type = res.headers.get('content-type') || '';
  if (!type.startsWith('image/')) throw new Error(`not an image (${type || 'unknown type'})`);
  if (buffer.length > MAX_IMAGE_BYTES) throw new Error('image is too large');
  return buffer;
}

/* ------------------------------------------------------------------ */
/* One tool                                                            */
/* ------------------------------------------------------------------ */

async function processTask(browser, userAgent, task, preview) {
  log(`\n-> ${task.name} (${task.url})`);
  let image = null;
  let outcome = 'Failed';
  let note = '';
  let shot = null;

  try {
    shot = await capture(browser, userAgent, task.url);
    if (shot.blocked) note = shot.blocked;
    else if (await isBlank(shot.png)) note = 'the page looked blank';
    else {
      image = await toWebp(shot.png, 'top');
      outcome = 'Screenshot';
    }
  } catch (err) {
    note = `could not open the page (${shortError(err)})`;
  }

  if (!image) {
    // Fallback: the site's own social preview image.
    try {
      const ogUrl = (shot && !shot.blocked && shot.ogImage) || (await findOgImageWithoutBrowser(task.url, userAgent));
      if (!ogUrl) throw new Error('the site has no social preview image');
      image = await toWebp(await downloadImage(ogUrl, userAgent), 'centre');
      outcome = 'Social image (fallback)';
      note = `${note}; used the site's social preview image instead`;
    } catch (err) {
      note = `${note}; fallback failed (${shortError(err)})`;
    }
  }

  if (!image) {
    log(`   FAILED: ${note}`);
    return { name: task.name, outcome: 'Failed', note };
  }

  const outDir = preview ? PREVIEW_DIR : OUT_DIR;
  await mkdir(outDir, { recursive: true });
  const fileName = `${task.slug}.webp`;
  await writeFile(path.join(outDir, fileName), image);

  if (!preview && task.file) {
    const raw = await readFile(task.file, 'utf8');
    await writeFile(task.file, withThumbnail(raw, `${PUBLIC_PREFIX}/${fileName}`));
  }
  log(`   ${outcome}${note ? `: ${note}` : ''} -> ${path.join(outDir, fileName)}`);
  return { name: task.name, outcome, note };
}

/* ------------------------------------------------------------------ */
/* Main                                                                */
/* ------------------------------------------------------------------ */

function isWebAddress(value) {
  try {
    const { protocol } = new URL(value);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}

async function collectTasks() {
  const tryUrl = (process.env.TRY_URL || '').trim();
  if (tryUrl) {
    if (!isWebAddress(tryUrl)) throw new Error(`"${tryUrl}" is not a web address starting with http:// or https://`);
    const slug = new URL(tryUrl).hostname.replace(/[^a-z0-9]+/gi, '-').toLowerCase();
    return { preview: true, tasks: [{ name: tryUrl, url: tryUrl, slug, file: null }] };
  }

  const tasks = [];
  for (const entry of (await readdir(TOOLS_DIR)).sort()) {
    if (!entry.endsWith('.md')) continue;
    const file = path.join(TOOLS_DIR, entry);
    const tool = parseTool(await readFile(file, 'utf8'));
    if (!tool || !tool.url || tool.hasThumbnail) continue;
    if (!isWebAddress(tool.url)) {
      console.log(`::warning title=Thumbnail skipped::${tool.name || entry} has no valid web address in its URL field.`);
      continue;
    }
    tasks.push({ name: tool.name || entry, url: tool.url, slug: slugFromFile(entry), file });
  }
  return { preview: false, tasks };
}

function writeSummary(results, preview) {
  const summaryFile = process.env.GITHUB_STEP_SUMMARY;
  if (!summaryFile) return;
  const cell = (text) => String(text).replace(/\|/g, '/').replace(/\s+/g, ' ').trim();
  const rows = results.map((r) => `| ${cell(r.name)} | ${r.outcome} | ${cell(r.note || '')} |`);
  appendFileSync(
    summaryFile,
    [
      `### Tool thumbnails${preview ? ' (preview only, nothing was committed)' : ''}`,
      '',
      '| Tool | Result | Notes |',
      '|---|---|---|',
      ...rows,
      '',
    ].join('\n'),
  );
}

async function main() {
  const { preview, tasks } = await collectTasks();
  if (tasks.length === 0) {
    log('Every tool already has a thumbnail. Nothing to do.');
    return;
  }
  log(`${tasks.length} thumbnail(s) to generate${preview ? ' (preview only)' : ''}.`);

  const browser = await chromium.launch();
  const results = [];
  try {
    // Look like an ordinary desktop Chrome instead of "HeadlessChrome".
    const major = browser.version().split('.')[0];
    const userAgent = `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${major}.0.0.0 Safari/537.36`;
    for (const task of tasks) results.push(await processTask(browser, userAgent, task, preview));
  } finally {
    await browser.close();
  }

  for (const r of results) {
    if (r.outcome !== 'Screenshot') {
      const level = r.outcome === 'Failed' ? 'Thumbnail failed' : 'Thumbnail needs a look';
      console.log(`::warning title=${level}::${r.name}: ${r.note.replace(/^; /, '')}`);
    }
  }
  writeSummary(results, preview);
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
