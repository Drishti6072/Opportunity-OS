/**
 * Opportunity OS — Validation, Sanitization & Security Boundaries
 * Treats all external/peer agent responses as untrusted data, never executable instructions.
 */

export function sanitizeText(value, maxLen = 500) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function sanitizeStringArray(arr, maxItems = 25, maxLen = 80) {
  if (!Array.isArray(arr)) return [];
  const seen = new Set();
  const out = [];
  for (const item of arr) {
    const clean = sanitizeText(String(item ?? ''), maxLen);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= maxItems) break;
  }
  return out;
}

export function isSafeUrl(urlStr) {
  if (!urlStr || typeof urlStr !== 'string') return false;
  if (urlStr.startsWith('#') || urlStr.startsWith('./') || urlStr.startsWith('/')) return true;
  try {
    const u = new URL(urlStr);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

export function normalizeOrigin(urlStr) {
  try {
    const u = new URL(urlStr);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    return u.origin;
  } catch {
    return null;
  }
}

export function validateManifest(manifest) {
  const errors = [];
  if (!manifest || typeof manifest !== 'object') {
    return { valid: false, errors: ['Manifest is not a JSON object'] };
  }
  if (!manifest.site || typeof manifest.site.name !== 'string') {
    errors.push('Missing manifest.site.name');
  }
  if (!Array.isArray(manifest.networks) || manifest.networks.length === 0) {
    errors.push('Missing non-empty manifest.networks[]');
  } else {
    manifest.networks.forEach((net, i) => {
      if (!net.id) errors.push(`networks[${i}].id is required`);
      if (!net.networkUrl) errors.push(`networks[${i}].networkUrl is required`);
      if (!net.frontAgent) errors.push(`networks[${i}].frontAgent is required`);
    });
  }
  return { valid: errors.length === 0, errors };
}

export function validateNetworkDefinition(network) {
  const errors = [];
  if (!network || typeof network !== 'object') {
    return { valid: false, errors: ['Network definition is not a JSON object'] };
  }
  if (!network.front_agent || typeof network.front_agent !== 'string') {
    errors.push('Missing front_agent');
  }
  if (!Array.isArray(network.agents) || network.agents.length === 0) {
    errors.push('Missing non-empty agents[]');
  } else {
    const names = new Set(network.agents.map((a) => a.name).filter(Boolean));
    if (network.front_agent && !names.has(network.front_agent)) {
      errors.push(`front_agent "${network.front_agent}" not found in agents[]`);
    }
    const toolNames = new Set((network.tools || []).map((t) => t.name).filter(Boolean));
    for (const agent of network.agents) {
      if (!agent.name) errors.push('Agent missing name');
      for (const ref of agent.tools || []) {
        if (!names.has(ref) && !toolNames.has(ref)) {
          errors.push(`Agent "${agent.name}" references unknown tool/agent "${ref}"`);
        }
      }
    }
  }
  return { valid: errors.length === 0, errors };
}

/**
 * Validates and sanitizes an untrusted opportunity record (local or peer-returned).
 */
export function sanitizeOpportunity(raw, fallbackOrigin = 'local', fallbackSource = 'Unknown Source') {
  if (!raw || typeof raw !== 'object') return null;
  const name = sanitizeText(raw.name, 160);
  const id = sanitizeText(raw.id, 120);
  if (!name || !id) return null;

  const elig = raw.eligibility && typeof raw.eligibility === 'object' ? raw.eligibility : {};
  const allowedStatuses = ['verified', 'demonstration', 'unverified'];
  const rawStatus = sanitizeText(raw.verificationStatus, 32).toLowerCase();
  const verificationStatus = allowedStatuses.includes(rawStatus) ? rawStatus : 'unverified';

  const appUrl = isSafeUrl(raw.applicationUrl) ? raw.applicationUrl : '#unverified-link';
  const deadline = /^\d{4}-\d{2}-\d{2}$/.test(String(raw.deadline || '')) ? raw.deadline : 'Unverified';

  return {
    id,
    name,
    category: sanitizeText(raw.category || 'Opportunity', 50),
    organiser: sanitizeText(raw.organiser || 'Unverified Organiser', 120),
    description: sanitizeText(raw.description || '', 800),
    eligibility: {
      academicLevels: sanitizeStringArray(elig.academicLevels, 10, 40),
      minAge: Number.isFinite(Number(elig.minAge)) && elig.minAge !== null && elig.minAge !== '' ? Number(elig.minAge) : null,
      maxAge: Number.isFinite(Number(elig.maxAge)) && elig.maxAge !== null && elig.maxAge !== '' ? Number(elig.maxAge) : null,
      locations: sanitizeStringArray(elig.locations, 15, 60),
      requiredSkills: sanitizeStringArray(elig.requiredSkills, 20, 40),
      preferredSkills: sanitizeStringArray(elig.preferredSkills, 20, 40),
      experienceLevel: sanitizeText(elig.experienceLevel || '', 80),
      graduationYearMin: Number.isFinite(Number(elig.graduationYearMin)) && elig.graduationYearMin !== null && elig.graduationYearMin !== '' ? Number(elig.graduationYearMin) : null,
      graduationYearMax: Number.isFinite(Number(elig.graduationYearMax)) && elig.graduationYearMax !== null && elig.graduationYearMax !== '' ? Number(elig.graduationYearMax) : null,
      notes: sanitizeText(elig.notes || '', 400)
    },
    deadline,
    mode: sanitizeText(raw.mode || 'Unverified', 32),
    location: sanitizeText(raw.location || 'Unverified', 120),
    benefits: sanitizeText(raw.benefits || 'Not specified', 300),
    tags: sanitizeStringArray(raw.tags, 12, 32),
    requiredDocuments: sanitizeStringArray(raw.requiredDocuments, 12, 80),
    applicationUrl: appUrl,
    originalSource: sanitizeText(raw.originalSource || fallbackSource, 120),
    sourceOrigin: sanitizeText(raw.sourceOrigin || fallbackOrigin, 160),
    lastVerified: /^\d{4}-\d{2}-\d{2}$/.test(String(raw.lastVerified || '')) ? raw.lastVerified : 'Unverified',
    verificationStatus,
    estimatedEffortHours: Number.isFinite(Number(raw.estimatedEffortHours)) ? Math.max(1, Math.min(200, Number(raw.estimatedEffortHours))) : 10
  };
}

export function deduplicationKey(item) {
  const normName = sanitizeText(item.name, 160)
    .toLowerCase()
    .replace(/\(demo listing.*?\)/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  const normOrg = sanitizeText(item.organiser, 120)
    .toLowerCase()
    .replace(/\(demo.*?\)/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return `${normName}::${normOrg}`;
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
