/**
 * Document Lifecycle State Machine & Validator
 * Validates document status transitions, approval requirements, and safe delete compliance.
 */

const VALID_TRANSITIONS = {
  draft: ['pending_approval', 'approved', 'cancelled'],
  pending_approval: ['approved', 'rejected', 'draft'],
  approved: ['sent', 'cancelled', 'accepted', 'rejected'],
  sent: ['accepted', 'rejected', 'expired', 'cancelled'],
  accepted: ['archived'],
  rejected: ['archived', 'draft'],
  expired: ['archived'],
  cancelled: ['archived'],
  archived: []
};

function canTransitionStatus(currentStatus, targetStatus) {
  if (currentStatus === targetStatus) return true;
  const allowed = VALID_TRANSITIONS[currentStatus];
  return Boolean(allowed && allowed.includes(targetStatus));
}

function validateStatusTransition(document, targetStatus, actor = {}) {
  if (!document) {
    throw new Error('Document is required for status transition.');
  }

  const currentStatus = document.status || 'draft';

  if (!canTransitionStatus(currentStatus, targetStatus)) {
    throw new Error(
      `Illegal status transition: Document ${document.documentNumber} cannot move from '${currentStatus}' to '${targetStatus}'.`
    );
  }

  // Approval rules
  if (targetStatus === 'approved') {
    if (!actor.userId) {
      throw new Error('Approver user ID is required to approve a document.');
    }
    if (actor.role !== 'tenant_owner' && actor.role !== 'admin' && !actor.permissions?.includes('approve_documents')) {
      throw new Error(`User ${actor.userId} does not have authority to approve business documents.`);
    }
  }

  // Finalization checks: Approved/Sent documents require a letterhead
  if (['approved', 'sent'].includes(targetStatus)) {
    if (!document.letterheadId) {
      throw new Error(`Cannot transition document ${document.documentNumber} to '${targetStatus}' without a valid letterhead.`);
    }
  }

  return {
    valid: true,
    previousStatus: currentStatus,
    newStatus: targetStatus,
    timestamp: new Date().toISOString()
  };
}

function canSafeDeleteDocument(document) {
  if (!document) return { canDelete: false, reason: 'Document not found.' };

  if (document.status !== 'draft') {
    return {
      canDelete: false,
      reason: `Safe delete rejected: Document ${document.documentNumber} is in '${document.status}' status. Only unreferenced drafts may be deleted. Finalized documents must be cancelled or archived.`
    };
  }

  if (document.isConvertedToInvoice || document.convertedInvoiceId) {
    return {
      canDelete: false,
      reason: `Safe delete rejected: Document ${document.documentNumber} is linked to invoice ${document.convertedInvoiceId}.`
    };
  }

  return { canDelete: true, reason: 'Draft document has no active dependencies and can be safely removed.' };
}

module.exports = {
  VALID_TRANSITIONS,
  canTransitionStatus,
  validateStatusTransition,
  canSafeDeleteDocument
};
