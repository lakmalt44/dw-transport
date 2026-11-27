/**
 * DW Transport Pilot — Supabase Persistent Integration, Persistence, Sync & Security Test Suite
 *
 * Tests:
 * A. Configuration validation & connection error handling (plus explicit NOT RUN status if no live Supabase env)
 * B. Full 12-table CRUD via SupabaseStorageAdapter & persistent repositories (against local disk-backed PostgREST test double)
 * C. Multi-process Node.js server restart persistence test (kill child process #1, boot child process #2, verify data survived)
 * D. Cross-application sync across Admin Web, Driver Mobile, and Admin Mobile
 * E. Security invariants: 401 unauthenticated rejection, cross-tenant 403 block, driver privilege checks, zero service-role key exposure
 */

const assert = require('assert');
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

const { loadEnvFiles, getDatabaseConfig, validateSupabaseConfig, ConfigurationError } = require('../../database/src/env');
const { createAdminClient, createUserClient, createBrowserClient, testSupabaseConnection } = require('../../database/src/client');
const { DWOperationsService } = require('../../database/src/operations-service');

console.log('===============================================================');
console.log('DW Transport — Supabase Integration, Persistence & Security Tests');
console.log('===============================================================\n');

// Deterministic test-only non-production UUIDs (valid RFC 4122 hex format)
const TENANT_DW_ID = '11111111-1111-4111-8111-111111111101';
const TENANT_OTHER_ID = '22222222-2222-4222-8222-222222222202';

const ADMIN_USER_ID = 'aaaa0001-1111-4111-8111-111111111101';
const DRIVER_USER_ID = 'aaaa0002-1111-4111-8111-111111111102';
const DRIVER_EMP_ID = 'bbbb0001-1111-4111-8111-111111111101';
const VEHICLE_1_ID = 'cccc0001-1111-4111-8111-111111111101';
const DISPOSAL_1_ID = 'dddd0001-1111-4111-8111-111111111101';
const TANK_1_ID = 'eeee0001-1111-4111-8111-111111111101';
const ROLE_ADMIN_ID = '99990001-1111-4111-8111-111111111101';
const ROLE_DRIVER_ID = '99990002-1111-4111-8111-111111111102';

const TEST_ANON_KEY = 'test-anon-key-not-a-secret';
const TEST_SERVICE_KEY = 'test-service-role-key-server-only';
const TEST_PUBLISHABLE_KEY = 'sb_publishable_dw_pilot_test_public_12345';
const TEST_SECRET_KEY = 'sb_secret_dw_pilot_test_server_67890';
const ADMIN_TOKEN = 'jwt-token-admin-dw';
const DRIVER_TOKEN = 'jwt-token-driver-dw';

/**
 * Local Disk-Backed PostgREST + GoTrue Auth Protocol Test Server.
 * Persists every table row to a JSON backing file so child server restarts
 * cleanly simulate PostgreSQL persistence over real HTTP REST/Auth APIs.
 */
