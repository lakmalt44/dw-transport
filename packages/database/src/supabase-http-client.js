/**
 * Zero-Dependency Supabase PostgREST + GoTrue Auth HTTP Client
 * Gully Bowser & Wastewater Management System
 *
 * Compatible with official @supabase/supabase-js query builder conventions:
 *   client.from(table).select(...).eq(...).order(...).limit(...).single()
 *   client.from(table).insert(rows).select()
 *   client.from(table).update(vals).eq(...).select()
 *   client.from(table).upsert(rows, { onConflict }).select()
 *   client.from(table).delete().eq(...)
 *   client.auth.signInWithPassword({ email, password })
 *   client.auth.getUser(accessToken)
 *
 * Supports both opaque Supabase keys (sb_publishable_..., sb_secret_...)
 * via `apikey` header without injecting opaque keys as Bearer JWTs,
 * and legacy JWT keys / authenticated user session JWTs via `Authorization: Bearer ...`.
 */

function isOpaqueSupabaseKey(key) {
  if (typeof key !== 'string') return false;
  return key.startsWith('sb_publishable_') || key.startsWith('sb_secret_');
}

class SupabaseQueryBuilder {
  constructor(baseUrl, apiKey, authHeader, table) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.apiKey = apiKey;
    this.authHeader = authHeader;
    this.table = table;
    this.method = 'GET';
    this.selectCols = '*';
    this.bodyData = null;
    this.filters = [];
    this.orderClauses = [];
    this.limitCount = null;
    this.expectSingle = false;
    this.allowEmptySingle = false;
    this.preferHeaders = [];
    this.onConflictCols = null;
    this.hasSelectModifier = false;
  }

  select(columns = '*') {
    this.selectCols = columns.replace(/\s+/g, '');
    this.hasSelectModifier = true;
    if (this.method !== 'GET' && !this.preferHeaders.includes('return=representation')) {
      this.preferHeaders.push('return=representation');
    }
    return this;
  }

  insert(rows) {
    this.method = 'POST';
    this.bodyData = rows;
    if (!this.preferHeaders.includes('return=representation')) {
      this.preferHeaders.push('return=representation');
    }
    return this;
  }

  update(values) {
    this.method = 'PATCH';
    this.bodyData = values;
    if (!this.preferHeaders.includes('return=representation')) {
      this.preferHeaders.push('return=representation');
    }
    return this;
  }

  upsert(rows, options = {}) {
    this.method = 'POST';
    this.bodyData = rows;
    if (!this.preferHeaders.includes('resolution=merge-duplicates')) {
      this.preferHeaders.push('resolution=merge-duplicates');
    }
    if (!this.preferHeaders.includes('return=representation')) {
      this.preferHeaders.push('return=representation');
    }
    if (options.onConflict) {
      this.onConflictCols = options.onConflict;
    }
    return this;
  }

  delete() {
    this.method = 'DELETE';
    if (!this.preferHeaders.includes('return=representation')) {
      this.preferHeaders.push('return=representation');
    }
    return this;
  }

  eq(col, val) {
    this.filters.push([col, `eq.${val}`]);
    return this;
  }

  neq(col, val) {
    this.filters.push([col, `neq.${val}`]);
    return this;
  }

  gte(col, val) {
    this.filters.push([col, `gte.${val}`]);
    return this;
  }

  lte(col, val) {
    this.filters.push([col, `lte.${val}`]);
    return this;
  }

  in(col, values) {
    const encoded = values.map(v => (typeof v === 'string' && v.includes(',') ? `"${v}"` : v)).join(',');
    this.filters.push([col, `in.(${encoded})`]);
    return this;
  }

  ilike(col, pattern) {
    this.filters.push([col, `ilike.${pattern}`]);
    return this;
  }

  is(col, val) {
    this.filters.push([col, `is.${val}`]);
    return this;
  }

  or(expr) {
    this.filters.push(['or', `(${expr})`]);
    return this;
  }

  order(col, options = {}) {
    const dir = options.ascending === false ? 'desc' : 'asc';
    this.orderClauses.push(`${col}.${dir}`);
    return this;
  }

  limit(n) {
    this.limitCount = n;
    return this;
  }

  single() {
    this.expectSingle = true;
    this.allowEmptySingle = false;
    return this;
  }

  maybeSingle() {
    this.expectSingle = true;
    this.allowEmptySingle = true;
    return this;
  }

  _buildUrl() {
    const url = new URL(`${this.baseUrl}/rest/v1/${encodeURIComponent(this.table)}`);
    if (this.method === 'GET' || this.hasSelectModifier) {
      url.searchParams.set('select', this.selectCols);
    }
    for (const [key, val] of this.filters) {
      url.searchParams.append(key, val);
    }
    if (this.orderClauses.length > 0) {
      url.searchParams.set('order', this.orderClauses.join(','));
    }
    if (this.limitCount !== null) {
      url.searchParams.set('limit', String(this.limitCount));
    }
    if (this.onConflictCols) {
      url.searchParams.set('on_conflict', this.onConflictCols);
    }
    return url.toString();
  }

  async _execute() {
    const url = this._buildUrl();
    const headers = {
      apikey: this.apiKey,
      Accept: this.expectSingle ? 'application/vnd.pgrst.object+json' : 'application/json'
    };

    // Only attach Authorization header for JWTs / user sessions, never opaque sb_* API keys
    if (this.authHeader) {
      headers.Authorization = this.authHeader;
    }

    if (this.preferHeaders.length > 0) {
      headers.Prefer = this.preferHeaders.join(',');
    }

    const fetchOptions = {
      method: this.method,
      headers
    };

    if (this.bodyData !== null && this.method !== 'GET') {
      headers['Content-Type'] = 'application/json';
      fetchOptions.body = JSON.stringify(this.bodyData);
    }

    try {
      const response = await fetch(url, fetchOptions);
      const rawText = await response.text();
      let parsed = null;
      if (rawText) {
        try {
          parsed = JSON.parse(rawText);
        } catch {
          parsed = { message: rawText };
        }
      }

      if (!response.ok) {
        if (this.allowEmptySingle && response.status === 406) {
          return { data: null, error: null, status: 200 };
        }
        const errorObj = {
          message: (parsed && (parsed.message || parsed.error_description || parsed.error)) || `HTTP ${response.status}`,
          code: (parsed && parsed.code) || `HTTP_${response.status}`,
          details: (parsed && parsed.details) || null,
          hint: (parsed && parsed.hint) || null,
          status: response.status
        };
        return { data: null, error: errorObj, status: response.status };
      }

      if (this.expectSingle && Array.isArray(parsed)) {
        if (parsed.length === 0) {
          if (this.allowEmptySingle) return { data: null, error: null, status: response.status };
          return {
            data: null,
            error: { message: 'JSON object requested, multiple (or no) rows returned', code: 'PGRST116', status: 406 },
            status: 406
          };
        }
        if (parsed.length > 1) {
          return {
            data: null,
            error: { message: 'JSON object requested, multiple rows returned', code: 'PGRST116', status: 406 },
            status: 406
          };
        }
        return { data: parsed[0], error: null, status: response.status };
      }

      return { data: parsed, error: null, status: response.status };
    } catch (err) {
      return {
        data: null,
        error: {
          message: err.message || 'Network connection to Supabase failed',
          code: 'NETWORK_ERROR',
          status: 503
        },
        status: 503
      };
    }
  }

  then(onFulfilled, onRejected) {
    return this._execute().then(onFulfilled, onRejected);
  }
}

