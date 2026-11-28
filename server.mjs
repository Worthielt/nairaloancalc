// Entry file for Hostinger (and any Node host): starts the built Astro server.
// Run `npm run build` first. PORT and HOST come from the environment.
process.env.HOST ||= '0.0.0.0';
await import('./dist/server/entry.mjs');
