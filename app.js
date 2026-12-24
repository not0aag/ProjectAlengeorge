import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { startServer } from './src/server.js';

console.log('Hello World!');
console.log('Project Alengeorge — secure authentication service');

const isDirectRun =
  Boolean(process.argv[1]) && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun || process.env.ALENGEORGE_START === '1') {
  startServer().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}

export { startServer };
