/**
 * Opportunity OS — The 7 Specialised Agents
 *
 * A. opportunity_scout       — Discovery + deduplication + consent-gated peer queries
 * B. student_profile_agent   — Structured profile intelligence + skill gap analysis
 * C. eligibility_agent       — Deterministic qualification evaluation (never assumes missing data)
 * D. opportunity_strategist  — 5-factor ranking separating facts vs subjective advice
 * E. application_prep_agent  — Honest checklist & outline drafting (never fabricates, never auto-submits)
 * F. deadline_progress_agent — Deadline tracking, milestones, and active-session reminders
 * G. opportunity_orchestrator — Front-facing coordinator (used directly in runtime)
 */

import { deduplicationKey, sanitizeOpportunity, sanitizeText } from './schemas.js';
import { queryPeerNetwork } from './peer-client.js';

function normList(arr) {
  return (Array.isArray(arr) ? arr : []).map((s) => String(s).trim().toLowerCase()).filter(Boolean);
}

function skillsMatch(required, userSkills) {
  const userNorm = normList(userSkills);
  const reqNorm = normList(required);
  const matched = [];
  const missing = [];
  for (const r of required || []) {
    const rl = r.toLowerCase();
    const hit = userNorm.some((u) => u === rl || u.includes(rl) || rl.includes(u));
    if (hit) matched.push(r);
    else missing.push(r);
  }
  return { matched, missing, reqCount: reqNorm.length };
}

export function daysUntil(dateStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || ''))) return null;
  const target = new Date(`${dateStr}T23:59:59`).getTime();
  const diff = target - Date.now();
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
}

/* -------------------------------------------------------------------------- */
/* B. Student Profile Agent                                                   */
/* -------------------------------------------------------------------------- */
export function runStudentProfileAgent({ profile, opportunities = [] }) {
  const skills = Array.isArray(profile?.skills) ? profile.skills : [];
  const interests = Array.isArray(profile?.interests) ? profile.interests : [];
  const userSkillLower = normList(skills);

  const missingFreq = new Map();
  for (const opp of opportunities) {
    const reqs = [...(opp.eligibility?.requiredSkills || []), ...(opp.eligibility?.preferredSkills || [])];
    for (const skill of reqs) {
      const lower = skill.toLowerCase();
      const hasIt = userSkillLower.some((u) => u === lower || u.includes(lower) || lower.includes(u));
      if (!hasIt) {
        missingFreq.set(skill, {
          skill,
          count: (missingFreq.get(skill)?.count || 0) + 1,
          isRequired: (opp.eligibility?.requiredSkills || []).includes(skill)
        });
      }
    }
  }

  const skillGaps = [...missingFreq.values()]
    .sort((a, b) => (b.isRequired ? 1 : 0) - (a.isRequired ? 1 : 0) || b.count - a.count)
    .slice(0, 6);

  const completenessFields = [
    profile?.name,
    profile?.educationLevel,
    profile?.graduationYear,
    profile?.location,
    skills.length > 0 ? 'ok' : '',
    interests.length > 0 ? 'ok' : '',
    profile?.careerGoals
  ];
  const completeness = Math.round((completenessFields.filter(Boolean).length / completenessFields.length) * 100);

  return {
    agent: 'student_profile_agent',
    completeness,
    profileSummary: {
      name: profile?.name || 'Student',
      educationLevel: profile?.educationLevel || 'Not specified',
      graduationYear: profile?.graduationYear || null,
      location: profile?.location || 'Not specified',
      age: profile?.age ?? null,
      skills,
      interests,
      preferredCategories: profile?.opportunityCategories || [],
      preferredModes: profile?.preferredTypes || [],
      careerGoals: profile?.careerGoals || ''
    },
    skillGaps
  };
}

