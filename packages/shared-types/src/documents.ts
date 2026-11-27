/**
 * Gully Bowser & Wastewater Management System
 * Business Document, Letter & Quotation Management Domain Types
 */

export type DocumentType =
  | 'quotation'
  | 'official_letter'
  | 'service_proposal'
  | 'payment_reminder'
  | 'payment_confirmation'
  | 'service_agreement'
  | 'customer_statement'
  | 'custom_document';

export type DocumentStatus =
  | 'draft'
  | 'pending_approval'
  | 'approved'
  | 'sent'
  | 'accepted'
  | 'rejected'
  | 'expired'
  | 'cancelled'
  | 'archived';

export type SectionType =
  | 'paragraph'
  | 'heading_1'
  | 'heading_2'
  | 'heading_3'
  | 'bulleted_list'
  | 'numbered_list'
  | 'table'
  | 'image'
  | 'signature_block'
  | 'company_stamp'
  | 'page_break';

export type DocumentAction =
  | 'created_draft'
  | 'updated_draft'
  | 'submitted_for_approval'
  | 'approved'
  | 'rejected'
  | 'sent_email'
  | 'sent_whatsapp'
  | 'marked_accepted'
  | 'marked_rejected'
  | 'converted_to_invoice'
  | 'cancelled'
  | 'archived';

export type TextAlign = 'left' | 'center' | 'right' | 'justify';

export type SupportedLanguage = 'si' | 'en';

export interface SectionFormatting {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  align?: TextAlign;
  fontSizePt?: number;
  fontFamily?: string;
  lineHeight?: number;
  textColor?: string;
  backgroundColor?: string;
  marginTopMm?: number;
  marginBottomMm?: number;
}

export interface TableCell {
  text: string;
  align?: TextAlign;
  bold?: boolean;
  italic?: boolean;
  backgroundColor?: string;
  colSpan?: number;
  rowSpan?: number;
  numericValue?: number;
}

export interface TableStyling {
  borderWidthPx: number;
  borderColor: string;
  borderStyle: 'solid' | 'dashed' | 'dotted' | 'none';
  cellPaddingMm: number;
  headerBackgroundColor: string;
  repeatHeadersOnPageBreak: boolean;
}

export interface QuotationLineItem {
  id: string;
  itemDescription: string;
  loadsCount: number;
  litersPerLoad: number;
  totalLiters: number;
  unitPriceLkr: number;
  discountPercentage?: number;
  discountAmountLkr?: number;
  lineTotalLkr: number;
}

export interface QuotationCalculationInput {
  lineItems: QuotationLineItem[];
  additionalChargesLkr?: number;
  specialDiscountPercentage?: number;
  specialDiscountAmountLkr?: number;
  isVatRegistered: boolean;
  vatRatePercentage?: number;
  isVatInclusive?: boolean;
}

export interface QuotationCalculationResult {
  totalLoads: number;
  totalLiters: number;
  grossSubtotalLkr: number;
  itemDiscountsTotalLkr: number;
  specialDiscountTotalLkr: number;
  totalDiscountLkr: number;
  netTaxableSubtotalLkr: number;
  additionalChargesLkr: number;
  vatAmountLkr: number;
  grandTotalLkr: number;
}

export interface TenantLetterhead {
  id: string;
  tenantId: string;
  letterheadName: string;
  versionNumber: number;
  fileUrl: string;
  fileType: 'pdf' | 'png' | 'jpg' | 'jpeg';
  headerHeightMm: number;
  footerHeightMm: number;
  leftMarginMm: number;
  rightMarginMm: number;
  companyLogoUrl?: string;
  companyName: string;
  contactPhone: string;
  contactEmail: string;
  physicalAddress: string;
  websiteUrl?: string;
  isActive: boolean;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentTemplate {
  id: string;
  tenantId: string;
  templateName: string;
  documentType: DocumentType;
  defaultLetterheadId?: string;
  defaultLanguage: SupportedLanguage;
  description?: string;
  defaultSections: any[];
  defaultTables?: any[];
  numberingPrefix: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BusinessDocument {
  id: string;
  tenantId: string;
  documentNumber: string;
  documentType: DocumentType;
  templateId?: string;
  letterheadId: string;
  customerId?: string;
  documentTitle: string;
  issueDate: string;
  expiryDate?: string;
  language: SupportedLanguage;
  status: DocumentStatus;
  currentVersionNumber: number;
  isQuotation: boolean;
  quotationLoadsCount?: number;
  quotationTotalLiters?: number;
  quotationSubtotalLkr?: number;
  quotationDiscountLkr?: number;
  quotationTaxLkr?: number;
  quotationTotalAmountLkr?: number;
  isConvertedToInvoice: boolean;
  convertedInvoiceId?: string;
  convertedAt?: string;
  recipientName?: string;
  recipientAddress?: string;
  recipientContact?: string;
  pdfStorageUrl?: string;
  createdById: string;
  approvedById?: string;
  approvedAt?: string;
  sentAt?: string;
  cancelledReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentVersion {
  id: string;
  tenantId: string;
  documentId: string;
  versionNumber: number;
  letterheadSnapshotId: string;
  contentHtml: string;
  contentStructuredJson: any;
  renderedPdfUrl?: string;
  frozenSnapshotHash: string;
  changeSummary?: string;
  createdById: string;
  createdAt: string;
}

export interface DocumentSection {
  id: string;
  tenantId: string;
  documentId: string;
  sectionOrder: number;
  sectionType: SectionType;
  contentRaw?: string;
  formatting: SectionFormatting;
  pageNumber: number;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentTable {
  id: string;
  tenantId: string;
  documentId: string;
  sectionId?: string;
  tableOrder: number;
  tableTitle?: string;
  columnsCount: number;
  rowsCount: number;
  columnWidthsPercentage: number[];
  styling: TableStyling;
  headers: TableCell[];
  rows: TableCell[][];
  isQuotationFeeTable: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentAttachment {
  id: string;
  tenantId: string;
  documentId: string;
  fileName: string;
  fileUrl: string;
  fileType: string;
  fileSizeBytes: number;
  attachmentType: 'client_spec' | 'site_photo' | 'signed_agreement_scan' | 'proof_of_payment' | 'customer_inquiry' | 'other';
  uploadedById: string;
  createdAt: string;
}

export interface DocumentApprovalHistory {
  id: string;
  tenantId: string;
  documentId: string;
  actionType: DocumentAction;
  actorId: string;
  recipientDestination?: string;
  notes?: string;
  metadata?: any;
  createdAt: string;
}
