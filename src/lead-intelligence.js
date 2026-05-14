import OpenAI from 'openai';
import { compactText } from './utils.js';

function countKeywordHits(text, keywords) {
  const haystack = text.toLowerCase();
  return keywords.filter((keyword) => haystack.includes(keyword.toLowerCase())).length;
}

function clampScore(score) {
  return Math.max(0, Math.min(100, Math.round(score)));
}

export function scoreLead(profile, config) {
  const text = compactText([profile.fullName, profile.bio, profile.category, ...profile.recentCaptions].join(' '));
  const positiveHits = countKeywordHits(text, config.qualification.qualifyingKeywords);
  const negativeHits = countKeywordHits(text, config.qualification.disqualifyingKeywords);

  let score = 35;
  score += positiveHits * 12;
  score -= negativeHits * 20;

  if (profile.externalUrl) score += 10;
  if (profile.followers >= 1_000 && profile.followers <= 100_000) score += 12;
  if (profile.followers > 100_000) score += 4;
  if (profile.posts >= 20) score += 6;
  if (/\b(dm|book|call|audit|apply|client|service|offer)\b/i.test(text)) score += 12;
  if (/\b(parody|meme|fan page|giveaway)\b/i.test(text)) score -= 20;

  const leadScore = clampScore(score);
  const fit = leadScore >= 75 ? 'High' : leadScore >= 55 ? 'Medium' : 'Low';
  const reasonParts = [];

  if (positiveHits) reasonParts.push(`${positiveHits} qualifying keyword signal(s)`);
  if (profile.externalUrl) reasonParts.push('has external conversion link');
  if (profile.followers) reasonParts.push(`${profile.followers.toLocaleString()} followers`);
  if (negativeHits) reasonParts.push(`${negativeHits} disqualifying signal(s)`);

  return {
    leadScore,
    fit,
    reason: reasonParts.join('; ') || 'Limited public lead signals.',
    painPoints: inferPainPoints(text),
    suggestedOpener: buildOpener(profile),
  };
}

function inferPainPoints(text) {
  const lower = text.toLowerCase();
  const points = [];
  if (lower.includes('sales') || lower.includes('book')) points.push('turning audience attention into qualified sales conversations');
  if (lower.includes('content') || lower.includes('creator')) points.push('identifying which content attracts buying intent');
  if (lower.includes('coach') || lower.includes('consult')) points.push('finding prospects who match their offer niche');
  return points.length ? points.join('; ') : 'audience qualification and outreach prioritization';
}

function buildOpener(profile) {
  const name = profile.fullName || profile.username;
  const caption = profile.recentCaptions?.[0] ? ` Your recent post about "${profile.recentCaptions[0].slice(0, 90)}" stood out.` : '';
  return `Hi ${name}, I noticed your work on Instagram.${caption} I had a quick idea for spotting higher-intent leads from your existing audience.`;
}

export async function enrichLead(profile, config, logger) {
  const deterministic = scoreLead(profile, config);
  if (!config.openai.apiKey) return deterministic;

  try {
    const client = new OpenAI({ apiKey: config.openai.apiKey });
    const response = await client.chat.completions.create({
      model: config.openai.model,
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content:
            'You score Instagram B2B leads. Return compact JSON with leadScore 0-100, fit High/Medium/Low, reason, painPoints, suggestedOpener. Be specific and do not invent private facts.',
        },
        {
          role: 'user',
          content: JSON.stringify({
            targetMarket: config.qualification.targetMarket,
            deterministicScore: deterministic,
            profile,
          }),
        },
      ],
    });

    const content = response.choices[0]?.message?.content ?? '{}';
    const ai = JSON.parse(content);
    return {
      leadScore: clampScore(ai.leadScore ?? deterministic.leadScore),
      fit: ['High', 'Medium', 'Low'].includes(ai.fit) ? ai.fit : deterministic.fit,
      reason: compactText(ai.reason || deterministic.reason),
      painPoints: compactText(ai.painPoints || deterministic.painPoints),
      suggestedOpener: compactText(ai.suggestedOpener || deterministic.suggestedOpener),
    };
  } catch (error) {
    logger.warn({ err: error }, 'AI enrichment failed; using deterministic scoring');
    return deterministic;
  }
}
