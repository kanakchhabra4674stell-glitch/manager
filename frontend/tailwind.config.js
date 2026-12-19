/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ["class"],
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "-apple-system", "BlinkMacSystemFont", "sans-serif"],
        display: ["'Newsreader'", "Georgia", "serif"],
        mono: ["'JetBrains Mono'", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      colors: {
        canvas: "#F7F6F2",
        surface: "#FFFFFF",
        "surface-muted": "#F1EFE9",
        border: "#E2DFD7",
        "border-strong": "#CFCBC0",
        ink: {
          DEFAULT: "#181B1F",
          secondary: "#4A515B",
          muted: "#6E747D",
        },
        navy: {
          DEFAULT: "#1E324A",
          hover: "#162538",
          soft: "#EBF0F6",
        },
        forest: {
          DEFAULT: "#1F5740",
          hover: "#174230",
          soft: "#EBF3EF",
        },
        amber: {
          DEFAULT: "#9A6212",
          soft: "#FBF3E4",
          border: "#E8D2A6",
        },
        crimson: {
          DEFAULT: "#9B2C2C",
          soft: "#FAEDED",
          border: "#E6C2C2",
        },
      },
      boxShadow: {
        subtle: "0 1px 2px rgba(24, 27, 31, 0.04)",
        panel: "0 4px 16px rgba(24, 27, 31, 0.08)",
      },
    },
  },
  plugins: [],
};
