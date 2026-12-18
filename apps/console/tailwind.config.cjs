/** @type {import('tailwindcss').Config} */
module.exports = {
  presets: [require("../../packages/design-tokens/tailwind-preset.cjs")],
  content: ["./src/**/*.{astro,html,ts}"],
};
