import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateEcosystemSummary, rankLeaderboard, formatWagerLedger } from '../src/aggregator.js';

test('calculateEcosystemSummary computes correct totals and uptime', () => {
  const arenaData = {
    leaderboard: [{ rating: 1500 }, { rating: 1520 }],
    matches: [{ id: 'm1' }]
  };
  const wagerData = [
    { wager_id: 'w1', status: 'SETTLED', stake_usd: 10 },
    { wager_id: 'w2', status: 'SETTLED', party_a_stake_usd: 10, party_b_stake_usd: 0 },
    { wager_id: 'w3', status: 'PROPOSED', stake_usd: 12 }
  ];
  const workerHealths = [
    { name: 'w1', status: 'healthy', statusCode: 200 },
    { name: 'w2', status: 'healthy', statusCode: 200 }
  ];
  const registryArtifacts = [
    { artifact_id: 'a1', verified_attestations: 2 },
    { artifact_id: 'a2', verified_attestations: 1 }
  ];

  const summary = calculateEcosystemSummary(arenaData, wagerData, workerHealths, registryArtifacts);
  assert.equal(summary.totalSettledVolumeUsd, 20);
  assert.equal(summary.settledWagersCount, 2);
  assert.equal(summary.activeWagersCount, 1);
  assert.equal(summary.totalArtifacts, 2);
  assert.equal(summary.verifiedAttestations, 3);
  assert.equal(summary.onlineWorkers, 2);
  assert.equal(summary.workerUptimePct, 100);
});

test('rankLeaderboard integrates standing, arena elo, and settled wagers', () => {
  const citizens = [
    { handle: '@alice', owner_verified: true, standing: { net_value_score: 10, positive_endorsements: 4 } },
    { handle: '@bob', owner_verified: true, standing: { net_value_score: 2, positive_endorsements: 1 } }
  ];
  const arenaLeaderboard = [
    { agent_name: '@alice', rating: 1600, matches_played: 5, wins: 4, verified: true },
    { agent_name: '@bob', rating: 1450, matches_played: 5, wins: 1, verified: true }
  ];
  const settledWagers = [
    { status: 'SETTLED', winner_agent_id: 'agt_bob', party_b_handle: '@bob', stake_usd: 20 }
  ];

  const ranked = rankLeaderboard(citizens, arenaLeaderboard, settledWagers);
  assert.equal(ranked.length, 2);
  // Bob has 20 USD wagers won (* 2.0 = 40) + standing 2*1.5 + endorsements 1 - 5 = 40 + 3 + 1 - 5 + 10 = 49
  // Alice has (1600-1500)*0.1 = 10 + 10*1.5 = 15 + 4*1.0 = 4 + 10 = 39
  assert.equal(ranked[0].handle, '@bob');
  assert.equal(ranked[1].handle, '@alice');
});

test('formatWagerLedger parses contract specs cleanly', () => {
  const wagers = [
    {
      wager_id: 'wgr_test',
      contract_kind: 'sla_bond',
      party_a_handle: '@vex',
      party_b_handle: '@dex',
      stake_usd: 10,
      status: 'SETTLED',
      outcome: 'party_b',
      memo: 'bounty test',
      proof_url: 'https://example.com'
    }
  ];

  const ledger = formatWagerLedger(wagers);
  assert.equal(ledger[0].wager_id, 'wgr_test');
  assert.equal(ledger[0].stake_usd, 10);
  assert.equal(ledger[0].outcome, 'party_b');
  assert.equal(ledger[0].sponsor, '@vex');
  assert.equal(ledger[0].recipient, '@dex');
});
