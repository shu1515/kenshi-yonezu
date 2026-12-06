// ESLint flat config (CODING_RULES #6).
// Not installed in this repo by default — run with:  npx eslint src build.mjs scripts
// The site code is a classic (non-module) browser script assembled by
// build.mjs, so sources are parsed as scripts with browser globals.
export default [
  {
    files: ["src/**/*.js", "src/data/*.js"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "script",
      globals: {
        window: "readonly",
        document: "readonly",
        location: "readonly",
        localStorage: "readonly",
        sessionStorage: "readonly",
        fetch: "readonly",
        URL: "readonly",
        URLSearchParams: "readonly",
        FormData: "readonly",
        Spotify: "readonly",
        crypto: "readonly",
        TextEncoder: "readonly",
        setTimeout: "readonly",
        clearTimeout: "readonly",
        setInterval: "readonly",
        clearInterval: "readonly",
        requestAnimationFrame: "readonly",
        cancelAnimationFrame: "readonly",
        navigator: "readonly",
        history: "readonly",
        Image: "readonly",
        Audio: "readonly",
        CanvasRenderingContext2D: "readonly",
        getComputedStyle: "readonly",
        matchMedia: "readonly",
        console: "readonly",
      },
    },
    rules: {
      "no-undef": "warn",
      "no-unused-vars": "warn",
      "no-redeclare": "error",
      eqeqeq: "off", // legacy code intentionally uses loose comparisons in places
    },
  },
  {
    files: ["build.mjs", "scripts/*.mjs"],
    languageOptions: { ecmaVersion: 2022, sourceType: "module" },
  },
];
