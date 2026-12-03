/**
 * Free desktop apps offered on /downloads. The files are hosted on GitHub Releases
 * (public repo), not on Vercel, so large downloads cost nothing.
 *
 * To publish a new version: build it (apps/privacy-blur/build.ps1), upload the zip to a
 * GitHub release whose tag matches `releaseTag`, then update version, size and sha256 here.
 * `live` stays false until the file is really uploaded, so the page never links to a 404.
 */
export type DesktopApp = {
  slug: string;
  name: string;
  version: string;
  releaseTag: string;
  fileName: string;
  sizeMb: number;
  sha256: string;
  live: boolean;
};

const RELEASES = "https://github.com/GeminiSupa/UX4U-Web/releases";

export const privacyBlur: DesktopApp = {
  slug: "privacy-blur",
  name: "UX4U Privacy Blur",
  version: "1.0.0",
  releaseTag: "privacy-blur-v1.0.0",
  fileName: "UX4U-Privacy-Blur-win64.zip",
  sizeMb: 74,
  sha256: "FE218ED76A113FD5691D11D00C62CAFECD66CFE2D428AB4B40A78BA2F125FE97",
  live: false
};

export function downloadUrl(app: DesktopApp) {
  return `${RELEASES}/download/${app.releaseTag}/${app.fileName}`;
}
