/**
 * Automated Test Suite for DW Transport Business Document & Letter Management Module
 * Tests:
 * 1. Quotation calculation (loads, liters, unit pricing, tiered discounts, VAT inclusive/exclusive, grand total).
 * 2. Quotation to invoice conversion & duplicate prevention.
 * 3. Document state machine & safe deletion rules.
 * 4. Word-like dynamic table operations (rows, columns, width normalization, summaries).
 * 5. Sinhala Unicode text sanitization, ZWJ ligatures, and language detection.
 * 6. Letterhead geometry, clearance, and A4 page-break calculation.
 */

const assert = require('assert');
const {
  calculateQuotationTotals,
  convertQuotationToInvoice,
  validateStatusTransition,
  canSafeDeleteDocument,
  createTable,
  insertRow,
  deleteRow,
  insertColumn,
  deleteColumn,
  setColumnWidths,
  calculateTableSummary,
  sanitizeUnicodeText,
  detectLanguage,
  truncateUnicode,
  calculatePrintableArea,
  calculatePageBreaks
} = require('../src/index');

let testsPassed = 0;
let testsFailed = 0;

function runTest(name, fn) {
  try {
    fn();
    console.log(`[PASS] ${name}`);
    testsPassed++;
  } catch (err) {
    console.error(`[FAIL] ${name}:`, err.message);
    testsFailed++;
  }
}

console.log('--- Starting Business Document & Letter Management Engine Unit Tests ---\n');

// 1. Quotation Calculation Tests
runTest('Quotation math: calculates loads, liters, unit pricing, additional charges, and totals', () => {
  const input = {
    lineItems: [
      {
        description: 'Commercial Septic Tank Gully Bowser Service',
        numberOfLoads: 2,
        estimatedLitersPerLoad: 5000,
        unitPrice: 15000,
        discountAmount: 1000
      },
      {
        description: 'Emergency Overtime Operation Fee',
        numberOfLoads: 1,
        estimatedLitersPerLoad: 0,
        unitPrice: 5000,
        discountAmount: 0
      }
    ],
    additionalCharges: [
      { description: 'Extra 50m Suction Hose Attachment Fee', amount: 3500 }
    ],
    overallDiscount: 1500,
    vatRate: 0.18, // 18% VAT
    isVatInclusive: false
  };

  const result = calculateQuotationTotals(input);

  // Line 1: (2 * 15000) - 1000 = 29000. Liters = 10000
  // Line 2: (1 * 5000) - 0 = 5000. Liters = 0
  // Subtotal = 34000
  // Additional charges = 3500
  // Total before discount = 37500
  // Overall discount = 1500
  // Taxable amount = 36000
  // VAT (18%) = 6480
  // Grand total = 42480
  // Total liters = 10000

  assert.strictEqual(result.totalEstimatedLiters, 10000);
  assert.strictEqual(result.subtotal, 34000);
  assert.strictEqual(result.additionalChargesTotal, 3500);
  assert.strictEqual(result.taxableAmount, 36000);
  assert.strictEqual(result.vatAmount, 6480);
  assert.strictEqual(result.grandTotal, 42480);
});

runTest('Quotation math: handles VAT-inclusive pricing correctly', () => {
  const input = {
    lineItems: [
      { numberOfLoads: 1, estimatedLitersPerLoad: 7000, unitPrice: 23600 }
    ],
    vatRate: 0.18,
    isVatInclusive: true
  };
  const result = calculateQuotationTotals(input);
  // Grand total is 23600. Taxable = 23600 / 1.18 = 20000. VAT = 3600
  assert.strictEqual(result.grandTotal, 23600);
  assert.strictEqual(result.taxableAmount, 20000);
  assert.strictEqual(result.vatAmount, 3600);
});

// 2. Quotation to Invoice Conversion Tests
runTest('Quotation conversion: converts accepted quotation to invoice draft', () => {
  const quotation = {
    id: 'quote-uuid-101',
    documentNumber: 'QUO-2026-0042',
    tenantId: 'tenant-dw-01',
    customerId: 'cust-uuid-88',
    status: 'accepted',
    isConvertedToInvoice: false,
    lineItems: [
      { description: 'Gully Bowser Trip', numberOfLoads: 1, unitPrice: 12000, lineTotal: 12000 }
    ],
    grandTotal: 12000
  };

  const invoice = convertQuotationToInvoice(quotation, 'admin-user-01');
  assert.strictEqual(invoice.tenantId, 'tenant-dw-01');
  assert.strictEqual(invoice.customerId, 'cust-uuid-88');
  assert.strictEqual(invoice.originQuotationId, 'quote-uuid-101');
  assert.strictEqual(invoice.status, 'draft');
  assert.strictEqual(invoice.totalAmount, 12000);
  assert.strictEqual(quotation.isConvertedToInvoice, true);
});

