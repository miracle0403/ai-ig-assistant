import { loadConfig, validateProductionConfig } from './config.js';
import { demoProfiles } from './demo-data.js';
import { InstagramCollector } from './instagram.js';
import { enrichLead } from './lead-intelligence.js';
import { logger } from './logger.js';
import { GoogleSheetsSink } from './sheets.js';
import { StateStore } from './state.js';
import { stableRunId } from './utils.js';

const config = loadConfig();
const runId = stableRunId();
const demoMode = process.argv.includes('--demo');

async function main() {
  logger.info({ runId, demoMode }, 'Starting Instagram lead intelligence run');

  if (!demoMode) {
    const problems = validateProductionConfig(config);
    if (problems.length) {
      throw new Error(`Configuration is incomplete: ${problems.join(' ')}`);
    }
  }

  const state = new StateStore();
  await state.load();

  const profiles = demoMode ? demoProfiles : await collectInstagramProfiles();
  const sink = demoMode ? null : new GoogleSheetsSink(config);
  const qualifiedLeads = [];

  for (const profile of profiles) {
    if (state.hasProcessed(profile.username)) {
      logger.info({ username: profile.username }, 'Skipping previously processed profile');
      continue;
    }

    const intelligence = await enrichLead(profile, config, logger);
    const lead = {
      runId,
      collectedAt: new Date().toISOString(),
      ...profile,
      ...intelligence,
    };

    state.markProcessed(profile.username, {
      leadScore: lead.leadScore,
      fit: lead.fit,
      written: lead.leadScore >= config.qualification.minLeadScore,
    });

    if (lead.leadScore >= config.qualification.minLeadScore) {
      qualifiedLeads.push(lead);
      logger.info({ username: lead.username, score: lead.leadScore, fit: lead.fit }, 'Qualified lead');
    } else {
      logger.info({ username: lead.username, score: lead.leadScore }, 'Lead below threshold');
    }
  }

  if (demoMode) {
    console.table(
      qualifiedLeads.map((lead) => ({
        username: lead.username,
        score: lead.leadScore,
        fit: lead.fit,
        reason: lead.reason,
      })),
    );
  } else {
    await sink.appendLeads(qualifiedLeads);
  }

  await state.save();
  logger.info({ qualified: qualifiedLeads.length, processed: profiles.length }, 'Run complete');
}

async function collectInstagramProfiles() {
  const collector = new InstagramCollector(config, logger);
  try {
    await collector.start();
    return await collector.collectProfiles();
  } finally {
    await collector.stop();
  }
}

main().catch((error) => {
  logger.error({ err: error }, 'Run failed');
  process.exitCode = 1;
});
