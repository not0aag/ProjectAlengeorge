import request from 'supertest';
import { createApp } from '../src/createApp.js';
import { loadConfig } from '../src/config.js';

export const STRONG_PASSWORD = 'Correct horse battery staple 47!';
export const OTHER_PASSWORD = 'Maple river lantern orbit 92!';

export async function createTestApp(overrides = {}) {
  const config = loadConfig({
    nodeEnv: 'test',
    databasePath: ':memory:',
    serveClient: false,
  });
  Object.assign(config.rateLimit, overrides.rateLimit ?? {});
  Object.assign(config.lockout, overrides.lockout ?? {});
  const ctx = await createApp({ config });
  return ctx;
}

export async function csrfAgent(app) {
  const agent = request.agent(app);
  const response = await agent.get('/api/auth/csrf');
  agent.csrfToken = response.body.csrfToken;
  agent.postCsrf = (url) => agent.post(url).set('X-CSRF-Token', agent.csrfToken);
  return agent;
}

export async function registerUser(agent, overrides = {}) {
  const payload = {
    name: 'Ada Lovelace',
    email: 'ada@example.com',
    password: STRONG_PASSWORD,
    ...overrides,
  };
  const response = await agent.postCsrf('/api/auth/register').send(payload);
  return { payload, response };
}

export function cookieValue(response, name) {
  const cookies = response.headers['set-cookie'] || [];
  const match = cookies.find((item) => item.startsWith(`${name}=`));
  if (!match) return null;
  return match.split(';')[0].slice(name.length + 1);
}
