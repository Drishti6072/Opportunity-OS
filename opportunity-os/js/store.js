/**
 * Opportunity OS — Client-Side Local Persistence Store
 * Keeps private student profile & visitor API keys strictly separated from
 * public opportunity data and network definitions.
 */

const STORAGE_KEY = 'opportunity_os_state_v1';
const API_KEY_SESSION_KEY = 'opportunity_os_visitor_llm_key';

export const APPLICATION_STATUSES = [
  'Interested',
  'Preparing',
  'Applied',
  'Shortlisted',
  'Rejected',
  'Completed'
];

export const OPPORTUNITY_CATEGORIES = [
  'Hackathon',
  'Internship',
  'Scholarship',
  'Fellowship',
  'Research Programme',
  'Startup Competition'
];

export const DEFAULT_PEERS = [
  {
    id: 'opportunity-exchange',
    name: 'Opportunity Exchange',
    origin: 'http://localhost:4174',
    manifestUrl: 'http://localhost:4174/agent-manifest.json',
    description: 'Independent companion provider network exposing AI hackathons, fellowships, and startup challenges.',
    enabled: true,
    builtIn: true
  }
];

export function createDemoProfile() {
  return {
    name: 'Ananya Rao',
    educationLevel: 'Undergraduate',
    institution: 'National Institute of Computing (Demo Profile)',
    graduationYear: 2027,
    age: 21,
    location: 'Bengaluru, India',
    skills: ['JavaScript', 'Python', 'AI/ML', 'HTML/CSS', 'APIs', 'Research', 'Writing', 'Git'],
    interests: ['AI', 'Multi-Agent Systems', 'Open Source', 'Web Standards', 'Climate', 'HCI'],
    careerGoals: 'Build trustworthy multi-agent web applications and pursue an applied AI engineering or research career.',
    opportunityCategories: ['Hackathon', 'Internship', 'Fellowship', 'Research Programme', 'Scholarship'],
    preferredTypes: ['Remote', 'Hybrid'],
    resumeReady: true,
    experience: [
      {
        id: 'exp-1',
        role: 'Undergraduate Research Assistant',
        org: 'Campus Human-AI Lab',
        summary: 'Built evaluation scripts for prompt reliability and student usability testing.'
      }
    ],
    projects: [
      {
        id: 'proj-1',
        name: 'StudyGraph Planner',
        description: 'Open-source browser app organizing course syllabi into milestone calendars using JSON schemas.'
      }
    ]
  };
}

export function createEmptyProfile() {
  return {
    name: '',
    educationLevel: 'Undergraduate',
    institution: '',
    graduationYear: 2027,
    age: '',
    location: '',
    skills: [],
    interests: [],
    careerGoals: '',
    opportunityCategories: ['Hackathon', 'Internship'],
    preferredTypes: ['Remote'],
    resumeReady: false,
    experience: [],
    projects: []
  };
}

export function createDefaultState() {
  return {
    onboarded: false,
    profile: createDemoProfile(),
    applications: [],
    peers: DEFAULT_PEERS,
    peerConsents: {}, // { [origin]: 'ask' | 'allow_once' | 'allow_session' | 'deny' }
    cachedPeerOpportunities: [],
    settings: {
      llm: {
        mode: 'local-rule-engine', // 'local-rule-engine' | 'openai-compatible'
        providerPreset: 'openai',
        baseUrl: 'https://api.openai.com/v1',
        model: 'gpt-4o-mini',
        persistKeyLocally: false
      },
      dataOnlySafeMode: false,
      maxSteps: 12,
      maxDelegations: 10,
      timeoutMs: 15000
    },
    chatHistory: [],
    lastTrace: [],
    lastPeerMeta: []
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultState();
    const parsed = JSON.parse(raw);
    const def = createDefaultState();
    return {
      ...def,
      ...parsed,
      profile: { ...def.profile, ...(parsed.profile || {}) },
      settings: {
        ...def.settings,
        ...(parsed.settings || {}),
        llm: { ...def.settings.llm, ...(parsed.settings?.llm || {}) }
      },
      peers: Array.isArray(parsed.peers) && parsed.peers.length > 0 ? parsed.peers : DEFAULT_PEERS
    };
  } catch {
    return createDefaultState();
  }
}

export function saveState(state) {
  // Never persist visitor API keys inside the main state object
  const safe = JSON.parse(JSON.stringify(state));
  if (safe.settings?.llm) delete safe.settings.llm.apiKey;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(safe));
}

export function loadVisitorApiKey(persistLocally) {
  try {
    return sessionStorage.getItem(API_KEY_SESSION_KEY) || (persistLocally ? localStorage.getItem(API_KEY_SESSION_KEY) || '' : '');
  } catch {
    return '';
  }
}

export function saveVisitorApiKey(apiKey, persistLocally) {
  try {
    if (!apiKey) {
      sessionStorage.removeItem(API_KEY_SESSION_KEY);
      localStorage.removeItem(API_KEY_SESSION_KEY);
      return;
    }
    sessionStorage.setItem(API_KEY_SESSION_KEY, apiKey);
    if (persistLocally) localStorage.setItem(API_KEY_SESSION_KEY, apiKey);
    else localStorage.removeItem(API_KEY_SESSION_KEY);
  } catch {
    // ignore storage quota errors
  }
}

export function resetAllData() {
  localStorage.removeItem(STORAGE_KEY);
  sessionStorage.removeItem(API_KEY_SESSION_KEY);
  localStorage.removeItem(API_KEY_SESSION_KEY);
  return createDefaultState();
}
