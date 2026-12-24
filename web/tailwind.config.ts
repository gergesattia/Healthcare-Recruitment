import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        accent: "#D97706",
        success: "#15803D",
        "on-success": "#FFFFFF",
        "success-container": "#DCFCE7",
        "on-success-container": "#14532D",
        warning: "#B45309",
        "on-warning": "#FFFFFF",
        "warning-container": "#FEF3C7",
        "on-warning-container": "#78350F",
        "light-primary": "#005454",
        "light-on-primary": "#FFFFFF",
        "light-primary-container": "#0D6E6E",
        "light-secondary": "#904D00",
        "light-error": "#BA1A1A",
        "light-error-container": "#FFDAD6",
        "light-on-error-container": "#93000A",
        "light-surface": "#F7FAF9",
        "light-surface-container-lowest": "#FFFFFF",
        "light-surface-container-low": "#F1F4F3",
        "light-surface-container": "#EBEEEE",
        "light-surface-container-high": "#E6E9E8",
        "light-on-surface": "#181C1C",
        "light-surface-variant": "#DAE5E4",
        "light-on-surface-variant": "#3E4948",
        "light-outline": "#6E7979",
        "light-outline-variant": "#BEC9C8",
      },
      fontFamily: {
        headline: ['"Instrument Sans"', "sans-serif"],
        body: ['"Plus Jakarta Sans"', '"Cairo"', "sans-serif"],
        mono: ['"Spline Sans Mono"', "monospace"],
      },
    },
  },
  plugins: [],
};

export default config;
