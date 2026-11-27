const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { execFileSync } = require('child_process');
const { parse } = require('libpg-query');

const MIGRATIONS_DIR = path.resolve(__dirname, '../../../supabase/migrations');
const MIGRATION_023_PATH = path.join(MIGRATIONS_DIR, '20261124000023_tenant_registration_and_invitations.sql');

console.log('================================================================');
console.log('DEEP VALIDATION & INVARIANT AUDIT SUITE FOR MIGRATION 023 (CONSOLIDATED MASTER)');
console.log('================================================================\n');

const sql023 = fs.readFileSync(MIGRATION_023_PATH, 'utf8');

// Test Result Registry
const testResults = [];
const seenTestIds = new Set();

function recordTest(id, category, name, status, details) {
  if (seenTestIds.has(id)) {
    throw new Error(`CRITICAL DUPLICATE TEST DETECTED: Test ${id} recorded multiple times!`);
  }
  seenTestIds.add(id);
  testResults.push({ id, category, name, status, details });
  const statusLabel = status === 'PASS' ? '[PASS]' : status === 'BLOCKED' ? '[BLOCKED]' : '[FAIL]';
  console.log(`${statusLabel} (${id}) ${name}`);
  if (details) console.log(`       ${details}`);
}

// -----------------------------------------------------------------------------
// TEST 0: Independent Node.js V8 Syntax Check
// -----------------------------------------------------------------------------
function testJsSyntax() {
  try {
    // Run external Node process to verify this script's syntax independently
    execFileSync(process.execPath, ['--check', __filename], { stdio: 'pipe' });
    recordTest('T00', 'JavaScript Syntax', 'CommonJS Syntax & Node.js V8 Execution', 'PASS',
      `Script independently validated by Node.js V8 engine with --check exiting with code 0 (${process.version}).`);
  } catch (err) {
    recordTest('T00', 'JavaScript Syntax', 'CommonJS Syntax & Node.js V8 Execution', 'FAIL',
      `Independent node --check failed: ${err.message}`);
    throw err;
  }
}

// -----------------------------------------------------------------------------
// TEST 1: Top-Level PostgreSQL AST Syntax Parsing (libpg-query)
// -----------------------------------------------------------------------------
async function testAstParsing() {
  try {
    const result = await parse(sql023);
    assert(result.stmts && result.stmts.length > 0, 'No statements parsed in Migration 023');
    recordTest('T01', 'SQL Parsing', 'Top-Level AST Syntax Parsing', 'PASS', 
      `Parsed ${result.stmts.length} top-level PostgreSQL statements cleanly with libpg-query.`);
    return result;
  } catch (err) {
    recordTest('T01', 'SQL Parsing', 'Top-Level AST Syntax Parsing', 'FAIL', err.message);
    throw err;
  }
}

// -----------------------------------------------------------------------------
// TEST 2: Schema Column vs INSERT Value-Count Parity Audit (SQL-Aware AST Parsing)
// -----------------------------------------------------------------------------
function extractInsertStatementsSqlAware(text) {
  const inserts = [];
  let i = 0;
  const n = text.length;
  let currentLine = 1;

  while (i < n) {
    const ch = text[i];

    if (ch === '\n') {
      currentLine++;
      i++;
      continue;
    }

    // Skip single-line comments: -- ... \n
    if (ch === '-' && text[i + 1] === '-') {
      i += 2;
      while (i < n && text[i] !== '\n') i++;
      continue;
    }

    // Skip nested block comments: /* ... */
    if (ch === '/' && text[i + 1] === '*') {
      let depth = 1;
      i += 2;
      while (i < n && depth > 0) {
        if (text[i] === '\n') currentLine++;
        if (text[i] === '/' && text[i + 1] === '*') {
          depth++;
          i += 2;
        } else if (text[i] === '*' && text[i + 1] === '/') {
          depth--;
          i += 2;
        } else {
          i++;
        }
      }
      continue;
    }

    // Identify start of an INSERT INTO statement
    if (text.substring(i, i + 11).toUpperCase() === 'INSERT INTO' &&
        (i === 0 || /[\s;]/.test(text[i - 1]))) {
      const startLine = currentLine;
      const startPos = i;

      // Scan until terminating semicolon outside string literals and comments
      while (i < n) {
        const c = text[i];
        if (c === '\n') {
          currentLine++;
          i++;
          continue;
        }

        // Inner single-line comment
        if (c === '-' && text[i + 1] === '-') {
          i += 2;
          while (i < n && text[i] !== '\n') i++;
          continue;
        }

        // Inner nested block comment
        if (c === '/' && text[i + 1] === '*') {
          let innerDepth = 1;
          i += 2;
          while (i < n && innerDepth > 0) {
            if (text[i] === '\n') currentLine++;
            if (text[i] === '/' && text[i + 1] === '*') {
              innerDepth++;
              i += 2;
            } else if (text[i] === '*' && text[i + 1] === '/') {
              innerDepth--;
              i += 2;
            } else {
              i++;
            }
          }
          continue;
        }

        // Inner single-quoted string literal '...'
        if (c === "'") {
          i++;
          while (i < n) {
            if (text[i] === '\n') currentLine++;
            if (text[i] === "'") {
              if (text[i + 1] === "'") {
                i += 2; // escaped quote
              } else {
                i++; // closing quote
                break;
              }
            } else {
              i++;
            }
          }
          continue;
        }

        // Inner double-quoted identifier "..."
        if (c === '"') {
          i++;
          while (i < n) {
            if (text[i] === '\n') currentLine++;
            if (text[i] === '"') {
              if (text[i + 1] === '"') {
                i += 2; // escaped double quote
              } else {
                i++; // closing double quote
                break;
              }
            } else {
              i++;
            }
          }
          continue;
        }

        // Statement terminating semicolon
        if (c === ';') {
          i++;
          const rawSql = text.substring(startPos, i).trim();
          inserts.push({
            lineNumber: startLine,
            rawSql
          });
          break;
        }

        i++;
      }
      continue;
    }

    // Skip string literals outside INSERT statements
    if (ch === "'") {
      i++;
      while (i < n) {
        if (text[i] === '\n') currentLine++;
        if (text[i] === "'") {
          if (text[i + 1] === "'") {
            i += 2;
          } else {
            i++;
            break;
          }
        } else {
          i++;
        }
      }
      continue;
    }

    // Skip double-quoted identifiers outside INSERT statements
    if (ch === '"') {
      i++;
      while (i < n) {
        if (text[i] === '\n') currentLine++;
        if (text[i] === '"') {
          if (text[i + 1] === '"') {
            i += 2;
          } else {
            i++;
            break;
          }
        } else {
          i++;
        }
      }
      continue;
    }

    i++;
  }

  return inserts;
}

