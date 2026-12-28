/**
 * Opportunity OS — Browser-Compatible Multi-Agent Runtime
 *
 * Implements:
 * - Bounded execution (maxSteps, maxDelegations, timeoutMs)
 * - Structured trace recording for every agent hop and tool call
 * - Real OpenAI-compatible visitor LLM synthesis (when configured by visitor)
 * - Honest Local Rule-Based Engine (zero API key required)
 * - Never exposes visitor API keys in network manifests or peer requests
 */

import {
  runApplicationPrepAgent,
  runDeadlineProgressAgent,
  runEligibilityAgent,
  runOpportunityScout,
  runOpportunityStrategist,
  runStudentProfileAgent
} from './agents.js';
import { sanitizeText } from './schemas.js';

export const RUNTIME_META = {
  id: 'opportunity-os-runtime',
  version: '1.0.0',
  specProfile: 'open-agentic-web-mvp-aligned-v0.3',
  networkId: 'opportunity-os-network',
  frontAgent: 'opportunity_orchestrator'
};

function detectIntent(message) {
  const m = message.toLowerCase();
  if (/(draft|prepare|sop|statement|essay|checklist|resume|cover letter|application help)/.test(m)) return 'prepare_application';
  if (/(deadline|due|urgent|timeline|reminder|tracker|my application|status)/.test(m)) return 'check_deadlines';
  if (/(skill gap|profile|improve my|missing skill|learn)/.test(m)) return 'skill_gaps';
  if (/(eligible|qualify|can i apply|requirement)/.test(m)) return 'check_eligibility';
  return 'discover';
}

function detectCategory(message) {
  const m = message.toLowerCase();
  if (m.includes('hackathon')) return 'Hackathon';
  if (m.includes('internship') || m.includes('intern')) return 'Internship';
  if (m.includes('scholarship')) return 'Scholarship';
  if (m.includes('fellowship')) return 'Fellowship';
  if (m.includes('research')) return 'Research Programme';
  if (m.includes('startup') || m.includes('pitch') || m.includes('grant')) return 'Startup Competition';
  return '';
}

