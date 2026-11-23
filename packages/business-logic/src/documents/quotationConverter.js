/**
 * Quotation to Invoice Conversion Engine
 * Converts an accepted quotation into a verified draft invoice with duplicate prevention.
 */

function convertQuotationToInvoice(quotation, actorOrOptions = {}, maybeOptions = {}) {
  if (!quotation) {
    throw new Error('Quotation object is required.');
  }

  const isQuotationDoc = quotation.documentType === 'quotation' ||
    quotation.isQuotation === true ||
    (quotation.documentNumber && quotation.documentNumber.startsWith('QUO'));

  if (!isQuotationDoc) {
    throw new Error(`Document ${quotation.documentNumber} is not a quotation.`);
  }

  if (quotation.isConvertedToInvoice || quotation.convertedInvoiceId) {
    throw new Error(
      `Duplicate conversion rejected: Quotation ${quotation.documentNumber} has already been converted to invoice ${quotation.convertedInvoiceId}.`
    );
  }

  const allowedStatuses = ['accepted', 'approved'];
  if (!allowedStatuses.includes(quotation.status)) {
    throw new Error(
      `Invalid status: Quotation ${quotation.documentNumber} cannot be converted to invoice while in '${quotation.status}' status. Must be in 'accepted' or 'approved' status.`
    );
  }

  const options = (typeof actorOrOptions === 'object' && actorOrOptions !== null && !actorOrOptions.userId)
    ? actorOrOptions
    : maybeOptions;

  const actorId = typeof actorOrOptions === 'string'
    ? actorOrOptions
    : (actorOrOptions.userId || 'system');

  const invoiceNumber = options.invoiceNumber || `INV-${quotation.documentNumber.replace('QUO-', '')}`;
  const issueDate = options.issueDate || new Date().toISOString().split('T')[0];
  const paymentTermsDays = options.paymentTermsDays || 14;

  const dueDateObj = new Date(issueDate);
  dueDateObj.setDate(dueDateObj.getDate() + paymentTermsDays);
  const dueDate = dueDateObj.toISOString().split('T')[0];

  const totalAmount = quotation.grandTotal || quotation.quotationTotalAmountLkr || 0;

  const invoicePayload = {
    tenantId: quotation.tenantId,
    invoiceNumber,
    customerId: quotation.customerId,
    sourceQuotationId: quotation.id,
    originQuotationId: quotation.id,
    issueDate,
    dueDate,
    subtotalLkr: quotation.quotationSubtotalLkr || quotation.subtotal || totalAmount,
    discountLkr: quotation.quotationDiscountLkr || quotation.totalDiscountLkr || 0,
    taxLkr: quotation.quotationTaxLkr || quotation.vatAmountLkr || 0,
    totalAmountLkr: totalAmount,
    totalAmount: totalAmount,
    totalLiters: quotation.quotationTotalLiters || quotation.totalEstimatedLiters || 0,
    loadsCount: quotation.quotationLoadsCount || quotation.totalLoads || 0,
    paymentStatus: 'unpaid',
    status: 'draft',
    createdBy: actorId,
    notes: `Generated from accepted Quotation ${quotation.documentNumber}`
  };

  const updatedQuotation = {
    ...quotation,
    isConvertedToInvoice: true,
    convertedInvoiceId: options.generatedInvoiceId || 'PENDING_DB_ID',
    convertedAt: new Date().toISOString(),
    status: 'accepted'
  };

  // Mutate source quotation flag for in-memory object tracking
  quotation.isConvertedToInvoice = true;
  quotation.convertedInvoiceId = updatedQuotation.convertedInvoiceId;

  return {
    ...invoicePayload,
    invoicePayload,
    updatedQuotation
  };
}

module.exports = {
  convertQuotationToInvoice
};
