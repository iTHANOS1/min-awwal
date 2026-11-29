/**
 * Resolves static asset URLs cleanly across both localhost ("/")
 * and GitHub Pages subpaths ("/<repo>/") using Vite's BASE_URL.
 */
export function resolveAssetUrl(path: string): string {
  if (!path) return path;
  if (/^(https?:|data:|blob:)/i.test(path)) return path;
  const base = import.meta.env.BASE_URL || '/';
  const cleanPath = path.replace(/^\/+/, '');
  return `${base.endsWith('/') ? base : `${base}/`}${cleanPath}`;
}