/* -------------------------------------------------------------------------- */
/* C. Eligibility Agent                                                       */
/* -------------------------------------------------------------------------- */
export function runEligibilityAgent({ opportunity, profile }) {
  const elig = opportunity?.eligibility || {};
  const checks = [];
  let hardFail = false;
  let softGap = false;
  let unknownCount = 0;

  // 1. Academic Level
  if (Array.isArray(elig.academicLevels) && elig.academicLevels.length > 0) {
    if (!profile?.educationLevel) {
      unknownCount++;
      checks.push({ criterion: 'Academic Level', status: 'unknown', detail: `Requires ${elig.academicLevels.join(' / ')}; your profile education level is missing.` });
    } else {
      const ok = elig.academicLevels.some((lvl) => lvl.toLowerCase() === profile.educationLevel.toLowerCase());
      if (ok) {
        checks.push({ criterion: 'Academic Level', status: 'pass', detail: `Matches stated level (${profile.educationLevel}).` });
      } else {
        hardFail = true;
        checks.push({ criterion: 'Academic Level', status: 'fail', detail: `States ${elig.academicLevels.join(' / ')}, while profile lists ${profile.educationLevel}.` });
      }
    }
  } else {
    unknownCount++;
    checks.push({ criterion: 'Academic Level', status: 'unknown', detail: 'Listing does not specify academic level eligibility.' });
  }

  // 2. Graduation Year
  if (elig.graduationYearMin != null || elig.graduationYearMax != null) {
    const gy = Number(profile?.graduationYear);
    if (!Number.isFinite(gy) || gy === 0) {
      unknownCount++;
      checks.push({ criterion: 'Graduation Year', status: 'unknown', detail: 'Graduation year missing from profile.' });
    } else {
      const minOk = elig.graduationYearMin == null || gy >= elig.graduationYearMin;
      const maxOk = elig.graduationYearMax == null || gy <= elig.graduationYearMax;
      if (minOk && maxOk) {
        checks.push({ criterion: 'Graduation Year', status: 'pass', detail: `Graduation year ${gy} falls within stated range (${elig.graduationYearMin || 'any'}–${elig.graduationYearMax || 'any'}).` });
      } else {
        hardFail = true;
        checks.push({ criterion: 'Graduation Year', status: 'fail', detail: `Graduation year ${gy} is outside stated range (${elig.graduationYearMin || 'any'}–${elig.graduationYearMax || 'any'}).` });
      }
    }
  }

  // 3. Age (only evaluated when stated — never assumes age if missing!)
  if (elig.minAge != null || elig.maxAge != null) {
    const age = profile?.age !== '' && profile?.age != null ? Number(profile.age) : null;
    if (age == null || !Number.isFinite(age)) {
      unknownCount++;
      checks.push({ criterion: 'Age', status: 'unknown', detail: `Listing states age ${elig.minAge ?? 'any'}–${elig.maxAge ?? 'any'}; your profile does not state age.` });
    } else {
      const minOk = elig.minAge == null || age >= elig.minAge;
      const maxOk = elig.maxAge == null || age <= elig.maxAge;
      if (minOk && maxOk) {
        checks.push({ criterion: 'Age', status: 'pass', detail: `Age ${age} meets stated requirement.` });
      } else {
        hardFail = true;
        checks.push({ criterion: 'Age', status: 'fail', detail: `Age ${age} does not meet stated range (${elig.minAge ?? 'any'}–${elig.maxAge ?? 'any'}).` });
      }
    }
  }

  // 4. Location / Mode
  if (Array.isArray(elig.locations) && elig.locations.length > 0) {
    const locs = normList(elig.locations);
    const isOpen = locs.includes('global') || locs.includes('remote') || opportunity.mode?.toLowerCase() === 'remote';
    if (isOpen) {
      checks.push({ criterion: 'Location', status: 'pass', detail: `Open remotely / globally (${elig.locations.join(', ')}).` });
    } else if (!profile?.location) {
      unknownCount++;
      checks.push({ criterion: 'Location', status: 'unknown', detail: `Requires ${elig.locations.join(' / ')}; your profile location is missing.` });
    } else {
      const ul = profile.location.toLowerCase();
      const match = locs.some((l) => ul.includes(l) || l.includes(ul));
      if (match) {
        checks.push({ criterion: 'Location', status: 'pass', detail: `Location "${profile.location}" matches stated region.` });
      } else {
        hardFail = true;
        checks.push({ criterion: 'Location', status: 'fail', detail: `Requires on-site/regional presence (${elig.locations.join(' / ')}); profile lists "${profile.location}".` });
      }
    }
  } else {
    unknownCount++;
    checks.push({ criterion: 'Location', status: 'unknown', detail: 'Location eligibility not stated in listing.' });
  }

  // 5. Required Skills
  if (Array.isArray(elig.requiredSkills) && elig.requiredSkills.length > 0) {
    const { matched, missing } = skillsMatch(elig.requiredSkills, profile?.skills || []);
    if (missing.length === 0) {
      checks.push({ criterion: 'Required Skills', status: 'pass', detail: `Matches all stated skills: ${matched.join(', ')}.` });
    } else if (matched.length > 0) {
      softGap = true;
      checks.push({ criterion: 'Required Skills', status: 'partial', detail: `Matches ${matched.join(', ')}; missing stated skill(s): ${missing.join(', ')}.` });
    } else {
      softGap = true;
      checks.push({ criterion: 'Required Skills', status: 'partial', detail: `No direct match yet for stated skill(s): ${missing.join(', ')}.` });
    }
  } else {
    unknownCount++;
    checks.push({ criterion: 'Required Skills', status: 'unknown', detail: 'No required skills stated in listing.' });
  }

  // Final classification (strictly honoring "never assume missing eligibility information")
  let status = 'Eligible';
  if (hardFail) {
    status = 'Ineligible';
  } else if (unknownCount >= 3 || (opportunity.verificationStatus === 'unverified' && unknownCount >= 2)) {
    status = 'Insufficient Information';
  } else if (softGap || unknownCount > 0) {
    status = 'Possibly Eligible';
  }

  const passCount = checks.filter((c) => c.status === 'pass').length;
  const failCount = checks.filter((c) => c.status === 'fail').length;
  const explanation =
    status === 'Eligible'
      ? `All checked stated criteria pass (${passCount}/${checks.length}).`
      : status === 'Ineligible'
      ? `${failCount} stated hard requirement(s) do not match your profile.`
      : status === 'Insufficient Information'
      ? `Too many criteria are missing or unverified (${unknownCount} unknown). Verify on official source before applying.`
      : `No hard blockers found, with ${softGap ? 'skill gap(s)' : ''}${softGap && unknownCount ? ' and ' : ''}${unknownCount ? `${unknownCount} unstated field(s)` : ''}.`;

  return {
    agent: 'eligibility_agent',
    opportunityId: opportunity.id,
    status,
    checks,
    passCount,
    failCount,
    unknownCount,
    explanation
  };
}

