/**
 * Administrative Account Security & Session Revocation Service
 * Gully Bowser & Wastewater Management System
 */

import { SupabaseClient } from '@supabase/supabase-js';
import { AccountDeactivatedError } from './errors';

export interface BlockAccountOptions {
  tenantId: string;
  employeeId: string;
  authUserId?: string | null;
  actorUserId: string;
  reason: string;
  ipAddress?: string;
}

export interface SecurityEventRecord {
  tenant_id: string;
  employee_id: string;
  auth_user_id?: string | null;
  event_type: string;
  performed_by_user_id: string;
  reason: string;
  ip_address?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Server-Side Administrative Account Blocking.
 * 1. Bans the user in Supabase Auth (invalidating future refresh & sessions).
 * 2. Updates `profiles.account_status = 'blocked'`.
 * 3. Updates `employees.is_blocked = true` and `employees.account_status = 'blocked'`.
 * 4. Logs immutable event in `employee_account_security_events`.
 */
export async function executeServerAccountBlock(
  adminClient: SupabaseClient,
  options: BlockAccountOptions
): Promise<{ success: boolean; securityEventId?: string }> {
  const { tenantId, employeeId, authUserId, actorUserId, reason, ipAddress } = options;

  if (!reason || reason.trim() === '') {
    throw new Error('Mandatory reason is required to block an employee login account.');
  }

  const now = new Date().toISOString();

  // 1. Supabase Auth Admin: Ban user so refresh tokens and future logins fail
  if (authUserId) {
    try {
      // 876,000 hours = 100 years ban in Supabase GoTrue
      await adminClient.auth.admin.updateUserById(authUserId, {
        ban_duration: '876000h',
        user_metadata: { account_status: 'blocked', blocked_at: now }
      });
    } catch (authErr) {
      console.warn(`[Security] Supabase Auth ban warning for user ${authUserId}:`, authErr);
    }

    // 2. Update profiles table
    await adminClient
      .from('profiles')
      .update({
        account_status: 'blocked',
        updated_at: now
      })
      .eq('id', authUserId);
  }

  // 3. Update employees table (Master record preserved, status updated)
  await adminClient
    .from('employees')
    .update({
      is_blocked: true,
      blocked_at: now,
      blocked_by_user_id: actorUserId,
      blocked_reason: reason.trim(),
      account_status: 'blocked',
      updated_at: now
    })
    .eq('id', employeeId)
    .eq('tenant_id', tenantId);

  // 4. Log immutable security event
  const { data: eventData, error: eventError } = await adminClient
    .from('employee_account_security_events')
    .insert({
      tenant_id: tenantId,
      employee_id: employeeId,
      auth_user_id: authUserId || null,
      event_type: 'account_blocked',
      performed_by_user_id: actorUserId,
      reason: reason.trim(),
      ip_address: ipAddress || null,
      metadata: { sessionRevocationTriggered: true, timestamp: now }
    })
    .select('id')
    .single();

  if (eventError) {
    console.error('[Security] Failed to write security event:', eventError);
  }

  return {
    success: true,
    securityEventId: eventData?.id
  };
}

/**
 * Validates request caller live status against database profiles.
 * Rejects deactivated users even if their JWT access token has not yet expired.
 */
export async function verifyLiveCallerAccountStatus(
  client: SupabaseClient,
  userId: string
): Promise<void> {
  const { data: profile, error } = await client
    .from('profiles')
    .select('account_status')
    .eq('id', userId)
    .single();

  if (error || !profile) {
    throw new AccountDeactivatedError('Authentication error: User profile not found.');
  }

  if (profile.account_status !== 'active') {
    throw new AccountDeactivatedError(
      `Your account status is '${profile.account_status}'. Access is revoked.`
    );
  }
}