function startPersistentPostgrestTestServer(dbFilePath) {
  const initialState = {
    tenants: [
      { id: TENANT_DW_ID, business_name: 'DW Transport', contact_email: 'admin@dwtransport.lk', is_pilot_tenant: true, is_active: true },
      { id: TENANT_OTHER_ID, business_name: 'Other Hauler Co', contact_email: 'ops@other.lk', is_pilot_tenant: false, is_active: true }
    ],
    profiles: [
      { id: ADMIN_USER_ID, email: 'admin@dw.test', full_name: 'Suneth Bandara', calling_name: 'Suneth', account_status: 'active' },
      { id: DRIVER_USER_ID, email: 'kamal@dw.test', full_name: 'Kamal Perera', calling_name: 'Kamal', account_status: 'active' }
    ],
    tenant_roles: [
      { id: ROLE_ADMIN_ID, tenant_id: TENANT_DW_ID, role_key: 'admin', role_name: 'Operations Manager' },
      { id: ROLE_DRIVER_ID, tenant_id: TENANT_DW_ID, role_key: 'driver', role_name: 'Bowser Driver' }
    ],
    tenant_memberships: [
      { id: '99991111-1111-4111-8111-111111111101', tenant_id: TENANT_DW_ID, user_id: ADMIN_USER_ID, role_id: ROLE_ADMIN_ID, branch_id: null, is_default_tenant: true, is_active: true },
      { id: '99992222-1111-4111-8111-111111111102', tenant_id: TENANT_DW_ID, user_id: DRIVER_USER_ID, role_id: ROLE_DRIVER_ID, branch_id: null, is_default_tenant: true, is_active: true }
    ],
    employees: [
      {
        id: DRIVER_EMP_ID, tenant_id: TENANT_DW_ID, user_id: DRIVER_USER_ID,
        employee_number: 'EMP-001', full_name: 'Kamal Chaminda Perera', calling_name: 'Kamal Perera',
        nic_number: '198500000001', designation: 'Bowser Driver', employment_status: 'active',
        account_status: 'active', phone_primary: '+94772345678', driving_license_number: 'B-TEST-01',
        joined_date: '2026-01-01', assigned_vehicle_id: VEHICLE_1_ID
      }
    ],
    vehicles: [
      {
        id: VEHICLE_1_ID, tenant_id: TENANT_DW_ID, registration_number: 'WP-DAF-7821',
        vehicle_type: 'gully_bowser', make: 'Isuzu', model: 'Forward 5000L',
        tank_capacity_liters: 5000, fuel_type: 'diesel', current_odometer_km: 48250,
        assigned_driver_id: DRIVER_EMP_ID, customer_turn_salary_rate_lkr: 1000,
        stock_tank_turn_salary_rate_lkr: 500, is_operational: true, is_active: true
      }
    ],
    disposal_sites: [
      {
        id: DISPOSAL_1_ID, tenant_id: TENANT_DW_ID, site_code: 'WDB-RADDOLUGAMA',
        name: 'Water Board Plant Raddolugama', site_type: 'municipal_plant',
        location_address: 'Raddolugama', charge_basis: 'per_trip', standard_fee_lkr: 1500, is_active: true
      }
    ],
    stock_tanks: [
      {
        id: TANK_1_ID, tenant_id: TENANT_DW_ID, tank_code: 'TANK-01', tank_name: 'Yard Holding Tank A',
        location: 'Ja-Ela', max_capacity_liters: 20000, current_volume_liters: 4500, is_active: true
      }
    ],
    customers: [],
    bookings: [],
    jobs: [],
    job_stages: [],
    invoices: [],
    invoice_items: [],
    payments: [],
    payment_allocations: [],
    cash_handovers: [],
    fuel_logs: [],
    audit_logs: []
  };

  if (!fs.existsSync(dbFilePath)) {
    fs.writeFileSync(dbFilePath, JSON.stringify(initialState, null, 2), 'utf8');
  }

  const readDb = () => JSON.parse(fs.readFileSync(dbFilePath, 'utf8'));
  const writeDb = (db) => fs.writeFileSync(dbFilePath, JSON.stringify(db, null, 2), 'utf8');

  function getAuthRole(req) {
    const authHeader = req.headers.authorization || '';
    const auth = authHeader.replace(/^Bearer\s+/i, '');
    const apiKey = req.headers.apikey || '';

    if (auth === ADMIN_TOKEN) return { role: 'admin', userId: ADMIN_USER_ID, employeeId: null, tenantId: TENANT_DW_ID };
    if (auth === DRIVER_TOKEN) return { role: 'driver', userId: DRIVER_USER_ID, employeeId: DRIVER_EMP_ID, tenantId: TENANT_DW_ID };

    // Both @supabase/supabase-js v2.119+ (apikey + Bearer key) and SupabaseRestClient (apikey only) are valid against Supabase API Gateway
    if (auth === TEST_SERVICE_KEY || (apiKey === TEST_SECRET_KEY && (!authHeader || auth === TEST_SECRET_KEY))) {
      return { role: 'service_role', userId: null };
    }
    if (apiKey === TEST_PUBLISHABLE_KEY && (!authHeader || auth === TEST_PUBLISHABLE_KEY)) {
      return { role: 'anon', userId: null };
    }
    return null;
  }

  function applyFilters(rows, searchParams) {
    let result = [...rows];
    for (const [k, v] of searchParams.entries()) {
      if (['select', 'order', 'limit', 'on_conflict'].includes(k)) continue;
      if (k === 'or') {
        const inner = v.slice(1, -1);
        const parts = inner.split(',');
        result = result.filter(row => parts.some(p => {
          const [col, op, val] = p.split('.');
          if (op === 'ilike') {
            const needle = val.replace(/%/g, '').toLowerCase();
            return String(row[col] || '').toLowerCase().includes(needle);
          }
          return false;
        }));
      } else if (v.startsWith('eq.')) {
        const target = v.slice(3);
        result = result.filter(r => String(r[k]) === String(target));
      } else if (v.startsWith('neq.')) {
        const target = v.slice(4);
        result = result.filter(r => String(r[k]) !== String(target));
      }
    }
    const order = searchParams.get('order');
    if (order) {
      const [col, dir] = order.split('.');
      result.sort((a, b) => {
        if (a[col] === b[col]) return 0;
        return (a[col] > b[col] ? 1 : -1) * (dir === 'desc' ? -1 : 1);
      });
    }
    const limit = searchParams.get('limit');
    if (limit) result = result.slice(0, Number(limit));
    return result;
  }

  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    let body = '';
    req.on('data', c => { body += c; });
    req.on('end', () => {
      const send = (code, payload) => {
        res.writeHead(code, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(payload));
      };

      // GoTrue Auth Endpoints
      if (url.pathname === '/auth/v1/token' && req.method === 'POST') {
        const parsed = body ? JSON.parse(body) : {};
        const expiresAt = Math.floor(Date.now() / 1000) + 3600;
        if (parsed.email === 'admin@dw.test' && parsed.password === 'correct-pass') {
          return send(200, {
            access_token: ADMIN_TOKEN,
            refresh_token: 'refresh-admin-dw',
            token_type: 'bearer',
            expires_in: 3600,
            expires_at: expiresAt,
            user: { id: ADMIN_USER_ID, aud: 'authenticated', role: 'authenticated', email: 'admin@dw.test' }
          });
        }
        if (parsed.email === 'kamal@dw.test' && parsed.password === 'correct-pass') {
          return send(200, {
            access_token: DRIVER_TOKEN,
            refresh_token: 'refresh-driver-dw',
            token_type: 'bearer',
            expires_in: 3600,
            expires_at: expiresAt,
            user: { id: DRIVER_USER_ID, aud: 'authenticated', role: 'authenticated', email: 'kamal@dw.test' }
          });
        }
        return send(400, { error_description: 'Invalid login credentials' });
      }

      if (url.pathname === '/auth/v1/user' && req.method === 'GET') {
        const ctx = getAuthRole(req);
        if (!ctx || !ctx.userId) return send(401, { message: 'Invalid JWT' });
        const db = readDb();
        const prof = db.profiles.find(p => p.id === ctx.userId);
        return send(200, { id: ctx.userId, aud: 'authenticated', role: 'authenticated', email: prof ? prof.email : '' });
      }

      // PostgREST /rest/v1/<table>
      if (url.pathname.startsWith('/rest/v1/')) {
        const ctx = getAuthRole(req);
        if (!ctx) return send(401, { message: 'JWT required' });

        const table = decodeURIComponent(url.pathname.replace('/rest/v1/', ''));
        const db = readDb();
        if (!db[table]) return send(404, { message: `Table ${table} not found` });

        // Simulate RLS behavior for unauthenticated publishable/anon callers
        if (ctx.role === 'anon') {
          return req.method === 'GET'
            ? send(200, [])
            : send(403, { code: '42501', message: 'SECURITY_VIOLATION: RLS blocks anonymous writes' });
        }

        // Simulate RLS Driver Financial Blindness & Handover Approval lock
        if (ctx.role === 'driver') {
          if (table === 'invoices' || table === 'invoice_items' || table === 'payment_allocations') {
            if (req.method !== 'GET') return send(403, { code: '42501', message: 'SECURITY_VIOLATION: Driver cannot mutate invoices' });
            return send(200, []);
          }
          if (table === 'cash_handovers' && req.method === 'PATCH') {
            return send(403, { code: '42501', message: 'SECURITY_VIOLATION: Driver cannot verify cash handover' });
          }
        }

        if (req.method === 'GET') {
          let rows = db[table];
          // Enforce tenant RLS for authenticated users
          if (ctx.role !== 'service_role') {
            rows = rows.filter(r => !r.tenant_id || r.tenant_id === ctx.tenantId);
          }
          const filtered = applyFilters(rows, url.searchParams);
          if (req.headers.accept === 'application/vnd.pgrst.object+json') {
            return send(200, filtered[0] || null);
          }
          return send(200, filtered);
        }

        if (req.method === 'POST') {
          const parsed = body ? JSON.parse(body) : {};
          const items = Array.isArray(parsed) ? parsed : [parsed];
          const inserted = items.map(item => {
            const row = {
              id: item.id || crypto.randomUUID(),
              created_at: item.created_at || new Date().toISOString(),
              updated_at: item.updated_at || new Date().toISOString(),
              ...item
            };
            // Simulate PostgreSQL generated columns
            if (table === 'invoices') {
              row.outstanding_balance_lkr = Number(row.total_amount_lkr || 0) - Number(row.paid_amount_lkr || 0);
            }
            if (table === 'payments') {
              row.unallocated_amount_lkr = Number(row.amount_lkr || 0) - Number(row.allocated_amount_lkr || 0);
            }
            if (table === 'jobs') {
              row.total_km_run = row.odometer_end_km && row.odometer_start_km ? row.odometer_end_km - row.odometer_start_km : null;
            }
            // Enforce tenant RLS insert check
            if (ctx.role !== 'service_role' && row.tenant_id && row.tenant_id !== ctx.tenantId) {
              throw Object.assign(new Error('SECURITY_VIOLATION: Cross-tenant insert blocked'), { code: '42501', status: 403 });
            }
            return row;
          });
          db[table].push(...inserted);
          writeDb(db);
          return send(201, req.headers.accept === 'application/vnd.pgrst.object+json' ? inserted[0] : inserted);
        }

        if (req.method === 'PATCH') {
          const parsed = body ? JSON.parse(body) : {};
          if (table === 'jobs' && ctx.role === 'driver') {
            if ('driver_salary_turn_credited' in parsed || 'customer_turn_salary_rate_lkr' in parsed) {
              return send(403, { code: '42501', message: 'SECURITY_VIOLATION: Driver cannot modify salary/turn rate fields' });
            }
          }
          const matched = applyFilters(db[table], url.searchParams);
          const updated = [];
          for (const row of matched) {
            if (ctx.role !== 'service_role' && row.tenant_id && row.tenant_id !== ctx.tenantId) {
              return send(403, { code: '42501', message: 'SECURITY_VIOLATION: Cross-tenant update blocked' });
            }
            Object.assign(row, parsed);
            if (table === 'invoices') {
              row.outstanding_balance_lkr = Number(row.total_amount_lkr || 0) - Number(row.paid_amount_lkr || 0);
            }
            if (table === 'payments') {
              row.unallocated_amount_lkr = Number(row.amount_lkr || 0) - Number(row.allocated_amount_lkr || 0);
            }
            updated.push(row);
          }
          writeDb(db);
          return send(200, req.headers.accept === 'application/vnd.pgrst.object+json' ? updated[0] : updated);
        }
      }

      send(404, { message: 'Not Found' });
    });
  });

  return new Promise(resolve => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port, url: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function httpJson(port, reqPath, method = 'GET', body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: '127.0.0.1',
      port,
      path: reqPath,
      method,
      headers: { 'Content-Type': 'application/json', ...headers }
    }, res => {
      let raw = '';
      res.on('data', c => raw += c);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: raw ? JSON.parse(raw) : null });
        } catch {
          resolve({ status: res.statusCode, raw });
        }
      });
    });
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