/* -------------------------------------------------------------------------- */
/* D. Opportunity Strategist Agent                                            */
/* -------------------------------------------------------------------------- */
export function runOpportunityStrategist({ evaluatedItems, profile }) {
  const interests = normList(profile?.interests || []);
  const prefCats = normList(profile?.opportunityCategories || []);
  const prefModes = normList(profile?.preferredTypes || []);
  const goalsText = (profile?.careerGoals || '').toLowerCase();
  const userSkills = normList(profile?.skills || []);

  const ranked = evaluatedItems.map(({ opportunity, eligibility }) => {
    const oppTags = normList([...(opportunity.tags || []), opportunity.category]);

    // 1. Relevance (0–100)
    let relevance = 35;
    if (prefCats.includes(opportunity.category.toLowerCase())) relevance += 25;
    const interestHits = interests.filter((i) => oppTags.some((t) => t.includes(i) || i.includes(t)) || opportunity.description.toLowerCase().includes(i));
    relevance += Math.min(30, interestHits.length * 10);
    if (goalsText && oppTags.some((t) => t.length > 2 && goalsText.includes(t))) relevance += 10;
    if (prefModes.length > 0 && prefModes.includes(opportunity.mode?.toLowerCase())) relevance += 8;
    relevance = Math.min(100, relevance);

    // 2. Eligibility score (0–100)
    const eligibilityScore =
      eligibility.status === 'Eligible'
        ? 96
        : eligibility.status === 'Possibly Eligible'
        ? 72
        : eligibility.status === 'Insufficient Information'
        ? 45
        : 18;

    // 3. Learning Value (0–100): rewards preferred/new skills adjacent to profile
    const newSkills = (opportunity.eligibility?.preferredSkills || []).filter(
      (s) => !userSkills.some((u) => u.includes(s.toLowerCase()) || s.toLowerCase().includes(u))
    );
    const learningValue = Math.min(100, 52 + newSkills.length * 14 + (opportunity.category === 'Research Programme' || opportunity.category === 'Fellowship' ? 12 : 0));

    // 4. Career Impact (0–100)
    const catBonus =
      opportunity.category === 'Internship'
        ? 22
        : opportunity.category === 'Fellowship'
        ? 20
        : opportunity.category === 'Research Programme'
        ? 18
        : opportunity.category === 'Scholarship'
        ? 18
        : opportunity.category === 'Hackathon'
        ? 16
        : 15;
    const careerImpact = Math.min(100, 50 + catBonus + (interestHits.length > 0 ? 14 : 0));

    // 5. Deadline Urgency (0–100)
    const days = daysUntil(opportunity.deadline);
    const urgency =
      days == null
        ? 30
        : days < 0
        ? 0
        : days <= 7
        ? 98
        : days <= 14
        ? 85
        : days <= 28
        ? 68
        : 45;

    const totalScore = Math.round(
      relevance * 0.30 +
      eligibilityScore * 0.28 +
      learningValue * 0.16 +
      careerImpact * 0.16 +
      urgency * 0.10
    );

    const hiddenGem =
      (opportunity.category === 'Fellowship' || opportunity.category === 'Research Programme' || opportunity.category === 'Scholarship') &&
      eligibilityScore >= 70 &&
      relevance >= 60;

    const objectiveFacts = [
      `Category: ${opportunity.category} · Mode: ${opportunity.mode} · Location: ${opportunity.location}`,
      `Deadline: ${opportunity.deadline}${days != null ? ` (${days >= 0 ? `${days} days remaining` : 'passed'})` : ''}`,
      `Source: ${opportunity.originalSource} · Status: ${opportunity.verificationStatus}`
    ];

    const subjectiveRecommendation =
      eligibility.status === 'Ineligible'
        ? 'Low priority due to a stated eligibility mismatch; consider only if organiser confirms an exception.'
        : days != null && days <= 14
        ? `Prioritise promptly — strong fit (${totalScore}/100) with a near-term deadline window.`
        : hiddenGem
        ? `High-value overlooked option: builds durable credentials (${newSkills.slice(0, 2).join(', ') || 'domain depth'}) beyond typical hackathons.`
        : `Solid strategic fit (${totalScore}/100) matching ${interestHits.slice(0, 2).join(', ') || 'your profile trajectory'}.`;

    return {
      opportunity,
      eligibility,
      scores: { total: totalScore, relevance, eligibility: eligibilityScore, learningValue, careerImpact, urgency },
      daysRemaining: days,
      hiddenGem,
      objectiveFacts,
      subjectiveRecommendation
    };
  });

  ranked.sort((a, b) => b.scores.total - a.scores.total);
  return {
    agent: 'opportunity_strategist',
    ranked
  };
}

