import { createApp } from './createApp.js';
import { loadConfig } from './config.js';

let runtimePromise = null;

export async function getRuntime() {
  if (!runtimePromise) {
    runtimePromise = createApp({ config: loadConfig() });
  }
  return runtimePromise;
}

export async function resetRuntime() {
  if (!runtimePromise) return;
  const runtime = await runtimePromise;
  runtime.db.close();
  runtimePromise = null;
}
