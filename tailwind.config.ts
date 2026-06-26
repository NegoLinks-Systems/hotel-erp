import type { Config } from "tailwindcss";

export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: "#0f766e", // teal-700 — overridden at runtime by hotel branding
          fg: "#ffffff"
        }
      }
    }
  },
  plugins: []
} satisfies Config;
