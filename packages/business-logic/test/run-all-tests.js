/**
 * Master Test Runner
 * Gully Bowser & Wastewater Management System
 */

const { execSync } = require('child_process');
const path = require('path');

console.log('===============================================================');
console.log('Gully Bowser & Wastewater Management System — Test Runner');
console.log('===============================================================\n');

const testSuites = [
  'document-engine.test.js',
  'employee-lifecycle.test.js',
  'database-and-security.test.js',
  'pg-parser-test.js',
  'validate-migration-023.js',
  'operations-service.test.js',
  'pilot-mvp-e2e.test.js',
  'supabase-integration.test.js'
];

let totalSuites = 0;
let passedSuites = 0;

for (const suite of testSuites) {
  totalSuites++;
  const suitePath = path.resolve(__dirname, suite);
  console.log(`>>> Executing Suite: ${suite}`);
  try {
    execSync(`node "${suitePath}"`, { stdio: 'inherit' });
    passedSuites++;
  } catch (err) {
    console.error(`FAILED Suite: ${suite}`);
    process.exit(1);
  }
}

console.log(`\nAll ${passedSuites}/${totalSuites} Test Suites Passed Successfully.`);
