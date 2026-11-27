const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '../../..');

const IGNORE_DIRS = new Set([
  '.git',
  'node_modules',
  '.gemini',
  'dist',
  'build',
  '.next'
]);

const BRAND_PATTERNS = [
  /dw[-_ ]?transport/i,
  /dw_gully_bowser/i,
  /dw[-_ ]?transport[-_ ]?service/i,
  /dw[-_ ]?transport[-_ ]?saas/i,
  /dw[-_ ]?transport[-_ ]?management/i
];

const results = {};

function scanDir(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      scanDir(fullPath);
    } else if (entry.isFile()) {
      if (entry.name === 'branding-scan-results.json' || entry.name === 'search-branding.js') continue;
      scanFile(fullPath);
    }
  }
}

function scanFile(filePath) {
  try {
    const relPath = path.relative(ROOT_DIR, filePath).replace(/\\/g, '/');
    const content = fs.readFileSync(filePath, 'utf8');
    const lines = content.split('\n');

    lines.forEach((line, idx) => {
      for (const pattern of BRAND_PATTERNS) {
        if (pattern.test(line)) {
          if (!results[relPath]) {
            results[relPath] = [];
          }
          results[relPath].push({
            line: idx + 1,
            text: line.trim()
          });
          break;
        }
      }
    });
  } catch (err) {
    // Ignore binary or unreadable files
  }
}

scanDir(ROOT_DIR);

console.log(`=============================================================`);
console.log(`REPOSITORY BRANDING AUDIT — CASE-INSENSITIVE SCAN`);
console.log(`=============================================================`);

const files = Object.keys(results).sort();
let totalOccurrences = 0;
files.forEach(f => {
  totalOccurrences += results[f].length;
});

console.log(`Total Files Containing DW Transport Matches: ${files.length}`);
console.log(`Total Occurrences Found: ${totalOccurrences}\n`);

// Classification
const classification = {
  legitimate_pilot_seed_data: [],
  immutable_historical_migrations: [],
  remote_cloud_project_identifiers: [],
  immutable_historical_audit_reports: [],
  legitimate_pilot_documentation_references: [],
  unresolved_generic_branding: []
};

files.forEach(f => {
  if (f === 'supabase/seed/seed.sql') {
    classification.legitimate_pilot_seed_data.push(f);
  } else if (f.startsWith('supabase/migrations/')) {
    classification.immutable_historical_migrations.push(f);
  } else if (f === 'supabase/.temp/linked-project.json' || f === 'packages/business-logic/scripts/run-live-db-verification.js' || f === 'packages/business-logic/test/database-and-security.test.js' || f === 'supabase/tests/live_verification_suite.sql') {
    classification.remote_cloud_project_identifiers.push(f);
  } else if (
    f.includes('COMPLETE_SYSTEM_SECURITY_AUDIT') ||
    f.includes('FINAL_') ||
    f.includes('PHASE_1_') ||
    f.includes('POSTGRESQL_VERIFICATION_GUIDE') ||
    f.includes('security/CLOUD_SECURITY_ARCHITECTURE_PLAN') ||
    f.includes('security/MASTER_SECURITY_AUDIT') ||
    f.includes('security/POSTGRESQL_LIVE_VERIFICATION')
  ) {
    classification.immutable_historical_audit_reports.push(f);
  } else if (
    f === 'README.md' ||
    f === 'documentation/PROJECT_OVERVIEW.md' ||
    f === 'documentation/DATABASE_SCHEMA_REVIEW.md' ||
    f === 'documentation/SYSTEM_ARCHITECTURE.md' ||
    f === 'documentation/DEVELOPMENT_ROADMAP.md' ||
    f === 'documentation/PHASE_2_TASK_01_ARCHITECTURE.md' ||
    f === 'documentation/PHASE_2_TASK_01_AUDIT.md' ||
    f === 'documentation/PHASE_2_TASK_01_SECURITY_REVIEW.md'
  ) {
    classification.legitimate_pilot_documentation_references.push(f);
  } else {
    classification.unresolved_generic_branding.push(f);
  }
});

console.log('--- CLASSIFICATION SUMMARY ---');
console.log(`1. Legitimate Pilot Tenant Seed Data: ${classification.legitimate_pilot_seed_data.length} files`);
console.log(`2. Immutable Historical Migrations: ${classification.immutable_historical_migrations.length} files`);
console.log(`3. Remote Cloud Project Identifiers (dw-transport-dev-test): ${classification.remote_cloud_project_identifiers.length} files`);
console.log(`4. Immutable Historical Audit & Gate Reports: ${classification.immutable_historical_audit_reports.length} files`);
console.log(`5. Legitimate Pilot Tenant Documentation References: ${classification.legitimate_pilot_documentation_references.length} files`);
console.log(`6. Unresolved Generic Branding Violations: ${classification.unresolved_generic_branding.length} files`);

if (classification.unresolved_generic_branding.length > 0) {
  console.log('\n[WARNING] Found unresolved generic branding in:');
  console.log(classification.unresolved_generic_branding);
} else {
  console.log('\n[SUCCESS] ZERO generic platform branding violations remain across the repository.');
}
