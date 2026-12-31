import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      // Colours are CSS variables (RGB channels) so the public site can switch to its dark
      // "digital" theme while the studio desk keeps the light one. Defaults live in globals.css.
      colors: {
        paper: "rgb(var(--c-paper) / <alpha-value>)",
        ink: "rgb(var(--c-ink) / <alpha-value>)",
        moss: "rgb(var(--c-moss) / <alpha-value>)",
        lime: "rgb(var(--c-lime) / <alpha-value>)",
        cyan: "rgb(var(--c-cyan) / <alpha-value>)",
        line: "rgb(var(--c-line) / <alpha-value>)",
        white: "rgb(var(--c-white) / <alpha-value>)",
        violet: "rgb(var(--c-violet) / <alpha-value>)"
      },
      fontFamily: {
        sans: ["var(--font-sans-ext)", "var(--font-sans)", "ui-sans-serif", "system-ui"],
        serif: ["var(--font-serif-ext)", "var(--font-serif)", "ui-serif", "Georgia"],
        display: ["var(--font-display-ext)", "var(--font-display)", "ui-sans-serif", "system-ui"],
        mono: ["var(--font-mono-ext)", "var(--font-mono)", "ui-monospace", "SFMono-Regular", "monospace"]
      },
      boxShadow: {
        card: "0 1px 0 rgba(11,18,16,0.06)",
        lift: "0 18px 40px -28px rgba(11, 18, 16, 0.45)"
      },
      borderRadius: {
        card: "1rem"
      }
    }
  },
  plugins: []
};

export default config;
