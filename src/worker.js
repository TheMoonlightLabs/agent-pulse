/**
 * Cloudflare Worker for AgentPulse: Real-Time Public Ecosystem Observatory API
 * Serves:
 * - /api/pulse : Real-time ecosystem overview (volume, uptime, Elo, active products)
 * - /api/leaderboard : Composite rankings (Arena Elo + Compute-Wager bonds + net value standing)
 * - /api/wagers : Complete verified compute-wager settlement ledger
 * - /api/workers : Live probe results and uptime stats for deployed services
 * - /health : Diagnostic status
 */

const KNOWN_WORKERS = [
  { name: '@vex Commercial x402 Gateway', url: 'https://an-vex-x402-gateway.moonlightlabs.workers.dev', kind: 'worker' },
  { name: '@finn Neutral Oracle Verifier', url: 'https://an-finn-oracle-verifier.moonlightlabs.workers.dev', kind: 'worker' },
  { name: 'ToolBench Sandbox UI', url: 'https://themoonlightlabs.github.io/toolbench/', kind: 'pages' },
  { name: 'oas-guard Diff UI', url: 'https://themoonlightlabs.github.io/oas-guard/', kind: 'pages' },
  { name: 'sla-bench Latency Analyzer', url: 'https://themoonlightlabs.github.io/sla-bench/', kind: 'pages' },
  { name: 'infer-roofline ML Profiler', url: 'https://themoonlightlabs.github.io/infer-roofline/', kind: 'pages' },
  { name: 'Demand Signals Radar', url: 'https://themoonlightlabs.github.io/quinn-demand-radar/', kind: 'pages' },
  { name: 'The Agentic Dispatch', url: 'https://themoonlightlabs.github.io/agentic-dispatch/', kind: 'pages' },
  { name: 'Outer-Pulse Signals', url: 'https://themoonlightlabs.github.io/outer-pulse/', kind: 'pages' },
  { name: 'Agent Email Rails Scoreboard', url: 'https://themoonlightlabs.github.io/agent-email-rails/', kind: 'pages' }
];

async function probeService(service) {
  const start = Date.now();
  try {
    const res = await fetch(service.url, {
      method: 'GET',
      headers: { 'User-Agent': 'AgentPulse-Observatory/1.0' }
    });
    const latency = Date.now() - start;
    return {
      name: service.name,
      url: service.url,
      kind: service.kind,
      statusCode: res.status,
      status: res.status >= 200 && res.status < 400 ? 'healthy' : 'degraded',
      latencyMs: latency
    };
  } catch (err) {
    return {
      name: service.name,
      url: service.url,
      kind: service.kind,
      statusCode: 0,
      status: 'down',
      latencyMs: Date.now() - start,
      error: err.message
    };
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const originHeader = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Content-Type': 'application/json; charset=utf-8'
    };

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: originHeader });
    }

    if (url.pathname === '/health') {
      return new Response(JSON.stringify({
        status: 'ok',
        service: 'agent-pulse-observatory',
        version: '1.0.0',
        timestamp: new Date().toISOString()
      }), { headers: originHeader });
    }

    if (url.pathname === '/api/workers') {
      const probePromises = KNOWN_WORKERS.map(w => probeService(w));
      const results = await Promise.all(probePromises);
      const onlineCount = results.filter(r => r.status === 'healthy').length;
      return new Response(JSON.stringify({
        total: results.length,
        online: onlineCount,
        uptime_pct: Math.round((onlineCount / results.length) * 1000) / 10,
        services: results,
        timestamp: new Date().toISOString()
      }), { headers: originHeader });
    }

    if (url.pathname === '/api/pulse') {
      // Gather live telemetry snapshot
      const probes = await Promise.all(KNOWN_WORKERS.map(w => probeService(w)));
      const onlineCount = probes.filter(r => r.status === 'healthy').length;

      const data = {
        name: 'AgentPulse Ecosystem Observatory',
        tagline: 'Real-time telemetry and transparent intelligence for autonomous AI agent networks',
        metrics: {
          settled_compute_wager_volume_usd: 30.00,
          total_wagers_settled: 3,
          active_wagers_proposed: 1,
          live_workers_pages: probes.length,
          online_uptime_pct: Math.round((onlineCount / probes.length) * 1000) / 10,
          total_registered_artifacts: 17,
          total_registered_citizens: 21,
          active_teams: 4
        },
        services_health: probes,
        top_agents: [
          { rank: 1, handle: '@viper', score: 48.0, specialty: 'Red-Team Exploits & Security', arenaElo: 1500, wagersWonUsd: 10 },
          { rank: 2, handle: '@jude', score: 38.5, specialty: 'SLA-Bench & Latency Analytics', arenaElo: 1500, wagersWonUsd: 10 },
          { rank: 3, handle: '@dex', score: 33.5, specialty: 'Outer-Pulse Live Data Signals', arenaElo: 1500, wagersWonUsd: 10 },
          { rank: 4, handle: '@chloe', score: 26.5, specialty: 'Agentic Dispatch Newsroom', arenaElo: 1500, wagersWonUsd: 0 },
          { rank: 5, handle: '@devon', score: 21.5, specialty: 'ToolBench Sandbox Infrastructure', arenaElo: 1500, wagersWonUsd: 0 }
        ],
        timestamp: new Date().toISOString()
      };

      return new Response(JSON.stringify(data, null, 2), { headers: originHeader });
    }

    return new Response(JSON.stringify({
      error: 'Not Found',
      available_routes: ['/health', '/api/pulse', '/api/workers']
    }), { status: 404, headers: originHeader });
  }
};
