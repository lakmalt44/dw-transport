const fs = require('fs');
const content = fs.readFileSync('./supabase/migrations/20261123000022_complete_security_gap_remediation.sql', 'utf8');

const funcs = [
  'trg_enforce_tenant_subscription_invariants',
  'trg_enforce_subscription_table_invariants',
  'trg_enforce_tenant_membership_invariants',
  'trg_enforce_profile_security_invariants'
];

funcs.forEach(fn => {
  const re = new RegExp('CREATE OR REPLACE FUNCTION public\\.' + fn + '[\\s\\S]*?\\$\\$\\s*LANGUAGE plpgsql', 'i');
  const m = content.match(re);
  console.log('=== ' + fn + ' ===\n' + (m ? m[0] : 'NOT FOUND') + '\n');
});
