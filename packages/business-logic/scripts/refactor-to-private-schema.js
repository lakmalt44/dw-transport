const fs = require('fs');
const path = require('path');

const MIGRATIONS_DIR = path.resolve(__dirname, '../../../supabase/migrations');

const customFunctions = [
  'current_tenant_id',
  'current_user_role',
  'current_employee_id',
  'is_super_admin',
  'is_account_active',
  'is_tenant_read_only',
  'has_permission',
  'current_user_branch_id',
  'can_access_branch',
  'is_tenant_admin',
  'is_billing_or_admin',
  'get_employee_branch_id'
];

const pendingFiles = [
  '20261123000017_subscriptions_reports_and_rls.sql',
  '20261123000018_complete_rls_and_harden_security.sql',
  '20261123000019_security_remediation.sql',
  '20261123000020_fix_migration_019_sql_and_rls_issues.sql',
  '20261123000021_final_branch_and_subscription_security.sql',
  '20261123000022_complete_security_gap_remediation.sql'
];

console.log('Refactoring pending migrations 017-022 to use private schema...');

for (const file of pendingFiles) {
  const filePath = path.join(MIGRATIONS_DIR, file);
  let content = fs.readFileSync(filePath, 'utf8');
  let replacementsCount = 0;

  // For migration 017, ensure CREATE SCHEMA IF NOT EXISTS private is added before functions
  if (file.includes('000017')) {
    const schemaPreamble = `-- Create dedicated secure private schema for application security & RLS helper functions\nCREATE SCHEMA IF NOT EXISTS private;\nGRANT USAGE ON SCHEMA private TO authenticated, anon, service_role;\n\n`;
    if (!content.includes('CREATE SCHEMA IF NOT EXISTS private;')) {
      content = content.replace(
        /-- 1\. Extract Current Tenant ID from JWT claims/i,
        schemaPreamble + '-- 1. Extract Current Tenant ID from JWT claims'
      );
      console.log(`[OK] Added CREATE SCHEMA IF NOT EXISTS private preamble to ${file}`);
    }
  }

  // Replace each custom function
  for (const fn of customFunctions) {
    const regex = new RegExp(`\\bauth\\.${fn}\\b`, 'g');
    const matches = (content.match(regex) || []).length;
    if (matches > 0) {
      content = content.replace(regex, `private.${fn}`);
      replacementsCount += matches;
    }
  }

  // Ensure GRANTs on functions in private schema also grant to anon for fail-closed RLS evaluation
  // Replace "TO authenticated, service_role;" with "TO authenticated, anon, service_role;" on private functions
  content = content.replace(
    /GRANT EXECUTE ON FUNCTION private\.([a-zA-Z0-9_]+)\((.*?)\) TO authenticated, service_role;/g,
    'GRANT EXECUTE ON FUNCTION private.$1($2) TO authenticated, anon, service_role;'
  );

  fs.writeFileSync(filePath, content, 'utf8');
  console.log(`[DONE] ${file}: ${replacementsCount} references refactored to private schema.`);
}

console.log('\nRefactoring complete. Verifying no custom functions remain in auth schema in pending migrations...');
let remainingAuthCustom = 0;
for (const file of pendingFiles) {
  const filePath = path.join(MIGRATIONS_DIR, file);
  const content = fs.readFileSync(filePath, 'utf8');
  for (const fn of customFunctions) {
    const regex = new RegExp(`\\bauth\\.${fn}\\b`, 'g');
    const matches = (content.match(regex) || []).length;
    if (matches > 0) {
      console.error(`[ERROR] ${file} still has ${matches} occurrences of auth.${fn}`);
      remainingAuthCustom += matches;
    }
  }
}

if (remainingAuthCustom === 0) {
  console.log('[SUCCESS] All 12 custom functions successfully migrated to private.* in all pending migrations (017-022).');
} else {
  console.error(`[FAILURE] ${remainingAuthCustom} custom auth references still remain!`);
  process.exit(1);
}
