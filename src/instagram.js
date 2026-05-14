import fs from 'node:fs/promises';
import { chromium } from 'playwright';
import { compactText, humanDelay, normalizeUsername, parseCompactNumber, profileUrl, uniqueBy } from './utils.js';

const INSTAGRAM_ORIGIN = 'https://www.instagram.com';

export class InstagramCollector {
  constructor(config, logger) {
    this.config = config;
    this.logger = logger;
    this.browser = null;
    this.context = null;
    this.page = null;
  }

  async start() {
    const storageState = await this.storageStateIfExists();
    this.browser = await chromium.launch({
      headless: this.config.headless,
      args: ['--disable-blink-features=AutomationControlled'],
    });
    this.context = await this.browser.newContext({
      storageState,
      viewport: { width: 1365, height: 900 },
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
    });
    this.page = await this.context.newPage();
  }

  async stop() {
    await this.context?.storageState({ path: this.config.instagram.storageState }).catch(() => {});
    await this.browser?.close();
  }

  async storageStateIfExists() {
    try {
      await fs.access(this.config.instagram.storageState);
      return this.config.instagram.storageState;
    } catch {
      return undefined;
    }
  }

  async assertLoggedIn() {
    await this.page.goto(INSTAGRAM_ORIGIN, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await this.dismissPopups();
    const loginVisible = await this.page
      .locator('input[name="username"], text=/Log in/i')
      .first()
      .isVisible({ timeout: 5000 })
      .catch(() => false);

    if (loginVisible) {
      throw new Error('Instagram session is not authenticated. Run `npm run auth:instagram` first.');
    }
  }

  async collectProfiles() {
    await this.assertLoggedIn();
    const targets = [];

    for (const profile of this.config.instagram.targetProfiles) {
      targets.push({
        username: normalizeUsername(profile),
        sourceQuery: 'direct-target',
      });
    }

    for (const query of this.config.instagram.searchQueries) {
      const found = await this.searchProfiles(query);
      targets.push(...found.map((username) => ({ username, sourceQuery: query })));
    }

    const uniqueTargets = uniqueBy(targets, (target) => target.username);
    this.logger.info({ count: uniqueTargets.length }, 'Collected candidate usernames');

    const profiles = [];
    for (const target of uniqueTargets) {
      try {
        const profile = await this.scrapeProfile(target.username, target.sourceQuery);
        if (profile) profiles.push(profile);
      } catch (error) {
        this.logger.warn({ username: target.username, err: error }, 'Failed to scrape profile');
      }
      await humanDelay(this.config);
    }

    return profiles;
  }

  async searchProfiles(query) {
    this.logger.info({ query }, 'Searching Instagram');
    const page = this.page;
    await page.goto(`${INSTAGRAM_ORIGIN}/explore/search/keyword/?q=${encodeURIComponent(query)}`, {
      waitUntil: 'domcontentloaded',
      timeout: 60000,
    });
    await this.dismissPopups();
    await page.waitForTimeout(4000);

    const usernames = await page.evaluate((max) => {
      const anchors = [...document.querySelectorAll('a[href^="/"]')];
      return anchors
        .map((anchor) => anchor.getAttribute('href') || '')
        .filter((href) => /^\/[A-Za-z0-9._]+\/$/.test(href))
        .map((href) => href.replace(/\//g, '').toLowerCase())
        .filter((username) => !['explore', 'accounts', 'direct', 'reels'].includes(username))
        .slice(0, max);
    }, this.config.instagram.maxProfilesPerQuery);

    return [...new Set(usernames)];
  }

  async scrapeProfile(username, sourceQuery) {
    const page = this.page;
    const url = profileUrl(username);
    this.logger.info({ username }, 'Scraping profile');
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await this.dismissPopups();
    await page.waitForTimeout(3000);

    const notFound = await page.locator('text=/Sorry, this page isn/i').first().isVisible().catch(() => false);
    if (notFound) return null;

    const profile = await page.evaluate(() => {
      const text = (selector) => document.querySelector(selector)?.textContent?.trim() || '';
      const attr = (selector, name) => document.querySelector(selector)?.getAttribute(name) || '';
      const metaDescription = attr('meta[name="description"]', 'content');
      const title = document.title.replace('• Instagram photos and videos', '').trim();
      const header = document.querySelector('header');
      const headerText = header?.textContent || '';
      const external = [...document.querySelectorAll('header a[href]')]
        .map((a) => a.href)
        .find((href) => !href.includes('instagram.com')) || '';
      const category = [...document.querySelectorAll('header span, header div')]
        .map((el) => el.textContent?.trim() || '')
        .find((value) => value.length > 2 && value.length < 60 && /creator|business|entrepreneur|artist|service|coach|agency|consult/i.test(value)) || '';
      const postLinks = [...document.querySelectorAll('a[href*="/p/"], a[href*="/reel/"]')]
        .map((anchor) => anchor.href)
        .slice(0, 12);

      return { title, metaDescription, headerText, externalUrl: external, category, postLinks, fallbackBio: text('header') };
    });

    const counts = this.parseProfileCounts(profile.metaDescription, profile.headerText);
    const bio = this.extractBio(profile);
    const fullName = this.extractFullName(profile.title, username);
    const recentCaptions = await this.scrapeRecentCaptions(profile.postLinks);

    return {
      username,
      profileUrl: url,
      fullName,
      bio,
      externalUrl: profile.externalUrl,
      followers: counts.followers,
      following: counts.following,
      posts: counts.posts,
      category: profile.category,
      recentCaptions,
      sourceQuery,
    };
  }

  parseProfileCounts(metaDescription, headerText) {
    const source = `${metaDescription} ${headerText}`;
    const followers = source.match(/([\d.,]+[KMkm]?)\s+Followers?/i)?.[1] ?? '';
    const following = source.match(/([\d.,]+[KMkm]?)\s+Following/i)?.[1] ?? '';
    const posts = source.match(/([\d.,]+[KMkm]?)\s+Posts?/i)?.[1] ?? '';
    return {
      followers: parseCompactNumber(followers),
      following: parseCompactNumber(following),
      posts: parseCompactNumber(posts),
    };
  }

  extractBio(profile) {
    const quoted = profile.metaDescription.match(/"([^"]+)"/)?.[1];
    if (quoted) return compactText(quoted);
    return compactText(profile.fallbackBio.replace(profile.headerText.slice(0, 80), ''));
  }

  extractFullName(title, username) {
    const cleaned = title.replace(/^@?[A-Za-z0-9._]+\s*\(|\)$/g, '');
    if (!cleaned || cleaned.toLowerCase().includes(username.toLowerCase())) return '';
    return compactText(cleaned);
  }

  async scrapeRecentCaptions(postLinks) {
    const captions = [];
    const max = this.config.instagram.maxPostsPerProfile;
    for (const link of postLinks.slice(0, max)) {
      try {
        await this.page.goto(link, { waitUntil: 'domcontentloaded', timeout: 60000 });
        await this.page.waitForTimeout(2000);
        const caption = await this.page
          .locator('article h1, article span[dir="auto"]')
          .first()
          .textContent({ timeout: 5000 })
          .catch(() => '');
        if (caption) captions.push(compactText(caption));
      } catch (error) {
        this.logger.debug({ link, err: error }, 'Failed to scrape post caption');
      }
      await humanDelay(this.config);
    }
    return captions;
  }

  async dismissPopups() {
    const labels = [
      /Not now/i,
      /Not Now/i,
      /Allow all cookies/i,
      /Decline optional cookies/i,
      /Close/i,
    ];
    for (const label of labels) {
      const button = this.page.getByRole('button', { name: label }).first();
      if (await button.isVisible({ timeout: 1000 }).catch(() => false)) {
        await button.click().catch(() => {});
        await this.page.waitForTimeout(500);
      }
    }
  }
}
