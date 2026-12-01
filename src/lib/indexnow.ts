import "server-only";
import { INDEXNOW_KEY, SITE_URL } from "./site";

/**
 * IndexNow tells Bing, Yandex, Seznam and Naver (and through Bing, ChatGPT search and Copilot)
 * that pages changed, so they are re-crawled within hours instead of weeks.
 * The key is public by design: it is served at /<key>.txt to prove we own the site.
 * Only runs on the production deployment, and never throws.
 */
export async function pingIndexNow(paths: string[]) {
  if (process.env.VERCEL_ENV !== "production" || !INDEXNOW_KEY) return false;
  const host = new URL(SITE_URL).host;
  const urlList = [...new Set(paths.filter((path) => path.startsWith("/")).map((path) => (path === "/" ? SITE_URL : `${SITE_URL}${path}`)))];
  if (!urlList.length) return false;
  try {
    const response = await fetch("https://api.indexnow.org/indexnow", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ host, key: INDEXNOW_KEY, keyLocation: `${SITE_URL}/${INDEXNOW_KEY}.txt`, urlList: urlList.slice(0, 10000) }),
      signal: AbortSignal.timeout(8000)
    });
    return response.ok;
  } catch {
    return false;
  }
}
