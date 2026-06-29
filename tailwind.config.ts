import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        pitch: {
          950: "#05080b",
          900: "#091014",
          850: "#0c171a",
          800: "#102126",
        },
        gold: {
          300: "#f6d88d",
          400: "#e9b94f",
          500: "#c9952a",
        },
      },
      boxShadow: {
        glow: "0 0 0 1px rgba(246, 216, 141, 0.16), 0 20px 70px rgba(0, 0, 0, 0.38)",
      },
    },
  },
  plugins: [],
} satisfies Config;
