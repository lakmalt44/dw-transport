/**
 * DW Transport Pilot — Admin Web Application & Unified API Server
 * Gully Bowser & Wastewater Management System
 *
 * Supports dual storage modes via DW_STORAGE_MODE:
 * - "memory"   (Default Demo Mode) -> MemoryStorageAdapter
 * - "supabase" (Persistent Mode)   -> SupabaseStorageAdapter + Auth/RLS
 *
 * Security Invariants:
 * - SUPABASE_SERVICE_ROLE_KEY is NEVER exposed to browser or mobile clients.
 * - Unauthenticated operational API requests are rejected with 401 when DW_STORAGE_MODE=supabase.
 * - Cross-tenant header/parameter tampering is rejected with 403.
 */

const http = require('http');
const fs = require('fs');
const path = require('path');

const { loadEnvFiles, getDatabaseConfig, validateSupabaseConfig, ConfigurationError } = require('../../packages/database/src/env');
const { createBrowserClient, createUserClient } = require('../../packages/database/src/client');
const { DWOperationsService } = require('../../packages/database/src/operations-service');
const { isValidUuid } = require('../../packages/database/src/repositories');

// Load .env / .env.local from workspace root if present
loadEnvFiles(path.resolve(__dirname, '../..'));

const PORT = process.env.PORT || 3000;

let dbConfig;
let service = null;
let startupError = null;

try {
  dbConfig = getDatabaseConfig();
  service = new DWOperationsService({ config: dbConfig });
} catch (err) {
  startupError = err;
  dbConfig = { storageMode: (process.env.DW_STORAGE_MODE || 'memory').toLowerCase() };
  console.error(`[STARTUP CONFIG ERROR] ${err.message}`);
}

const MIME_TYPES = {
  '.html': 'text/html; charset=UTF-8',
  '.css': 'text/css; charset=UTF-8',
  '.js': 'application/javascript; charset=UTF-8',
  '.json': 'application/json; charset=UTF-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

function parseJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      if (!body) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch (err) {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=UTF-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Tenant-Id'
  });
  res.end(JSON.stringify(data));
}

function sendFile(res, filePath) {
  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=UTF-8' });
      res.end('File Not Found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': contentType,
      'Access-Control-Allow-Origin': '*'
    });
    res.end(content);
  });
}

function getBearerToken(req) {
  const auth = req.headers.authorization || '';
  if (auth.toLowerCase().startsWith('bearer ')) {
    return auth.slice(7).trim();
  }
  return null;
}