/* -------------------------------------------------------------------------- */
/* A. Opportunity Scout Agent                                                 */
/* -------------------------------------------------------------------------- */
export async function runOpportunityScout({
  localOpportunities = [],
  query = '',
  category = '',
  peers = [],
  peerConsents = {},
  dataOnlySafeMode = false,
  timeoutMs = 8000,
  includePeers = true
}) {
  const sourcesQueried = ['local-demo-seed'];
  const trace = [];
  const consentRequests = [];
  const peerResultsMeta = [];
  const allRaw = [];

  // Filter local dataset honestly by query/category
  const qLower = sanitizeText(query, 160).toLowerCase();
  const tokens = qLower
    .split(/\s+/)
    .filter((t) => t.length > 1 && !['find', 'me', 'for', 'the', 'and', 'with', 'suitable', 'show', 'list', 'get', 'any', 'best', 'good', 'all', 'my'].includes(t));

  const localClean = localOpportunities
    .map((item) => sanitizeOpportunity(item, 'local', item.originalSource || 'Opportunity OS Local Demo Seed'))
    .filter(Boolean);

  const localFiltered = localClean.filter((item) => {
    if (category && item.category.toLowerCase() !== category.toLowerCase()) return false;
    if (tokens.length === 0) return true;
    const hay = `${item.name} ${item.category} ${item.description} ${(item.tags || []).join(' ')}`.toLowerCase();
    // Strict token match: if user asks for "AI hackathons", require BOTH "ai" and "hackathon" locally
    // so the demo authentically discovers that Opportunity Exchange fills the AI hackathon gap!
    return tokens.every((tok) => {
      const singular = tok.endsWith('s') && tok.length > 3 ? tok.slice(0, -1) : tok;
      return hay.includes(tok) || hay.includes(singular);
    });
  });

  allRaw.push(...localFiltered);
  trace.push({
    agent: 'opportunity_scout',
    action: 'search_local_catalog',
    detail: `Found ${localFiltered.length} of ${localClean.length} local demonstration listing(s) matching "${query || '*'}"`
  });

  // Check connected external peers
  if (includePeers && Array.isArray(peers) && peers.length > 0) {
    for (const peer of peers) {
      if (!peer.enabled) continue;
      const consent = peerConsents[peer.origin] || 'ask';

      if (consent === 'deny') {
        trace.push({
          agent: 'opportunity_scout',
          action: 'peer_skipped_denied',
          detail: `Skipped ${peer.name} (${peer.origin}) per user privacy permission.`
        });
        continue;
      }

      if (consent !== 'allow_session' && consent !== 'allow_once') {
        // Pause and emit a clear consent request — NEVER contact an unapproved external peer!
        consentRequests.push({
          peerId: peer.id,
          peerName: peer.name,
          origin: peer.origin,
          manifestUrl: peer.manifestUrl,
          requestedCapability: 'search_opportunities',
          querySent: sanitizeText(query, 120) || 'all opportunities',
          dataShared: 'Only your search keywords (no profile details, no API keys, no cookies).',
          reason:
            localFiltered.length === 0
              ? `Local catalog has 0 exact matches for "${query || 'your query'}". Contact ${peer.name} to search their independent agent network.`
              : `Query ${peer.name} for additional opportunities beyond your ${localFiltered.length} local result(s).`
        });
        trace.push({
          agent: 'opportunity_scout',
          action: 'request_user_consent',
          detail: `Paused before contacting external peer ${peer.name} (${peer.origin}). User consent required.`
        });
        continue;
      }

      // Consent granted! Actually load & execute peer agent network across origins over CORS.
      try {
        trace.push({
          agent: 'opportunity_scout',
          action: 'query_external_peer',
          detail: `Loading manifest & invoking front agent on ${peer.name} (${peer.origin})`
        });
        const peerRes = await queryPeerNetwork(
          peer,
          { capability: 'search_opportunities', query, category, limit: 15 },
          { timeoutMs, dataOnlySafeMode }
        );
        sourcesQueried.push(`${peerRes.provider} (${peerRes.origin})`);
        peerResultsMeta.push({
          peerName: peerRes.provider,
          origin: peerRes.origin,
          networkId: peerRes.networkId,
          frontAgent: peerRes.frontAgent,
          executionMode: peerRes.executionMode,
          count: peerRes.count,
          elapsedMs: peerRes.elapsedMs,
          dataNotice: peerRes.dataNotice,
          peerTrace: peerRes.peerTrace
        });
        allRaw.push(...peerRes.results);
        trace.push({
          agent: 'opportunity_scout',
          action: 'peer_response_received',
          detail: `Received ${peerRes.count} sanitized listing(s) from ${peerRes.provider} via ${peerRes.executionMode} in ${peerRes.elapsedMs}ms.`
        });
      } catch (err) {
        trace.push({
          agent: 'opportunity_scout',
          action: 'peer_error',
          detail: `Failed to query ${peer.name} (${peer.origin}): ${err.message}`
        });
        peerResultsMeta.push({
          peerName: peer.name,
          origin: peer.origin,
          error: err.message,
          count: 0
        });
      }
    }
  }

  // Deduplicate by normalized (name, organiser)
  const seen = new Set();
  const deduped = [];
  let duplicatesRemoved = 0;
  for (const item of allRaw) {
    const key = deduplicationKey(item);
    if (seen.has(key)) {
      duplicatesRemoved++;
      continue;
    }
    seen.add(key);
    deduped.push(item);
  }

  return {
    agent: 'opportunity_scout',
    opportunities: deduped,
    sourcesQueried,
    duplicatesRemoved,
    consentRequests,
    peerResultsMeta,
    trace
  };
}

