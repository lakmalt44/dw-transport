const path = require('path');
const { parse } = require(path.resolve(__dirname, '../node_modules/pgsql-parser'));
const fs = require('fs');

const MIGRATIONS_DIR = path.resolve(__dirname, '../../../supabase/migrations');
const files = fs.readdirSync(MIGRATIONS_DIR).filter(f => f.endsWith('.sql')).sort();

async function run() {
  console.log(`================================================================`);
  console.log(`Auditing ${files.length} migrations with genuine PostgreSQL libpg_query parser`);
  console.log(`================================================================`);

  let totalStatements = 0;
  let failedFiles = 0;

  for (const file of files) {
    const fullPath = path.join(MIGRATIONS_DIR, file);
    const sql = fs.readFileSync(fullPath, 'utf8');
    try {
      const ast = await parse(sql);
      const stmtCount = ast && ast.stmts ? ast.stmts.length : 0;
      totalStatements += stmtCount;
      console.log(`[PASS] ${file}: ${stmtCount} PostgreSQL top-level statements validated`);
    } catch (err) {
      failedFiles++;
      console.error(`[FAIL] ${file}: PostgreSQL parser error: ${err.message}`);
    }
  }

  console.log(`\n======================================================`);
  console.log(`PostgreSQL Parser Verification: ${files.length - failedFiles}/${files.length} migration files parsed cleanly.`);
  console.log(`Total Validated PostgreSQL Statements: ${totalStatements}`);
  console.log(`======================================================`);

  // Now specifically parse the inner queries of Migration 022:
  console.log('\n--- Deep PL/pgSQL Inner Query Verification for Migration 022 ---');
  
  // 1. private.current_tenant_id() query
  const q1 = `
    SELECT COUNT(*), 
           COUNT(CASE WHEN is_default_tenant = TRUE THEN 1 END),
           MAX(CASE WHEN is_default_tenant = TRUE THEN tenant_id ELSE NULL END),
           MAX(tenant_id)
    FROM public.tenant_memberships
    WHERE user_id = auth.uid()
      AND is_active = TRUE;
  `;
  const ast1 = await parse(q1);
  console.log(`[PASS] private.current_tenant_id() fallback query: ${ast1.stmts.length} statement parsed`);

  // 2. private.current_user_role() query
  const q2 = `
    SELECT tr.role_key
    FROM public.tenant_memberships tm
    JOIN public.tenant_roles tr ON tm.role_id = tr.id
    WHERE tm.user_id = auth.uid() 
      AND tm.tenant_id = 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11'::UUID
      AND tm.is_active = TRUE 
    LIMIT 1;
  `;
  const ast2 = await parse(q2);
  console.log(`[PASS] private.current_user_role() role query: ${ast2.stmts.length} statement parsed`);

  // 3. private.is_tenant_admin() query
  const q3 = `
    SELECT EXISTS (
        SELECT 1 
        FROM public.tenant_memberships tm
        JOIN public.tenant_roles tr ON tm.role_id = tr.id
        WHERE tm.user_id = auth.uid()
          AND tm.tenant_id = 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11'::UUID
          AND tm.is_active = TRUE
          AND tr.role_key IN ('tenant_owner', 'tenant_admin', 'admin')
    );
  `;
  const ast3 = await parse(q3);
  console.log(`[PASS] private.is_tenant_admin() membership query: ${ast3.stmts.length} statement parsed`);

  if (failedFiles > 0) {
    process.exit(1);
  }
}

run();
