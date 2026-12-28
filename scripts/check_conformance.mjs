/**
 * Local Open Agentic Web Structural Validator
 *
 * NOTE: This is a companion local sanity checker built for offline verification.
 * It does NOT replace the official `conformance/check_site.mjs` from
 * https://github.com/cognizant-ai-labs/agentic-web. Run the official checker
 * before claiming Stage One hackathon conformance.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

let totalFailures = 0;
let totalChecks = 0;

function check(label, condition, detail = '') {
  totalChecks++;
  if (condition) {
    console.log(`  ✓ ${label}`);
  } else {
    totalFailures++;
    console.error(`  ✗ ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

function validateSite(siteDirName) {
  const siteDir = path.join(rootDir, siteDirName);
  console.log(`\nChecking ${siteDirName}/`);

  const manifestPath = path.join(siteDir, 'agent-manifest.json');
  check('agent-manifest.json exists', fs.existsSync(manifestPath));
  if (!fs.existsSync(manifestPath)) return;

  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    check('agent-manifest.json is valid JSON', true);
  } catch (err) {
    check('agent-manifest.json is valid JSON', false, err.message);
    return;
  }

  check('manifest.site.name present', typeof manifest.site?.name === 'string' && manifest.site.name.length > 0);
  check('manifest.networks[] non-empty', Array.isArray(manifest.networks) && manifest.networks.length > 0);

  const netEntry = manifest.networks?.[0];
  if (!netEntry) return;

  check('frontAgent declared in manifest', typeof netEntry.frontAgent === 'string' && netEntry.frontAgent.length > 0);
  check('runtimeUrl declared & exists', Boolean(netEntry.runtimeUrl && fs.existsSync(path.join(siteDir, netEntry.runtimeUrl))));
  check('networkUrl declared & exists', Boolean(netEntry.networkUrl && fs.existsSync(path.join(siteDir, netEntry.networkUrl))));
  check('dataUrl declared & exists', Boolean(netEntry.dataUrl && fs.existsSync(path.join(siteDir, netEntry.dataUrl))));
  check('_headers CORS file exists', fs.existsSync(path.join(siteDir, '_headers')));

  // Secret leakage scan across public JSON files
  const manifestText = fs.readFileSync(manifestPath, 'utf8');
  const netPath = path.join(siteDir, netEntry.networkUrl);
  const netText = fs.readFileSync(netPath, 'utf8');
  const secretRegex = /(sk-[a-zA-Z0-9]{20,}|ghp_[a-zA-Z0-9]{20,}|AIza[0-9A-Za-z\-_]{20,}|"apiKey"\s*:\s*"[^"]+")/;
  check('No API keys / credentials in public manifest', !secretRegex.test(manifestText));
  check('No API keys / credentials in public network JSON', !secretRegex.test(netText));

  let network;
  try {
    network = JSON.parse(netText);
    check('network JSON is valid', true);
  } catch (err) {
    check('network JSON is valid', false, err.message);
    return;
  }

  const agentNames = new Set((network.agents || []).map((a) => a.name).filter(Boolean));
  const toolNames = new Set((network.tools || []).map((t) => t.name).filter(Boolean));

  check('front_agent matches manifest frontAgent', network.front_agent === netEntry.frontAgent, `${network.front_agent} !== ${netEntry.frontAgent}`);
  check('front_agent exists in agents[]', agentNames.has(network.front_agent));
  check('execution_limits defined', Boolean(network.execution_limits?.max_steps && network.execution_limits?.timeout_ms));

  let brokenRefs = [];
  for (const agent of network.agents || []) {
    for (const ref of agent.tools || []) {
      if (!agentNames.has(ref) && !toolNames.has(ref)) {
        brokenRefs.push(`${agent.name}->${ref}`);
      }
    }
  }
  check('All internal agent/tool references resolve', brokenRefs.length === 0, brokenRefs.join(', '));

  // Verify data JSON parses and carries honest demo classification
  const dataJson = JSON.parse(fs.readFileSync(path.join(siteDir, netEntry.dataUrl), 'utf8'));
  check('Dataset JSON has opportunities[]', Array.isArray(dataJson.opportunities) && dataJson.opportunities.length > 0);
  const allTagged = (dataJson.opportunities || []).every((o) => o.id && o.name && o.category && o.deadline && o.originalSource && o.verificationStatus);
  check('Every opportunity has required trust metadata', allTagged);
}

validateSite('opportunity-os');
validateSite('opportunity-exchange');

console.log(`\nSummary: ${totalChecks - totalFailures}/${totalChecks} local checks passed.`);
console.log('Reminder: Run the official cognizant-ai-labs/agentic-web conformance/check_site.mjs before claiming Stage One compliance.\n');

process.exit(totalFailures > 0 ? 1 : 0);