/* -------------------------------------------------------------------------- */
/* E. Application Preparation Agent                                           */
/* -------------------------------------------------------------------------- */
export function runApplicationPrepAgent({ opportunity, profile }) {
  const skills = Array.isArray(profile?.skills) ? profile.skills : [];
  const projects = Array.isArray(profile?.projects) ? profile.projects : [];
  const experience = Array.isArray(profile?.experience) ? profile.experience : [];
  const docs = Array.isArray(opportunity?.requiredDocuments) ? opportunity.requiredDocuments : ['Resume / CV'];
  const missingDocs = docs.filter((d) => {
    const dl = d.toLowerCase();
    if (dl.includes('resume') || dl.includes('cv')) return !(profile?.resumeReady);
    if (dl.includes('project') || dl.includes('prototype') || dl.includes('github')) return projects.length === 0;
    return true; // Do not assume external documents are ready
  });

  const checklist = [
    ...docs.map((doc, idx) => ({
      id: `doc-${idx}`,
      label: `Prepare: ${doc}`,
      done: !missingDocs.includes(doc)
    })),
    { id: 'verify-official', label: 'Verify deadline, prizes & eligibility on the official organiser site', done: false },
    { id: 'review-draft', label: 'Review and personalise application draft placeholders', done: false },
    { id: 'explicit-approve', label: 'Manually submit on official portal (never auto-submitted)', done: false }
  ];

  const featuredProject = projects[0];
  const featuredExp = experience[0];
  const matchedSkills = skillsMatch(
    [...(opportunity?.eligibility?.requiredSkills || []), ...(opportunity?.eligibility?.preferredSkills || [])],
    skills
  ).matched;

  const draftOutline = [
    `Statement of Interest Outline — ${opportunity?.name}`,
    `--------------------------------------------------`,
    `NOTE: Grounded strictly in your local profile. Replace every [PLACEHOLDER] with verified facts before submitting.`,
    ``,
    `1. Opening & Motivation`,
    `   I am ${profile?.name || '[YOUR NAME]'}, a ${profile?.educationLevel || '[EDUCATION LEVEL]'} student${profile?.institution ? ` at ${profile.institution}` : ''}${profile?.graduationYear ? ` (Class of ${profile.graduationYear})` : ''}.`,
    `   I am applying to ${opportunity?.name} because my goal is: ${profile?.careerGoals || '[STATE YOUR CAREER GOAL]'}.`,
    ``,
    `2. Relevant Skills & Background`,
    matchedSkills.length > 0
      ? `   Verified skills from profile matching this opportunity: ${matchedSkills.join(', ')}.`
      : `   [LIST YOUR MOST RELEVANT SKILLS OR COURSEWORK — none matched listing tags directly yet].`,
    featuredExp
      ? `   Relevant experience: ${featuredExp.role} at ${featuredExp.org} — ${featuredExp.summary || '[ADD MEASURABLE OUTCOME]'}.`
      : `   [ADD RELEVANT EXPERIENCE, VOLUNTEERING, OR LAB WORK — no fabricated experience inserted].`,
    ``,
    `3. Evidence of Building`,
    featuredProject
      ? `   Project: ${featuredProject.name} — ${featuredProject.description} ([INSERT VERIFIED METRIC OR LINK]).`
      : `   [ADD 1–2 PROJECTS WITH LINKS AND REAL OUTCOMES].`,
    ``,
    `4. Contribution & Next Steps`,
    `   Through ${opportunity?.category || 'this opportunity'}, I aim to contribute [SPECIFIC IDEA] and grow in [TARGET SKILL AREA].`
  ].join('\n');

  return {
    agent: 'application_prep_agent',
    opportunityId: opportunity?.id,
    checklist,
    missingDocuments: missingDocs,
    draftOutline,
    requiresApprovalBeforeSubmit: true,
    nonFabricationNotice: 'All claims are pulled strictly from your editable profile; missing details use explicit placeholders.'
  };
}

