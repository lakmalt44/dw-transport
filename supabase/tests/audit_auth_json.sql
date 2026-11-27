SELECT json_build_object(
  'profiles_constraints', (
    SELECT json_agg(tc) FROM information_schema.table_constraints tc WHERE tc.table_name = 'profiles'
  ),
  'tenant_memberships_constraints', (
    SELECT json_agg(tc) FROM information_schema.table_constraints tc WHERE tc.table_name = 'tenant_memberships'
  ),
  'tenant_roles_count', (
    SELECT count(*) FROM public.tenant_roles
  ),
  'subscription_plans', (
    SELECT json_agg(sp) FROM public.subscription_plans sp
  ),
  'default_roles', (
    SELECT json_agg(tr) FROM public.tenant_roles tr WHERE tr.is_system_default = true
  )
);
