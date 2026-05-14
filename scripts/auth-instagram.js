import 'dotenv/config';
import { chromium } from 'playwright';
import { loadConfig } from '../src/config.js';
import { ensureDir } from '../src/utils.js';

const config = loadConfig();

const browser = await chromium.launch({ headless: false });
const context = await browser.newContext();
const page = await context.newPage();

await page.goto('https://www.instagram.com/accounts/login/', {
  waitUntil: 'domcontentloaded',
  timeout: 60000,
});

if (config.instagram.username && config.instagram.password) {
  await page.locator('input[name="username"]').fill(config.instagram.username);
  await page.locator('input[name="password"]').fill(config.instagram.password);
  await page.getByRole('button', { name: /log in/i }).click();
}

console.log('Complete any login, 2FA, or checkpoint prompts in the opened browser.');
console.log('Waiting until the Instagram home page is authenticated...');

await page.waitForURL(/instagram\.com\/(?!accounts\/login)/, { timeout: 180000 });
await page.waitForTimeout(5000);
await ensureDir(config.instagram.storageState);
await context.storageState({ path: config.instagram.storageState });
await browser.close();

console.log(`Saved Instagram storage state to ${config.instagram.storageState}`);
