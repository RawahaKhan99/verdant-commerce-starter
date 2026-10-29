import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{js,ts,jsx,tsx,mdx}", "./components/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        forest: "#174b35",
        leaf: "#2f7651",
        mint: "#eaf4ec",
        paper: "#f8faf7",
        ink: "#17251d"
      },
      boxShadow: {
        soft: "0 10px 35px rgba(23, 75, 53, 0.08)"
      }
    },
  },
  plugins: [],
};
export default config;
