import { createApp } from './createApp.js';
import { loadConfig } from './config.js';

export async function startServer(overrides = {}) {
  const config = loadConfig(overrides);
  const ctx = await createApp({ config });
  const server = await new Promise((resolve) => {
    const listener = ctx.app.listen(config.port, () => resolve(listener));
  });
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : config.port;
  console.log(`Alengeorge auth server listening on http://localhost:${port}`);
  return { ...ctx, server };
}