/* -------------------------------------------------------------------------- */
/* F. Deadline and Progress Agent                                             */
/* -------------------------------------------------------------------------- */
export function runDeadlineProgressAgent({ applications = [], opportunities = [] }) {
  const oppMap = new Map(opportunities.map((o) => [o.id, o]));
  const activeStatuses = ['Interested', 'Preparing', 'Shortlisted'];

  const enriched = applications
    .map((app) => {
      const opp = oppMap.get(app.opportunityId) || app.snapshot;
      if (!opp) return null;
      const days = daysUntil(opp.deadline);
      return {
        ...app,
        opportunity: opp,
        daysRemaining: days,
        urgencyLevel:
          days == null
            ? 'unknown'
            : days < 0
            ? 'overdue'
            : days <= 7
            ? 'critical'
            : days <= 14
            ? 'soon'
            : 'normal'
      };
    })
    .filter(Boolean)
    .sort((a, b) => (a.daysRemaining ?? 999) - (b.daysRemaining ?? 999));

  const urgent = enriched.filter((e) => activeStatuses.includes(e.status) && e.daysRemaining != null && e.daysRemaining >= 0 && e.daysRemaining <= 14);
  const upcoming = enriched.filter((e) => e.daysRemaining != null && e.daysRemaining >= 0);

  const reminders = urgent.map((u) => ({
    opportunityId: u.opportunityId,
    level: u.urgencyLevel,
    message:
      u.daysRemaining <= 7
        ? `${u.opportunity.name} closes in ${u.daysRemaining} day(s). Current status: ${u.status}.`
        : `${u.opportunity.name} is due in ${u.daysRemaining} day(s). Suggested: move to Preparing and complete checklist.`
  }));

  return {
    agent: 'deadline_progress_agent',
    trackedCount: enriched.length,
    urgent,
    upcoming,
    reminders
  };
}
