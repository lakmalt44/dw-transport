-- Seed Data: Gully Bowser & Wastewater Management System
-- Founding Pilot Tenant (DW Transport), Subscription Tiers, Master Permissions, and Reference Data

-- 1. Default Platform Subscription Plans
INSERT INTO public.subscription_plans (id, tier_name, monthly_fee_lkr, max_vehicles, max_users, max_branches, storage_limit_mb, is_active)
VALUES
    ('a0000000-0000-0000-0000-000000000001', 'Silver', 5000.00, 2, 5, 1, 1024, TRUE),
    ('a0000000-0000-0000-0000-000000000002', 'Gold', 8500.00, 5, 15, 2, 5120, TRUE),
    ('a0000000-0000-0000-0000-000000000003', 'Premium', 10500.00, 10, 30, 5, 10240, TRUE)
ON CONFLICT (tier_name) DO UPDATE
SET monthly_fee_lkr = EXCLUDED.monthly_fee_lkr;

-- 2. Master Permission Definitions (Catalog of Modules & Actions)
INSERT INTO public.permission_definitions (id, module, action, name, description)
VALUES
    -- Dispatch & Operations
    (gen_random_uuid(), 'dispatch', 'view', 'View Dispatch Board', 'View real-time bowser telemetry and dispatch map'),
    (gen_random_uuid(), 'dispatch', 'create_job', 'Create Job', 'Create new gully bowser jobs'),
    (gen_random_uuid(), 'dispatch', 'assign_crew', 'Assign Crew', 'Assign driver and helper to vehicles and jobs'),
    -- Customers
    (gen_random_uuid(), 'customers', 'view', 'View Customers', 'View customer list, contact details, and locations'),
    (gen_random_uuid(), 'customers', 'manage', 'Manage Customers', 'Create, update, or archive customer profiles'),
    -- Invoices & Finance
    (gen_random_uuid(), 'invoices', 'view', 'View Invoices', 'View commercial bills and customer debt'),
    (gen_random_uuid(), 'invoices', 'create', 'Create Invoice', 'Issue new customer invoices'),
    (gen_random_uuid(), 'payments', 'record', 'Record Payment', 'Record cash, cheque, and bank payments'),
    (gen_random_uuid(), 'payments', 'allocate', 'Allocate Payments', 'Allocate unallocated collections to outstanding invoices'),
    -- Documents & Quotations
    (gen_random_uuid(), 'documents', 'view', 'View Documents', 'View business letters, proposals, and quotations'),
    (gen_random_uuid(), 'documents', 'create', 'Create Document', 'Create documents in Word-like editor canvas'),
    (gen_random_uuid(), 'documents', 'approve', 'Approve Document', 'Formal multi-tier approval of quotes and letters'),
    -- Payroll & EPF/ETF
    (gen_random_uuid(), 'payroll', 'view', 'View Payroll', 'View employee salaries, loans, advances, and payslips'),
    (gen_random_uuid(), 'payroll', 'execute', 'Run Payroll', 'Execute batch payroll runs and statutory calculations'),
    -- Security & Admin
    (gen_random_uuid(), 'employees', 'offboard', 'Offboard Employee', 'Execute formal offboarding and asset checklist'),
    (gen_random_uuid(), 'employees', 'block_account', 'Block Account', 'Immediate account blocking and session revocation')
ON CONFLICT (module, action) DO NOTHING;

-- 3. Founding Pilot Tenant: DW Transport (Tenant 1)
INSERT INTO public.tenants (
    id, business_name, legal_name, business_registration_number, tax_identification_number,
    contact_email, contact_phone, city, province, country, subscription_status, is_pilot_tenant, is_active
)
VALUES (
    't0000000-0000-0000-0000-000000000001',
    'DW Transport',
    'DW Transport Services (Pvt) Ltd',
    'PV-123456',
    'TIN-100200300',
    'admin@dwtransport.lk',
    '+94771234567',
    'Ja-Ela',
    'Western Province',
    'Sri Lanka',
    'active',
    TRUE,
    TRUE
)
ON CONFLICT (contact_email) DO NOTHING;

