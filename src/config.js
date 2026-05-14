import 'dotenv/config';
import { z } from 'zod';

const boolish = z
  .string()
  .optional()
  .default('true')
  .transform((value) => ['1', 'true', 'yes', 'on'].includes(value.toLowerCase()));

const intish = (fallback) =>
  z
    .string()
    .optional()
    .default(String(fallback))
    .transform((value) => Number.parseInt(value, 10))
    .pipe(z.number().int().nonnegative());

const csv = z
  .string()
  .optional()
  .default('')
  .transform((value) =>
    value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean),
  );

const envSchema = z
  .object({
    NODE_ENV: z.string().optional().default('development'),
    LOG_LEVEL: z.string().optional().default('info'),
    HEADLESS: boolish,
    IG_STORAGE_STATE: z.string().optional().default('.auth/instagram.json'),
    IG_USERNAME: z.string().optional().default(''),
    IG_PASSWORD: z.string().optional().default(''),
    IG_SEARCH_QUERIES: csv,
    IG_TARGET_PROFILES: csv,
    IG_MAX_PROFILES_PER_QUERY: intish(25),
    IG_MAX_POSTS_PER_PROFILE: intish(6),
    IG_MIN_DELAY_MS: intish(2500),
    IG_MAX_DELAY_MS: intish(7000),
    TARGET_MARKET: z.string().optional().default(''),
    QUALIFYING_KEYWORDS: csv,
    DISQUALIFYING_KEYWORDS: csv,
    MIN_LEAD_SCORE: intish(55),
    GOOGLE_SHEET_ID: z.string().optional().default(''),
    GOOGLE_SHEET_TAB: z.string().optional().default('Leads'),
    GOOGLE_SERVICE_ACCOUNT_EMAIL: z.string().optional().default(''),
    GOOGLE_PRIVATE_KEY: z.string().optional().default(''),
    GOOGLE_APPLICATION_CREDENTIALS: z.string().optional().default(''),
    OPENAI_API_KEY: z.string().optional().default(''),
    OPENAI_MODEL: z.string().optional().default('gpt-4.1-mini'),
  })
  .transform((env) => ({
    nodeEnv: env.NODE_ENV,
    logLevel: env.LOG_LEVEL,
    headless: env.HEADLESS,
    instagram: {
      storageState: env.IG_STORAGE_STATE,
      username: env.IG_USERNAME,
      password: env.IG_PASSWORD,
      searchQueries: env.IG_SEARCH_QUERIES,
      targetProfiles: env.IG_TARGET_PROFILES,
      maxProfilesPerQuery: env.IG_MAX_PROFILES_PER_QUERY,
      maxPostsPerProfile: env.IG_MAX_POSTS_PER_PROFILE,
      minDelayMs: env.IG_MIN_DELAY_MS,
      maxDelayMs: env.IG_MAX_DELAY_MS,
    },
    qualification: {
      targetMarket: env.TARGET_MARKET,
      qualifyingKeywords: env.QUALIFYING_KEYWORDS,
      disqualifyingKeywords: env.DISQUALIFYING_KEYWORDS,
      minLeadScore: env.MIN_LEAD_SCORE,
    },
    google: {
      sheetId: env.GOOGLE_SHEET_ID,
      tab: env.GOOGLE_SHEET_TAB,
      serviceAccountEmail: env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
      privateKey: env.GOOGLE_PRIVATE_KEY,
      applicationCredentials: env.GOOGLE_APPLICATION_CREDENTIALS,
    },
    openai: {
      apiKey: env.OPENAI_API_KEY,
      model: env.OPENAI_MODEL,
    },
  }));

export function loadConfig() {
  const parsed = envSchema.safeParse(process.env);

  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  const config = parsed.data;
  if (config.instagram.maxDelayMs < config.instagram.minDelayMs) {
    throw new Error('IG_MAX_DELAY_MS must be greater than or equal to IG_MIN_DELAY_MS.');
  }

  return config;
}

export function validateProductionConfig(config) {
  const problems = [];

  if (config.instagram.searchQueries.length === 0 && config.instagram.targetProfiles.length === 0) {
    problems.push('Set IG_SEARCH_QUERIES or IG_TARGET_PROFILES.');
  }

  if (!config.google.sheetId) {
    problems.push('Set GOOGLE_SHEET_ID.');
  }

  if (!config.google.applicationCredentials) {
    if (!config.google.serviceAccountEmail) problems.push('Set GOOGLE_SERVICE_ACCOUNT_EMAIL.');
    if (!config.google.privateKey) problems.push('Set GOOGLE_PRIVATE_KEY.');
  }

  return problems;
}
