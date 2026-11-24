-- Structural & Security Verification Query
SELECT 
    'Applied Migrations' AS metric, 
    COUNT(*)::text AS actual_value, 
    '22' AS expected_value,
    CASE WHEN COUNT(*) = 22 THEN 'PASS' ELSE 'FAIL' END AS status
FROM supabase_migrations.schema_migrations
UNION ALL
SELECT 
    'Public Schema Tables', 
    COUNT(*)::text, 
    '97',
    CASE WHEN COUNT(*) = 97 THEN 'PASS' ELSE 'FAIL' END
FROM pg_tables 
WHERE schemaname = 'public'
UNION ALL
SELECT 
    'Tables with RLS Enabled', 
    COUNT(*)::text, 
    '97',
    CASE WHEN COUNT(*) = 97 THEN 'PASS' ELSE 'FAIL' END
FROM pg_tables t
JOIN pg_class c ON c.relname = t.tablename
JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = 'public'
WHERE t.schemaname = 'public' AND c.relrowsecurity = true
UNION ALL
SELECT 
    'Tables with FORCE RLS', 
    COUNT(*)::text, 
    '97',
    CASE WHEN COUNT(*) = 97 THEN 'PASS' ELSE 'FAIL' END
FROM pg_tables t
JOIN pg_class c ON c.relname = t.tablename
JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = 'public'
WHERE t.schemaname = 'public' AND c.relforcerowsecurity = true
UNION ALL
SELECT 
    'Private Schema Functions', 
    COUNT(*)::text, 
    '>=12',
    CASE WHEN COUNT(*) >= 12 THEN 'PASS' ELSE 'FAIL' END
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'private'
UNION ALL
SELECT 
    'Auth Schema Custom Functions', 
    COUNT(*)::text, 
    '0',
    CASE WHEN COUNT(*) = 0 THEN 'PASS' ELSE 'FAIL' END
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'auth' AND p.proname IN ('current_tenant_id', 'current_user_role', 'is_tenant_admin', 'current_employee_id', 'can_access_branch')
UNION ALL
SELECT 
    'Security Definer Functions search_path safe', 
    COUNT(*)::text, 
    '0 unsafe',
    CASE WHEN COUNT(*) = 0 THEN 'PASS' ELSE 'FAIL' END
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'private' 
  AND p.prosecdef = true 
  AND (p.proconfig IS NULL OR NOT (p.proconfig::text LIKE '%search_path=pg_catalog, pg_temp%'));
