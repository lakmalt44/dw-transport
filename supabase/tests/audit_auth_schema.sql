-- Audit existing auth and tenant linkage schema
-- 1. Profiles Table Foreign Keys
SELECT 
    tc.constraint_name, 
    kcu.column_name, 
    ccu.table_schema AS foreign_table_schema,
    ccu.table_name AS foreign_table_name,
    ccu.column_name AS foreign_column_name 
FROM information_schema.table_constraints AS tc 
JOIN information_schema.key_column_usage AS kcu
  ON tc.constraint_name = kcu.constraint_name
  AND tc.table_schema = kcu.table_schema
JOIN information_schema.constraint_column_usage AS ccu
  ON ccu.constraint_name = tc.constraint_name
WHERE tc.constraint_type = 'FOREIGN KEY' 
  AND tc.table_schema = 'public'
  AND tc.table_name = 'profiles';

-- 2. Tenant Roles in Database
SELECT id, tenant_id, role_key, role_name, is_system_default, is_active 
FROM public.tenant_roles 
LIMIT 10;

-- 3. Subscription Plans in Database
SELECT id, tier_name, monthly_fee_lkr, max_vehicles, max_users, max_branches, storage_limit_mb, is_active 
FROM public.subscription_plans 
LIMIT 10;

-- 4. Tenant Memberships Constraints
SELECT 
    tc.constraint_name, 
    tc.constraint_type,
    kcu.column_name
FROM information_schema.table_constraints AS tc 
JOIN information_schema.key_column_usage AS kcu
  ON tc.constraint_name = kcu.constraint_name
  AND tc.table_schema = kcu.table_schema
WHERE tc.table_schema = 'public'
  AND tc.table_name = 'tenant_memberships';
