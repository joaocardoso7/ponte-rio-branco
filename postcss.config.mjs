/** Tailwind CSS v4 entra pelo PostCSS: é ele que transforma as classes
 *  utilitárias (bg-amber-600, rounded-2xl...) no CSS final da página. */
const config = {
  plugins: {
    "@tailwindcss/postcss": {},
  },
};

export default config;
