// Extends app.json. EXPO_BASE_URL lets the web build live under a sub-path,
// Set it only when the app is served from a sub-path; Cloudflare serves it from the root.
module.exports = ({ config }) => ({
  ...config,
  experiments: {
    ...config.experiments,
    ...(process.env.EXPO_BASE_URL ? { baseUrl: process.env.EXPO_BASE_URL } : {}),
  },
});