async function validateSingleInsert(stmtItem, index) {
  const tableMatch = stmtItem.rawSql.match(/INSERT INTO\s+([^\s(]+)/i);
  const tableName = tableMatch ? tableMatch[1] : 'unknown';

  // Safe normalization: Only remove 'INTO variable' inside RETURNING ... INTO clause without corrupting SQL
  const normalizedSql = stmtItem.rawSql.replace(/(\bRETURNING\s+[\s\S]+?)\s+INTO\s+[a-zA-Z0-9_]+/gi, '$1');

  const ast = await parse(normalizedSql);
  assert(
    ast && ast.stmts && ast.stmts[0] && ast.stmts[0].stmt && ast.stmts[0].stmt.InsertStmt,
    `Line ${stmtItem.lineNumber}: Statement for ${tableName} did not parse into an InsertStmt AST node`
  );

  const insertStmt = ast.stmts[0].stmt.InsertStmt;
  const cols = insertStmt.cols ? insertStmt.cols.map(c => c.ResTarget.name) : [];
  assert(cols.length > 0, `Line ${stmtItem.lineNumber}: ${tableName} has no explicit target columns`);

  let dataSummary = '';

  if (insertStmt.selectStmt && insertStmt.selectStmt.SelectStmt) {
    const selectStmt = insertStmt.selectStmt.SelectStmt;

    if (selectStmt.valuesLists) {
      // INSERT INTO ... VALUES (...)
      const rowCount = selectStmt.valuesLists.length;
      const firstRowValCount = selectStmt.valuesLists[0].List.items.length;

      for (let r = 0; r < rowCount; r++) {
        const row = selectStmt.valuesLists[r];
        const valCount = row.List && row.List.items ? row.List.items.length : 0;
        assert.strictEqual(
          valCount,
          cols.length,
          `Line ${stmtItem.lineNumber}: ${tableName} [row ${r + 1}] column count (${cols.length}) does not match value count (${valCount})`
        );
      }
      dataSummary = `${rowCount} row(s), ${firstRowValCount} values/row`;
    } else if (selectStmt.targetList) {
      // INSERT INTO ... SELECT ...
      const targetListCount = selectStmt.targetList.length;
      assert.strictEqual(
        targetListCount,
        cols.length,
        `Line ${stmtItem.lineNumber}: ${tableName} [SELECT] column count (${cols.length}) does not match select output expressions (${targetListCount})`
      );
      dataSummary = `SELECT query yielding ${targetListCount} expressions`;
    } else {
      throw new Error(`Line ${stmtItem.lineNumber}: ${tableName} has unsupported InsertStmt structure (no valuesLists or targetList)`);
    }
  } else {
    throw new Error(`Line ${stmtItem.lineNumber}: ${tableName} is missing selectStmt in AST`);
  }

  const logLine = `     [#${String(index + 1).padStart(2, '0')}] Line ${String(stmtItem.lineNumber).padStart(4, ' ')}: ${tableName.padEnd(38, ' ')} Cols: ${String(cols.length).padStart(2, ' ')} | Data: ${dataSummary}`;
  console.log(logLine);
  return { tableName, colsCount: cols.length, dataSummary };
}

async function testInsertColumnValueCounts() {
  try {
    const extractedInserts = extractInsertStatementsSqlAware(sql023);
    assert.strictEqual(
      extractedInserts.length,
      21,
      `Expected exactly 21 textual INSERT statements in Migration 023, found ${extractedInserts.length}`
    );

    let verifiedCount = 0;
    const validationResults = [];
    for (let i = 0; i < extractedInserts.length; i++) {
      const res = await validateSingleInsert(extractedInserts[i], i);
      validationResults.push(res);
      verifiedCount++;
    }

    assert.strictEqual(verifiedCount, 21, `Expected 21 validated INSERT statements, validated ${verifiedCount}`);

    // Verify exact expected table distribution across the 21 textual INSERT statements
    const tableCounts = {};
    for (const r of validationResults) {
      tableCounts[r.tableName] = (tableCounts[r.tableName] || 0) + 1;
    }

    assert.strictEqual(tableCounts['public.subscription_plans'], 1, 'Expected 1 public.subscription_plans INSERT');
    assert.strictEqual(tableCounts['public.subscription_plan_features'], 1, 'Expected 1 public.subscription_plan_features INSERT');
    assert.strictEqual(tableCounts['public.permission_definitions'], 1, 'Expected 1 public.permission_definitions INSERT');
    assert.strictEqual(tableCounts['private.invitation_acceptance_context'], 1, 'Expected 1 private.invitation_acceptance_context INSERT');
    assert.strictEqual(tableCounts['public.tenants'], 1, 'Expected 1 public.tenants INSERT');
    assert.strictEqual(tableCounts['public.tenant_roles'], 9, 'Expected 9 public.tenant_roles INSERTs');
    assert.strictEqual(tableCounts['public.profiles'], 1, 'Expected 1 public.profiles INSERT');
    assert.strictEqual(tableCounts['public.tenant_memberships'], 2, 'Expected 2 public.tenant_memberships INSERTs');
    assert.strictEqual(tableCounts['public.business_profile'], 1, 'Expected 1 public.business_profile INSERT');
    assert.strictEqual(tableCounts['public.tenant_subscriptions'], 1, 'Expected 1 public.tenant_subscriptions INSERT');
    assert.strictEqual(tableCounts['public.platform_audit_logs'], 2, 'Expected 2 public.platform_audit_logs INSERTs');

    recordTest(
      'T02',
      'SQL Parsing',
      'Exact Column-to-Value Count Parity',
      'PASS',
      `All ${verifiedCount} textual INSERT statements validated via genuine PostgreSQL AST parsing with 100% column/value count parity.`
    );
  } catch (err) {
    recordTest('T02', 'SQL Parsing', 'Exact Column-to-Value Count Parity', 'FAIL', err.message);
    throw err;
  }
}

// -----------------------------------------------------------------------------
// TEST 3: Zero Duplicate Declarations Audit
// -----------------------------------------------------------------------------
function testNoDuplicates() {
  try {
    const policyMatches = sql023.match(/CREATE POLICY (\w+) ON/g) || [];
    const policyNames = policyMatches.map(m => m.replace('CREATE POLICY ', '').replace(' ON', ''));
    const uniquePolicies = new Set(policyNames);
    assert.strictEqual(policyNames.length, uniquePolicies.size, 'Duplicate policy declaration detected!');

    const triggerMatches = sql023.match(/CREATE TRIGGER (\w+)/g) || [];
    const triggerNames = triggerMatches.map(m => m.replace('CREATE TRIGGER ', ''));
    const uniqueTriggers = new Set(triggerNames);
    assert.strictEqual(triggerNames.length, uniqueTriggers.size, 'Duplicate trigger declaration detected!');

    const funcMatches = sql023.match(/CREATE OR REPLACE FUNCTION ([^(]+)\(/g) || [];
    const funcNames = funcMatches.map(m => m.replace('CREATE OR REPLACE FUNCTION ', '').replace('(', '').trim());
    const uniqueFuncs = new Set(funcNames);
    assert.strictEqual(funcNames.length, uniqueFuncs.size, 'Duplicate function declaration detected!');

    recordTest('T03', 'Trigger Structure', 'Zero Duplicate Declarations', 'PASS',
      `Verified ${policyNames.length} policies, ${triggerNames.length} trigger, and ${funcNames.length} functions with zero duplicate declarations.`);
  } catch (err) {
    recordTest('T03', 'Trigger Structure', 'Zero Duplicate Declarations', 'FAIL', err.message);
    throw err;
  }
}

// -----------------------------------------------------------------------------
// TEST 4: Subscription Plan Active-Flags Invariant
// -----------------------------------------------------------------------------
function testSubscriptionPlansInvariant() {
  try {
    const plansBlock = sql023.match(/INSERT INTO public\.subscription_plans\s*\([^)]+\)\s*VALUES\s*([^;]+);/s);
    assert(plansBlock, 'Could not extract subscription_plans VALUES block');
    const valuesText = plansBlock[1];

    assert(valuesText.includes("('Pilot', 0.00, 10, 20, 3, 5120, TRUE)"), "Pilot tier must be TRUE with 0.00 fee");
    assert(valuesText.includes("('Silver', 0.00, 2, 5, 1, 1024, FALSE)"), "Silver tier must be FALSE with 0.00 placeholder");
    assert(valuesText.includes("('Gold', 0.00, 10, 20, 3, 10240, FALSE)"), "Gold tier must be FALSE with 0.00 placeholder");
    assert(valuesText.includes("('Premium', 0.00, 50, 100, 10, 51200, FALSE)"), "Premium tier must be FALSE with 0.00 placeholder");

    recordTest('T04', 'SQL Parsing', 'Subscription Plan Tier Flags', 'PASS',
      'Pilot tier is active (TRUE); commercial tiers are inactive (FALSE) with 0.00 fee.');
  } catch (err) {
    recordTest('T04', 'SQL Parsing', 'Subscription Plan Tier Flags', 'FAIL', err.message);
    throw err;
  }
}

// -----------------------------------------------------------------------------
// TEST 5: SECURITY DEFINER Fixed Search-Path Audit (Independent AST Extraction)
// -----------------------------------------------------------------------------
function testSecurityDefinerSearchPath(ast) {
  try {
    assert(ast && ast.stmts, 'AST missing statements array');
    const funcStmts = ast.stmts
      .filter(s => s.stmt && s.stmt.CreateFunctionStmt)
      .map(s => s.stmt.CreateFunctionStmt);
    assert.strictEqual(funcStmts.length, 8, `Expected exactly 8 CreateFunctionStmt in AST, found ${funcStmts.length}`);

    funcStmts.forEach((cf) => {
      const funcName = cf.funcname.map(n => n.String.sval).join('.');

      // 1. Identify if function is declared SECURITY DEFINER
      const secElem = cf.options.find(o => o.DefElem && o.DefElem.defname === 'security');
      const isSecurityDefiner = secElem && secElem.DefElem.arg && secElem.DefElem.arg.Boolean && secElem.DefElem.arg.Boolean.boolval === true;
      assert(isSecurityDefiner, `Function ${funcName} must be declared SECURITY DEFINER in its AST definition`);

      // 2. Verify THIS specific function's AST node contains the required SET search_path clause
      const setElem = cf.options.find(o => o.DefElem && o.DefElem.defname === 'set');
      assert(setElem, `Function ${funcName} is SECURITY DEFINER but missing SET clause in its own AST definition`);

      const varSet = setElem.DefElem.arg && setElem.DefElem.arg.VariableSetStmt;
      assert(varSet, `Function ${funcName} SET clause did not parse to VariableSetStmt`);
      assert.strictEqual(varSet.name, 'search_path', `Function ${funcName} SET variable must be search_path`);

      const searchPathArgs = varSet.args.map(a => a.A_Const && a.A_Const.sval ? a.A_Const.sval.sval : null);
      assert.deepStrictEqual(searchPathArgs, ['pg_catalog', 'pg_temp'],
        `Function ${funcName} search_path must be exactly ['pg_catalog', 'pg_temp'], got ${JSON.stringify(searchPathArgs)}`);
    });

    recordTest('T05', 'Authorization Context', 'SECURITY DEFINER Safe search_path', 'PASS',
      'All 8 SECURITY DEFINER functions independently verified in AST with fixed search_path = pg_catalog, pg_temp.');
  } catch (err) {
    recordTest('T05', 'Authorization Context', 'SECURITY DEFINER Safe search_path', 'FAIL', err.message);
    throw err;
  }
}

// -----------------------------------------------------------------------------
// TEST 6: Least-Privilege Grants & Table Permissions Audit
// -----------------------------------------------------------------------------
function testGrants() {
  try {
    // 1. Check public.provision_tenant_from_registration grants
    assert(sql023.includes('REVOKE ALL ON FUNCTION public.provision_tenant_from_registration(UUID, VARCHAR) FROM PUBLIC;'));
    assert(sql023.includes('REVOKE ALL ON FUNCTION public.provision_tenant_from_registration(UUID, VARCHAR) FROM anon;'));
    assert(sql023.includes('REVOKE ALL ON FUNCTION public.provision_tenant_from_registration(UUID, VARCHAR) FROM authenticated;'));
    assert(sql023.includes('GRANT EXECUTE ON FUNCTION public.provision_tenant_from_registration(UUID, VARCHAR) TO service_role;'));

    // 2. Check accept_tenant_invitation grants
    assert(sql023.includes('REVOKE ALL ON FUNCTION public.accept_tenant_invitation(VARCHAR) FROM PUBLIC;'));
    assert(sql023.includes('REVOKE ALL ON FUNCTION public.accept_tenant_invitation(VARCHAR) FROM anon;'));
    assert(sql023.includes('GRANT EXECUTE ON FUNCTION public.accept_tenant_invitation(VARCHAR) TO authenticated;'));

    // 3. Check private.invitation_acceptance_context table permissions
    assert(sql023.includes('REVOKE ALL ON TABLE private.invitation_acceptance_context FROM PUBLIC;'));
    assert(sql023.includes('REVOKE ALL ON TABLE private.invitation_acceptance_context FROM anon;'));
    assert(sql023.includes('REVOKE ALL ON TABLE private.invitation_acceptance_context FROM authenticated;'));
    assert(sql023.includes('GRANT ALL ON TABLE private.invitation_acceptance_context TO postgres;'));
    assert(sql023.includes('GRANT ALL ON TABLE private.invitation_acceptance_context TO service_role;'));

    // 4. Check private authorization helper permissions
    assert(sql023.includes('REVOKE ALL ON FUNCTION private.authorize_invitation_acceptance(UUID, UUID) FROM PUBLIC;'));
    assert(sql023.includes('REVOKE ALL ON FUNCTION private.authorize_invitation_acceptance(UUID, UUID) FROM anon;'));
    assert(sql023.includes('REVOKE ALL ON FUNCTION private.authorize_invitation_acceptance(UUID, UUID) FROM authenticated;'));
    assert(sql023.includes('GRANT EXECUTE ON FUNCTION private.authorize_invitation_acceptance(UUID, UUID) TO postgres;'));
    assert(sql023.includes('GRANT EXECUTE ON FUNCTION private.authorize_invitation_acceptance(UUID, UUID) TO service_role;'));

    assert(sql023.includes('REVOKE ALL ON FUNCTION private.validate_and_consume_invitation_acceptance(UUID, UUID) FROM PUBLIC;'));
    assert(sql023.includes('REVOKE ALL ON FUNCTION private.validate_and_consume_invitation_acceptance(UUID, UUID) FROM anon;'));
    assert(sql023.includes('REVOKE ALL ON FUNCTION private.validate_and_consume_invitation_acceptance(UUID, UUID) FROM authenticated;'));
    assert(sql023.includes('GRANT EXECUTE ON FUNCTION private.validate_and_consume_invitation_acceptance(UUID, UUID) TO postgres;'));
    assert(sql023.includes('GRANT EXECUTE ON FUNCTION private.validate_and_consume_invitation_acceptance(UUID, UUID) TO service_role;'));

    recordTest('T06', 'Authorization Context', 'Least-Privilege Grants & Revokes', 'PASS',
      'Table and function permissions strictly isolate private context from PUBLIC, anon, and authenticated.');
  } catch (err) {
    recordTest('T06', 'Authorization Context', 'Least-Privilege Grants & Revokes', 'FAIL', err.message);
    throw err;
  }
}

// -----------------------------------------------------------------------------
// TEST 7: Explicit Schema Qualification for pgcrypto digest()
// -----------------------------------------------------------------------------
function testDigestQualification() {
  try {
    const digestMatches = sql023.match(/([^\s]+digest\([^)]+\))/g) || [];
    assert.strictEqual(digestMatches.length, 2, 'Expected exactly 2 digest invocations');
    assert(sql023.includes("extensions.digest(p_provisioning_token::text, 'sha256')"));
    assert(sql023.includes("extensions.digest(p_token::text, 'sha256')"));
    
    const unqualified = sql023.match(/(?<!extensions\.)\bdigest\s*\(/g);
    assert(!unqualified, 'Unqualified digest() call detected in Migration 023!');

    recordTest('T07', 'SQL Parsing', 'pgcrypto digest() Schema Qualification', 'PASS',
      'All digest() invocations explicitly qualified with extensions.digest().');
  } catch (err) {
    recordTest('T07', 'SQL Parsing', 'pgcrypto digest() Schema Qualification', 'FAIL', err.message);
    throw err;
  }
}

// -----------------------------------------------------------------------------
// TEST 8: Row-Level Lock Audit (FOR UPDATE)
// -----------------------------------------------------------------------------
function testInvitationRowLock() {
  try {
    const inviteLookupRegex = /SELECT\s+\*\s+INTO\s+v_invitation\s+FROM\s+public\.tenant_invitations\s+WHERE\s+token_hash\s*=\s*v_token_hash\s+FOR\s+UPDATE\s*;/s;
    assert(inviteLookupRegex.test(sql023), 'accept_tenant_invitation lookup MUST include FOR UPDATE');
    
    const funcBody = sql023.split('CREATE OR REPLACE FUNCTION public.accept_tenant_invitation')[1];
    const forUpdateIdx = funcBody.indexOf('FOR UPDATE;');
    const statusCheckIdx = funcBody.indexOf("IF v_invitation.status = 'revoked'");
    assert(forUpdateIdx > 0 && statusCheckIdx > 0, 'Could not find FOR UPDATE or status check');
    assert(forUpdateIdx < statusCheckIdx, 'FOR UPDATE must be acquired BEFORE status check');

    recordTest('T08', 'Invitation Acceptance', 'Invitation Row-Level Lock (FOR UPDATE)', 'PASS',
      'Row lock acquired with FOR UPDATE immediately upon lookup prior to status branching.');
  } catch (err) {
    recordTest('T08', 'Invitation Acceptance', 'Invitation Row-Level Lock (FOR UPDATE)', 'FAIL', err.message);
    throw err;
  }
}

// -----------------------------------------------------------------------------
// TEST 9: Removal of Insecure Shortcuts & Old GUC Design
// -----------------------------------------------------------------------------
function testRemovalOfShortcutsAndOldGuc() {
  try {
    // 1. Ensure NO current_user = 'postgres' shortcut exists
    const pgUserMatch = sql023.match(/current_user\s*!?=\s*'postgres'/i);
    assert(!pgUserMatch, "Migration 023 MUST NOT contain current_user = 'postgres' or current_user != 'postgres' shortcut!");

    // 2. Ensure old app.invitation_acceptance_token GUC design is completely eliminated
    assert(!sql023.includes('app.invitation_acceptance_token'), 
      'Old GUC app.invitation_acceptance_token must be completely removed from Migration 023!');
    assert(!sql023.includes('v_acceptance_token'),
      'Obsolete variable v_acceptance_token must be completely removed from Migration 023!');

    recordTest('T09', 'Old GUC Removal', 'Elimination of Old GUC & postgres Shortcuts', 'PASS',
      'Zero occurrences of app.invitation_acceptance_token, v_acceptance_token, or current_user = postgres.');
  } catch (err) {
    recordTest('T09', 'Old GUC Removal', 'Elimination of Old GUC & postgres Shortcuts', 'FAIL', err.message);
    throw err;
  }
}

// -----------------------------------------------------------------------------
// TEST 10: Private Database-Side Authorization Context Security Audit
// -----------------------------------------------------------------------------
function testPrivateAuthorizationMechanism() {
  try {
    // 1. Table structure
    assert(sql023.includes('CREATE TABLE IF NOT EXISTS private.invitation_acceptance_context'));
    assert(sql023.includes('PRIMARY KEY (invitation_id, txid)'));
    assert(sql023.includes('ALTER TABLE private.invitation_acceptance_context OWNER TO postgres;'));

    // 2. Authorize helper with caller & invitation validation
    const authFuncBody = sql023.split('CREATE OR REPLACE FUNCTION private.authorize_invitation_acceptance')[1].split('$$ LANGUAGE plpgsql')[0];
    assert(authFuncBody.includes('v_txid := pg_catalog.txid_current();'), 'authorize helper must bind txid_current()');
    assert(authFuncBody.includes('SELECT status INTO v_inv_status\n    FROM public.tenant_invitations\n    WHERE id = p_invitation_id;'),
      'authorize helper must verify that the target invitation exists in public.tenant_invitations');
    assert(authFuncBody.includes("IF v_inv_status != 'pending' THEN"),
      'authorize helper must assert that the target invitation is currently pending');
    assert(authFuncBody.includes('INSERT INTO private.invitation_acceptance_context'), 'authorize helper must insert into context table');

    // 3. Validate & consume helper
    const consumeFuncBody = sql023.split('CREATE OR REPLACE FUNCTION private.validate_and_consume_invitation_acceptance')[1].split('$$ LANGUAGE plpgsql')[0];
    assert(consumeFuncBody.includes('v_txid := pg_catalog.txid_current();'), 'consume helper must check txid_current()');
    assert(consumeFuncBody.includes('DELETE FROM private.invitation_acceptance_context'), 'consume helper must DELETE row on consumption (single-use)');
    assert(consumeFuncBody.includes('RETURN (v_deleted_count > 0);'), 'consume helper must return boolean based on deleted row count');

    recordTest('T10', 'Authorization Context', 'Private Transaction-Bound Context Design', 'PASS',
      'Context bound to txid_current(), verifies pending invitation existence, and consumes single-use.');
  } catch (err) {
    recordTest('T10', 'Authorization Context', 'Private Transaction-Bound Context Design', 'FAIL', err.message);
    throw err;
  }
}

// -----------------------------------------------------------------------------
// TEST 11: Trigger Structure, Branch Separation & Control-Flow Balance Audit
// -----------------------------------------------------------------------------
function testTriggerStructureAndControlFlow() {
  try {
    const triggerBody = sql023.split('CREATE OR REPLACE FUNCTION public.trg_enforce_tenant_invitation_invariants')[1].split('$$ LANGUAGE plpgsql')[0];

    // 1. Check clean top-level branch separation
    assert(triggerBody.includes("IF TG_OP = 'DELETE' THEN"), 'Missing IF TG_OP = DELETE branch');
    assert(triggerBody.includes("ELSIF TG_OP = 'INSERT' THEN"), 'Missing ELSIF TG_OP = INSERT branch');
    assert(triggerBody.includes("ELSIF TG_OP = 'UPDATE' THEN"), 'Missing ELSIF TG_OP = UPDATE branch');
    assert(triggerBody.includes("ELSE\n        RAISE EXCEPTION 'SECURITY_VIOLATION: Unsupported operation: %.', TG_OP;\n    END IF;"), 
      'Missing catch-all ELSE for unsupported operations');

    // 2. Advanced Control-Flow Token Balancing (Comments & String Literals Stripped)
    const strippedBody = triggerBody
      .replace(/--.*$/gm, ' ')
      .replace(/\/\*[\s\S]*?\*\//g, ' ')
      .replace(/'(?:''|[^'])*'/g, "''");

    const ifMatches = (strippedBody.match(/(?<!END\s+)\bIF\b/gi) || []).length;
    const endIfMatches = (strippedBody.match(/\bEND\s+IF\b/gi) || []).length;
    assert.strictEqual(ifMatches, endIfMatches, `Unbalanced IF (${ifMatches}) and END IF (${endIfMatches}) in stripped trigger body!`);

    // 3. Check pending -> accepted authorization logic
    assert(triggerBody.includes("IF NOT (v_is_prov_auth OR private.validate_and_consume_invitation_acceptance(OLD.id, NEW.accepted_by)) THEN"),
      'Trigger must enforce private database-side authorization on acceptance');
    assert(triggerBody.includes("RAISE EXCEPTION 'SECURITY_VIOLATION: Direct status transition to accepted is prohibited. Use public.accept_tenant_invitation().';"));

    // 4. Core Attributes Immutability Check (IS DISTINCT FROM for all 7 attributes)
    assert(triggerBody.includes("NEW.id IS DISTINCT FROM OLD.id"), 'Trigger MUST protect id using IS DISTINCT FROM');
    assert(triggerBody.includes("NEW.tenant_id IS DISTINCT FROM OLD.tenant_id"), 'Trigger MUST protect tenant_id using IS DISTINCT FROM');
    assert(triggerBody.includes("NEW.email IS DISTINCT FROM OLD.email"), 'Trigger MUST protect email using IS DISTINCT FROM');
    assert(triggerBody.includes("NEW.role_id IS DISTINCT FROM OLD.role_id"), 'Trigger MUST protect role_id using IS DISTINCT FROM');
    assert(triggerBody.includes("NEW.token_hash IS DISTINCT FROM OLD.token_hash"), 'Trigger MUST protect token_hash using IS DISTINCT FROM');
    assert(triggerBody.includes("NEW.invited_by IS DISTINCT FROM OLD.invited_by"), 'Trigger MUST protect inviter identity (invited_by) using IS DISTINCT FROM');
    assert(triggerBody.includes("NEW.created_at IS DISTINCT FROM OLD.created_at"), 'Trigger MUST protect created_at using IS DISTINCT FROM');

    // Negative assertions: Confirm obsolete core-attribute != comparisons do NOT exist
    assert(!triggerBody.includes("NEW.id != OLD.id"), 'Obsolete != comparison on NEW.id MUST NOT exist in trigger');
    assert(!triggerBody.includes("NEW.tenant_id != OLD.tenant_id"), 'Obsolete != comparison on NEW.tenant_id MUST NOT exist in trigger');
    assert(!triggerBody.includes("NEW.email != OLD.email"), 'Obsolete != comparison on NEW.email MUST NOT exist in trigger');
    assert(!triggerBody.includes("NEW.role_id != OLD.role_id"), 'Obsolete != comparison on NEW.role_id MUST NOT exist in trigger');
    assert(!triggerBody.includes("NEW.token_hash != OLD.token_hash"), 'Obsolete != comparison on NEW.token_hash MUST NOT exist in trigger');
    assert(!triggerBody.includes("NEW.invited_by != OLD.invited_by"), 'Obsolete != comparison on NEW.invited_by MUST NOT exist in trigger');
    assert(!triggerBody.includes("NEW.created_at != OLD.created_at"), 'Obsolete != comparison on NEW.created_at MUST NOT exist in trigger');

    // Incomplete or duplicate IF fragment negative check
    assert(!triggerBody.includes("token_hash IS DISTINCT FROM OLD.token_hash \nIF NEW.id") &&
           !triggerBody.includes("token_hash IS DISTINCT FROM OLD.token_hash\nIF NEW.id") &&
           !triggerBody.includes("token_hash IS DISTINCT FROM OLD.token_hash \r\nIF NEW.id") &&
           !triggerBody.includes("token_hash IS DISTINCT FROM OLD.token_hash\r\nIF NEW.id"),
           'Incomplete duplicate IF fragment MUST NOT exist in trigger');

    // Positive assertion: Confirm the corrected null-safe core-attribute block exists exactly once
    const coreBlockOccurrences = (triggerBody.match(/NEW\.invited_by\s+IS\s+DISTINCT\s+FROM\s+OLD\.invited_by/g) || []).length;
    assert.strictEqual(coreBlockOccurrences, 1, 'Corrected null-safe core-attribute block must exist exactly once');

    const coreExceptionOccurrences = (triggerBody.match(/RAISE\s+EXCEPTION\s+'SECURITY_VIOLATION:\s+Core\s+invitation\s+attributes\s+\(id,\s+tenant,\s+email,\s+role,\s+token,\s+invited_by,\s+created_at\)\s+are\s+immutable\.';/g) || []).length;
    assert.strictEqual(coreExceptionOccurrences, 1, 'Core attribute immutability exception must exist exactly once');

    // 5. Subsequent immutable fields checks
    assert(triggerBody.includes("IF NEW.expires_at IS DISTINCT FROM OLD.expires_at THEN"), 'Missing expires_at immutability check');
    assert(triggerBody.includes("IF NEW.branch_id IS DISTINCT FROM OLD.branch_id THEN"), 'Missing branch_id immutability check');

    // 6. Check terminal status protections
    assert(triggerBody.includes("IF OLD.status = 'accepted' AND NEW.status != 'accepted' THEN"));
    assert(triggerBody.includes("IF OLD.status = 'revoked' AND NEW.status != 'revoked' THEN"));
    assert(triggerBody.includes("IF OLD.status = 'expired' AND NEW.status != 'expired' THEN"));

    // 7. Check branch admin restrictions
    assert(triggerBody.includes("IF v_target_role_key IN ('tenant_admin', 'admin', 'branch_admin', 'accountant') THEN"));
    assert(triggerBody.includes("IF OLD.branch_id IS DISTINCT FROM v_caller_branch OR v_caller_branch IS NULL THEN"));

    // 8. Check acceptance metadata prohibited on revocation, expiration, and pending
    assert(triggerBody.includes("RAISE EXCEPTION 'SECURITY_VIOLATION: Cannot set acceptance metadata on revocation.';"));
    assert(triggerBody.includes("RAISE EXCEPTION 'SECURITY_VIOLATION: Cannot set acceptance metadata on expiration.';"));
    assert(triggerBody.includes("RAISE EXCEPTION 'SECURITY_VIOLATION: Cannot set acceptance metadata while invitation remains pending.';"));

    recordTest(
      'T11',
      'Trigger Structure',
      'Trigger Architecture & Invariants Check',
      'PASS',
      `Single UPDATE branch, ${ifMatches} balanced IF/END IF blocks (comments and strings stripped), null-safe IS DISTINCT FROM.`
    );
  } catch (err) {
    recordTest('T11', 'Trigger Structure', 'Trigger Architecture & Invariants Check', 'FAIL', err.message);
    throw err;
  }
}

// -----------------------------------------------------------------------------
// TEST 12: Invitation Acceptance Flow & Idempotency Ordering Audit
// -----------------------------------------------------------------------------
function testAcceptanceFlowAndIdempotency() {
  try {
    const acceptBody = sql023.split('CREATE OR REPLACE FUNCTION public.accept_tenant_invitation')[1].split('$$ LANGUAGE plpgsql')[0];

    // 1. Verify row-lock FOR UPDATE acquired first
    const forUpdateIdx = acceptBody.indexOf('FOR UPDATE;');
    const emailCheckIdx = acceptBody.indexOf('IF LOWER(v_caller_email) != LOWER(v_invitation.email) THEN');
    assert(forUpdateIdx > 0 && emailCheckIdx > 0, 'Could not find FOR UPDATE or email check');
    assert(forUpdateIdx < emailCheckIdx, 'FOR UPDATE row lock must be acquired before email verification');

    // 2. Verify email verification before status checks
    const revokedCheckIdx = acceptBody.indexOf("IF v_invitation.status = 'revoked' THEN");
    assert(emailCheckIdx < revokedCheckIdx, 'Email identity verification must occur before status branches');

    // 3. Verify already accepted check occurs BEFORE non-pending rejection
    const acceptedCheckIdx = acceptBody.indexOf("IF v_invitation.status = 'accepted' THEN");
    const nonPendingCheckIdx = acceptBody.indexOf("IF v_invitation.status != 'pending' THEN");
    assert(acceptedCheckIdx > 0 && nonPendingCheckIdx > 0, 'Could not find accepted or non-pending checks');
    assert(acceptedCheckIdx < nonPendingCheckIdx, 'Idempotency check (status = accepted) must occur BEFORE non-pending check');

    // 4. Verify idempotency requires accepted_by matching caller
    assert(acceptBody.includes("IF v_invitation.accepted_by IS DISTINCT FROM v_caller_id THEN"));
    assert(acceptBody.includes("RAISE EXCEPTION 'SECURITY_VIOLATION: Invitation was already accepted by another user.';"));

    // 5. Verify idempotency requires exact membership (tenant_id, user_id, role_id, branch_id)
    const memCheckMatch = acceptBody.match(/SELECT id INTO v_existing_membership_id\s+FROM public\.tenant_memberships\s+WHERE tenant_id = v_invitation\.tenant_id\s+AND user_id = v_caller_id\s+AND role_id = v_invitation\.role_id\s+AND \(branch_id IS NOT DISTINCT FROM v_invitation\.branch_id\);/s);
    assert(memCheckMatch, 'Idempotent membership lookup must match tenant_id, user_id, role_id, and branch_id');
    assert(acceptBody.includes("'idempotent', TRUE"));

    // 6. Verify duplicate membership check for pending invitations
    assert(acceptBody.includes("IF v_existing_membership_id IS NOT NULL THEN\n        RAISE EXCEPTION 'DUPLICATE_MEMBERSHIP: User is already a member of this tenant.';"));

    // 7. Verify step 13 calls private.authorize_invitation_acceptance before update to accepted
    const authCallIdx = acceptBody.indexOf('PERFORM private.authorize_invitation_acceptance(v_invitation.id, v_caller_id);');
    const updateAcceptedMatch = acceptBody.match(/UPDATE public\.tenant_invitations\s+SET\s+status = 'accepted'/);
    const updateIdx = updateAcceptedMatch ? updateAcceptedMatch.index : -1;
    assert(authCallIdx > 0 && updateIdx > 0, 'Could not find authorize_invitation_acceptance call or UPDATE to accepted');
    assert(authCallIdx < updateIdx, 'private.authorize_invitation_acceptance must be called before updating status to accepted');

    // 8. Verify first acceptance returns idempotent = FALSE
    assert(acceptBody.includes("'idempotent', FALSE"));

    recordTest('T12', 'Invitation Acceptance', 'Acceptance Flow & Idempotency Sequence', 'PASS',
      'Strict 15-step sequence, ordered idempotency before non-pending check, server-controlled scope.');
  } catch (err) {
    recordTest('T12', 'Invitation Acceptance', 'Acceptance Flow & Idempotency Sequence', 'FAIL', err.message);
    throw err;
  }
}

// -----------------------------------------------------------------------------
// TEST 13: Transaction-Safe Expiration Persistence Audit
// -----------------------------------------------------------------------------
function testExpirationPersistence() {
  try {
    // 1. Check provision_new_tenant expiration persistence
    const provBody = sql023.split('CREATE OR REPLACE FUNCTION private.provision_new_tenant')[1].split('$$ LANGUAGE plpgsql')[0];
    const provExpMatch = provBody.match(/IF v_reg\.expires_at <= NOW\(\) THEN\s+UPDATE public\.tenant_registrations\s+SET status = 'expired',\s*updated_at = NOW\(\)\s+WHERE id = v_reg\.id;\s+RETURN jsonb_build_object\(\s*'success',\s*FALSE,\s*'error_code',\s*'REGISTRATION_EXPIRED'/s);
    assert(provExpMatch, 'provision_new_tenant MUST commit status = expired and return structured failure (no rollback via exception)');

    // 2. Check accept_tenant_invitation expiration persistence
    const acceptBody = sql023.split('CREATE OR REPLACE FUNCTION public.accept_tenant_invitation')[1].split('$$ LANGUAGE plpgsql')[0];
    const inviteExpMatch = acceptBody.match(/IF v_invitation\.status = 'expired' OR v_invitation\.expires_at <= NOW\(\) THEN\s+IF v_invitation\.status != 'expired' THEN\s+UPDATE public\.tenant_invitations\s+SET status = 'expired',\s*updated_at = NOW\(\)\s+WHERE id = v_invitation\.id;\s+END IF;\s+RETURN jsonb_build_object\(\s*'success',\s*FALSE,\s*'error_code',\s*'INVITATION_EXPIRED'/s);
    assert(inviteExpMatch, 'accept_tenant_invitation MUST commit status = expired and return structured failure (no rollback via exception)');

    recordTest('T13', 'Invitation Acceptance', 'Transaction-Safe Expiry Persistence', 'PASS',
      'Status updated to expired and committed cleanly via structured failure (no exception rollback).');
  } catch (err) {
    recordTest('T13', 'Invitation Acceptance', 'Transaction-Safe Expiry Persistence', 'FAIL', err.message);
    throw err;
  }
}

// -----------------------------------------------------------------------------
// TEST 14: RLS Update Policy Invitee Lockout Audit
// -----------------------------------------------------------------------------
function testRlsUpdatePolicy() {
  try {
    const updatePolicyMatch = sql023.match(/CREATE POLICY tenant_invitations_update_policy ON public\.tenant_invitations\s+FOR UPDATE USING\s*\(([^;]+)\);/s);
    assert(updatePolicyMatch, 'Could not extract tenant_invitations_update_policy');
    const policySql = updatePolicyMatch[1];
    
    assert(!policySql.includes("LOWER(email) = LOWER(COALESCE(auth.jwt()"), 'Invitee MUST NOT have direct UPDATE permissions in RLS policy');
    assert(!policySql.includes("status = 'pending'"), 'Invitee MUST NOT have direct UPDATE permissions on pending status');

    recordTest('T14', 'RLS Verification', 'Invitee Direct UPDATE Lockout', 'PASS',
      'RLS update policy omits invitees; direct UPDATE via PostgREST is blocked.');
  } catch (err) {
    recordTest('T14', 'RLS Verification', 'Invitee Direct UPDATE Lockout', 'FAIL', err.message);
    throw err;
  }
}

// -----------------------------------------------------------------------------
// TEST 15: Static PL/pgSQL Procedural Body Structural Validation
// -----------------------------------------------------------------------------
function testPlpgsqlProceduralBody() {
  try {
    const funcMatches = sql023.match(/CREATE OR REPLACE FUNCTION\s+([^\s(]+)[\s\S]*?AS\s*\$\$([\s\S]*?)\$\$\s*LANGUAGE/g) || [];
    assert.strictEqual(funcMatches.length, 8, `Expected 8 functions, found ${funcMatches.length}`);

    funcMatches.forEach((funcCode) => {
      const nameMatch = funcCode.match(/CREATE OR REPLACE FUNCTION\s+([^\s(]+)/);
      const funcName = nameMatch ? nameMatch[1] : 'unknown';
      const body = funcCode.split('AS $$')[1].split('$$ LANGUAGE')[0];

      // Verify BEGIN/END; block exists
      assert(body.includes('BEGIN') && body.includes('END;'), `Function ${funcName} missing BEGIN/END; block`);

      // Strip comments and string literals before balancing control-flow tokens
      const strippedBody = body
        .replace(/--.*$/gm, ' ')
        .replace(/\/\*[\s\S]*?\*\//g, ' ')
        .replace(/'(?:''|[^'])*'/g, "''");

      const ifCount = (strippedBody.match(/(?<!END\s+)\bIF\b/gi) || []).length;
      const endIfCount = (strippedBody.match(/\bEND\s+IF\b/gi) || []).length;
      assert.strictEqual(ifCount, endIfCount, `Function ${funcName} has unbalanced IF (${ifCount}) vs END IF (${endIfCount})`);
    });

    recordTest('T15', 'PL/pgSQL Validation', 'Static PL/pgSQL Procedural Structure Check', 'PASS',
      'All 8 PL/pgSQL function bodies contain verified BEGIN/END; blocks and balanced control flow (static lexical check; does NOT prove PostgreSQL runtime compilation).');
  } catch (err) {
    recordTest('T15', 'PL/pgSQL Validation', 'Static PL/pgSQL Procedural Structure Check', 'FAIL', err.message);
    throw err;
  }
}

// -----------------------------------------------------------------------------
// RECORD BLOCKED RUNTIME TESTS (Live database execution prohibited by Gate rules)
// -----------------------------------------------------------------------------
function recordBlockedRuntimeTests() {
  recordTest('R01', 'PL/pgSQL Validation', 'Live PostgreSQL 17.12 PL/pgSQL Compilation', 'BLOCKED',
    'Migration 023 is unapplied per strict Gate restrictions ("Do NOT apply Migration 023 to any database").');
  recordTest('R02', 'Authorization Context', 'Live PostgreSQL 17.12 Transaction Context Consumption', 'BLOCKED',
    'Multi-transaction runtime execution requires applied database in Stage 3.');
  recordTest('R03', 'Invitation Acceptance', 'Live PostgreSQL 17.12 End-to-End Acceptance Flow', 'BLOCKED',
    'Live HTTP/RPC invitation acceptance requires applied database in Stage 3.');
  recordTest('R04', 'RLS Verification', 'Live PostgreSQL 17.12 Database RLS Bypass Scenarios', 'BLOCKED',
    'Live authenticated user role impersonation requires applied database in Stage 3.');
}

// -----------------------------------------------------------------------------
// Complete, Exact-Format Test Summary
// -----------------------------------------------------------------------------
function generateSummary() {
  const expectedTestIds = [
    'T00', 'T01', 'T02', 'T03', 'T04', 'T05', 'T06', 'T07',
    'T08', 'T09', 'T10', 'T11', 'T12', 'T13', 'T14', 'T15',
    'R01', 'R02', 'R03', 'R04'
  ];

  const testIds = testResults.map(t => t.id);
  const uniqueTestIds = new Set(testIds);

  // 1. Verify duplicate IDs
  assert.strictEqual(testIds.length, uniqueTestIds.size, 'Duplicate test ID exists in testResults!');

  // 2. Verify every expected ID exists exactly once
  for (const expectedId of expectedTestIds) {
    assert(uniqueTestIds.has(expectedId), `Missing expected test ID: ${expectedId}`);
  }

  // 3. Verify no unexpected ID exists
  assert.strictEqual(testIds.length, expectedTestIds.length, 
    `Expected ${expectedTestIds.length} recorded tests, but found ${testIds.length}`);

  // 4. Validate every status is one of PASS, FAIL or BLOCKED
  for (const t of testResults) {
    assert(['PASS', 'FAIL', 'BLOCKED'].includes(t.status), `Invalid status ${t.status} for test ${t.id}`);
  }

  // 5. Calculate totals from actual test results only
  const passedCount = testResults.filter(t => t.status === 'PASS').length;
  const failedCount = testResults.filter(t => t.status === 'FAIL').length;
  const blockedCount = testResults.filter(t => t.status === 'BLOCKED').length;
  const totalCount = testResults.length;

  // 6. Final status determination
  let finalStatus;
  if (failedCount > 0) {
    finalStatus = 'FAIL';
  } else if (blockedCount > 0) {
    finalStatus = 'BLOCKED';
  } else {
    finalStatus = 'PASS';
  }

  const getCatStatus = (cat) => {
    const tests = testResults.filter(t => t.category === cat);
    if (tests.length === 0) return 'NOT RUN';
    if (tests.some(t => t.status === 'FAIL')) return 'FAIL';
    if (tests.some(t => t.status === 'BLOCKED')) {
      const hasPass = tests.some(t => t.status === 'PASS');
      return hasPass ? 'PASS (Static) / NOT VERIFIED (Runtime)' : 'NOT VERIFIED';
    }
    return 'PASS';
  };

  console.log('\n================================================================');
  console.log('Migration 023 Validation Results\n');
  console.log(`JavaScript Syntax: ${getCatStatus('JavaScript Syntax')}`);
  console.log(`PostgreSQL Top-Level SQL Parsing: ${getCatStatus('SQL Parsing')}`);
  console.log(`Static PL/pgSQL Structural Checks: ${getCatStatus('PL/pgSQL Validation')}`);
  console.log(`Old GUC Removal: ${getCatStatus('Old GUC Removal')}`);
  console.log(`Trigger Structure: ${getCatStatus('Trigger Structure')}`);
  console.log(`Authorization Context: ${getCatStatus('Authorization Context')}`);
  console.log(`Invitation Acceptance: ${getCatStatus('Invitation Acceptance')}`);
  console.log(`RLS Verification: ${getCatStatus('RLS Verification')}\n`);
  console.log(`Total Tests: ${totalCount}`);
  console.log(`Passed: ${passedCount}`);
  console.log(`Failed: ${failedCount}`);
  console.log(`Blocked: ${blockedCount}\n`);
  console.log(`Final Status: ${finalStatus}`);
  console.log('================================================================\n');

  if (failedCount > 0) {
    process.exit(1);
  }
}

async function runAll() {
  testJsSyntax();
  const ast = await testAstParsing();
  await testInsertColumnValueCounts();
  testNoDuplicates();
  testSubscriptionPlansInvariant();
  testSecurityDefinerSearchPath(ast);
  testGrants();
  testDigestQualification();
  testInvitationRowLock();
  testRemovalOfShortcutsAndOldGuc();
  testPrivateAuthorizationMechanism();
  testTriggerStructureAndControlFlow();
  testAcceptanceFlowAndIdempotency();
  testExpirationPersistence();
  testRlsUpdatePolicy();
  testPlpgsqlProceduralBody();

  recordBlockedRuntimeTests();
  generateSummary();
}

runAll().catch(err => {
  console.error('\n[FATAL VALIDATION FAILURE]:', err.message);
  process.exit(1);
});
