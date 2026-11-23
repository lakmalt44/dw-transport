-- Migration 015: Documents, Letterheads and Quotation Studio
-- Gully Bowser & Wastewater Management System
-- Tables: tenant_letterheads, document_templates, documents, document_versions,
--         document_sections, document_tables, document_attachments, document_approval_history

-- Table 87: tenant_letterheads
CREATE TABLE IF NOT EXISTS public.tenant_letterheads (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    letterhead_name VARCHAR(150) NOT NULL,
    header_logo_url TEXT,
    header_html TEXT,
    footer_html TEXT,
    header_height_mm NUMERIC(5, 2) NOT NULL DEFAULT 35.00 CHECK (header_height_mm >= 0),
    footer_height_mm NUMERIC(5, 2) NOT NULL DEFAULT 25.00 CHECK (footer_height_mm >= 0),
    margin_top_mm NUMERIC(5, 2) NOT NULL DEFAULT 10.00,
    margin_bottom_mm NUMERIC(5, 2) NOT NULL DEFAULT 10.00,
    margin_left_mm NUMERIC(5, 2) NOT NULL DEFAULT 15.00,
    margin_right_mm NUMERIC(5, 2) NOT NULL DEFAULT 15.00,
    primary_color_hex VARCHAR(10) DEFAULT '#0F2C59',
    secondary_color_hex VARCHAR(10) DEFAULT '#337CCF',
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tenant_letterheads ON public.tenant_letterheads (tenant_id, is_active);

-- Table 88: document_templates
CREATE TABLE IF NOT EXISTS public.document_templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    template_code VARCHAR(50) NOT NULL,
    template_name VARCHAR(200) NOT NULL,
    document_type VARCHAR(50) NOT NULL -- 'quotation', 'formal_letter', 'service_agreement', 'job_confirmation', 'payment_reminder', 'tax_invoice', 'credit_note', 'general_memo'
        CHECK (document_type IN ('quotation', 'formal_letter', 'service_agreement', 'job_confirmation', 'payment_reminder', 'tax_invoice', 'credit_note', 'general_memo')),
    default_letterhead_id UUID REFERENCES public.tenant_letterheads(id) ON DELETE SET NULL,
    default_language VARCHAR(10) NOT NULL DEFAULT 'en' CHECK (default_language IN ('en', 'si', 'ta', 'bilingual')),
    subject_template TEXT,
    body_template_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    is_system_template BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tenant_doc_template UNIQUE (tenant_id, template_code)
);

CREATE INDEX IF NOT EXISTS idx_doc_templates_tenant ON public.document_templates (tenant_id, document_type);

-- Table 89: documents (Master Business Documents & Quotations)
CREATE TABLE IF NOT EXISTS public.documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    document_number VARCHAR(50) NOT NULL,
    document_type VARCHAR(50) NOT NULL
        CHECK (document_type IN ('quotation', 'formal_letter', 'service_agreement', 'job_confirmation', 'payment_reminder', 'tax_invoice', 'credit_note', 'general_memo')),
    template_id UUID REFERENCES public.document_templates(id) ON DELETE SET NULL,
    letterhead_id UUID REFERENCES public.tenant_letterheads(id) ON DELETE SET NULL,
    customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
    title VARCHAR(255) NOT NULL,
    language VARCHAR(10) NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'si', 'ta', 'bilingual')),
    document_date DATE NOT NULL DEFAULT CURRENT_DATE,
    valid_until_date DATE,
    status VARCHAR(30) NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'pending_approval', 'approved', 'sent', 'accepted', 'rejected', 'expired', 'cancelled', 'archived')),
    author_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    approved_by_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    approved_at TIMESTAMPTZ,
    -- Quotation-specific financial fields
    is_quotation BOOLEAN NOT NULL DEFAULT FALSE,
    quotation_loads_count INTEGER DEFAULT 1,
    quotation_liters_per_load INTEGER DEFAULT 5000,
    quotation_total_liters INTEGER DEFAULT 5000,
    quotation_unit_price_lkr NUMERIC(12, 2) DEFAULT 0.00,
    quotation_subtotal_lkr NUMERIC(12, 2) DEFAULT 0.00,
    quotation_discount_lkr NUMERIC(12, 2) DEFAULT 0.00,
    quotation_tax_lkr NUMERIC(12, 2) DEFAULT 0.00,
    quotation_total_amount_lkr NUMERIC(12, 2) DEFAULT 0.00,
    is_converted_to_invoice BOOLEAN NOT NULL DEFAULT FALSE,
    converted_invoice_id UUID REFERENCES public.invoices(id) ON DELETE SET NULL,
    converted_at TIMESTAMPTZ,
    pdf_file_url TEXT,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tenant_doc_number UNIQUE (tenant_id, document_number)
);