class SupabaseRestClient {
  constructor(supabaseUrl, apiKey, options = {}) {
    if (!supabaseUrl || !apiKey) {
      throw new Error('Supabase URL and API key are required to initialize REST client.');
    }
    this.supabaseUrl = supabaseUrl.replace(/\/+$/, '');
    this.apiKey = apiKey;
    const customAuth = options.global && options.global.headers && options.global.headers.Authorization;

    // Never place opaque sb_publishable_ or sb_secret_ keys inside Authorization: Bearer
    if (customAuth) {
      this.authHeader = customAuth;
    } else if (!isOpaqueSupabaseKey(apiKey)) {
      this.authHeader = `Bearer ${apiKey}`;
    } else {
      this.authHeader = null;
    }

    this.auth = {
      signInWithPassword: async ({ email, password }) => {
        try {
          const res = await fetch(`${this.supabaseUrl}/auth/v1/token?grant_type=password`, {
            method: 'POST',
            headers: {
              apikey: this.apiKey,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({ email, password })
          });
          const body = await res.json().catch(() => ({}));
          if (!res.ok) {
            return {
              data: { user: null, session: null },
              error: {
                message: body.error_description || body.msg || body.message || 'Authentication failed',
                status: res.status
              }
            };
          }
          return {
            data: {
              user: body.user || null,
              session: body.access_token ? body : null
            },
            error: null
          };
        } catch (err) {
          return {
            data: { user: null, session: null },
            error: { message: err.message || 'Auth network error', status: 503 }
          };
        }
      },

      getUser: async (jwt) => {
        const token = jwt || (this.authHeader && this.authHeader.startsWith('Bearer ') ? this.authHeader.slice(7) : '');
        if (!token || isOpaqueSupabaseKey(token)) {
          return { data: { user: null }, error: { message: 'Missing or non-JWT user bearer token', status: 401 } };
        }
        try {
          const res = await fetch(`${this.supabaseUrl}/auth/v1/user`, {
            method: 'GET',
            headers: {
              apikey: this.apiKey,
              Authorization: `Bearer ${token}`
            }
          });
          const body = await res.json().catch(() => ({}));
          if (!res.ok) {
            return {
              data: { user: null },
              error: { message: body.msg || body.message || 'Invalid or expired token', status: res.status }
            };
          }
          return { data: { user: body }, error: null };
        } catch (err) {
          return {
            data: { user: null },
            error: { message: err.message || 'Auth verification network error', status: 503 }
          };
        }
      }
    };
  }

  from(table) {
    return new SupabaseQueryBuilder(this.supabaseUrl, this.apiKey, this.authHeader, table);
  }
}

module.exports = {
  SupabaseRestClient,
  SupabaseQueryBuilder,
  isOpaqueSupabaseKey
};
