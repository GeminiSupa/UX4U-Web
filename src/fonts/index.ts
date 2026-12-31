import localFont from "next/font/local";

// The font files live in this folder so a build never depends on Google Fonts answering correctly.
// Each family has the everyday Latin letters, loaded up front, and an "Ext" file with accented letters
// and currency signs that browsers only fetch when a page uses one. Licences: the OFL files next to them.
// Next reads these options without running the code, so the character ranges must be written out each time.

export const instrumentSans = localFont({
  src: "./instrument-sans-latin.woff2",
  weight: "400 700",
  style: "normal",
  display: "swap",
  variable: "--font-sans",
  adjustFontFallback: "Arial"
});
export const instrumentSansExt = localFont({
  src: "./instrument-sans-latin-ext.woff2",
  weight: "400 700",
  style: "normal",
  display: "swap",
  variable: "--font-sans-ext",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF" }]
});

// Public site: geometric display face and a mono for technical labels.
export const spaceGrotesk = localFont({
  src: "./space-grotesk-latin.woff2",
  weight: "400 700",
  style: "normal",
  display: "swap",
  variable: "--font-display",
  adjustFontFallback: "Arial"
});
export const spaceGroteskExt = localFont({
  src: "./space-grotesk-latin-ext.woff2",
  weight: "400 700",
  style: "normal",
  display: "swap",
  variable: "--font-display-ext",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF" }]
});

export const jetbrainsMono = localFont({
  src: "./jetbrains-mono-latin.woff2",
  weight: "400 500",
  style: "normal",
  display: "swap",
  variable: "--font-mono",
  adjustFontFallback: "Arial"
});
export const jetbrainsMonoExt = localFont({
  src: "./jetbrains-mono-latin-ext.woff2",
  weight: "400 500",
  style: "normal",
  display: "swap",
  variable: "--font-mono-ext",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF" }]
});

export const instrumentSerif = localFont({
  src: "./instrument-serif-latin.woff2",
  weight: "400",
  style: "normal",
  display: "swap",
  variable: "--font-serif",
  adjustFontFallback: "Times New Roman"
});
export const instrumentSerifExt = localFont({
  src: "./instrument-serif-latin-ext.woff2",
  weight: "400",
  style: "normal",
  display: "swap",
  variable: "--font-serif-ext",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF" }]
});
