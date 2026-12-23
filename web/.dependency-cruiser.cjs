const API_TYPES = "^src/lib/api-types\\.ts$";

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "no-circular",
      severity: "error",
      comment:
        "Cycles make load order and tests fragile; extract the shared part.",
      from: {},
      to: { circular: true },
    },
    {
      name: "lib-is-framework-free",
      severity: "error",
      comment:
        "src/lib holds the logic (store, keymap, API client) so it is testable " +
        "without a DOM: it must not import React or UI code.",
      from: { path: "^src/lib/" },
      to: {
        path: ["(^|/)node_modules/(react|react-dom)/", "^src/(?!lib/)"],
      },
    },
    {
      name: "api-types-only-via-api-client",
      severity: "error",
      comment:
        "The generated types change with the backend. Only src/lib/api.ts " +
        "imports them and exposes the types the rest of the app uses.",
      from: { pathNot: "^src/lib/api\\.ts$" },
      to: { path: API_TYPES },
    },
  ],
  options: {
    tsConfig: { fileName: "tsconfig.json" },
    tsPreCompilationDeps: true,
    doNotFollow: { path: "node_modules" },
  },
};
