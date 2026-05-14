import assert from 'node:assert/strict';
import test from 'node:test';
import { scoreLead } from '../src/lead-intelligence.js';

const config = {
  qualification: {
    qualifyingKeywords: ['coach', 'booking', 'services', 'dm'],
    disqualifyingKeywords: ['meme', 'parody'],
  },
};

test('scores a business profile above threshold', () => {
  const result = scoreLead(
    {
      username: 'coach',
      fullName: 'Sales Coach',
      bio: 'Helping founders book sales calls. DM for services.',
      externalUrl: 'https://example.com',
      followers: 5000,
      posts: 100,
      category: 'Coach',
      recentCaptions: ['How to book more calls'],
    },
    config,
  );

  assert.equal(result.fit, 'High');
  assert.ok(result.leadScore >= 75);
});

test('penalizes disqualified entertainment pages', () => {
  const result = scoreLead(
    {
      username: 'memes',
      fullName: 'Meme Page',
      bio: 'Parody memes only',
      externalUrl: '',
      followers: 200000,
      posts: 1000,
      category: 'Entertainment',
      recentCaptions: ['funny meme'],
    },
    config,
  );

  assert.equal(result.fit, 'Low');
  assert.ok(result.leadScore < 55);
});
