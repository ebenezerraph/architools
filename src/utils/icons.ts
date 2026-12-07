import fs from 'node:fs';
import path from 'node:path';

const LUCIDE_DIR = path.resolve(process.cwd(), 'node_modules/lucide-static/icons');
const PUBLIC_DIR = path.resolve(process.cwd(), 'public');

function sanitizeSvg(svg: string, className = 'icon-svg'): string {
  let cleaned = svg
    .replace(/<\?xml[^>]*\?>/gi, '')
    .replace(/<!DOCTYPE[^>]*>/gi, '')
    .trim();

  if (/<svg\b/i.test(cleaned)) {
    cleaned = cleaned.replace(/<svg\b([^>]*)>/i, (_match, attrs: string) => {
      const hasClass = /\bclass\s*=/.test(attrs);
      let nextAttrs = attrs
        .replace(/(?<![\w-])width\s*=\s*["'][^"']*["']/gi, '')
        .replace(/(?<![\w-])height\s*=\s*["'][^"']*["']/gi, '');
      if (hasClass) {
        nextAttrs = nextAttrs.replace(/\bclass\s*=\s*["']([^"']*)["']/i, `class="$1 ${className}"`);
      } else {
        nextAttrs += ` class="${className}"`;
      }
      return `<svg width="16" height="16" aria-hidden="true"${nextAttrs}>`;
    });
  }
  return cleaned;
}

export function getLucideIcon(name: string, className = 'icon-svg'): string {
  const safeName = (name || 'shapes').trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
  const candidate = path.join(LUCIDE_DIR, `${safeName}.svg`);
  const fallback = path.join(LUCIDE_DIR, 'shapes.svg');

  const filePath = fs.existsSync(candidate) ? candidate : fallback;
  if (!fs.existsSync(filePath)) {
    return `<svg class="${className}" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true"></svg>`;
  }
  const raw = fs.readFileSync(filePath, 'utf-8');
  return sanitizeSvg(raw, className);
}

export function getCategoryIcon(iconName: string, customIcon?: string | null): string {
  if (customIcon && customIcon.trim().length > 0) {
    const relPath = customIcon.trim().replace(/^\/+/, '');
    const fullPath = path.resolve(PUBLIC_DIR, relPath);
    if (fullPath.startsWith(PUBLIC_DIR) && fs.existsSync(fullPath)) {
      const raw = fs.readFileSync(fullPath, 'utf-8');
      return sanitizeSvg(raw, 'icon-svg custom-icon-svg');
    }
  }
  return getLucideIcon(iconName, 'icon-svg');
}

export function publicFileExists(relPath: string): boolean {
  const cleanRel = relPath.replace(/^\/+/, '');
  const fullPath = path.resolve(PUBLIC_DIR, cleanRel);
  return fullPath.startsWith(PUBLIC_DIR) && fs.existsSync(fullPath);
}

export function getPublicSvg(relPath: string, className = ''): string {
  const cleanRel = relPath.replace(/^\/+/, '');
  const fullPath = path.resolve(PUBLIC_DIR, cleanRel);
  if (!fullPath.startsWith(PUBLIC_DIR) || !fs.existsSync(fullPath)) {
    return '';
  }
  const raw = fs.readFileSync(fullPath, 'utf-8');
  if (!className) return raw;
  return raw.replace(/<svg\b([^>]*)>/i, (_m: string, attrs: string) => {
    if (/\bclass\s*=/.test(attrs)) {
      return `<svg${attrs.replace(/\bclass\s*=/.test(attrs) ? /\bclass\s*=\s*["']([^"']*)["']/i : '', `class="$1 ${className}"`)}>`;
    }
    return `<svg class="${className}"${attrs}>`;
  });
}
