/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        serif: ["var(--font-serif)", "Georgia", "serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
      colors: {
        luxury: {
          cream: "#FFF8F2",
          linen: "#F5EDE0",
          "linen-light": "#FFFDF9",
          espresso: "#1C1209",
          "espresso-muted": "#4A3728",
          gold: "#C06B1A",
          "gold-hover": "#A65912",
          champagne: "#E8C98A",
          forest: "#2E5A4E",
          sage: "#A8C5B5",
          terracotta: "#9E2A2B",
          "terracotta-bg": "#FDECEC",
        },
      },
    },
  },
  plugins: [],
};
