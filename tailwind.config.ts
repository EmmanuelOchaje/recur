import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        serif: ['"Playfair Display"', "Georgia", "serif"],
        display: ['"Playfair Display"', "Georgia", "serif"],
        mono: ['"Space Mono"', "monospace"],
        sans: ['"Space Mono"', "monospace"],
      },
      colors: {
        stone: {
          50: "#faf8f3",
          100: "#f5f2eb",
          200: "#e2ddd2",
          300: "#d1c8ba",
          400: "#a8a39b",
          500: "#8a8078",
          600: "#6b6862",
          700: "#524d47",
          800: "#3d3835",
          900: "#1a1a18",
          950: "#0f0e0c",
        },
        teal: {
          50: "#f0f9f7",
          100: "#d1ebe6",
          200: "#a8ddd3",
          300: "#7ecfc0",
          400: "#54c1ad",
          500: "#2ab39a",
          600: "#1f9a87",
          700: "#1a8074",
          800: "#166661",
          900: "#1f4d3d",
          950: "#1a3d33",
        },
        amber: {
          50: "#fffbf0",
          100: "#fef6e4",
          200: "#fde8cd",
          300: "#fdd8b1",
          400: "#fcc680",
          500: "#fbb040",
          900: "#8a4b2a",
        },
      },
    },
  },
  plugins: [],
};

export default config;