async function waitForServer(port, timeoutMs = 6000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await httpJson(port, '/api/health');
      if (res.status === 200 || res.status === 503) return res;
    } catch {}
    await new Promise(r => setTimeout(r, 150));
  }
  throw new Error(`Server on port ${port} did not become ready within ${timeoutMs}ms`);
}

async function runTests() {
  const scratchDbFile = path.join(__dirname, `.tmp-postgrest-${Date.now()}.json`);
  let mockPg = null;
  const spawnedChildren = [];

  try {
    // =========================================================================
    // A. CONNECTION & CONFIGURATION TESTS
    // =========================================================================
    console.log('>>> [Section A] Configuration & Connection Validation Tests');

    // A1. Default memory mode preserves demo
    const memSvc = new DWOperationsService({ storageMode: 'memory' });
    assert.strictEqual(memSvc.getStorageMode(), 'memory');
    assert(memSvc.getCustomers().length >= 4, 'Memory mode preserves demo customers');
    console.log('[PASS] A1: DW_STORAGE_MODE=memory preserves existing Demo dataset');

    // A2. Missing config fails loudly without silent fallback to memory
    assert.throws(() => {
      new DWOperationsService({
        storageMode: 'supabase',
        config: { storageMode: 'supabase', supabaseUrl: '', supabaseAnonKey: '', supabaseServiceRoleKey: '' }
      });
    }, ConfigurationError, 'Must throw ConfigurationError when Supabase URL/key missing');
    console.log('[PASS] A2: DW_STORAGE_MODE=supabase throws explicit ConfigurationError when keys missing (no silent fallback)');

    // A3. Placeholder config values rejected & modern sb_publishable_ / sb_secret_ keys validated
    assert.throws(() => {
      validateSupabaseConfig({
        storageMode: 'supabase',
        supabaseUrl: 'http://localhost:54321',
        supabaseAnonKey: 'eyJhbGci.example_anon_key_for_client_app'
      });
    }, ConfigurationError, 'Must reject placeholder anon keys');

    for (const badCfg of [
      { storageMode: 'supabase', supabaseUrl: 'https://your-project-ref.supabase.co', supabaseAnonKey: TEST_PUBLISHABLE_KEY },
      { storageMode: 'supabase', supabaseUrl: 'https://demo.supabase.co', supabaseAnonKey: 'sb_publishable_your_publishable_key_here' },
      { storageMode: 'supabase', supabaseUrl: 'https://demo.supabase.co', supabaseAnonKey: TEST_PUBLISHABLE_KEY, supabaseServiceRoleKey: 'sb_secret_your_secret_key' }
    ]) {
      assert.throws(() => {
        validateSupabaseConfig(badCfg, { requireServiceRole: Boolean(badCfg.supabaseServiceRoleKey) });
      }, ConfigurationError, 'Must reject placeholder URL / opaque key templates');
    }

    assert.throws(() => {
      validateSupabaseConfig({
        storageMode: 'supabase',
        supabaseUrl: 'https://demo.supabase.co',
        supabaseAnonKey: TEST_SECRET_KEY
      });
    }, (err) => err instanceof ConfigurationError && err.code === 'SECURITY_VIOLATION',
    'Must block sb_secret_ key placed in SUPABASE_ANON_KEY');

    assert.throws(() => {
      validateSupabaseConfig({
        storageMode: 'supabase',
        supabaseUrl: 'https://demo.supabase.co',
        supabaseAnonKey: TEST_PUBLISHABLE_KEY,
        supabaseServiceRoleKey: TEST_PUBLISHABLE_KEY
      });
    }, ConfigurationError, 'Must reject sb_publishable_ key placed in SUPABASE_SERVICE_ROLE_KEY');

    const aliasCfg = getDatabaseConfig({
      DW_STORAGE_MODE: 'supabase',
      SUPABASE_URL: 'https://demo.supabase.co',
      SUPABASE_PUBLISHABLE_KEY: TEST_PUBLISHABLE_KEY,
      SUPABASE_SECRET_KEY: TEST_SECRET_KEY
    });
    assert.strictEqual(validateSupabaseConfig(aliasCfg, { requireServiceRole: true }), true);
    console.log('[PASS] A3: Placeholder URLs/keys rejected; sb_publishable_ / sb_secret_ keys & key-role guards verified');

    // A4. Live Supabase Connection Check (marked NOT RUN if no live credentials)
    loadEnvFiles(path.resolve(__dirname, '../../..'));
    const liveCfg = getDatabaseConfig(process.env);
    let hasLiveEnv = false;
    try {
      hasLiveEnv = liveCfg.supabaseUrl && liveCfg.supabaseAnonKey && validateSupabaseConfig(liveCfg);
    } catch {
      hasLiveEnv = false;
    }
    if (!hasLiveEnv) {
      console.log('[NOT RUN] A4: Live Supabase Cloud/Local connection test skipped — SUPABASE_URL / SUPABASE_ANON_KEY not set in environment');
    } else {
      const conn = await testSupabaseConnection();
      assert(conn.ok, `Live Supabase connection failed: ${conn.message}`);
      console.log('[PASS] A4: Connected to live Supabase instance');
    }

    // Start local disk-backed PostgREST/Auth HTTP server for full E2E adapter/server/restart testing
    mockPg = await startPersistentPostgrestTestServer(scratchDbFile);
    console.log(`[INFO] Started local disk-backed PostgREST test server on ${mockPg.url}`);

    // A5. Valid connection against PostgREST endpoint (legacy key, opaque sb_secret_ key, opaque sb_publishable_ key, and user JWT + sb_publishable_)
    const adminClient = createAdminClient(mockPg.url, TEST_SERVICE_KEY);
    const pgHealth = await testSupabaseConnection(adminClient);
    assert.strictEqual(pgHealth.ok, true);

    const secretHealth = await testSupabaseConnection(createAdminClient(mockPg.url, TEST_SECRET_KEY));
    assert.strictEqual(secretHealth.ok, true, 'sb_secret_ key must authenticate cleanly via apikey header');

    const publishableHealth = await testSupabaseConnection(createBrowserClient(mockPg.url, TEST_PUBLISHABLE_KEY));
    assert.strictEqual(publishableHealth.ok, true, 'sb_publishable_ key must work via apikey header without Authorization JWT');

    const userWithPublishableHealth = await testSupabaseConnection(createUserClient(mockPg.url, TEST_PUBLISHABLE_KEY, ADMIN_TOKEN));
    assert.strictEqual(userWithPublishableHealth.ok, true, 'sb_publishable_ + user JWT must authenticate cleanly');
    console.log('[PASS] A5: PostgREST HTTP client connection checks succeed (legacy, sb_secret_, sb_publishable_, and user JWT)');

    // A6. Invalid credentials rejected with 401
    const badClient = createAdminClient(mockPg.url, 'wrong-invalid-key');
    const badHealth = await testSupabaseConnection(badClient);
    assert.strictEqual(badHealth.ok, false);
    assert.strictEqual(badHealth.status, 401);
    console.log('[PASS] A6: Invalid Supabase credentials return structured 401 failure (never silent success)');

    // =========================================================================
    // B. PERSISTENT CRUD OPERATIONS (ADAPTER & 12 TABLES)
    // =========================================================================
    console.log('\n>>> [Section B] Persistent Repository CRUD Tests (via PostgREST HTTP)');

    const adminUserClient = createUserClient(mockPg.url, TEST_ANON_KEY, ADMIN_TOKEN);
    const adminCtx = { client: adminUserClient, tenantId: TENANT_DW_ID, userId: ADMIN_USER_ID, role: 'admin' };
    const sbService = new DWOperationsService({
      storageMode: 'supabase',
      config: { storageMode: 'supabase', supabaseUrl: mockPg.url, supabaseAnonKey: TEST_ANON_KEY, tenantId: TENANT_DW_ID }
    });

    const cust = await sbService.createCustomer({
      name: 'Ja-Ela Rubber Works',
      customerType: 'industrial',
      primaryPhone: '+94771119988',
      serviceAddress: '55 Ekala Road, Ja-Ela',
      city: 'Ja-Ela',
      district: 'Gampaha',
      paymentTermsDays: 14
    }, adminCtx);
    assert(cust.id && cust.customerCode === 'CUST-001');
    const fetchedCust = await sbService.getCustomerById(cust.id, adminCtx);
    assert.strictEqual(fetchedCust.name, 'Ja-Ela Rubber Works');
    console.log('[PASS] B1: Customers CRUD (create + retrieve)');

    const booking = await sbService.createBooking({
      customerId: cust.id,
      serviceAddress: cust.serviceAddress,
      city: 'Ja-Ela',
      district: 'Gampaha',
      assignedVehicleId: VEHICLE_1_ID,
      assignedDriverId: DRIVER_EMP_ID
    }, adminCtx);
    assert(booking.id && booking.bookingNumber.startsWith('BK-'));
    console.log('[PASS] B2: Bookings CRUD');

    const job = await sbService.createJob({
      customerId: cust.id,
      vehicleId: VEHICLE_1_ID,
      driverId: DRIVER_EMP_ID,
      bookingId: booking.id,
      disposalSiteId: DISPOSAL_1_ID
    }, adminCtx);
    assert.strictEqual(job.serviceStatus, 'scheduled');
    const initialStages = await sbService.getJobStages(job.id, adminCtx);
    assert.strictEqual(initialStages.length, 1);
    console.log('[PASS] B3: Jobs & initial Job Stage persisted');

    await sbService.transitionJobStage({
      jobId: job.id,
      newStatus: 'completed',
      odometerKm: 48275,
      litersPumped: 5000,
      loadsCompleted: 1,
      postSuctionPhotoUrl: 'https://example.com/photo.jpg'
    }, adminCtx);
    const updatedJob = await sbService.getJobById(job.id, adminCtx);
    assert.strictEqual(updatedJob.serviceStatus, 'completed');
    assert.strictEqual(updatedJob.driverSalaryTurnCredited, true);
    console.log('[PASS] B4: Job status transition, odometer update, and stage history persisted');

    const invoice = await sbService.createInvoiceFromJob(job.id, 19000, adminCtx);
    assert.strictEqual(invoice.totalAmountLkr, 19000);
    const invItems = await sbService.getInvoiceItems(invoice.id, adminCtx);
    assert.strictEqual(invItems.length, 1);
    console.log('[PASS] B5: Invoice & Invoice Items created and persisted');

    const payment = await sbService.recordPayment({
      customerId: cust.id,
      invoiceId: invoice.id,
      amountLkr: 19000,
      paymentMethod: 'cash'
    }, adminCtx);
    assert.strictEqual(payment.allocatedAmountLkr, 19000);
    const paidInv = await sbService.getInvoiceById(invoice.id, adminCtx);
    assert.strictEqual(paidInv.paymentStatus, 'paid');
    const allocs = await sbService.getPaymentAllocations({ paymentId: payment.id }, adminCtx);
    assert.strictEqual(allocs.length, 1);
    console.log('[PASS] B6: Payment recorded, allocated to invoice, and customer debt cleared');

    const fuel = await sbService.recordFuelLog({
      vehicleId: VEHICLE_1_ID,
      driverId: DRIVER_EMP_ID,
      litersFilled: 35,
      costPerLiterLkr: 320,
      totalCostLkr: 11200,
      currentOdometerKm: 48280,
      fuelStationName: 'Ceypetco Ekala'
    }, adminCtx);
    assert.strictEqual(fuel.totalCostLkr, 11200);
    console.log('[PASS] B7: Fuel log persisted');

    // =========================================================================
    // C. SERVER RESTART PERSISTENCE + D. CROSS-APPLICATION SYNC (CHILD SERVERS)
    // =========================================================================
    console.log('\n>>> [Section C & D] Process Restart Persistence & Cross-App Sync Tests');

    const serverScript = path.resolve(__dirname, '../../../apps/admin-web/server.js');
    const port1 = 3191;
    const child1Env = {
      ...process.env,
      PORT: String(port1),
      DW_STORAGE_MODE: 'supabase',
      DW_TENANT_ID: TENANT_DW_ID,
      SUPABASE_URL: mockPg.url,
      SUPABASE_ANON_KEY: TEST_ANON_KEY,
      SUPABASE_PUBLISHABLE_KEY: TEST_ANON_KEY,
      SUPABASE_SERVICE_ROLE_KEY: '', // Intentionally omitted to verify server runs via user JWT + RLS!
      SUPABASE_SECRET_KEY: ''
    };

    const child1 = spawn(process.execPath, [serverScript], { env: child1Env, stdio: 'pipe' });
    spawnedChildren.push(child1);
    await waitForServer(port1);

    // Login as Admin (Admin Web) & Driver (Driver Mobile)
    const adminLogin = await httpJson(port1, '/api/auth/login', 'POST', { email: 'admin@dw.test', password: 'correct-pass' });
    assert.strictEqual(adminLogin.status, 200);
    const adminJwt = adminLogin.data.accessToken;

    const driverLogin = await httpJson(port1, '/api/auth/login', 'POST', { email: 'kamal@dw.test', password: 'correct-pass' });
    assert.strictEqual(driverLogin.status, 200);
    const driverJwt = driverLogin.data.accessToken;

    // Step C1: Admin Web creates a new customer and job
    const webCust = await httpJson(port1, '/api/customers', 'POST', {
      name: 'Negombo Fisheries Corp',
      customerType: 'commercial',
      primaryPhone: '+94312233445',
      serviceAddress: 'Harbour Road, Negombo',
      city: 'Negombo',
      district: 'Gampaha'
    }, { Authorization: `Bearer ${adminJwt}` });
    assert.strictEqual(webCust.status, 201);

    const webJob = await httpJson(port1, '/api/jobs', 'POST', {
      customerId: webCust.data.id,
      vehicleId: VEHICLE_1_ID,
      driverId: DRIVER_EMP_ID,
      disposalSiteId: DISPOSAL_1_ID,
      notes: 'Dispatch note test'
    }, { Authorization: `Bearer ${adminJwt}` });
    assert.strictEqual(webJob.status, 201);

    const assignCheck = await httpJson(port1, '/api/jobs/assign', 'POST', {
      jobId: webJob.data.id,
      driverId: DRIVER_EMP_ID,
      vehicleId: VEHICLE_1_ID,
      notes: 'Verified assignment note'
    }, { Authorization: `Bearer ${adminJwt}` });
    assert.strictEqual(assignCheck.status, 200);
    console.log(`[PASS] C1/D1: Admin Web Server #1 created Customer (${webCust.data.name}) & Job (${webJob.data.jobNumber})`);

    // Step D2: Driver Mobile fetches assigned job
    const drvJobs = await httpJson(port1, `/api/jobs?driverId=${DRIVER_EMP_ID}`, 'GET', null, { Authorization: `Bearer ${driverJwt}` });
    assert.strictEqual(drvJobs.status, 200);
    assert(drvJobs.data.some(j => j.id === webJob.data.id), 'Driver Mobile must receive dispatched job');

    // Step D3: Driver Mobile updates job status + submits handover
    const drvTransition = await httpJson(port1, '/api/jobs/transition', 'POST', {
      jobId: webJob.data.id,
      newStatus: 'en_route',
      odometerKm: 48290,
      notes: 'Accepted by driver'
    }, { Authorization: `Bearer ${driverJwt}` });
    assert.strictEqual(drvTransition.status, 200);
    assert.strictEqual(drvTransition.data.serviceStatus, 'en_route');
    assert.strictEqual(drvTransition.data.notes, 'Accepted by driver');

    const drvAssignForbidden = await httpJson(port1, '/api/jobs/assign', 'POST', {
      jobId: webJob.data.id,
      driverId: DRIVER_EMP_ID,
      vehicleId: VEHICLE_1_ID
    }, { Authorization: `Bearer ${driverJwt}` });
    assert.strictEqual(drvAssignForbidden.status, 403, 'Driver must not be allowed to reassign jobs');

    const drvHandover = await httpJson(port1, '/api/handovers', 'POST', {
      driverId: DRIVER_EMP_ID,
      amountLkr: 19000,
      shiftDate: '2026-11-25'
    }, { Authorization: `Bearer ${driverJwt}` });
    assert.strictEqual(drvHandover.status, 201);
    console.log('[PASS] D2/D3: Driver Mobile fetched job, updated status to en_route, and submitted cash handover');

    // Step D4: Admin Mobile approves handover
    const admVerify = await httpJson(port1, '/api/handovers/verify', 'POST', {
      handoverId: drvHandover.data.id
    }, { Authorization: `Bearer ${adminJwt}` });
    assert.strictEqual(admVerify.status, 200);
    assert.strictEqual(admVerify.data.verificationStatus, 'verified');
    console.log('[PASS] D4: Admin Mobile approved handover -> verified');

    // Step C2: KILL Node.js Server Process #1 completely!
    child1.kill('SIGKILL');
    await new Promise(r => setTimeout(r, 300));
    console.log('[INFO] Killed Node.js Server Process #1 cleanly');

    // Step C3: START BRAND NEW Node.js Server Process #2 (fresh memory!)
    const port2 = 3192;
    const child2 = spawn(process.execPath, [serverScript], {
      env: { ...child1Env, PORT: String(port2) },
      stdio: 'pipe'
    });
    spawnedChildren.push(child2);
    await waitForServer(port2);

    // Step C4: Retrieve Customer, Job, and Approved Handover from Process #2
    const postRestartCust = await httpJson(port2, '/api/customers', 'GET', null, { Authorization: `Bearer ${adminJwt}` });
    assert.strictEqual(postRestartCust.status, 200);
    assert(postRestartCust.data.some(c => c.id === webCust.data.id), 'Customer must survive server restart!');

    const postRestartJobs = await httpJson(port2, '/api/jobs', 'GET', null, { Authorization: `Bearer ${adminJwt}` });
    assert.strictEqual(postRestartJobs.status, 200);
    const survivedJob = postRestartJobs.data.find(j => j.id === webJob.data.id);
    assert(survivedJob && survivedJob.serviceStatus === 'en_route', 'Job & status update must survive server restart!');

    const postRestartHandovers = await httpJson(port2, '/api/handovers', 'GET', null, { Authorization: `Bearer ${adminJwt}` });
    assert.strictEqual(postRestartHandovers.status, 200);
    const survivedHandover = postRestartHandovers.data.find(h => h.id === drvHandover.data.id);
    assert(survivedHandover && survivedHandover.verificationStatus === 'verified', 'Verified handover must survive server restart!');
    console.log('[PASS] C2: Customer, Job status, and Verified Cash Handover survived full Node.js process restart (verified via local disk-backed PostgREST test server)');

    // =========================================================================
    // E. SECURITY & ACCESS CONTROL TESTS
    // =========================================================================
    console.log('\n>>> [Section E] Security, Tenant Isolation & Secret Non-Exposure Tests');

    // E1. Unauthenticated requests rejected with 401
    for (const ep of ['/api/customers', '/api/jobs', '/api/invoices', '/api/handovers', '/api/metrics']) {
      const unauthRes = await httpJson(port2, ep, 'GET');
      assert.strictEqual(unauthRes.status, 401, `Endpoint ${ep} must reject unauthenticated requests with 401`);
    }
    console.log('[PASS] E1: Operational API endpoints reject unauthenticated callers with HTTP 401');

    // E2. Cross-tenant isolation check
    const crossTenant = await httpJson(port2, '/api/customers', 'GET', null, {
      Authorization: `Bearer ${adminJwt}`,
      'X-Tenant-Id': TENANT_OTHER_ID
    });
    assert.strictEqual(crossTenant.status, 403, 'Cross-tenant header must be rejected with 403');
    console.log('[PASS] E2: Cross-tenant X-Tenant-Id spoofing rejected with HTTP 403');

    // E3. Driver RLS & Trigger Security checks
    const drvVerifyAttempt = await httpJson(port2, '/api/handovers/verify', 'POST', {
      handoverId: drvHandover.data.id
    }, { Authorization: `Bearer ${driverJwt}` });
    assert.strictEqual(drvVerifyAttempt.status, 403, 'Driver must be blocked from verifying cash handovers');

    const drvCompleteAttempt = await httpJson(port2, '/api/jobs/transition', 'POST', {
      jobId: webJob.data.id,
      newStatus: 'completed',
      litersPumped: 5000
    }, { Authorization: `Bearer ${driverJwt}` });
    assert.strictEqual(drvCompleteAttempt.status, 200, 'Driver job completion succeeds without tampering financial salary fields');
    assert.strictEqual(drvCompleteAttempt.data.driverSalaryTurnCredited, false, 'Driver completion must NOT self-credit salary turn flag');
    console.log('[PASS] E3: Driver cannot approve handovers (403) and cannot self-credit turn salary');

    // E4. Service role key non-exposure scan across client bundles & public responses
    const clientPaths = [
      path.resolve(__dirname, '../../../apps/admin-web/public/index.html'),
      path.resolve(__dirname, '../../../apps/admin-web/public/app.js'),
      path.resolve(__dirname, '../../../apps/driver-mobile/public/index.html'),
      path.resolve(__dirname, '../../../apps/driver-mobile/App.js'),
      path.resolve(__dirname, '../../../apps/admin-mobile/public/index.html'),
      path.resolve(__dirname, '../../../apps/admin-mobile/App.js')
    ];
    for (const fPath of clientPaths) {
      const content = fs.readFileSync(fPath, 'utf8');
      assert(
        !content.includes('SERVICE_ROLE') && !content.includes('SUPABASE_SECRET_KEY') && !content.includes('sb_secret_'),
        `Forbidden secret/service-role key reference found in client file: ${fPath}`
      );
    }
    const healthPayloadStr = JSON.stringify(await httpJson(port2, '/api/health'));
    assert(
      !healthPayloadStr.includes(TEST_ANON_KEY) &&
      !healthPayloadStr.includes(TEST_PUBLISHABLE_KEY) &&
      !healthPayloadStr.includes('SERVICE_ROLE') &&
      !healthPayloadStr.includes('sb_secret_'),
      'Health API must not leak keys'
    );

    // E5. Admin client browser guard & opaque sb_* client guards
    global.window = {};
    assert.throws(() => {
      createAdminClient(mockPg.url, TEST_SERVICE_KEY);
    }, /FATAL SECURITY VIOLATION/, 'createAdminClient must throw in browser window');
    delete global.window;

    assert.throws(() => {
      createBrowserClient(mockPg.url, TEST_SECRET_KEY);
    }, /FATAL SECURITY VIOLATION/, 'createBrowserClient must reject sb_secret_ keys');

    assert.throws(() => {
      createUserClient(mockPg.url, TEST_SECRET_KEY, ADMIN_TOKEN);
    }, /FATAL SECURITY VIOLATION/, 'createUserClient must reject sb_secret_ as public key');

    assert.throws(() => {
      createUserClient(mockPg.url, TEST_PUBLISHABLE_KEY, TEST_SECRET_KEY);
    }, /SECURITY_VIOLATION/, 'createUserClient must reject opaque sb_* key as user JWT accessToken');

    assert.throws(() => {
      createAdminClient(mockPg.url, TEST_PUBLISHABLE_KEY);
    }, /Invalid admin key/, 'createAdminClient must reject sb_publishable_ keys');

    console.log('[PASS] E4/E5: Zero service-role/secret key exposure in browser/mobile code and opaque key guards verified');

    console.log('\n===============================================================');
    console.log('SUPABASE INTEGRATION TEST SUMMARY:');
    console.log('  - Config / Adapter / PostgREST Double / Restart / Sync / Security: PASS');
    console.log(`  - Live Remote/Local Supabase Cloud Instance Test: ${hasLiveEnv ? 'PASS' : 'NOT RUN (no live credentials configured)'}`);
    console.log('===============================================================');
  } finally {
    for (const c of spawnedChildren) {
      try { c.kill('SIGKILL'); } catch {}
    }
    if (mockPg && mockPg.server) {
      mockPg.server.close();
    }
    if (fs.existsSync(scratchDbFile)) {
      fs.unlinkSync(scratchDbFile);
    }
  }
}

runTests().catch(err => {
  console.error('\n[FAIL] Integration suite failed:', err);
  process.exit(1);
});