runTest('Quotation conversion: prevents duplicate conversion of an already-converted quotation', () => {
  const quotation = {
    id: 'quote-uuid-102',
    documentNumber: 'QUO-2026-0043',
    status: 'accepted',
    isConvertedToInvoice: true,
    convertedInvoiceId: 'inv-uuid-999'
  };

  assert.throws(() => {
    convertQuotationToInvoice(quotation, 'admin-user-01');
  }, /has already been converted to invoice/);
});

runTest('Quotation conversion: rejects non-accepted quotation conversion', () => {
  const quotation = {
    id: 'quote-uuid-103',
    documentNumber: 'QUO-2026-0044',
    status: 'draft',
    isConvertedToInvoice: false
  };

  assert.throws(() => {
    convertQuotationToInvoice(quotation, 'admin-user-01');
  }, /Must be in 'accepted' or 'approved' status/);
});

// 3. Document State Machine & Safe Delete Tests
runTest('Document state machine: allows valid lifecycle transitions with permissions', () => {
  const doc = {
    id: 'doc-1',
    documentNumber: 'DOC-2026-001',
    status: 'draft',
    letterheadId: 'lh-uuid-1'
  };

  const transition1 = validateStatusTransition(doc, 'pending_approval');
  assert.strictEqual(transition1.valid, true);

  doc.status = 'pending_approval';
  const transition2 = validateStatusTransition(doc, 'approved', { userId: 'admin-1', role: 'admin' });
  assert.strictEqual(transition2.valid, true);

  doc.status = 'approved';
  const transition3 = validateStatusTransition(doc, 'sent');
  assert.strictEqual(transition3.valid, true);
});

runTest('Document state machine: blocks illegal transitions and unauthorized approval', () => {
  const doc = {
    id: 'doc-2',
    documentNumber: 'DOC-2026-002',
    status: 'draft',
    letterheadId: 'lh-uuid-1'
  };

  // Cannot jump straight from draft to sent
  assert.throws(() => {
    validateStatusTransition(doc, 'sent');
  }, /Illegal status transition/);

  // Non-admin cannot approve
  doc.status = 'pending_approval';
  assert.throws(() => {
    validateStatusTransition(doc, 'approved', { userId: 'driver-1', role: 'driver' });
  }, /does not have authority to approve/);
});

runTest('Safe delete policy: permits deleting draft and rejects finalized/converted documents', () => {
  const draftDoc = { documentNumber: 'D-1', status: 'draft', isConvertedToInvoice: false };
  const safeRes1 = canSafeDeleteDocument(draftDoc);
  assert.strictEqual(safeRes1.canDelete, true);

  const approvedDoc = { documentNumber: 'D-2', status: 'approved' };
  const safeRes2 = canSafeDeleteDocument(approvedDoc);
  assert.strictEqual(safeRes2.canDelete, false);

  const convertedDoc = { documentNumber: 'D-3', status: 'draft', isConvertedToInvoice: true, convertedInvoiceId: 'inv-1' };
  const safeRes3 = canSafeDeleteDocument(convertedDoc);
  assert.strictEqual(safeRes3.canDelete, false);
});