-- 4. Pilot Tenant Business Profile
INSERT INTO public.business_profile (
    tenant_id, company_name, brand_name, registration_number, primary_phone, email,
    address_line1, city, district, province, postal_code
)
VALUES (
    't0000000-0000-0000-0000-000000000001',
    'DW Transport Services (Pvt) Ltd',
    'DW Transport',
    'PV-123456',
    '+94771234567',
    'info@dwtransport.lk',
    '123 Negombo Road',
    'Ja-Ela',
    'Gampaha',
    'Western Province',
    '11350'
)
ON CONFLICT (tenant_id) DO NOTHING;

-- 5. Pilot Tenant Default Roles
INSERT INTO public.tenant_roles (id, tenant_id, role_key, role_name, is_system_default)
VALUES
    ('r0000000-0000-0000-0000-000000000001', 't0000000-0000-0000-0000-000000000001', 'tenant_owner', 'Company Owner', TRUE),
    ('r0000000-0000-0000-0000-000000000002', 't0000000-0000-0000-0000-000000000001', 'admin', 'Operations Manager', TRUE),
    ('r0000000-0000-0000-0000-000000000003', 't0000000-0000-0000-0000-000000000001', 'driver', 'Bowser Driver', TRUE),
    ('r0000000-0000-0000-0000-000000000004', 't0000000-0000-0000-0000-000000000001', 'helper', 'Bowser Helper', TRUE),
    ('r0000000-0000-0000-0000-000000000005', 't0000000-0000-0000-0000-000000000001', 'accountant', 'Certified Accountant', TRUE)
ON CONFLICT (tenant_id, role_key) DO NOTHING;

-- 6. Pilot Tenant Vehicles (Two Bowsers)
INSERT INTO public.vehicles (
    id, tenant_id, registration_number, vehicle_type, make, model, tank_capacity_liters,
    customer_turn_salary_rate_lkr, stock_tank_turn_salary_rate_lkr, is_operational, is_active
)
VALUES
    ('v0000000-0000-0000-0000-000000000001', 't0000000-0000-0000-0000-000000000001', 'WP-DAF-7821', 'gully_bowser', 'Isuzu', 'Forward 5000L', 5000, 1000.00, 500.00, TRUE, TRUE),
    ('v0000000-0000-0000-0000-000000000002', 't0000000-0000-0000-0000-000000000001', 'WP-LY-4490', 'gully_bowser', 'Mitsubishi', 'Fuso 6000L', 6000, 1000.00, 500.00, TRUE, TRUE)
ON CONFLICT (tenant_id, registration_number) DO NOTHING;

-- 7. Pilot Tenant Stock Tanks (Yard Holding Tanks with Non-hardcoded capacities)
INSERT INTO public.stock_tanks (
    id, tenant_id, tank_code, tank_name, location, max_capacity_liters, current_volume_liters, is_active
)
VALUES
    ('k0000000-0000-0000-0000-000000000001', 't0000000-0000-0000-0000-000000000001', 'TANK-01', 'Yard Holding Tank A', 'Ja-Ela Depot', 20000, 4500, TRUE),
    ('k0000000-0000-0000-0000-000000000002', 't0000000-0000-0000-0000-000000000001', 'TANK-02', 'Yard Holding Tank B', 'Ja-Ela Depot', 30000, 8000, TRUE)
ON CONFLICT (tenant_id, tank_code) DO NOTHING;

-- 8. Disposal Sites Reference
INSERT INTO public.disposal_sites (
    id, tenant_id, site_code, name, site_type, location_address, city, district, charge_basis, standard_fee_lkr, is_active
)
VALUES
    ('s0000000-0000-0000-0000-000000000001', 't0000000-0000-0000-0000-000000000001', 'WDB-RADDOLUGAMA', 'Water Board Treatment Plant Raddolugama', 'municipal_plant', 'Raddolugama Treatment Complex', 'Raddolugama', 'Gampaha', 'per_trip', 1500.00, TRUE),
    ('s0000000-0000-0000-0000-000000000002', 't0000000-0000-0000-0000-000000000001', 'WDB-EKALA', 'Water Board Treatment Plant Ekala', 'municipal_plant', 'Industrial Zone Ekala', 'Ja-Ela', 'Gampaha', 'per_trip', 1800.00, TRUE),
    ('s0000000-0000-0000-0000-000000000003', 't0000000-0000-0000-0000-000000000001', 'JA-ELA-GARDEN', 'Ja-Ela Agricultural Sludge Discharge Garden', 'agricultural_garden', 'Kandana Road', 'Ja-Ela', 'Gampaha', 'free', 0.00, TRUE)
ON CONFLICT (tenant_id, site_code) DO NOTHING;