async function resolveUserContextFromToken(token, requestedTenantId) {
  validateSupabaseConfig(dbConfig, { requireServiceRole: false });
  const anonClient = createBrowserClient(dbConfig.supabaseUrl, dbConfig.supabaseAnonKey);
  const { data: userData, error: authErr } = await anonClient.auth.getUser(token);

  if (authErr || !userData || !userData.user) {
    const err = new Error('Invalid or expired authentication token.');
    err.statusCode = 401;
    err.code = 'UNAUTHORIZED';
    throw err;
  }

  const user = userData.user;
  const userClient = createUserClient(dbConfig.supabaseUrl, dbConfig.supabaseAnonKey, token);

  // Check active profile status per account revocation requirement
  const { data: profile, error: profErr } = await userClient
    .from('profiles')
    .select('id, email, full_name, calling_name, account_status')
    .eq('id', user.id)
    .maybeSingle();

  if (profErr) {
    const err = new Error(`Failed to verify caller profile: ${profErr.message}`);
    err.statusCode = 403;
    throw err;
  }

  if (profile && profile.account_status !== 'active') {
    const err = new Error(`Account status is "${profile.account_status}". Access denied.`);
    err.statusCode = 403;
    err.code = 'ACCOUNT_DEACTIVATED';
    throw err;
  }

  // Resolve tenant membership under user RLS
  const { data: memberships, error: memErr } = await userClient
    .from('tenant_memberships')
    .select('tenant_id, role_id, branch_id, is_default_tenant, is_active')
    .eq('user_id', user.id)
    .eq('is_active', true);

  if (memErr) {
    const err = new Error(`Failed to verify tenant membership: ${memErr.message}`);
    err.statusCode = 403;
    throw err;
  }

  if (!memberships || memberships.length === 0) {
    const err = new Error('No active tenant membership found for user.');
    err.statusCode = 403;
    err.code = 'TENANT_ISOLATION_VIOLATION';
    throw err;
  }

  let selectedMembership = memberships.find(m => m.is_default_tenant) || memberships[0];
  if (requestedTenantId) {
    if (!isValidUuid(requestedTenantId)) {
      const err = new Error('Invalid requested tenant ID format.');
      err.statusCode = 400;
      throw err;
    }
    const matched = memberships.find(m => m.tenant_id === requestedTenantId);
    if (!matched) {
      const err = new Error('Access denied: requested tenant does not match authenticated memberships.');
      err.statusCode = 403;
      err.code = 'TENANT_ISOLATION_VIOLATION';
      throw err;
    }
    selectedMembership = matched;
  }

  // Resolve role_key and employee_id safely
  const { data: roleRow } = await userClient
    .from('tenant_roles')
    .select('role_key, role_name')
    .eq('id', selectedMembership.role_id)
    .maybeSingle();

  const role = (roleRow && roleRow.role_key) || (user.app_metadata && user.app_metadata.role) || 'admin';

  const { data: empRow } = await userClient
    .from('employees')
    .select('id')
    .eq('tenant_id', selectedMembership.tenant_id)
    .eq('user_id', user.id)
    .maybeSingle();

  return {
    client: userClient,
    accessToken: token,
    userId: user.id,
    email: user.email || (profile && profile.email) || null,
    fullName: (profile && profile.full_name) || user.email || 'Operator',
    tenantId: selectedMembership.tenant_id,
    branchId: selectedMembership.branch_id || null,
    role,
    employeeId: empRow ? empRow.id : null
  };
}