// 4. Word-Like Dynamic Table Engine Tests
runTest('Table engine: creates table, adds/removes rows and columns, normalizes widths, and sums totals', () => {
  const table = createTable(2, 2, { headers: ['Item', 'Amount'] });
  assert.strictEqual(table.headers.length, 2);
  assert.strictEqual(table.rows.length, 2);
  assert.deepStrictEqual(table.columnWidths, [50, 50]);

  // Insert row
  insertRow(table, 1, ['Service Fee', '15000.00']);
  assert.strictEqual(table.rows.length, 3);
  assert.strictEqual(table.rows[1][0].text, 'Service Fee');

  // Insert column
  insertColumn(table, 2, 'VAT (LKR)', '0.00');
  assert.strictEqual(table.headers.length, 3);
  assert.strictEqual(table.rows[0].length, 3);

  // Set explicit column widths
  setColumnWidths(table, [50, 25, 25]);
  assert.deepStrictEqual(table.columnWidths, [50, 25, 25]);

  // Delete row
  deleteRow(table, 0);
  assert.strictEqual(table.rows.length, 2);

  // Calculate numeric summary on column index 1
  table.rows[0][1].text = '15,000.00';
  table.rows[1][1].text = '5,000.50';
  const summary = calculateTableSummary(table, 1);
  assert.strictEqual(summary.totalSum, 20000.5);
  assert.strictEqual(summary.numericRowCount, 2);

  // Delete column
  deleteColumn(table, 2);
  assert.strictEqual(table.headers.length, 2);
});

// 5. Sinhala Unicode & Text Sanitizer Tests
runTest('Unicode engine: preserves Sinhala text, bandi akuru (ZWJ ligatures), and detects language', () => {
  // Sinhala phrase: "ඩී.ඩබ්ලිව්. ට්‍රාන්ස්පෝර්ට් ගලි බවුසර් සේවාව"
  const sinhalaSample = 'ඩී.ඩබ්ලිව්. ට්‍රාන්ස්පෝර්ට් ගලි බවුසර් සේවාව';
  const sanitized = sanitizeUnicodeText(sinhalaSample);
  assert.strictEqual(sanitized, sinhalaSample);

  // Detect languages
  assert.strictEqual(detectLanguage('ඩී.ඩබ්ලිව්. ට්‍රාන්ස්පෝර්ට්'), 'si');
  assert.strictEqual(detectLanguage('DW Transport Gully Bowser'), 'en');
  assert.strictEqual(detectLanguage('DW Transport - ගලි සේවාව'), 'mixed');

  // Strip control characters while keeping Sinhala & ZWJ
  const dirty = 'ට්‍රාන්ස්\x07පෝර්ට්\x1F';
  const cleaned = sanitizeUnicodeText(dirty);
  assert.strictEqual(cleaned, 'ට්‍රාන්ස්පෝර්ට්');

  // Truncate without corrupting grapheme clusters
  const truncated = truncateUnicode(sinhalaSample, 10);
  assert.ok(truncated.endsWith('...'));
});

// 6. Letterhead & A4 Page Layout Tests
runTest('Letterhead engine: computes printable area and prevents header/footer text overlap', () => {
  const letterhead = {
    hasHeader: true,
    headerHeightMm: 45,
    hasFooter: true,
    footerHeightMm: 30
  };

  const printable = calculatePrintableArea(letterhead, { left: 20, right: 20 });
  // Top margin = 45 + 5 safety = 50mm
  // Bottom margin = 30 + 5 safety = 35mm
  // Printable height = 297 - 50 - 35 = 212mm
  // Printable width = 210 - 20 - 20 = 170mm
  assert.strictEqual(printable.marginsMm.top, 50);
  assert.strictEqual(printable.marginsMm.bottom, 35);
  assert.strictEqual(printable.printableAreaMm.width, 170);
  assert.strictEqual(printable.printableAreaMm.height, 212);
});

runTest('Letterhead engine: handles page breaks for multi-page documents', () => {
  const sections = [
    { sectionType: 'header_block', estimatedHeightMm: 50 },
    { sectionType: 'paragraph', estimatedHeightMm: 60 },
    { sectionType: 'table', estimatedHeightMm: 120 }, // 50+60+120 = 230mm -> fits on page 1 (limit 230)
    { sectionType: 'page_break' },                     // explicit break -> page 2
    { sectionType: 'terms', estimatedHeightMm: 70 }
  ];

  const pages = calculatePageBreaks(sections, 230);
  assert.strictEqual(pages.length, 2);
  assert.strictEqual(pages[0].pageNumber, 1);
  assert.strictEqual(pages[0].sections.length, 3);
  assert.strictEqual(pages[1].pageNumber, 2);
  assert.strictEqual(pages[1].sections.length, 1);
});

console.log(`\n========================================`);
console.log(`Test Results: ${testsPassed} Passed, ${testsFailed} Failed`);
console.log(`========================================\n`);

if (testsFailed > 0) {
  process.exit(1);
}
