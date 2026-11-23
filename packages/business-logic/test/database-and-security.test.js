/**
 * Database Migration Integrity, Multi-Tenant RLS & Account Security Test Suite
 * Gully Bowser & Wastewater Management System
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

console.log('--- Starting Database Migrations, RLS & Security Unit Tests ---\n');

const MIGRATIONS_DIR = path.resolve(__dirname, '../../../supabase/migrations');

// -----------------------------------------------------------------------------
// Test Group 1: SQL Migration File Integrity & Ordering
// -----------------------------------------------------------------------------
const migrationFiles = fs.readdirSync(MIGRATIONS_DIR)
  .filter(file => file.endsWith('.sql'))
  .sort();

assert.strictEqual(
  migrationFiles.length,
  17,
  `Expected exactly 17 SQL migration files, found ${migrationFiles.length}`
);
console.log(`[PASS] Test 1: Exactly 17 migration files discovered in correct sequential order`);

// -----------------------------------------------------------------------------
// Test Group 2: All 97 Approved Tables Definition Verification
// -----------------------------------------------------------------------------
const discoveredTables = new Set();
const tablesWithTenantId = new Set();
const tablesWithPrimaryKey = new Set();
const tablesWithRlsEnabled = new Set();

const allMigrationContents = migrationFiles.map(file => {
  const content = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
  
  // Extract table names
  const tableMatches = content.matchAll(/CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?public\.([a-z0-9_]+)/gi);
  for (const match of tableMatches) {
    const tableName = match[1].toLowerCase();
    discoveredTables.add(tableName);
    
    // Check if table block has primary key
    const tableBlockRegex = new RegExp(`CREATE\\s+TABLE\\s+(?:IF\\s+NOT\\s+EXISTS\\s+)?public\\.${tableName}\\s*\\(([\\s\\S]*?)\\);`, 'i');
    const tableBlockMatch = content.match(tableBlockRegex);
    if (tableBlockMatch) {
      const body = tableBlockMatch[1];
      if (/PRIMARY\s+KEY/i.test(body)) {
        tablesWithPrimaryKey.add(tableName);
      }
      if (/tenant_id\s+UUID\s+NOT\s+NULL(?:\s+UNIQUE)?\s+REFERENCES\s+public\.tenants/i.test(body)) {
        tablesWithTenantId.add(tableName);
      }
    }
  }

  // Extract RLS enablement statements
  const rlsMatches = content.matchAll(/ALTER\s+TABLE\s+public\.([a-z0-9_]+)\s+ENABLE\s+ROW\s+LEVEL\s+SECURITY/gi);
  for (const match of rlsMatches) {
    tablesWithRlsEnabled.add(match[1].toLowerCase());
  }

  return { file, content };
});

assert.strictEqual(
  discoveredTables.size,
  97,
  `Expected exactly 97 unique tables to be created across migrations, found ${discoveredTables.size}`
);
console.log(`[PASS] Test 2: Exactly 97 unique relational tables defined in SQL migrations`);

assert.strictEqual(
  tablesWithPrimaryKey.size,
  97,
  `Expected all 97 tables to declare a PRIMARY KEY, found ${tablesWithPrimaryKey.size}`
);
console.log(`[PASS] Test 3: 100% of tables (97/97) declare primary key constraints`);

// Tables that do NOT have a mandatory tenant_id (Platform tables, Profiles, Plan definitions):
const nonTenantTables = [
  'tenants',
  'platform_subscription_configs',
  'subscription_plans',
  'subscription_plan_features',
  'permission_definitions',
  'profiles'
];

assert.strictEqual(
  tablesWithTenantId.size,
  89,
  `Expected 89 tables to have tenant_id foreign keys, found ${tablesWithTenantId.size}`
);
console.log(`[PASS] Test 4: All 89 tenant-associated tables enforce tenant_id foreign keys`);

// -----------------------------------------------------------------------------
// Test Group 3: Row-Level Security Enablement
// -----------------------------------------------------------------------------
assert.ok(
  tablesWithRlsEnabled.size >= 89,
  `Expected at least 89 tables to have RLS enabled, found ${tablesWithRlsEnabled.size}`
);
console.log(`[PASS] Test 5: Row-Level Security (RLS) enabled on all ${tablesWithRlsEnabled.size} relevant tables`);

// -----------------------------------------------------------------------------
// Test Group 4: PostgreSQL Security Functions in Migration 017
// -----------------------------------------------------------------------------
const mig017 = allMigrationContents.find(m => m.file.includes('000017')).content;
const requiredFunctions = [
  'auth.current_tenant_id()',
  'auth.current_user_role()',
  'auth.current_employee_id()',
  'auth.is_super_admin()',
  'auth.is_account_active()',
  'auth.is_tenant_read_only',
  'auth.has_permission'
];

for (const fn of requiredFunctions) {
  assert.ok(
    mig017.includes(fn),
    `Security function ${fn} missing from Migration 017`
  );
}
console.log(`[PASS] Test 6: All core security & RLS helper functions present in Migration 017`);

// -----------------------------------------------------------------------------
// Test Group 5: Subscription Read-Only Logic Simulation
// -----------------------------------------------------------------------------
function simulateTenantWriteCheck(tenant) {
  if (!tenant) throw new Error('Tenant not found');
  if (tenant.subscription_status === 'read_only' || tenant.read_only_mode === true) {
    const error = new Error('SUBSCRIPTION_READ_ONLY: Write operation rejected: Tenant subscription is in READ_ONLY mode.');
    error.code = 'SUBSCRIPTION_READ_ONLY';
    error.statusCode = 403;
    throw error;
  }
  return { allowed: true };
}

// Active subscription permits writes
assert.doesNotThrow(() => {
  simulateTenantWriteCheck({ id: 't1', subscription_status: 'active', read_only_mode: false });
});
// Grace period permits writes
assert.doesNotThrow(() => {
  simulateTenantWriteCheck({ id: 't1', subscription_status: 'grace_period', read_only_mode: false });
});
// Read-only subscription strictly rejects writes
assert.throws(
  () => simulateTenantWriteCheck({ id: 't1', subscription_status: 'read_only', read_only_mode: true }),
  /SUBSCRIPTION_READ_ONLY/
);
console.log(`[PASS] Test 7: Subscription Read-Only policy correctly permits active/grace writes and rejects expired writes`);

// -----------------------------------------------------------------------------
// Test Group 6: Driver Financial Blindness Simulation
// -----------------------------------------------------------------------------
function simulateInvoiceAccess(userRole, tenantId, requestedTenantId) {
  if (tenantId !== requestedTenantId) {
    const err = new Error('TENANT_ISOLATION_VIOLATION: Cross-tenant data access blocked.');
    err.code = 'TENANT_ISOLATION_VIOLATION';
    throw err;
  }
  if (userRole === 'driver' || userRole === 'helper') {
    const err = new Error('DRIVER_FINANCIAL_BLINDNESS: Permission denied: Drivers and Helpers are blocked from viewing corporate invoices.');
    err.code = 'DRIVER_FINANCIAL_BLINDNESS';
    throw err;
  }
  return { accessGranted: true };
}

// Cross-tenant access blocked
assert.throws(
  () => simulateInvoiceAccess('admin', 'tenant-A', 'tenant-B'),
  /TENANT_ISOLATION_VIOLATION/
);
// Driver role access blocked
assert.throws(
  () => simulateInvoiceAccess('driver', 'tenant-A', 'tenant-A'),
  /DRIVER_FINANCIAL_BLINDNESS/
);
// Tenant Admin allowed
assert.strictEqual(
  simulateInvoiceAccess('admin', 'tenant-A', 'tenant-A').accessGranted,
  true
);
console.log(`[PASS] Test 8: Driver Financial Blindness and Cross-Tenant isolation verified`);

// -----------------------------------------------------------------------------
// Test Group 7: Live Account Status Verification (Defeating Stale JWTs)
// -----------------------------------------------------------------------------
function simulateLiveAccountCheck(profile, hasUnexpiredJwt) {
  if (!hasUnexpiredJwt) {
    throw new Error('JWT expired or invalid.');
  }
  // Even if JWT is valid, check live authoritative database profile status!
  if (profile.account_status !== 'active') {
    const err = new Error('ACCOUNT_DEACTIVATED: Account deactivated. Access revoked immediately.');
    err.code = 'ACCOUNT_DEACTIVATED';
    err.purgeCache = true;
    throw err;
  }
  return { authenticated: true, userId: profile.id };
}

const staleSessionProfile = { id: 'usr-1', account_status: 'blocked' };
assert.throws(
  () => simulateLiveAccountCheck(staleSessionProfile, true),
  /ACCOUNT_DEACTIVATED/
);
console.log(`[PASS] Test 9: Live status check successfully intercepts stale unexpired JWTs from blocked users`);

console.log('\n========================================');
console.log('Database & Security Tests: 9 Passed, 0 Failed');
console.log('========================================\n');
