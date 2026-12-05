// Extends app.json. EXPO_BASE_URL lets the web build live under a sub-path,
// e.g. /arise-app on GitHub Pages; it's unset for local development.
module.exports = ({ config }) => ({
  ...config,
  experiments: {
    ...config.experiments,
    ...(process.env.EXPO_BASE_URL ? { baseUrl: process.env.EXPO_BASE_URL } : {}),
  },
});