function createRequestHandler(overrideService = null) {
  return async (req, res) => {
    const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = parsedUrl.pathname;
    const method = req.method;

    // Handle CORS Preflight
    if (method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Tenant-Id'
      });
      res.end();
      return;
    }

    const activeService = overrideService || service;
    const currentMode = activeService ? activeService.getStorageMode() : dbConfig.storageMode;

    try {
      // --- Public Health & Session Discovery ---
      if (pathname === '/api/health' && method === 'GET') {
        if (!activeService && startupError) {
          return sendJson(res, 503, {
            status: 'error',
            storageMode: currentMode,
            supabaseConfigured: false,
            code: startupError.code || 'CONFIGURATION_ERROR',
            error: startupError.message,
            timestamp: new Date().toISOString()
          });
        }
        return sendJson(res, 200, {
          status: 'ok',
          storageMode: currentMode,
          authRequired: currentMode === 'supabase',
          supabaseConfigured: currentMode === 'supabase',
          app: 'Gully Bowser & Wastewater Management System',
          tenant: 'DW Transport Pilot',
          timestamp: new Date().toISOString()
        });
      }

      if (pathname === '/api/auth/login' && method === 'POST') {
        if (currentMode === 'memory') {
          return sendJson(res, 200, {
            storageMode: 'memory',
            authRequired: false,
            user: {
              fullName: 'Suneth Bandara (Demo)',
              role: 'admin'
            }
          });
        }
        if (!activeService && startupError) {
          return sendJson(res, 503, { error: startupError.message, code: 'CONFIGURATION_ERROR' });
        }
        const body = await parseJsonBody(req);
        if (!body.email || !body.password) {
          return sendJson(res, 400, { error: 'Email and password are required.' });
        }

        const anonClient = createBrowserClient(dbConfig.supabaseUrl, dbConfig.supabaseAnonKey);
        const { data, error } = await anonClient.auth.signInWithPassword({
          email: body.email,
          password: body.password
        });

        if (error || !data || !data.session || !data.session.access_token) {
          return sendJson(res, 401, {
            error: (error && error.message) || 'Invalid credentials.'
          });
        }

        const ctx = await resolveUserContextFromToken(data.session.access_token, req.headers['x-tenant-id']);
        return sendJson(res, 200, {
          storageMode: 'supabase',
          accessToken: data.session.access_token,
          expiresIn: data.session.expires_in || 3600,
          user: {
            id: ctx.userId,
            email: ctx.email,
            fullName: ctx.fullName,
            role: ctx.role,
            tenantId: ctx.tenantId,
            employeeId: ctx.employeeId
          }
        });
      }

      if (pathname === '/api/auth/session' && method === 'GET') {
        if (currentMode === 'memory') {
          return sendJson(res, 200, {
            storageMode: 'memory',
            authRequired: false,
            authenticated: true,
            user: { fullName: 'Suneth Bandara (Demo)', role: 'admin' }
          });
        }
        const token = getBearerToken(req);
        if (!token) {
          return sendJson(res, 200, {
            storageMode: 'supabase',
            authRequired: true,
            authenticated: false
          });
        }
        const ctx = await resolveUserContextFromToken(token, req.headers['x-tenant-id']);
        return sendJson(res, 200, {
          storageMode: 'supabase',
          authRequired: true,
          authenticated: true,
          user: {
            id: ctx.userId,
            email: ctx.email,
            fullName: ctx.fullName,
            role: ctx.role,
            tenantId: ctx.tenantId,
            employeeId: ctx.employeeId
          }
        });
      }

      // --- Static Frontend Assets ---
      if (!pathname.startsWith('/api/')) {
        const safePath = path.normalize(pathname === '/' ? 'index.html' : pathname).replace(/^(\.\.(\/|\\|$))+/, '');
        const staticFilePath = path.join(__dirname, 'public', safePath);
        if (fs.existsSync(staticFilePath) && fs.statSync(staticFilePath).isFile()) {
          return sendFile(res, staticFilePath);
        }
        const indexHtml = path.join(__dirname, 'public', 'index.html');
        if (fs.existsSync(indexHtml)) {
          return sendFile(res, indexHtml);
        }
        return sendJson(res, 404, { error: 'Not Found' });
      }

      // --- Fail loudly if Supabase mode requested but unconfigured ---
      if (!activeService && startupError) {
        return sendJson(res, 503, {
          error: startupError.message,
          code: startupError.code || 'CONFIGURATION_ERROR'
        });
      }

      // --- Authenticate Operational API Requests in Supabase Mode ---
      let reqContext = {};
      if (currentMode === 'supabase') {
        const token = getBearerToken(req);
        if (!token) {
          return sendJson(res, 401, {
            error: 'Authentication required. Provide Authorization: Bearer <token>.',
            code: 'UNAUTHORIZED'
          });
        }
        const requestedTenant = req.headers['x-tenant-id'] || parsedUrl.searchParams.get('tenantId');
        reqContext = await resolveUserContextFromToken(token, requestedTenant);
      }

      // Helper to verify body tenantId cannot cross-tenant spoof
      const assertBodyTenantMatches = (body) => {
        if (currentMode === 'supabase' && body && body.tenantId && body.tenantId !== reqContext.tenantId) {
          const err = new Error('Cross-tenant request rejected.');
          err.statusCode = 403;
          err.code = 'TENANT_ISOLATION_VIOLATION';
          throw err;
        }
      };

      // --- Operational REST API Endpoints ---
      if (pathname === '/api/metrics' && method === 'GET') {
        return sendJson(res, 200, await activeService.getDashboardMetrics(reqContext));
      }

      if (pathname === '/api/drivers' && method === 'GET') {
        return sendJson(res, 200, await activeService.getDrivers(reqContext));
      }

      if (pathname === '/api/vehicles' && method === 'GET') {
        return sendJson(res, 200, await activeService.getVehicles(reqContext));
      }

      if (pathname === '/api/disposal-sites' && method === 'GET') {
        return sendJson(res, 200, await activeService.getDisposalSites(reqContext));
      }

      if (pathname === '/api/stock-tanks' && method === 'GET') {
        return sendJson(res, 200, await activeService.getStockTanks(reqContext));
      }

      // Customers
      if (pathname === '/api/customers' && method === 'GET') {
        const filters = {
          search: parsedUrl.searchParams.get('search') || undefined,
          customerType: parsedUrl.searchParams.get('customerType') || undefined
        };
        return sendJson(res, 200, await activeService.getCustomers(filters, reqContext));
      }
      if (pathname === '/api/customers' && method === 'POST') {
        const body = await parseJsonBody(req);
        assertBodyTenantMatches(body);
        const customer = await activeService.createCustomer(body, reqContext);
        return sendJson(res, 201, customer);
      }

      // Bookings
      if (pathname === '/api/bookings' && method === 'GET') {
        return sendJson(res, 200, await activeService.getBookings({}, reqContext));
      }
      if (pathname === '/api/bookings' && method === 'POST') {
        const body = await parseJsonBody(req);
        assertBodyTenantMatches(body);
        const booking = await activeService.createBooking(body, reqContext);
        return sendJson(res, 201, booking);
      }

      // Jobs
      if (pathname === '/api/jobs' && method === 'GET') {
        const driverId = parsedUrl.searchParams.get('driverId');
        if (driverId) {
          // If driver role in supabase mode, enforce self-only query
          if (currentMode === 'supabase' && ['driver', 'helper'].includes(reqContext.role) && reqContext.employeeId && driverId !== reqContext.employeeId) {
            return sendJson(res, 403, { error: 'Drivers may only query their own assigned jobs.', code: 'FORBIDDEN' });
          }
          return sendJson(res, 200, await activeService.getJobsByDriver(driverId, reqContext));
        }
        return sendJson(res, 200, await activeService.getJobs({}, reqContext));
      }
      if (pathname === '/api/jobs' && method === 'POST') {
        const body = await parseJsonBody(req);
        assertBodyTenantMatches(body);
        const job = await activeService.createJob(body, reqContext);
        return sendJson(res, 201, job);
      }
      if (pathname === '/api/jobs/assign' && method === 'POST') {
        const body = await parseJsonBody(req);
        assertBodyTenantMatches(body);
        if (currentMode === 'supabase' && ['driver', 'helper'].includes(reqContext.role)) {
          return sendJson(res, 403, { error: 'Drivers may not reassign jobs.', code: 'FORBIDDEN' });
        }
        const job = await activeService.assignJob(body.jobId, body, reqContext);
        return sendJson(res, 200, job);
      }
      if (pathname === '/api/jobs/transition' && method === 'POST') {
        const body = await parseJsonBody(req);
        assertBodyTenantMatches(body);
        const job = await activeService.transitionJobStage(body, reqContext);
        return sendJson(res, 200, job);
      }
      if (pathname === '/api/jobs/stages' && method === 'GET') {
        const jobId = parsedUrl.searchParams.get('jobId');
        if (!jobId) return sendJson(res, 400, { error: 'jobId query param required' });
        return sendJson(res, 200, await activeService.getJobStages(jobId, reqContext));
      }

      // Invoices
      if (pathname === '/api/invoices' && method === 'GET') {
        return sendJson(res, 200, await activeService.getInvoices(reqContext));
      }
      if (pathname === '/api/invoices/items' && method === 'GET') {
        const invoiceId = parsedUrl.searchParams.get('invoiceId');
        if (!invoiceId) return sendJson(res, 400, { error: 'invoiceId query param required' });
        return sendJson(res, 200, await activeService.getInvoiceItems(invoiceId, reqContext));
      }
      if (pathname === '/api/invoices/generate' && method === 'POST') {
        const body = await parseJsonBody(req);
        const invoice = await activeService.createInvoiceFromJob(body.jobId, body.ratePerLoadLkr, reqContext);
        return sendJson(res, 201, invoice);
      }

      // Payments
      if (pathname === '/api/payments' && method === 'GET') {
        return sendJson(res, 200, await activeService.getPayments(reqContext));
      }
      if (pathname === '/api/payments/allocations' && method === 'GET') {
        return sendJson(res, 200, await activeService.getPaymentAllocations({}, reqContext));
      }
      if (pathname === '/api/payments' && method === 'POST') {
        const body = await parseJsonBody(req);
        assertBodyTenantMatches(body);
        const payment = await activeService.recordPayment(body, reqContext);
        return sendJson(res, 201, payment);
      }

      // Cash Handovers
      if (pathname === '/api/handovers' && method === 'GET') {
        return sendJson(res, 200, await activeService.getCashHandovers(reqContext));
      }
      if (pathname === '/api/handovers' && method === 'POST') {
        const body = await parseJsonBody(req);
        const targetDriverId = body.driverId || reqContext.employeeId;
        const handover = await activeService.submitCashHandover(targetDriverId, body.amountLkr, body.shiftDate, {
          ...reqContext,
          clientRequestId: body.clientRequestId,
          notes: body.notes
        });
        return sendJson(res, 201, handover);
      }
      if (pathname === '/api/handovers/verify' && method === 'POST') {
        const body = await parseJsonBody(req);
        if (currentMode === 'supabase' && ['driver', 'helper'].includes(reqContext.role)) {
          return sendJson(res, 403, { error: 'Drivers cannot verify cash handovers.', code: 'FORBIDDEN' });
        }
        const verified = await activeService.verifyCashHandover(body.handoverId, reqContext);
        return sendJson(res, 200, verified);
      }

      // Driver Company Cash Balance & Salary Ledgers
      if (pathname === '/api/driver-cash-summary' && method === 'GET') {
        const driverId = parsedUrl.searchParams.get('driverId') || reqContext.employeeId;
        if (!driverId) return sendJson(res, 400, { error: 'driverId required' });
        return sendJson(res, 200, await activeService.getDriverCashSummary(driverId, reqContext));
      }
      if (pathname === '/api/salary-summary' && method === 'GET') {
        const driverId = parsedUrl.searchParams.get('driverId') || reqContext.employeeId;
        if (!driverId) return sendJson(res, 400, { error: 'driverId required' });
        return sendJson(res, 200, await activeService.getDriverSalarySummary(driverId, reqContext));
      }
      if (pathname === '/api/salary-transactions' && method === 'GET') {
        const driverId = parsedUrl.searchParams.get('driverId') || undefined;
        return sendJson(res, 200, await activeService.listSalaryTransactions({ driverId }, reqContext));
      }
      if (pathname === '/api/salary-transactions/pay' && method === 'POST') {
        const body = await parseJsonBody(req);
        if (currentMode === 'supabase' && ['driver', 'helper'].includes(reqContext.role)) {
          return sendJson(res, 403, { error: 'Drivers cannot mark salary transactions paid.', code: 'FORBIDDEN' });
        }
        return sendJson(res, 200, await activeService.markSalaryTransactionPaid(body.transactionId, reqContext));
      }

      // Pending Payment Reports & Job Feasibility / Cannot Do / Emergency Messages
      if (pathname === '/api/payments/pending-report' && method === 'POST') {
        const body = await parseJsonBody(req);
        assertBodyTenantMatches(body);
        return sendJson(res, 201, await activeService.reportPendingPayment(body, reqContext));
      }
      if (pathname === '/api/payments/pending-reports' && method === 'GET') {
        return sendJson(res, 200, await activeService.getPendingPaymentReports(reqContext));
      }
      if (pathname === '/api/jobs/confirm-feasibility' && method === 'POST') {
        const body = await parseJsonBody(req);
        return sendJson(res, 200, await activeService.confirmJobFeasibility(body.jobId, body, reqContext));
      }
      if (pathname === '/api/jobs/cannot-do' && method === 'POST') {
        const body = await parseJsonBody(req);
        return sendJson(res, 201, await activeService.submitCannotDoReport(body, reqContext));
      }
      if (pathname === '/api/jobs/cannot-do-reports' && method === 'GET') {
        return sendJson(res, 200, await activeService.getCannotDoReports(reqContext));
      }
      if (pathname === '/api/emergency-messages' && method === 'POST') {
        const body = await parseJsonBody(req);
        return sendJson(res, 201, await activeService.submitEmergencyMessage(body, reqContext));
      }
      if (pathname === '/api/emergency-messages' && method === 'GET') {
        return sendJson(res, 200, await activeService.getEmergencyMessages(reqContext));
      }

      // Disposal / Unloading & Government Plant Balance
      if (pathname === '/api/disposal-unloadings' && method === 'GET') {
        const driverId = parsedUrl.searchParams.get('driverId') || undefined;
        const destinationSiteId = parsedUrl.searchParams.get('destinationSiteId') || undefined;
        return sendJson(res, 200, await activeService.listDisposalUnloadings({ driverId, destinationSiteId }, reqContext));
      }
      if (pathname === '/api/disposal-unloadings' && method === 'POST') {
        const body = await parseJsonBody(req);
        assertBodyTenantMatches(body);
        return sendJson(res, 201, await activeService.recordDisposalUnloading(body, reqContext));
      }
      if (pathname === '/api/disposal-sites/government-balance' && method === 'GET') {
        const siteId = parsedUrl.searchParams.get('siteId');
        const currentUnloadLiters = Number(parsedUrl.searchParams.get('currentUnloadLiters') || '0');
        if (!siteId) return sendJson(res, 400, { error: 'siteId required' });
        return sendJson(res, 200, await activeService.getGovernmentPlantBalance(siteId, currentUnloadLiters, reqContext));
      }

      // Fuel Logs, Fuel Checks & Audit Logs
      if (pathname === '/api/fuel-logs' && method === 'GET') {
        return sendJson(res, 200, await activeService.getFuelLogs(reqContext));
      }
      if (pathname === '/api/fuel-logs' && method === 'POST') {
        const body = await parseJsonBody(req);
        assertBodyTenantMatches(body);
        const fuelLog = await activeService.recordFuelLog(body, reqContext);
        return sendJson(res, 201, fuelLog);
      }
      if (pathname === '/api/fuel-checks' && method === 'GET') {
        return sendJson(res, 200, await activeService.getFuelChecks(reqContext));
      }
      if (pathname === '/api/audit-logs' && method === 'GET') {
        return sendJson(res, 200, await activeService.getAuditLogs(null, reqContext));
      }

      // Reset Store (Demo mode only)
      if (pathname === '/api/reset' && method === 'POST') {
        if (currentMode === 'supabase') {
          return sendJson(res, 403, { error: 'Reset is disabled in persistent supabase mode.', code: 'FORBIDDEN' });
        }
        activeService.resetToSeed();
        return sendJson(res, 200, { message: 'Reset to clean pilot seed successful' });
      }

      return sendJson(res, 404, { error: 'API endpoint not found' });
    } catch (err) {
      const statusCode = err.statusCode || 500;
      return sendJson(res, statusCode, {
        error: err.message || 'Internal Server Error',
        code: err.code || 'INTERNAL_ERROR'
      });
    }
  };
}

