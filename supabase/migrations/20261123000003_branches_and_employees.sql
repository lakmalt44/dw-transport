-- Migration 003: Branches, Business Profile and Employees
-- Gully Bowser & Wastewater Management System
-- Tables: business_profile, employees, employee_salary_profiles

-- Table 18: business_profile
CREATE TABLE IF NOT EXISTS public.business_profile (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL UNIQUE REFERENCES public.tenants(id) ON DELETE RESTRICT,
    company_name VARCHAR(200) NOT NULL,
    brand_name VARCHAR(150),
    tagline VARCHAR(255),
    registration_number VARCHAR(100),
    vat_number VARCHAR(50),
    tax_identification_number VARCHAR(50),
    primary_phone VARCHAR(50) NOT NULL,
    secondary_phone VARCHAR(50),
    support_phone VARCHAR(50),
    email VARCHAR(255) NOT NULL,
    website VARCHAR(255),
    address_line1 TEXT NOT NULL,
    address_line2 TEXT,
    city VARCHAR(100) NOT NULL,
    district VARCHAR(100),
    province VARCHAR(100),
    postal_code VARCHAR(20),
    bank_name VARCHAR(100),
    bank_branch VARCHAR(100),
    bank_account_name VARCHAR(200),
    bank_account_number VARCHAR(50),
    logo_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_business_profile_tenant ON public.business_profile (tenant_id);

-- Table 63: employees (Master Human Entity - Decoupled from Auth)
CREATE TABLE IF NOT EXISTS public.employees (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL, -- Nullable! Deleting user doesn't delete employee
    employee_number VARCHAR(50) NOT NULL,
    full_name VARCHAR(200) NOT NULL,
    calling_name VARCHAR(100) NOT NULL,
    nic_number VARCHAR(30) NOT NULL,
    designation VARCHAR(100) NOT NULL, -- 'Bowser Driver', 'Helper', 'Manager', 'Accountant'
    department VARCHAR(100) DEFAULT 'Operations',
    employment_type VARCHAR(50) NOT NULL DEFAULT 'permanent'
        CHECK (employment_type IN ('permanent', 'contract', 'casual', 'seasonal', 'probation')),
    employment_status VARCHAR(50) NOT NULL DEFAULT 'active'
        CHECK (employment_status IN ('active', 'suspended', 'on_leave', 'resigned', 'absent_without_notice', 'terminated', 'inactive')),
    account_status VARCHAR(30) NOT NULL DEFAULT 'active'
        CHECK (account_status IN ('active', 'suspended', 'blocked', 'deleted')),
    phone_primary VARCHAR(50) NOT NULL,
    phone_secondary VARCHAR(50),
    emergency_contact_name VARCHAR(100),
    emergency_contact_phone VARCHAR(50),
    address TEXT,
    driving_license_number VARCHAR(50),
    driving_license_categories VARCHAR(50),
    driving_license_expiry DATE,
    date_of_birth DATE,
    joined_date DATE NOT NULL,
    last_working_date DATE,
    employment_end_date DATE,
    reason_for_leaving TEXT,
    notice_received BOOLEAN DEFAULT FALSE,
    notice_date DATE,
    effective_termination_date DATE,
    admin_notes TEXT,
    assigned_vehicle_id UUID, -- Resolved in Migration 005
    is_blocked BOOLEAN NOT NULL DEFAULT FALSE,
    blocked_at TIMESTAMPTZ,
    blocked_by_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    blocked_reason TEXT,
    suspended_at TIMESTAMPTZ,
    suspended_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tenant_employee_number UNIQUE (tenant_id, employee_number),
    CONSTRAINT uq_tenant_nic UNIQUE (tenant_id, nic_number)
);

CREATE INDEX IF NOT EXISTS idx_employees_tenant ON public.employees (tenant_id, employment_status);
CREATE INDEX IF NOT EXISTS idx_employees_user ON public.employees (user_id);
CREATE INDEX IF NOT EXISTS idx_employees_status ON public.employees (employment_status, account_status);

-- Table 64: employee_salary_profiles
CREATE TABLE IF NOT EXISTS public.employee_salary_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    employee_id UUID NOT NULL UNIQUE REFERENCES public.employees(id) ON DELETE CASCADE,
    salary_frequency VARCHAR(30) NOT NULL DEFAULT 'monthly'
        CHECK (salary_frequency IN ('daily', 'weekly', 'monthly', 'turn_based', 'hybrid')),
    basic_salary_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (basic_salary_lkr >= 0),
    daily_rate_lkr NUMERIC(12, 2) DEFAULT 0.00 CHECK (daily_rate_lkr >= 0),
    turn_rate_customer_turn_lkr NUMERIC(12, 2) DEFAULT 1000.00 CHECK (turn_rate_customer_turn_lkr >= 0),
    turn_rate_stock_tank_turn_lkr NUMERIC(12, 2) DEFAULT 500.00 CHECK (turn_rate_stock_tank_turn_lkr >= 0),
    fixed_allowance_lkr NUMERIC(12, 2) DEFAULT 0.00 CHECK (fixed_allowance_lkr >= 0),
    food_allowance_daily_lkr NUMERIC(12, 2) DEFAULT 0.00 CHECK (food_allowance_daily_lkr >= 0),
    attendance_incentive_lkr NUMERIC(12, 2) DEFAULT 0.00 CHECK (attendance_incentive_lkr >= 0),
    payment_method VARCHAR(50) DEFAULT 'bank_transfer'
        CHECK (payment_method IN ('bank_transfer', 'cash', 'cheque')),
    bank_name VARCHAR(100),
    bank_branch VARCHAR(100),
    bank_account_number VARCHAR(50),
    bank_account_name VARCHAR(200),
    is_epf_eligible BOOLEAN NOT NULL DEFAULT TRUE,
    is_etf_eligible BOOLEAN NOT NULL DEFAULT TRUE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_salary_profiles_tenant ON public.employee_salary_profiles (tenant_id, is_active);