CREATE INDEX IF NOT EXISTS idx_documents_tenant ON public.documents (tenant_id, document_date DESC, status);
CREATE INDEX IF NOT EXISTS idx_documents_customer ON public.documents (customer_id);

-- Connect invoices back to source quotation document
ALTER TABLE public.invoices
ADD CONSTRAINT fk_invoices_source_quotation
FOREIGN KEY (source_quotation_id) REFERENCES public.documents(id) ON DELETE SET NULL;

-- Table 90: document_versions (Immutable Version Snapshots & Hashes)
CREATE TABLE IF NOT EXISTS public.document_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    document_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
    version_number INTEGER NOT NULL CHECK (version_number > 0),
    title VARCHAR(255) NOT NULL,
    compiled_html TEXT NOT NULL,
    content_ast JSONB NOT NULL,
    sha256_hash VARCHAR(64) NOT NULL,
    pdf_url TEXT,
    created_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_doc_version UNIQUE (document_id, version_number)
);

CREATE INDEX IF NOT EXISTS idx_doc_versions_doc ON public.document_versions (document_id, version_number DESC);

-- Table 91: document_sections (Rich Text Flow Blocks)
CREATE TABLE IF NOT EXISTS public.document_sections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    document_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
    section_order INTEGER NOT NULL CHECK (section_order >= 0),
    section_type VARCHAR(50) NOT NULL -- 'heading', 'paragraph', 'table', 'page_break', 'signature_block'
        CHECK (section_type IN ('heading', 'paragraph', 'table', 'page_break', 'signature_block', 'image')),
    content_rich_text JSONB,
    page_break_before BOOLEAN NOT NULL DEFAULT FALSE,
    estimated_height_mm NUMERIC(5, 2) DEFAULT 20.00,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_doc_sections_order ON public.document_sections (document_id, section_order ASC);

-- Table 92: document_tables (Embedded Dynamic Tables)
CREATE TABLE IF NOT EXISTS public.document_tables (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    document_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
    section_id UUID REFERENCES public.document_sections(id) ON DELETE CASCADE,
    table_headers JSONB NOT NULL, -- Array of strings e.g. ["Item", "Loads", "Rate (LKR)", "Total"]
    column_widths JSONB NOT NULL, -- Array of percentage numbers e.g. [40, 20, 20, 20]
    table_rows JSONB NOT NULL, -- 2D array of cell objects
    border_style VARCHAR(30) NOT NULL DEFAULT 'single'
        CHECK (border_style IN ('single', 'none', 'striped', 'grid')),
    has_header_row BOOLEAN NOT NULL DEFAULT TRUE,
    repeat_header_on_new_page BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_doc_tables_doc ON public.document_tables (document_id);

-- Table 93: document_attachments
CREATE TABLE IF NOT EXISTS public.document_attachments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    document_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
    attachment_name VARCHAR(200) NOT NULL,
    file_url TEXT NOT NULL,
    file_type VARCHAR(50),
    file_size_bytes INTEGER,
    uploaded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_doc_attachments_doc ON public.document_attachments (document_id);

-- Table 94: document_approval_history (Audit Trail for Transitions)
CREATE TABLE IF NOT EXISTS public.document_approval_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    document_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
    from_status VARCHAR(30) NOT NULL,
    to_status VARCHAR(30) NOT NULL,
    actor_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    comments TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_doc_approval_history_doc ON public.document_approval_history (document_id, created_at DESC);
