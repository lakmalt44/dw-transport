/**
 * Gully Bowser & Wastewater Management System — Business Logic Engines
 * Exported package interface.
 */

const quotationCalculator = require('./documents/quotationCalculator');
const quotationConverter = require('./documents/quotationConverter');
const documentValidator = require('./documents/documentValidator');
const tableEngine = require('./documents/tableEngine');
const unicodeSanitizer = require('./documents/unicodeSanitizer');
const letterheadEngine = require('./documents/letterheadEngine');

// Employee Lifecycle, Offboarding & Account Security
const employeeLifecycleValidator = require('./employees/employeeLifecycleValidator');
const offboardingEngine = require('./employees/offboardingEngine');
const accountSecurityManager = require('./employees/accountSecurityManager');

module.exports = {
  // Quotation calculation & line item math
  calculateQuotation: quotationCalculator.calculateQuotation,
  calculateQuotationTotals: quotationCalculator.calculateQuotationTotals,
  validateLineItem: quotationCalculator.validateLineItem,

  // Quotation to Invoice conversion
  convertQuotationToInvoice: quotationConverter.convertQuotationToInvoice,

  // Document state machine & safe delete
  VALID_TRANSITIONS: documentValidator.VALID_TRANSITIONS,
  canTransitionStatus: documentValidator.canTransitionStatus,
  validateStatusTransition: documentValidator.validateStatusTransition,
  canSafeDeleteDocument: documentValidator.canSafeDeleteDocument,

  // Word-like table engine
  createTable: tableEngine.createTable,
  insertRow: tableEngine.insertRow,
  deleteRow: tableEngine.deleteRow,
  insertColumn: tableEngine.insertColumn,
  deleteColumn: tableEngine.deleteColumn,
  setColumnWidths: tableEngine.setColumnWidths,
  updateCell: tableEngine.updateCell,
  calculateTableSummary: tableEngine.calculateTableSummary,

  // Unicode text & Sinhala engine
  sanitizeUnicodeText: unicodeSanitizer.sanitizeUnicodeText,
  detectLanguage: unicodeSanitizer.detectLanguage,
  truncateUnicode: unicodeSanitizer.truncateUnicode,

  // Letterhead & A4 layout engine
  calculatePrintableArea: letterheadEngine.calculatePrintableArea,
  calculatePageBreaks: letterheadEngine.calculatePageBreaks,
  buildLetterheadHeaderFooter: letterheadEngine.buildLetterheadHeaderFooter,
  A4_WIDTH_MM: letterheadEngine.A4_WIDTH_MM,
  A4_HEIGHT_MM: letterheadEngine.A4_HEIGHT_MM,

  // Employee Lifecycle & Status Validator
  VALID_EMPLOYMENT_STATUS_TRANSITIONS: employeeLifecycleValidator.VALID_EMPLOYMENT_STATUS_TRANSITIONS,
  TERMINATED_STATUSES: employeeLifecycleValidator.TERMINATED_STATUSES,
  canTransitionEmploymentStatus: employeeLifecycleValidator.canTransitionEmploymentStatus,
  validateEmploymentTransition: employeeLifecycleValidator.validateEmploymentTransition,
  canSafeDeleteEmployee: employeeLifecycleValidator.canSafeDeleteEmployee,
  validateReemployment: employeeLifecycleValidator.validateReemployment,

  // Offboarding Engine & Three-Account Verification
  prepareOffboardingChecklist: offboardingEngine.prepareOffboardingChecklist,
  finalizeOffboarding: offboardingEngine.finalizeOffboarding,

  // Account Security & Session Revocation
  blockAccount: accountSecurityManager.blockAccount,
  suspendAccount: accountSecurityManager.suspendAccount,
  reactivateAccount: accountSecurityManager.reactivateAccount,
  deleteLoginAccount: accountSecurityManager.deleteLoginAccount,
  validateRequest: accountSecurityManager.validateRequest,
  validateOfflineSyncQueue: accountSecurityManager.validateOfflineSyncQueue
};