async function callVisitorLlmSynthesis({ llmConfig, userMessage, summaryContext, timeoutMs }) {
  if (!llmConfig || llmConfig.mode !== 'openai-compatible' || !llmConfig.apiKey || !llmConfig.baseUrl) {
    return null;
  }
  const endpoint = `${llmConfig.baseUrl.replace(/\/+$/, '')}/chat/completions`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.min(timeoutMs, 20000));
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${llmConfig.apiKey}`
      },
      body: JSON.stringify({
        model: llmConfig.model || 'gpt-4o-mini',
        temperature: 0.2,
        messages: [
          {
            role: 'system',
            content:
              'You are Opportunity Orchestrator, the front agent of Opportunity OS. Synthesize ONLY the provided verified tool outputs. Clearly distinguish objective listing facts from subjective recommendations. Never invent opportunities, prizes, deadlines, or user achievements. Mention which agents contributed. Keep response concise and structured.'
          },
          {
            role: 'user',
            content: `User request: ${userMessage}\n\nVerified agent outputs (JSON):\n${JSON.stringify(summaryContext).slice(0, 7000)}`
          }
        ]
      }),
      signal: controller.signal
    });
    if (!res.ok) {
      throw new Error(`LLM endpoint returned HTTP ${res.status}`);
    }
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    return typeof content === 'string' && content.trim() ? content.trim() : null;
  } finally {
    clearTimeout(timer);
  }
}

export async function runOpportunityOrchestrator({
  message,
  profile,
  localOpportunities,
  cachedPeerOpportunities = [],
  applications = [],
  peers = [],
  peerConsents = {},
  settings = {},
  consumeOnceConsentOrigins = null
}) {
  const startedAt = Date.now();
  const maxSteps = Math.max(2, Math.min(20, Number(settings.maxSteps) || 12));
  const maxDelegations = Math.max(1, Math.min(15, Number(settings.maxDelegations) || 10));
  const timeoutMs = Math.max(2000, Math.min(30000, Number(settings.timeoutMs) || 15000));

  let steps = 0;
  let delegations = 0;
  const trace = [];
  const agentsInvolved = new Set(['opportunity_orchestrator']);
  const log = (agent, action, detail, target = null) => {
    steps++;
    if (action === 'delegate') delegations++;
    if (steps > maxSteps || delegations > maxDelegations) {
      throw new Error(`Execution bound reached (steps=${steps}/${maxSteps}, delegations=${delegations}/${maxDelegations})`);
    }
    trace.push({ agent, action, target, detail, elapsedMs: Date.now() - startedAt });
  };

  const cleanMessage = sanitizeText(message, 400);
  if (!cleanMessage) {
    throw new Error('Please enter a non-empty request for Opportunity Orchestrator.');
  }

  const intent = detectIntent(cleanMessage);
  const category = detectCategory(cleanMessage);
  log('opportunity_orchestrator', 'classify_intent', `Intent="${intent}" category="${category || 'any'}"`);

  // Step 1: Always consult Student Profile Agent
  log('opportunity_orchestrator', 'delegate', 'Reading student profile & preferences', 'student_profile_agent');
  agentsInvolved.add('student_profile_agent');

  const combinedKnown = [...localOpportunities, ...cachedPeerOpportunities];

  // Deadline workflow
  if (intent === 'check_deadlines') {
    log('opportunity_orchestrator', 'delegate', 'Analyzing tracked deadlines and reminders', 'deadline_progress_agent');
    agentsInvolved.add('deadline_progress_agent');
    const dp = runDeadlineProgressAgent({ applications, opportunities: combinedKnown });
    const prof = runStudentProfileAgent({ profile, opportunities: combinedKnown });
    log('deadline_progress_agent', 'return_deadlines', `${dp.trackedCount} tracked, ${dp.urgent.length} urgent (≤14 days)`);

    let summary =
      dp.trackedCount === 0
        ? 'You are not tracking any opportunities yet. Save an opportunity from Explorer or Command Centre to build your timeline.'
        : dp.urgent.length > 0
        ? `Deadline & Progress Agent found ${dp.urgent.length} urgent deadline(s) within 14 days across ${dp.trackedCount} tracked application(s).`
        : `You have ${dp.trackedCount} tracked application(s) with no deadlines in the next 14 days.`;

    const executionEngine = settings.llm?.mode === 'openai-compatible' && settings.llm?.apiKey ? 'openai-compatible' : 'local-rule-engine';
    if (executionEngine === 'openai-compatible') {
      try {
        const llmText = await callVisitorLlmSynthesis({
          llmConfig: settings.llm,
          userMessage: cleanMessage,
          summaryContext: { intent, reminders: dp.reminders, upcomingCount: dp.upcoming.length },
          timeoutMs
        });
        if (llmText) summary = llmText;
      } catch (err) {
        log('opportunity_orchestrator', 'llm_fallback', `LLM call failed (${err.message}); showing structured agent output.`);
      }
    }

    return {
      intent,
      executionEngine,
      summary,
      agentsInvolved: [...agentsInvolved],
      recommendations: [],
      consentRequests: [],
      peerResultsMeta: [],
      deadlines: dp,
      profileInsights: prof,
      prepDraft: null,
      trace,
      elapsedMs: Date.now() - startedAt
    };
  }

  // Application prep workflow
  if (intent === 'prepare_application') {
    log('opportunity_orchestrator', 'delegate', 'Selecting best matching target opportunity for prep', 'application_prep_agent');
    agentsInvolved.add('application_prep_agent');
    const targetPool = applications.length > 0
      ? applications.map((a) => combinedKnown.find((o) => o.id === a.opportunityId) || a.snapshot).filter(Boolean)
      : combinedKnown;

    const msgLow = cleanMessage.toLowerCase();
    const target =
      targetPool.find((o) => msgLow.includes(o.name.toLowerCase().slice(0, 12))) ||
      targetPool.find((o) => category && o.category === category) ||
      targetPool[0];

    if (!target) {
      return {
        intent,
        executionEngine: 'local-rule-engine',
        summary: 'No target opportunity found yet. Discover or save an opportunity first, then ask me to draft a checklist and statement outline.',
        agentsInvolved: [...agentsInvolved],
        recommendations: [],
        consentRequests: [],
        peerResultsMeta: [],
        prepDraft: null,
        trace,
        elapsedMs: Date.now() - startedAt
      };
    }

    const prepDraft = runApplicationPrepAgent({ opportunity: target, profile });
    log('application_prep_agent', 'return_draft', `Created checklist (${prepDraft.checklist.length} items) and grounded draft outline for "${target.name}"`);

    return {
      intent,
      executionEngine: 'local-rule-engine',
      summary: `Application Preparation Agent prepared a checklist and non-fabricated statement outline for **${target.name}**. Nothing has been submitted — explicit manual approval is always required.`,
      agentsInvolved: [...agentsInvolved],
      recommendations: [],
      consentRequests: [],
      peerResultsMeta: [],
      prepDraft: { ...prepDraft, opportunity: target },
      trace,
      elapsedMs: Date.now() - startedAt
    };
  }

  // Discovery / Eligibility / Skill Gap workflow
  log('opportunity_orchestrator', 'delegate', `Discovering opportunities (local + consented peers) for "${cleanMessage}"`, 'opportunity_scout');
  agentsInvolved.add('opportunity_scout');

  const scoutResult = await runOpportunityScout({
    localOpportunities,
    query: cleanMessage,
    category,
    peers,
    peerConsents,
    dataOnlySafeMode: Boolean(settings.dataOnlySafeMode),
    timeoutMs,
    includePeers: true
  });

  for (const t of scoutResult.trace) {
    log(t.agent, t.action, t.detail);
  }
  if (consumeOnceConsentOrigins) {
    for (const meta of scoutResult.peerResultsMeta) {
      if (meta.origin && peerConsents[meta.origin] === 'allow_once') {
        consumeOnceConsentOrigins.push(meta.origin);
      }
    }
  }

  const discovered = scoutResult.opportunities;
  const profileInsights = runStudentProfileAgent({ profile, opportunities: discovered.length > 0 ? discovered : combinedKnown });
  log('student_profile_agent', 'return_profile', `Profile completeness ${profileInsights.completeness}% · ${profileInsights.skillGaps.length} skill gap(s) identified`);

  // Evaluate eligibility for every discovered opportunity
  let ranked = [];
  if (discovered.length > 0) {
    log('opportunity_orchestrator', 'delegate', `Evaluating eligibility for ${discovered.length} listing(s)`, 'eligibility_agent');
    agentsInvolved.add('eligibility_agent');
    const evaluated = discovered.map((opportunity) => ({
      opportunity,
      eligibility: runEligibilityAgent({ opportunity, profile })
    }));
    log('eligibility_agent', 'return_evaluations', `Completed strict eligibility checks (never assumes missing fields)`);

    log('opportunity_orchestrator', 'delegate', 'Ranking opportunities across 5 weighted dimensions', 'opportunity_strategist');
    agentsInvolved.add('opportunity_strategist');
    const strat = runOpportunityStrategist({ evaluatedItems: evaluated, profile });
    ranked = strat.ranked;
    log('opportunity_strategist', 'return_rankings', `Ranked ${ranked.length} opportunity(ies); separated objective facts from recommendations`);
  }

  // Construct summary honestly
  let summary = '';
  if (intent === 'skill_gaps') {
    const gapNames = profileInsights.skillGaps.map((g) => g.skill).join(', ') || 'none detected right now';
    summary = `Student Profile Agent reviewed ${discovered.length || combinedKnown.length} opportunities against your ${profile?.skills?.length || 0} listed skill(s). Top skill gaps to consider developing: ${gapNames}.`;
  } else if (ranked.length === 0 && scoutResult.consentRequests.length > 0) {
    summary = `I found 0 exact local matches for "${cleanMessage}", so Opportunity Scout paused before contacting ${scoutResult.consentRequests.map((c) => c.peerName).join(', ')}. Review the consent card below to approve real cross-origin discovery.`;
  } else if (ranked.length === 0) {
    summary = `No matching opportunities were found in the currently authorised sources. Try broadening your query or enabling a peer network in Agent Network Explorer.`;
  } else {
    const top = ranked[0];
    const eligibleCount = ranked.filter((r) => r.eligibility.status === 'Eligible').length;
    const peerHits = scoutResult.peerResultsMeta.reduce((sum, m) => sum + (m.count || 0), 0);
    summary = `Coordinated ${agentsInvolved.size} agents across ${scoutResult.sourcesQueried.length} source(s) (${peerHits} from connected peer network${scoutResult.duplicatesRemoved ? `, ${scoutResult.duplicatesRemoved} duplicate(s) removed` : ''}). Evaluated ${ranked.length} match(es) — ${eligibleCount} fully Eligible. Top recommendation: ${top.opportunity.name} (${top.scores.total}/100, ${top.eligibility.status}).`;
    if (scoutResult.consentRequests.length > 0) {
      summary += ` Note: awaiting your consent to also query ${scoutResult.consentRequests.map((c) => c.peerName).join(', ')}.`;
    }
  }

  let executionEngine = 'local-rule-engine';
  if (settings.llm?.mode === 'openai-compatible' && settings.llm?.apiKey) {
    try {
      const llmSummary = await callVisitorLlmSynthesis({
        llmConfig: settings.llm,
        userMessage: cleanMessage,
        summaryContext: {
          intent,
          sourcesQueried: scoutResult.sourcesQueried,
          agentsInvolved: [...agentsInvolved],
          topResults: ranked.slice(0, 5).map((r) => ({
            name: r.opportunity.name,
            category: r.opportunity.category,
            source: r.opportunity.originalSource,
            deadline: r.opportunity.deadline,
            eligibilityStatus: r.eligibility.status,
            score: r.scores.total,
            facts: r.objectiveFacts,
            recommendation: r.subjectiveRecommendation
          }))
        },
        timeoutMs
      });
      if (llmSummary) {
        summary = llmSummary;
        executionEngine = 'openai-compatible';
        log('opportunity_orchestrator', 'llm_synthesis', `Synthesized final briefing via visitor-configured model "${settings.llm.model || 'gpt-4o-mini'}"`);
      }
    } catch (err) {
      log('opportunity_orchestrator', 'llm_fallback', `Visitor LLM call failed (${err.message}); displaying verified local agent synthesis.`);
    }
  }

  return {
    intent,
    executionEngine,
    summary,
    agentsInvolved: [...agentsInvolved],
    recommendations: ranked,
    consentRequests: scoutResult.consentRequests,
    peerResultsMeta: scoutResult.peerResultsMeta,
    sourcesQueried: scoutResult.sourcesQueried,
    duplicatesRemoved: scoutResult.duplicatesRemoved,
    profileInsights,
    prepDraft: null,
    trace,
    elapsedMs: Date.now() - startedAt
  };
}
