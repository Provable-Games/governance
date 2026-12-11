/** @type {import('tailwindcss').Config} */

// Colour tokens live in src/index.css as space-separated RGB channels so
// Tailwind's opacity modifiers work (e.g. bg-for/15). Change a colour there,
// not here.
const token = (name) => `rgb(var(--c-${name}) / <alpha-value>)`;

export default {
  darkMode: ["class"],
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    container: {
      center: true,
      padding: "1rem",
      screens: { "2xl": "1200px" },
    },
    extend: {
      colors: {
        // Surfaces (darkest to lightest)
        bg: token("bg"),
        surface: token("surface"),
        raised: token("raised"),
        overlay: token("overlay"),
        // Lines
        line: { DEFAULT: token("line"), strong: token("line-strong") },
        // Text
        fg: { DEFAULT: token("fg"), 2: token("fg-2"), 3: token("fg-3") },
        // Brand and semantic
        gold: { DEFAULT: token("gold"), muted: token("gold-muted") },
        for: token("for"),
        against: token("against"),
        abstain: token("abstain"),
        info: token("info"),
        warn: token("warn"),
        "on-accent": token("on-accent"),
        // Data-viz palette (Treasury)
        viz: {
          1: token("viz-1"),
          2: token("viz-2"),
          3: token("viz-3"),
          4: token("viz-4"),
          5: token("viz-5"),
          6: token("viz-6"),
          7: token("viz-7"),
          8: token("viz-8"),
        },

        // shadcn/ui aliases, mapped onto the tokens above
        border: token("line"),
        input: token("line-strong"),
        ring: token("gold"),
        background: token("bg"),
        foreground: token("fg"),
        primary: { DEFAULT: token("gold"), foreground: token("on-accent") },
        secondary: { DEFAULT: token("raised"), foreground: token("fg") },
        destructive: { DEFAULT: token("against"), foreground: token("on-accent") },
        muted: { DEFAULT: token("raised"), foreground: token("fg-2") },
        accent: { DEFAULT: token("raised"), foreground: token("fg") },
        popover: { DEFAULT: token("overlay"), foreground: token("fg") },
        card: { DEFAULT: token("surface"), foreground: token("fg") },
      },
      fontFamily: {
        display: ["Cinzel", "Georgia", "serif"],
        sans: [
          "IBM Plex Sans",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "Roboto",
          "sans-serif",
        ],
        mono: ["IBM Plex Mono", "ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      fontSize: {
        caption: ["0.75rem", { lineHeight: "1rem" }],
        label: ["0.75rem", { lineHeight: "1rem", letterSpacing: "0.06em", fontWeight: "600" }],
        "body-sm": ["0.875rem", { lineHeight: "1.25rem" }],
        body: ["1rem", { lineHeight: "1.5rem" }],
        h3: ["1.0625rem", { lineHeight: "1.5rem", fontWeight: "600" }],
        h2: ["1.25rem", { lineHeight: "1.75rem", fontWeight: "600" }],
        "num-lg": ["1.375rem", { lineHeight: "1.75rem", fontWeight: "600" }],
        "num-xl": ["2rem", { lineHeight: "2.25rem", fontWeight: "600" }],
        title: ["1.5rem", { lineHeight: "1.875rem", fontWeight: "700" }],
        "title-lg": ["2rem", { lineHeight: "2.375rem", fontWeight: "700" }],
        display: ["1.875rem", { lineHeight: "2.25rem", fontWeight: "700" }],
        "display-lg": ["2.5rem", { lineHeight: "2.75rem", fontWeight: "700" }],
      },
      borderRadius: {
        sm: "6px",
        md: "10px",
        lg: "14px",
      },
      boxShadow: {
        e2: "0 8px 24px rgb(0 0 0 / 0.45)",
        e3: "0 16px 48px rgb(0 0 0 / 0.6)",
      },
      maxWidth: {
        content: "1200px",
        reading: "720px",
      },
      transitionTimingFunction: {
        out: "cubic-bezier(.2,.8,.2,1)",
        in: "cubic-bezier(.4,0,1,1)",
      },
      transitionDuration: {
        fast: "120ms",
        base: "200ms",
        slow: "320ms",
      },
      keyframes: {
        shimmer: {
          "0%": { backgroundPosition: "-400px 0" },
          "100%": { backgroundPosition: "400px 0" },
        },
        "live-pulse": {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.35" },
        },
        "bar-grow": {
          from: { transform: "scaleX(0)" },
          to: { transform: "scaleX(1)" },
        },
      },
      animation: {
        shimmer: "shimmer 1.4s linear infinite",
        "live-pulse": "live-pulse 2s ease-in-out infinite",
        "bar-grow": "bar-grow 600ms cubic-bezier(.2,.8,.2,1) both",
      },
    },
  },
  plugins: [require("tailwindcss-animate"), require("@tailwindcss/typography")],
};