function createServer(overrideService = null) {
  return http.createServer(createRequestHandler(overrideService));
}

if (require.main === module) {
  const server = createServer();
  server.listen(PORT, () => {
    console.log(`================================================================`);
    console.log(`Gully Bowser & Wastewater Management System — Admin Web Portal`);
    console.log(`Pilot Customer: DW Transport (Ja-Ela, Sri Lanka)`);
    console.log(`Storage Mode: ${(service ? service.getStorageMode() : dbConfig.storageMode).toUpperCase()}`);
    if (startupError) {
      console.error(`Status: CONFIGURATION ERROR - ${startupError.message}`);
    } else {
      console.log(`Server running at: http://localhost:${PORT}`);
      console.log(`API Health: http://localhost:${PORT}/api/health`);
    }
    console.log(`================================================================`);
  });
} else {
  // Preserve compatibility when imported by existing pilot-mvp-e2e.test.js or scripts
  if (!process.env.DW_NO_AUTO_LISTEN) {
    const server = createServer();
    server.listen(PORT, () => {
      console.log(`================================================================`);
      console.log(`Gully Bowser & Wastewater Management System — Admin Web Portal`);
      console.log(`Pilot Customer: DW Transport (Ja-Ela, Sri Lanka)`);
      console.log(`Server running at: http://localhost:${PORT}`);
      console.log(`API Health: http://localhost:${PORT}/api/health`);
      console.log(`================================================================`);
    });
  }
}

module.exports = {
  createServer,
  createRequestHandler
};
