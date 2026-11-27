/**
 * Invoices & Invoice Items Persistent Repository
 * Tables: `public.invoices`, `public.invoice_items`
 * Gully Bowser & Wastewater Management System
 */

const { requireTenantId, handleSupabaseError, toNumber, RepositoryError } = require('./base-repository');

function mapInvoiceFromDb(row) {
  if (!row) return null;
  const total = toNumber(row.total_amount_lkr, 0);
  const paid = toNumber(row.paid_amount_lkr, 0);
  return {
    id: row.id,
    tenantId: row.tenant_id,
    invoiceNumber: row.invoice_number,
    customerId: row.customer_id,
    jobId: row.job_id ?? null,
    sourceQuotationId: row.source_quotation_id ?? null,
    issueDate: row.issue_date,
    dueDate: row.due_date,
    subtotalLkr: toNumber(row.subtotal_lkr, 0),
    discountLkr: toNumber(row.discount_lkr, 0),
    taxLkr: toNumber(row.tax_lkr, 0),
    totalAmountLkr: total,
    paidAmountLkr: paid,
    outstandingBalanceLkr: row.outstanding_balance_lkr !== undefined && row.outstanding_balance_lkr !== null
      ? toNumber(row.outstanding_balance_lkr, Math.max(0, total - paid))
      : Math.max(0, total - paid),
    paymentStatus: row.payment_status,
    invoiceType: row.invoice_type || 'standard_job',
    notes: row.notes ?? null,
    createdBy: row.created_by ?? null,
    createdAt: row.created_at
  };
}

function mapInvoiceItemFromDb(row) {
  if (!row) return null;
  return {
    id: row.id,
    tenantId: row.tenant_id,
    invoiceId: row.invoice_id,
    itemDescription: row.item_description,
    quantity: toNumber(row.quantity, 1),
    unitPriceLkr: toNumber(row.unit_price_lkr, 0),
    discountPercentage: toNumber(row.discount_percentage, 0),
    discountAmountLkr: toNumber(row.discount_amount_lkr, 0),
    lineTotalLkr: toNumber(row.line_total_lkr, 0),
    createdAt: row.created_at
  };
}

class InvoicesRepository {
  constructor(client) {
    this.client = client;
  }

  async list(tenantId, filters = {}) {
    const tid = requireTenantId(tenantId);
    let query = this.client
      .from('invoices')
      .select('*')
      .eq('tenant_id', tid)
      .order('created_at', { ascending: false });

    if (filters.customerId) query = query.eq('customer_id', filters.customerId);
    if (filters.jobId) query = query.eq('job_id', filters.jobId);
    if (filters.paymentStatus) query = query.eq('payment_status', filters.paymentStatus);

    const { data, error } = await query;
    if (error) handleSupabaseError(error, 'Failed to list invoices');
    return (data || []).map(mapInvoiceFromDb);
  }

  async getById(tenantId, id) {
    const tid = requireTenantId(tenantId);
    const { data, error } = await this.client
      .from('invoices')
      .select('*')
      .eq('tenant_id', tid)
      .eq('id', id)
      .maybeSingle();

    if (error) handleSupabaseError(error, 'Failed to fetch invoice');
    return mapInvoiceFromDb(data);
  }

  async getByJobId(tenantId, jobId) {
    const tid = requireTenantId(tenantId);
    const { data, error } = await this.client
      .from('invoices')
      .select('*')
      .eq('tenant_id', tid)
      .eq('job_id', jobId)
      .maybeSingle();

    if (error) handleSupabaseError(error, 'Failed to lookup invoice for job');
    return mapInvoiceFromDb(data);
  }

  async listItems(tenantId, invoiceId) {
    const tid = requireTenantId(tenantId);
    const { data, error } = await this.client
      .from('invoice_items')
      .select('*')
      .eq('tenant_id', tid)
      .eq('invoice_id', invoiceId)
      .order('created_at', { ascending: true });

    if (error) handleSupabaseError(error, 'Failed to list invoice items');
    return (data || []).map(mapInvoiceItemFromDb);
  }

  async create(tenantId, invoiceInput, itemsInput = []) {
    const tid = requireTenantId(tenantId);
    if (!invoiceInput || !invoiceInput.customerId || !invoiceInput.dueDate) {
      throw new RepositoryError('Invoice requires customerId and dueDate.', 'VALIDATION_ERROR', 400);
    }

    let invoiceNumber = invoiceInput.invoiceNumber;
    if (!invoiceNumber) {
      const existing = await this.list(tid);
      invoiceNumber = `INV-2026-${String(existing.length + 1).padStart(3, '0')}`;
    }

    // Never send generated column `outstanding_balance_lkr`
    const payload = {
      tenant_id: tid,
      invoice_number: invoiceNumber,
      customer_id: invoiceInput.customerId,
      job_id: invoiceInput.jobId || null,
      source_quotation_id: invoiceInput.sourceQuotationId || null,
      issue_date: invoiceInput.issueDate || new Date().toISOString().split('T')[0],
      due_date: invoiceInput.dueDate,
      subtotal_lkr: toNumber(invoiceInput.subtotalLkr, 0),
      discount_lkr: toNumber(invoiceInput.discountLkr, 0),
      tax_lkr: toNumber(invoiceInput.taxLkr, 0),
      total_amount_lkr: toNumber(invoiceInput.totalAmountLkr, 0),
      paid_amount_lkr: toNumber(invoiceInput.paidAmountLkr, 0),
      payment_status: invoiceInput.paymentStatus || 'unpaid',
      invoice_type: invoiceInput.invoiceType || 'standard_job',
      notes: invoiceInput.notes || null,
      created_by: invoiceInput.createdBy || null
    };

    const { data: invRow, error: invErr } = await this.client
      .from('invoices')
      .insert(payload)
      .select()
      .single();

    if (invErr) handleSupabaseError(invErr, 'Failed to create invoice');

    const createdInvoice = mapInvoiceFromDb(invRow);

    if (itemsInput.length > 0) {
      const itemPayloads = itemsInput.map(item => ({
        tenant_id: tid,
        invoice_id: createdInvoice.id,
        item_description: item.itemDescription,
        quantity: Math.max(0.01, toNumber(item.quantity, 1)),
        unit_price_lkr: toNumber(item.unitPriceLkr, 0),
        discount_percentage: toNumber(item.discountPercentage, 0),
        discount_amount_lkr: toNumber(item.discountAmountLkr, 0),
        line_total_lkr: toNumber(item.lineTotalLkr, toNumber(item.quantity, 1) * toNumber(item.unitPriceLkr, 0))
      }));

      const { error: itemsErr } = await this.client
        .from('invoice_items')
        .insert(itemPayloads)
        .select();

      if (itemsErr) handleSupabaseError(itemsErr, 'Failed to create invoice line items');
    }

    return createdInvoice;
  }

  async updatePaymentTotals(tenantId, invoiceId, paidAmountLkr, paymentStatus) {
    const tid = requireTenantId(tenantId);
    const { data, error } = await this.client
      .from('invoices')
      .update({
        paid_amount_lkr: Math.max(0, toNumber(paidAmountLkr, 0)),
        payment_status: paymentStatus,
        updated_at: new Date().toISOString()
      })
      .eq('tenant_id', tid)
      .eq('id', invoiceId)
      .select()
      .single();

    if (error) handleSupabaseError(error, 'Failed to update invoice payment totals');
    return mapInvoiceFromDb(data);
  }
}

module.exports = {
  InvoicesRepository,
  mapInvoiceFromDb,
  mapInvoiceItemFromDb
};
