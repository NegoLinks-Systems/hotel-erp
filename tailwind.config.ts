import type { Config } from "tailwindcss";

export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "sans-serif"],
      },
      colors: {
        brand: {
          DEFAULT: "#D4AF37", // Luxury Champagne — Hotel ERP accent
          light:   "#F0D060",
          deep:    "#A8860A",
          fg:      "#080810", // dark text on gold buttons
          glow:    "rgba(212,175,55,0.12)",
          border:  "rgba(212,175,55,0.28)",
        },
        surface: "#0E0E1C",
        card:    "#131325",
        border:  "#1C1C34",
      },
      backgroundImage: {
        "brand-gradient": "linear-gradient(135deg, #D4AF37, #A8860A)",
        "brand-gradient-light": "linear-gradient(135deg, #F0D060, #D4AF37)",
      },
      boxShadow: {
        "brand-glow": "0 0 24px rgba(212,175,55,0.25)",
        "card": "0 4px 24px rgba(0,0,0,0.4)",
      },
    },
  },
  plugins: [],
} satisfies Config;
