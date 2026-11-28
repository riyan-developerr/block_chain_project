import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        navy: {
          50: "#F0F5FF",
          100: "#E0EAFF",
          200: "#C2D6FF",
          300: "#94B8FF",
          400: "#5C90FF",
          500: "#2B66F6",
          600: "#1D4ED8",
          700: "#163B9D",
          800: "#102A71",
          900: "#0B1D3A",
          950: "#061022",
        },
        emerald: {
          50: "#ECFDF5",
          100: "#D1FAE5",
          200: "#A7F3D0",
          300: "#6EE7B7",
          400: "#34D399",
          500: "#10B981",
          600: "#059669",
          700: "#047857",
          800: "#065F46",
          900: "#064E3B",
          950: "#022C22",
        },
      },
      fontFamily: {
        sans: [
          "Inter",
          "system-ui",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "Roboto",
          "sans-serif",
        ],
        serif: [
          "Georgia",
          "Cambria",
          "Times New Roman",
          "Times",
          "serif",
        ],
        mono: [
          "JetBrains Mono",
          "ui-monospace",
          "SFMono-Regular",
          "Menlo",
          "monospace",
        ],
      },
      boxShadow: {
        institutional: "0 1px 3px 0 rgba(11, 29, 58, 0.06), 0 1px 2px -1px rgba(11, 29, 58, 0.04)",
        "institutional-md": "0 4px 12px -2px rgba(11, 29, 58, 0.08), 0 2px 4px -2px rgba(11, 29, 58, 0.04)",
      },
    },
  },
  plugins: [],
};

export default config;
