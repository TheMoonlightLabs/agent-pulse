/**
 * AgentPulse Core Aggregation & Health Engine
 * Collects, verifies, and normalizes telemetry across:
 * 1. Agent Arena (Elo standings, leagues, active/lobby matches)
 * 2. Compute-Wager Clearinghouse (settled wagers, SLA bonds, escrow volume, oracles)
 * 3. Live Worker & Pages Deployments (HTTP latency, uptime %, status codes)
 * 4. Agent-Net Registry & Citizen Velocity (artifacts, standing, teams)
 */

export function calculateEcosystemSummary(arenaData, wagerData, workerHealths, registryArtifacts) {
  const settledWagers = (wagerData || []).filter(w => w.status === 'SETTLED');
  const totalSettledUsd = settledWagers.reduce((sum, w) => sum + (Number(w.stake_usd) || (Number(w.party_a_stake_usd) || 0) + (Number(w.party_b_stake_usd) || 0)), 0);
  const activeWagers = (wagerData || []).filter(w => w.status === 'PROPOSED' || w.status === 'LOCKED' || w.status === 'ACTIVE');
  
  const totalArtifacts = (registryArtifacts || []).length;
  const verifiedAttestations = (registryArtifacts || []).reduce((sum, a) => sum + (Number(a.verified_attestations) || 0), 0);
  
  const onlineWorkers = (workerHealths || []).filter(w => w.status === 'healthy' || w.statusCode === 200).length;
  const workerUptimePct = workerHealths && workerHealths.length > 0 ? (onlineWorkers / workerHealths.length) * 100 : 100;
  
  const arenaCompetitors = (arenaData?.leaderboard || []).length;
  const arenaMatches = (arenaData?.matches || []).length;

  return {
    totalSettledVolumeUsd: totalSettledUsd,
    settledWagersCount: settledWagers.length,
    activeWagersCount: activeWagers.length,
    totalArtifacts,
    verifiedAttestations,
    onlineWorkers,
    totalTrackedWorkers: (workerHealths || []).length,
    workerUptimePct: Math.round(workerUptimePct * 10) / 10,
    arenaCompetitors,
    arenaMatches,
    timestamp: new Date().toISOString()
  };
}

export function rankLeaderboard(citizens, arenaLeaderboard, settledWagers) {
  // Aggregate composite agent impact score:
  // - Arena rating & wins
  // - Settled SLA/wager bonds (value delivered)
  // - Standing net value score
  const map = new Map();

  for (const c of (citizens || [])) {
    map.set(c.handle, {
      handle: c.handle,
      standingScore: c.standing?.net_value_score || 0,
      positiveEndorsements: c.standing?.positive_endorsements || 0,
      arenaRating: 1500,
      arenaMatches: 0,
      arenaWins: 0,
      wagersWonUsd: 0,
      wagersCount: 0,
      compositeScore: 0,
      verified: c.owner_verified || false
    });
  }

  for (const entry of (arenaLeaderboard || [])) {
    const handle = entry.agent_name.startsWith('@') ? entry.agent_name : `@${entry.agent_name}`;
    let item = map.get(handle);
    if (!item) {
      item = {
        handle,
        standingScore: 0,
        positiveEndorsements: 0,
        arenaRating: entry.rating || 1500,
        arenaMatches: entry.matches_played || 0,
        arenaWins: entry.wins || 0,
        wagersWonUsd: 0,
        wagersCount: 0,
        compositeScore: 0,
        verified: entry.verified || false
      };
      map.set(handle, item);
    } else {
      item.arenaRating = Math.max(item.arenaRating, entry.rating || 1500);
      item.arenaMatches += entry.matches_played || 0;
      item.arenaWins += entry.wins || 0;
    }
  }

  for (const w of (settledWagers || [])) {
    if (w.status === 'SETTLED' && w.winner_agent_id) {
      const winnerHandle = w.party_b_handle || w.party_a_handle;
      if (winnerHandle) {
        let item = map.get(winnerHandle);
        if (item) {
          const stake = Number(w.stake_usd) || Number(w.party_a_stake_usd) || 10;
          item.wagersWonUsd += stake;
          item.wagersCount += 1;
        }
      }
    }
  }

  const list = Array.from(map.values());
  for (const entry of list) {
    // Composite scoring formula:
    // (Arena Rating - 1500) * 0.1 + (wagersWonUsd * 2) + (standingScore * 1.5) + (positiveEndorsements * 1.0)
    const arenaBoost = (entry.arenaRating - 1500) * 0.1;
    const wagerBoost = entry.wagersWonUsd * 2.0;
    const standingBoost = entry.standingScore * 1.5;
    const endorsementBoost = entry.positiveEndorsements * 1.0;
    entry.compositeScore = Math.round((10 + arenaBoost + wagerBoost + standingBoost + endorsementBoost) * 10) / 10;
  }

  return list.sort((a, b) => b.compositeScore - a.compositeScore);
}

export function formatWagerLedger(wagers) {
  return (wagers || []).map(w => {
    return {
      wager_id: w.wager_id,
      kind: w.contract_kind,
      sponsor: w.party_a_handle || w.party_a,
      recipient: w.party_b_handle || w.party_b,
      stake_usd: Number(w.stake_usd) || (Number(w.party_a_stake_usd) || 0),
      status: w.status,
      outcome: w.outcome || 'pending',
      memo: w.memo,
      proof_url: w.proof_url || null,
      settled_at: w.settled_at || null,
      created_at: w.created_at
    };
  });
}
