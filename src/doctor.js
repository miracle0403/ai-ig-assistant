import fs from 'node:fs/promises';
import { loadConfig, validateProductionConfig } from './config.js';
import { GoogleSheetsSink } from './sheets.js';

const config = loadConfig();
const checks = [];

async function check(name, fn) {
  try {
    await fn();
    checks.push({ name, status: 'ok' });
  } catch (error) {
    checks.push({ name, status: 'fail', detail: error.message });
  }
}

await check('environment', async () => {
  const problems = validateProductionConfig(config);
  if (problems.length) throw new Error(problems.join(' '));
});

await check('instagram storage state', async () => {
  await fs.access(config.instagram.storageState);
});

await check('google sheets access', async () => {
  const sink = new GoogleSheetsSink(config);
  await sink.ensureHeaders();
});

console.table(checks);

if (checks.some((item) => item.status === 'fail')) {
  process.exitCode = 1;
}
