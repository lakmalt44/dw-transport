/**
 * Gully Bowser & Wastewater Management System
 * Admin Web Application Controller (DW Transport Pilot)
 */

class AdminApp {
  constructor() {
    this.data = {
      metrics: null,
      customers: [],
      jobs: [],
      vehicles: [],
      drivers: [],
      disposalSites: [],
      stockTanks: [],
      invoices: [],
      payments: [],
      handovers: [],
      fuelLogs: [],
      fuelChecks: [],
      emergencyMessages: [],
      cannotDoReports: [],
      pendingPaymentReports: [],
      unloadings: [],
      salaryTransactions: [],
      driverCashSummaries: [],
      driverSalarySummaries: []
    };

    this.activeTab = 'dashboard';
    this.storageMode = 'memory';
    this.authRequired = false;
    this.accessToken = typeof window !== 'undefined' ? window.sessionStorage.getItem('dw_auth_token') : null;
    this.currentUser = null;
    this.init();
  }

  async init() {
    this.bindNavigation();
    await this.checkHealthAndAuth();

    if (!this.authRequired || this.accessToken) {
      await this.fetchAllData();
      this.renderAll();
    }

    // Set default date for dispatch form to today
    const dateInput = document.getElementById('dispatch-job-date');
    if (dateInput) {
      dateInput.value = new Date().toISOString().split('T')[0];
    }

    // Auto refresh every 5 seconds to catch driver mobile actions
    setInterval(() => {
      if (!this.authRequired || this.accessToken) {
        this.fetchAllData().then(() => this.renderAll());
      }
    }, 5000);
  }

  async checkHealthAndAuth() {
    const pill = document.getElementById('storage-mode-pill');
    const resetBtn = document.getElementById('btn-reset-demo');
    const authBtn = document.getElementById('btn-auth-action');

    try {
      const res = await fetch('/api/health');
      const info = await res.json();
      this.storageMode = info.storageMode || 'memory';
      this.authRequired = Boolean(info.authRequired);

      if (!res.ok || info.status === 'error') {
        if (pill) {
          pill.style.background = 'rgba(220, 38, 38, 0.25)';
          pill.style.color = '#fca5a5';
          pill.style.borderColor = '#dc2626';
          pill.innerHTML = `<span style="font-size: 8px;">●</span> DB Config Error (${this.storageMode})`;
        }
        alert(info.error || 'Database configuration error.');
        return;
      }

      if (this.storageMode === 'supabase') {
        if (pill) pill.innerHTML = `<span style="font-size: 8px;">●</span> Supabase PostgreSQL Active`;
        if (resetBtn) resetBtn.style.display = 'none';
        if (authBtn) {
          authBtn.style.display = 'inline-flex';
          authBtn.innerText = this.accessToken ? '🔓 Sign Out' : '🔐 Sign In';
        }
        if (this.accessToken) {
          const sessRes = await this.fetchApi('/api/auth/session');
          if (sessRes && sessRes.authenticated && sessRes.user) {
            this.currentUser = sessRes.user;
            this.updateUserHeader(sessRes.user.fullName, sessRes.user.role);
          } else {
            this.accessToken = null;
            window.sessionStorage.removeItem('dw_auth_token');
            this.openModal('modal-auth-login');
          }
        } else {
          this.openModal('modal-auth-login');
        }
      } else {
        if (pill) pill.innerHTML = `<span style="font-size: 8px;">●</span> Standalone Demo (Memory)`;
      }
    } catch (err) {
      if (pill) pill.innerHTML = `<span style="font-size: 8px;">●</span> Server Unreachable`;
    }
  }

  updateUserHeader(name, role) {
    const nameEl = document.getElementById('active-user-name');
    const roleEl = document.getElementById('active-user-role');
    if (nameEl && name) nameEl.innerText = name;
    if (roleEl && role) roleEl.innerText = `(${role})`;
  }

  handleAuthButton() {
    if (this.accessToken) {
      this.accessToken = null;
      this.currentUser = null;
      window.sessionStorage.removeItem('dw_auth_token');
      const authBtn = document.getElementById('btn-auth-action');
      if (authBtn) authBtn.innerText = '🔐 Sign In';
      this.openModal('modal-auth-login');
    } else {
      this.openModal('modal-auth-login');
    }
  }

  async handleLogin(e) {
    e.preventDefault();
    const errBox = document.getElementById('auth-login-error');
    if (errBox) errBox.style.display = 'none';

    const formData = new FormData(e.target);
    const payload = Object.fromEntries(formData.entries());

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) {
        if (errBox) {
          errBox.innerText = data.error || 'Sign in failed';
          errBox.style.display = 'block';
        }
        return;
      }

      if (data.accessToken) {
        this.accessToken = data.accessToken;
        window.sessionStorage.setItem('dw_auth_token', data.accessToken);
      }
      if (data.user) {
        this.currentUser = data.user;
        this.updateUserHeader(data.user.fullName, data.user.role);
      }

      const authBtn = document.getElementById('btn-auth-action');
      if (authBtn) authBtn.innerText = '🔓 Sign Out';

      this.closeModal('modal-auth-login');
      e.target.reset();
      await this.fetchAllData();
      this.renderAll();
    } catch (err) {
      if (errBox) {
        errBox.innerText = err.message || 'Network error during login';
        errBox.style.display = 'block';
      }
    }
  }

  bindNavigation() {
    const tabs = document.querySelectorAll('.nav-tab');
    tabs.forEach(tab => {
      tab.addEventListener('click', () => {
        tabs.forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        const target = tab.getAttribute('data-tab');
        this.switchTab(target);
      });
    });
  }

  switchTab(tabId) {
    this.activeTab = tabId;
    document.querySelectorAll('.view-section').forEach(view => {
      view.classList.remove('active');
    });
    const activeView = document.getElementById(`view-${tabId}`);
    if (activeView) {
      activeView.classList.add('active');
    }
  }

  // --- API Client Layer ---
  async fetchApi(endpoint, options = {}) {
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    if (this.accessToken) {
      headers.Authorization = `Bearer ${this.accessToken}`;
    }

    try {
      const res = await fetch(endpoint, {
        ...options,
        headers
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        if (res.status === 401 && this.authRequired) {
          this.accessToken = null;
          window.sessionStorage.removeItem('dw_auth_token');
          this.openModal('modal-auth-login');
        }
        const msg = (body && body.error) || `HTTP ${res.status}`;
        if (options.method && options.method !== 'GET') {
          alert(`Operation failed: ${msg}`);
        }
        return null;
      }
      return body;
    } catch (err) {
      console.warn(`API call failed for ${endpoint}:`, err);
      if (options.method && options.method !== 'GET') {
        alert(`Network error: ${err.message}`);
      }
      return null;
    }
  }

  async fetchAllData() {
    const [
      metrics, customers, jobs, vehicles, drivers, disposal, tanks,
      invoices, payments, handovers, fuel, fuelChecks,
      emergencyMessages, cannotDoReports, pendingPaymentReports, unloadings, salaryTransactions,
      repairRequests, serviceRequests, vehicleAllocations
    ] = await Promise.all([
      this.fetchApi('/api/metrics'),
      this.fetchApi('/api/customers'),
      this.fetchApi('/api/jobs'),
      this.fetchApi('/api/vehicles'),
      this.fetchApi('/api/drivers'),
      this.fetchApi('/api/disposal-sites'),
      this.fetchApi('/api/stock-tanks'),
      this.fetchApi('/api/invoices'),
      this.fetchApi('/api/payments'),
      this.fetchApi('/api/handovers'),
      this.fetchApi('/api/fuel-logs'),
      this.fetchApi('/api/fuel-checks'),
      this.fetchApi('/api/emergency-messages'),
      this.fetchApi('/api/jobs/cannot-do-reports'),
      this.fetchApi('/api/payments/pending-reports'),
      this.fetchApi('/api/disposal-unloadings'),
      this.fetchApi('/api/salary-transactions'),
      this.fetchApi('/api/repair-requests'),
      this.fetchApi('/api/service-requests'),
      this.fetchApi('/api/disposal-sites/allocations')
    ]);

    if (metrics) this.data.metrics = metrics;
    if (customers) this.data.customers = customers;
    if (jobs) this.data.jobs = jobs;
    if (vehicles) this.data.vehicles = vehicles;
    if (drivers) this.data.drivers = drivers;
    if (disposal) this.data.disposalSites = disposal;
    if (tanks) this.data.stockTanks = tanks;
    if (invoices) this.data.invoices = invoices;
    if (payments) this.data.payments = payments;
    if (handovers) this.data.handovers = handovers;
    if (fuel) this.data.fuelLogs = fuel;
    if (fuelChecks) this.data.fuelChecks = fuelChecks;
    if (emergencyMessages) this.data.emergencyMessages = emergencyMessages;
    if (cannotDoReports) this.data.cannotDoReports = cannotDoReports;
    if (pendingPaymentReports) this.data.pendingPaymentReports = pendingPaymentReports;
    if (unloadings) this.data.unloadings = unloadings;
    if (salaryTransactions) this.data.salaryTransactions = salaryTransactions;
    if (repairRequests) this.data.repairRequests = repairRequests;
    if (serviceRequests) this.data.serviceRequests = serviceRequests;
    if (vehicleAllocations) this.data.vehicleAllocations = vehicleAllocations;

    if (Array.isArray(this.data.drivers) && this.data.drivers.length > 0) {
      const cashList = await Promise.all(
        this.data.drivers.map(d => this.fetchApi(`/api/driver-cash-summary?driverId=${encodeURIComponent(d.id)}`))
      );
      this.data.driverCashSummaries = cashList.filter(Boolean);
    }
  }

  // --- Render Orchestrator ---
  renderAll() {
    this.renderKPIs();
    this.renderDashboardJobs();
    this.renderDashboardFleet();
    this.renderDashboardPendingPayments();
    this.renderDispatchTable();
    this.renderEvidenceTable();
    this.renderCustomersTable();
    this.renderUninvoicedJobsTable();
    this.renderInvoicesTable();
    this.renderPendingPaymentsTable();
    this.renderHandoversTable();
    this.renderPaymentsTable();
    this.renderFleetMasterTable();
    this.renderFuelLogsTable();
    this.renderDisposalSitesTable();
    this.renderDriverOpsView();
    this.populateModalSelects();
  }

  // --- Helpers ---
  formatLkr(val) {
    return 'LKR ' + Number(val || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  getCustomer(id) {
    return this.data.customers.find(c => c.id === id);
  }

  getVehicle(id) {
    return this.data.vehicles.find(v => v.id === id);
  }

  getDriver(id) {
    return this.data.drivers.find(d => d.id === id);
  }

  getDisposalSite(id) {
    return this.data.disposalSites.find(s => s.id === id);
  }

  // --- Views Rendering ---
  renderKPIs() {
    const m = this.data.metrics || {};
    document.getElementById('kpi-active-jobs').innerText = m.activeJobsCount || 0;
    document.getElementById('kpi-completed-jobs').innerText = m.completedJobsToday || 0;
    document.getElementById('kpi-today-revenue').innerText = this.formatLkr(m.totalRevenueTodayLkr || 0);
    document.getElementById('kpi-liters-pumped').innerText = `${(m.totalLitersPumpedToday || 0).toLocaleString()} L`;
    document.getElementById('kpi-active-vehicles').innerText = `${m.activeVehiclesCount || 0} / ${this.data.vehicles.length}`;
    document.getElementById('kpi-customer-debt').innerText = this.formatLkr(m.outstandingDebtLkr || 0);
  }

  renderDashboardJobs() {
    const tbody = document.getElementById('dashboard-jobs-table');
    if (!tbody) return;

    if (this.data.jobs.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color: var(--text-muted);">No jobs scheduled today.</td></tr>';
      return;
    }

    tbody.innerHTML = this.data.jobs.slice(0, 5).map(job => {
      const cust = this.getCustomer(job.customerId);
      const veh = this.getVehicle(job.vehicleId);
      const driver = this.getDriver(job.driverId);
      return `
        <tr>
          <td><strong>${job.jobNumber}</strong></td>
          <td>${cust ? cust.name : 'Unknown'}</td>
          <td>${veh ? veh.registrationNumber : 'N/A'}</td>
          <td>${driver ? driver.callingName : 'N/A'}</td>
          <td><span class="badge badge-${job.serviceStatus}">${job.serviceStatus.replace('_', ' ')}</span></td>
          <td>
            <div style="display:flex; gap:4px; flex-wrap:wrap;">
              <button class="btn btn-outline btn-sm" onclick="app.inspectEvidence('${job.id}')">Inspect</button>
              ${job.serviceStatus !== 'completed' ? `<button class="btn btn-outline btn-sm" onclick="app.openAssignJob('${job.id}')">Assign</button>` : ''}
              ${job.serviceStatus === 'completed' ? `<button class="btn btn-accent btn-sm" onclick="app.generateInvoiceFromJob('${job.id}')">Invoice</button>` : ''}
            </div>
          </td>
        </tr>
      `;
    }).join('');
  }

  renderDashboardPendingPayments() {
    const container = document.getElementById('dashboard-pending-payments');
    if (!container) return;
    const pendingInvs = this.data.invoices.filter(i => Number(i.outstandingBalanceLkr || 0) > 0);
    const totalPending = pendingInvs.reduce((s, i) => s + Number(i.outstandingBalanceLkr || 0), 0);

    if (pendingInvs.length === 0) {
      container.innerHTML = `<div style="font-size: 13px; color: var(--accent); font-weight: 600;">✅ Zero unpaid invoices outstanding.</div>`;
      return;
    }

    container.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; padding:8px 10px; background:#fef2f2; border:1px solid #fecaca; border-radius:6px;">
        <span style="font-size:12px; font-weight:600; color:#991b1b;">${pendingInvs.length} Unpaid / Partial Invoice(s)</span>
        <strong style="color:#dc2626;">${this.formatLkr(totalPending)}</strong>
      </div>
      ${pendingInvs.slice(0, 4).map(inv => {
      const cust = this.getCustomer(inv.customerId);
      return `
          <div style="display:flex; justify-content:space-between; align-items:center; padding:6px 0; border-bottom:1px solid var(--border); font-size:12px;">
            <div>
              <strong>${inv.invoiceNumber}</strong> — ${cust ? cust.name : 'Customer'}
              <div style="font-size:11px; color:var(--text-muted);">Due: ${inv.dueDate}</div>
            </div>
            <div style="text-align:right;">
              <strong style="color:var(--danger);">${this.formatLkr(inv.outstandingBalanceLkr)}</strong><br>
              <button class="btn btn-accent btn-sm" style="margin-top:2px;" onclick="app.openPaymentForInvoice('${inv.id}')">Pay</button>
            </div>
          </div>
        `;
    }).join('')}
    `;
  }

  renderDashboardFleet() {
    const fleetContainer = document.getElementById('dashboard-fleet-summary');
    if (fleetContainer) {
      fleetContainer.innerHTML = this.data.vehicles.map(v => {
        const driver = this.getDriver(v.assignedDriverId);
        return `
          <div style="border-bottom: 1px solid var(--border); padding: 8px 0; display: flex; justify-content: space-between; align-items: center;">
            <div>
              <strong style="color: var(--primary);">${v.registrationNumber}</strong> — ${v.make} ${v.model}
              <div style="font-size: 11px; color: var(--text-muted);">Assigned Driver: ${driver ? driver.callingName : 'Unassigned'} | Odo: ${v.currentOdometerKm} km</div>
            </div>
            <div>
              <span class="badge badge-completed">5,000L TANK</span>
            </div>
          </div>
        `;
      }).join('');
    }

    const tanksContainer = document.getElementById('dashboard-tanks-summary');
    if (tanksContainer) {
      tanksContainer.innerHTML = this.data.stockTanks.map(t => {
        const pct = Math.round((t.currentVolumeLiters / t.maxCapacityLiters) * 100);
        return `
          <div style="margin-bottom: 12px;">
            <div style="display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 4px;">
              <strong>${t.tankName} (${t.tankCode})</strong>
              <span>${t.currentVolumeLiters.toLocaleString()}L / ${t.maxCapacityLiters.toLocaleString()}L (${pct}%)</span>
            </div>
            <div style="width: 100%; height: 8px; background: #e2e8f0; border-radius: 4px; overflow: hidden;">
              <div style="width: ${pct}%; height: 100%; background: ${pct > 80 ? 'var(--danger)' : 'var(--accent)'};"></div>
            </div>
          </div>
        `;
      }).join('');
    }
  }

  renderDispatchTable() {
    const tbody = document.getElementById('dispatch-full-table');
    if (!tbody) return;

    tbody.innerHTML = this.data.jobs.map(job => {
      const cust = this.getCustomer(job.customerId);
      const veh = this.getVehicle(job.vehicleId);
      const driver = this.getDriver(job.driverId);
      return `
        <tr>
          <td><strong>${job.jobNumber}</strong></td>
          <td>${job.jobDate}</td>
          <td>
            <strong>${cust ? cust.name : 'Unknown'}</strong><br>
            <span style="font-size: 11px; color: var(--text-muted);">${cust ? cust.serviceAddress : ''}</span>
          </td>
          <td>${veh ? veh.registrationNumber : 'N/A'}</td>
          <td>${driver ? driver.callingName : 'N/A'}</td>
          <td>${job.loadsCompleted} loads (${job.loadFractionLabel || 'Full Load'}${job.litersPumped ? ' — ' + job.litersPumped.toLocaleString() + ' L' : ''})<br><span style="font-size:11px; color:var(--primary); font-weight:700;">Price: ${job.jobPriceLkr !== null && job.jobPriceLkr !== undefined ? this.formatLkr(job.jobPriceLkr) : 'Unset'}</span></td>
          <td><span class="badge badge-${job.serviceStatus}">${job.serviceStatus.replace('_', ' ')}</span></td>
          <td>
            <div style="display: flex; gap: 4px; flex-wrap: wrap;">
              <button class="btn btn-outline btn-sm" onclick="app.inspectEvidence('${job.id}')">View</button>
              ${job.serviceStatus !== 'completed' ? `
                <button class="btn btn-outline btn-sm" onclick="app.openAssignJob('${job.id}')">Assign</button>
                <select class="form-control" style="width: 110px; font-size: 11px; padding: 2px 4px;" onchange="app.quickAdvanceJob('${job.id}', this.value)">
                  <option value="">Move status...</option>
                  <option value="en_route">En Route</option>
                  <option value="on_site">On Site</option>
                  <option value="pumping">Pumping</option>
                  <option value="dumping">Dumping</option>
                  <option value="completed">Complete</option>
                </select>
              ` : `
                <button class="btn btn-accent btn-sm" onclick="app.generateInvoiceFromJob('${job.id}')">Invoice</button>
              `}
            </div>
          </td>
        </tr>
      `;
    }).join('');
  }

  renderEvidenceTable() {
    const tbody = document.getElementById('evidence-table');
    if (!tbody) return;

    tbody.innerHTML = this.data.jobs.map(job => {
      const cust = this.getCustomer(job.customerId);
      const driver = this.getDriver(job.driverId);
      const site = this.getDisposalSite(job.disposalSiteId);
      const hasPre = !!job.preSuctionPhotoUrl;
      const hasPost = !!job.postSuctionPhotoUrl;

      return `
        <tr>
          <td><strong>${job.jobNumber}</strong></td>
          <td>${cust ? cust.name : 'N/A'}</td>
          <td>${driver ? driver.callingName : 'N/A'}</td>
          <td>${site ? site.name : 'Ja-Ela Depot'}</td>
          <td>
            ${hasPre ? '📷 Pre-Photo ' : ''}
            ${hasPost ? '📷 Post-Photo ' : ''}
            ${!hasPre && !hasPost ? '<span style="color: var(--text-muted);">Awaiting photos</span>' : ''}
          </td>
          <td>
            ${job.driverSalaryTurnCredited ? '<span class="badge badge-completed">LKR 1,000 Credited</span>' : '<span class="badge badge-pending">Pending Completion</span>'}
          </td>
          <td>
            <button class="btn btn-primary btn-sm" onclick="app.inspectEvidence('${job.id}')">Inspect Evidence</button>
          </td>
        </tr>
      `;
    }).join('');
  }

  renderCustomersTable() {
    const tbody = document.getElementById('customers-table');
    if (!tbody) return;

    const search = (document.getElementById('customer-search-input')?.value || '').toLowerCase();
    const typeFilter = document.getElementById('customer-type-filter')?.value || 'all';

    const filtered = this.data.customers.filter(c => {
      const matchesSearch = c.name.toLowerCase().includes(search) ||
        c.customerCode.toLowerCase().includes(search) ||
        c.primaryPhone.includes(search) ||
        c.city.toLowerCase().includes(search);
      const matchesType = typeFilter === 'all' || c.customerType === typeFilter;
      return matchesSearch && matchesType;
    });

    tbody.innerHTML = filtered.map(c => `
      <tr>
        <td><code>${c.customerCode}</code></td>
        <td><strong>${c.name}</strong></td>
        <td><span class="badge badge-scheduled">${c.customerType}</span></td>
        <td>${c.contactPerson || '-'}</td>
        <td><a href="tel:${c.primaryPhone}">${c.primaryPhone}</a></td>
        <td>${c.serviceAddress}, ${c.city}</td>
        <td>${c.paymentTermsDays === 0 ? 'Cash on Delivery' : `${c.paymentTermsDays} Days Credit`}</td>
        <td style="font-weight: 700; color: ${c.currentOutstandingBalanceLkr > 0 ? 'var(--danger)' : 'var(--accent)'};">
          ${this.formatLkr(c.currentOutstandingBalanceLkr)}
        </td>
        <td>
          <button class="btn btn-outline btn-sm" onclick="app.openDispatchForCustomer('${c.id}')">+ Dispatch</button>
        </td>
      </tr>
    `).join('');
  }

  filterCustomers() {
    this.renderCustomersTable();
  }

  renderUninvoicedJobsTable() {
    const tbody = document.getElementById('uninvoiced-jobs-table');
    if (!tbody) return;

    const invoicedJobIds = new Set(this.data.invoices.map(i => i.jobId).filter(Boolean));
    const readyJobs = this.data.jobs.filter(j => j.serviceStatus === 'completed' && !invoicedJobIds.has(j.id));

    if (readyJobs.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color: var(--text-muted);">All completed jobs have been invoiced.</td></tr>';
      return;
    }

    tbody.innerHTML = readyJobs.map(j => {
      const cust = this.getCustomer(j.customerId);
      const loads = Math.max(1, Number(j.loadsCompleted || 1));
      return `
        <tr>
          <td><strong>${j.jobNumber}</strong></td>
          <td>${j.jobDate}</td>
          <td>${cust ? cust.name : 'Unknown'}</td>
          <td>${loads} Load(s) (${Number(j.litersPumped || 0).toLocaleString()} L)</td>
          <td>
            <input type="number" class="form-control" id="inv-rate-${j.id}" value="19000" min="1000" step="500" style="width: 120px; padding: 4px 6px;">
          </td>
          <td>
            <button class="btn btn-accent btn-sm" onclick="app.generateInvoiceFromJob('${j.id}', document.getElementById('inv-rate-${j.id}')?.value)">Generate Invoice</button>
          </td>
        </tr>
      `;
    }).join('');
  }

  renderPendingPaymentsTable() {
    const tbody = document.getElementById('pending-payments-table');
    const totalEl = document.getElementById('pending-payments-total');
    if (!tbody) return;

    const pendingInvs = this.data.invoices.filter(i => Number(i.outstandingBalanceLkr || 0) > 0);
    const totalPending = pendingInvs.reduce((s, i) => s + Number(i.outstandingBalanceLkr || 0), 0);
    if (totalEl) totalEl.innerText = this.formatLkr(totalPending);

    if (pendingInvs.length === 0) {
      tbody.innerHTML = '<tr><td colspan="8" style="text-align:center; color: var(--accent);">✅ No pending invoice payments.</td></tr>';
      return;
    }

    tbody.innerHTML = pendingInvs.map(inv => {
      const cust = this.getCustomer(inv.customerId);
      return `
        <tr>
          <td><strong>${inv.invoiceNumber}</strong></td>
          <td>${cust ? cust.name : 'Unknown'}</td>
          <td>${inv.dueDate}</td>
          <td>${this.formatLkr(inv.totalAmountLkr)}</td>
          <td style="color: var(--accent);">${this.formatLkr(inv.paidAmountLkr)}</td>
          <td style="font-weight: 700; color: var(--danger);">${this.formatLkr(inv.outstandingBalanceLkr)}</td>
          <td><span class="badge badge-${inv.paymentStatus}">${inv.paymentStatus.replace('_', ' ')}</span></td>
          <td>
            <button class="btn btn-accent btn-sm" onclick="app.openPaymentForInvoice('${inv.id}')">Record Payment</button>
          </td>
        </tr>
      `;
    }).join('');
  }

  renderInvoicesTable() {
    const tbody = document.getElementById('invoices-table');
    if (!tbody) return;

    tbody.innerHTML = this.data.invoices.map(inv => {
      const cust = this.getCustomer(inv.customerId);
      return `
        <tr>
          <td><strong>${inv.invoiceNumber}</strong></td>
          <td>${inv.issueDate}</td>
          <td>${inv.dueDate}</td>
          <td>${cust ? cust.name : 'Unknown'}</td>
          <td style="font-weight: 700;">${this.formatLkr(inv.totalAmountLkr)}</td>
          <td style="color: var(--accent);">${this.formatLkr(inv.paidAmountLkr)}</td>
          <td style="font-weight: 700; color: ${inv.outstandingBalanceLkr > 0 ? 'var(--danger)' : 'var(--text-muted)'};">${this.formatLkr(inv.outstandingBalanceLkr)}</td>
          <td><span class="badge badge-${inv.paymentStatus}">${inv.paymentStatus.replace('_', ' ')}</span></td>
          <td>
            <button class="btn btn-outline btn-sm" onclick="app.viewPrintInvoice('${inv.id}')">View / Print</button>
            ${inv.outstandingBalanceLkr > 0 ? `<button class="btn btn-accent btn-sm" onclick="app.openPaymentForInvoice('${inv.id}')">Record Payment</button>` : ''}
          </td>
        </tr>
      `;
    }).join('');
  }

  renderHandoversTable() {
    const tbody = document.getElementById('handovers-table');
    if (!tbody) return;

    tbody.innerHTML = this.data.handovers.map(h => {
      const driver = this.getDriver(h.driverId);
      return `
        <tr>
          <td><strong>${h.handoverNumber}</strong></td>
          <td>${driver ? driver.callingName : 'Driver'}</td>
          <td>${h.shiftDate}</td>
          <td style="font-weight: 700;">${this.formatLkr(h.netCashHandedOverLkr)}</td>
          <td><span class="badge badge-${h.verificationStatus}">${h.verificationStatus}</span></td>
          <td>
            ${h.verificationStatus === 'pending' ? `
              <button class="btn btn-accent btn-sm" onclick="app.verifyHandover('${h.id}')">Verify Cash</button>
            ` : `<span style="font-size: 11px; color: var(--accent);">✔ Verified</span>`}
          </td>
        </tr>
      `;
    }).join('');
  }

  renderPaymentsTable() {
    const tbody = document.getElementById('payments-table');
    if (!tbody) return;

    tbody.innerHTML = this.data.payments.map(p => {
      const cust = this.getCustomer(p.customerId);
      return `
        <tr>
          <td><strong>${p.paymentNumber}</strong></td>
          <td>${cust ? cust.name : 'Unknown'}</td>
          <td><span class="badge badge-scheduled">${p.paymentMethod.replace('_', ' ')}</span></td>
          <td style="font-weight: 700; color: var(--accent);">${this.formatLkr(p.amountLkr)}</td>
        </tr>
      `;
    }).join('');
  }

  renderFleetMasterTable() {
    const tbody = document.getElementById('fleet-master-table');
    if (!tbody) return;

    tbody.innerHTML = this.data.vehicles.map(v => {
      const driver = this.getDriver(v.assignedDriverId);
      return `
        <tr>
          <td><strong style="color: var(--primary);">${v.registrationNumber}</strong></td>
          <td>${v.make} ${v.model}</td>
          <td>${v.tankCapacityLiters.toLocaleString()} Liters</td>
          <td>${v.currentOdometerKm.toLocaleString()} KM</td>
          <td>${driver ? driver.fullName : 'Unassigned'}</td>
          <td>${this.formatLkr(v.customerTurnSalaryRateLkr)}</td>
          <td><span class="badge badge-completed">Operational</span></td>
        </tr>
      `;
    }).join('');
  }

  renderFuelLogsTable() {
    const tbody = document.getElementById('fuel-logs-table');
    if (!tbody) return;

    tbody.innerHTML = this.data.fuelLogs.map(f => {
      const veh = this.getVehicle(f.vehicleId);
      const driver = this.getDriver(f.driverId);
      return `
        <tr>
          <td>${f.refuelDate ? new Date(f.refuelDate).toLocaleString() : '-'}</td>
          <td>${veh ? veh.registrationNumber : 'N/A'}</td>
          <td>${driver ? driver.callingName : 'N/A'}</td>
          <td>${f.litersFilled} L</td>
          <td style="font-weight: 700;">${this.formatLkr(f.totalCostLkr)}</td>
          <td>
            ${f.currentOdometerKm ? `Odo: ${f.currentOdometerKm} KM ` : ''}
            ${f.odometerPhotoUrl ? `<a href="${f.odometerPhotoUrl}" target="_blank">📷 Odo</a> ` : ''}
            ${f.meterPhotoAfterUrl ? `<a href="${f.meterPhotoAfterUrl}" target="_blank">📷 Pump</a>` : ''}
            ${!f.odometerPhotoUrl && !f.meterPhotoAfterUrl ? (f.fuelStationName || 'Field Refuel') : ''}
          </td>
        </tr>
      `;
    }).join('');
  }

  renderDisposalSitesTable() {
    const tbody = document.getElementById('disposal-sites-table');
    if (!tbody) return;

    tbody.innerHTML = this.data.disposalSites.map(s => `
      <tr>
        <td><strong>${s.name}</strong><br><span style="font-size: 11px; color: var(--text-muted);">${s.locationAddress}</span></td>
        <td><span class="badge badge-scheduled">${s.siteType.replace('_', ' ')}</span></td>
        <td>${s.standardFeeLkr === 0 ? 'FREE' : this.formatLkr(s.standardFeeLkr)}</td>
      </tr>
    `).join('');
  }

  renderDriverOpsView() {
    const emgEl = document.getElementById('admin-emergency-messages');
    if (emgEl) {
      if (this.data.emergencyMessages.length === 0) {
        emgEl.innerHTML = '<div style="color:var(--text-muted); font-size:12px;">No emergency messages received.</div>';
      } else {
        emgEl.innerHTML = this.data.emergencyMessages.map(m => `
          <div style="border-left:4px solid #dc2626; background:#fef2f2; padding:8px 10px; border-radius:6px; margin-bottom:8px; font-size:12px;">
            <div style="display:flex; justify-content:space-between;">
              <strong>🚨 ${m.driverName} (${m.vehicleReg || 'Bowser'})</strong>
              <span class="badge badge-pending">${(m.severity || 'urgent').toUpperCase()}</span>
            </div>
            <div style="margin:4px 0; color:#7f1d1d;">${m.message}</div>
            <div style="font-size:11px; color:#64748b;">📞 ${m.driverPhone || 'N/A'} | ${new Date(m.timestamp || m.createdAt).toLocaleString()}</div>
          </div>
        `).join('');
      }
    }

    const cdrEl = document.getElementById('admin-cannot-do-reports');
    if (cdrEl) {
      if (this.data.cannotDoReports.length === 0) {
        cdrEl.innerHTML = '<div style="color:var(--text-muted); font-size:12px;">No Cannot Do Job reports pending.</div>';
      } else {
        cdrEl.innerHTML = this.data.cannotDoReports.map(r => {
          const driver = this.getDriver(r.driverId);
          return `
            <div style="border-left:4px solid #d97706; background:#fffbeb; padding:8px 10px; border-radius:6px; margin-bottom:8px; font-size:12px;">
              <div style="display:flex; justify-content:space-between; align-items:center;">
                <strong>${r.jobNumber || r.jobId} — ${driver ? driver.callingName : 'Driver'}</strong>
                <button class="btn btn-outline btn-sm" onclick="app.openAssignJob('${r.jobId}')">Reassign</button>
              </div>
              <div style="font-weight:700; color:#92400e; margin-top:2px;">Reason: ${r.reason}</div>
              ${r.note ? `<div style="margin-top:2px;">${r.note}</div>` : ''}
              ${r.photoDataUrl ? `<div style="margin-top:4px;"><img src="${r.photoDataUrl}" alt="Cannot Do Photo" style="max-height:90px; border-radius:4px;"></div>` : ''}
              <div style="font-size:10px; color:#64748b; margin-top:2px;">${new Date(r.timestamp || r.createdAt).toLocaleString()}</div>
            </div>
          `;
        }).join('');
      }
    }

    const unlEl = document.getElementById('admin-unloadings-table');
    if (unlEl) {
      if (this.data.unloadings.length === 0) {
        unlEl.innerHTML = '<tr><td colspan="7" style="text-align:center; color:var(--text-muted);">No unloading transactions recorded yet.</td></tr>';
      } else {
        unlEl.innerHTML = this.data.unloadings.map(u => {
          const driver = this.getDriver(u.driverId);
          const gb = u.governmentPlantBalanceSnapshot;
          const isGov = u.destinationCategory === 'government_plant' || (gb && gb.isGovernmentPlant);
          const govText = !isGov
            ? '<span style="color:var(--text-muted); font-size:11px;">Not a Government Plant</span>'
            : (gb && gb.allocationConfigured
                ? `Vehicle ${gb.vehicleReg || u.vehicleReg || ''}: Alloc ${gb.allocatedLoads}Lds • Prev Rem: ${gb.previousRemainingLoads} -> Updated Rem: ${gb.updatedRemainingLoads} Loads`
                : `Unloaded: ${gb ? gb.previouslyUnloadedLoads : 0} Load(s) (${gb ? (gb.vehicleReg || u.vehicleReg || 'Vehicle') : 'Vehicle'} — Allocation not set)`);
          return `
            <tr>
              <td>${new Date(u.movementDate).toLocaleString()}</td>
              <td>${driver ? driver.callingName : 'Driver'} (${u.vehicleReg || ''})</td>
              <td><strong>${u.destinationName}</strong><br><span class="badge badge-scheduled">${(u.destinationCategory || '').replace(/_/g, ' ')}</span></td>
              <td>${u.loadFractionLabel || 'Full Load'}${u.volumeLiters ? ' (' + Number(u.volumeLiters).toLocaleString() + ' L)' : ''}</td>
              <td style="font-size:11px;">${govText}</td>
              <td>${this.formatLkr(u.disposalFeePaidLkr)}<br><span class="badge ${u.plantPaymentPending ? 'badge-pending' : 'badge-completed'}">${u.plantPaymentPending ? 'PENDING' : (u.plantPaymentMethod || 'cash')}</span></td>
              <td style="font-size:11px;">
                ${u.receiptPhotoUrl ? `<a href="${u.receiptPhotoUrl}" target="_blank">📷 Receipt</a> ` : ''}
                ${u.notes || '-'}
              </td>
            </tr>
          `;
        }).join('');
      }
    }

    const cashEl = document.getElementById('admin-driver-cash-summary');
    if (cashEl) {
      cashEl.innerHTML = this.data.driverCashSummaries.map(s => {
        const driver = this.getDriver(s.driverId);
        return `
          <div style="border:1px solid var(--border); padding:8px 10px; border-radius:6px; margin-bottom:8px; font-size:12px;">
            <div style="display:flex; justify-content:space-between;">
              <strong>${driver ? driver.fullName : s.driverId}</strong>
              <strong style="color:var(--primary);">Held: ${this.formatLkr(s.verifiedCompanyCashBalanceLkr)}</strong>
            </div>
            <div style="font-size:11px; color:var(--text-muted); margin-top:3px;">
              Collected: ${this.formatLkr(s.totalCashCollectedLkr)} | Verified Handovers: ${this.formatLkr(s.verifiedHandoversLkr)} | Pending Verification: ${this.formatLkr(s.pendingHandoversLkr)}
            </div>
          </div>
        `;
      }).join('') || '<div style="color:var(--text-muted); font-size:12px;">No driver cash summaries available.</div>';
    }

    const pprEl = document.getElementById('admin-pending-payment-reports');
    if (pprEl) {
      pprEl.innerHTML = this.data.pendingPaymentReports.length === 0
        ? '<div style="color:var(--text-muted); font-size:12px;">No driver pending-payment reports.</div>'
        : this.data.pendingPaymentReports.map(p => {
            const cust = this.getCustomer(p.customerId);
            const drv = this.getDriver(p.driverId);
            return `
              <div style="border-left:4px solid #f59e0b; background:#fffbeb; padding:8px 10px; border-radius:6px; margin-bottom:8px; font-size:12px;">
                <strong>${cust ? cust.name : 'Customer'}</strong> (${drv ? drv.callingName : 'Driver'})<br>
                <span>Reason: ${p.reason}</span> ${p.note ? `— ${p.note}` : ''}
                <div style="font-size:10px; color:#64748b;">${new Date(p.timestamp || p.createdAt).toLocaleString()}</div>
              </div>
            `;
          }).join('');
    }

    const allocEl = document.getElementById('admin-gov-allocations-list');
    if (allocEl) {
      const allocs = this.data.vehicleAllocations || [];
      allocEl.innerHTML = allocs.length === 0
        ? '<span style="color:var(--text-muted);">No Vehicle × Government Plant load allocations configured yet.</span>'
        : allocs.map(a => `
            <span class="badge badge-completed" style="margin:2px 6px 2px 0; padding:5px 9px;">
              ${a.vehicleReg || a.vehicleId} @ ${a.plantName || a.disposalSiteId}: <strong>${a.allocatedLoads} Loads</strong>
            </span>
          `).join('');
    }

    const repEl = document.getElementById('admin-repair-requests');
    if (repEl) {
      const reps = this.data.repairRequests || [];
      repEl.innerHTML = reps.length === 0
        ? '<div style="color:var(--text-muted); font-size:12px;">No repair requests reported by drivers.</div>'
        : reps.map(r => `
            <div style="border:1px solid var(--border); padding:8px 10px; border-radius:6px; margin-bottom:8px; font-size:12px;">
              <div style="display:flex; justify-content:space-between; align-items:center;">
                <strong>${r.vehicleReg || r.vehicleId} — ${r.issueCategory} (${(r.urgency || 'medium').toUpperCase()})</strong>
                <span class="badge badge-${r.status === 'completed' ? 'completed' : 'pending'}">${r.status}</span>
              </div>
              <div style="margin:4px 0;">${r.description}</div>
              <div style="display:flex; gap:6px; margin-top:6px;">
                ${['pending', 'in_progress', 'completed'].map(st => `
                  <button class="btn btn-sm ${r.status === st ? 'btn-primary' : 'btn-outline'}" onclick="app.updateRepairStatus('${r.id}', '${st}')">${st.replace('_', ' ')}</button>
                `).join('')}
              </div>
            </div>
          `).join('');
    }

    const srvEl = document.getElementById('admin-service-requests');
    if (srvEl) {
      const srvs = this.data.serviceRequests || [];
      srvEl.innerHTML = srvs.length === 0
        ? '<div style="color:var(--text-muted); font-size:12px;">No vehicle service requests submitted.</div>'
        : srvs.map(s => `
            <div style="border:1px solid var(--border); padding:8px 10px; border-radius:6px; margin-bottom:8px; font-size:12px;">
              <div style="display:flex; justify-content:space-between;">
                <strong>${s.vehicleReg || s.vehicleId} — ${s.serviceType}</strong>
                <span class="badge badge-pending">${s.status}</span>
              </div>
              <div style="color:var(--text-muted); margin-top:2px;">${s.notes}</div>
            </div>
          `).join('');
    }

    const salEl = document.getElementById('admin-salary-transactions-table');
    if (salEl) {
      salEl.innerHTML = this.data.salaryTransactions.length === 0
        ? '<tr><td colspan="7" style="text-align:center; color:var(--text-muted);">No salary transactions recorded yet.</td></tr>'
        : this.data.salaryTransactions.map(t => {
            const drv = this.getDriver(t.driverId);
            return `
              <tr>
                <td><strong>${t.jobNumber || t.jobId}</strong></td>
                <td>${drv ? drv.callingName : 'Driver'}</td>
                <td>${t.loadsCount || 1} (${t.loadFractionLabel || 'Full Load'})</td>
                <td>${this.formatLkr(t.ratePerTurnLkr)}</td>
                <td style="font-weight:700; color:var(--accent);">${this.formatLkr(t.amountLkr)}</td>
                <td><span class="badge badge-${t.status === 'paid' ? 'completed' : 'pending'}">${t.status}</span></td>
                <td>
                  ${t.status !== 'paid' ? `<button class="btn btn-accent btn-sm" onclick="app.markSalaryPaid('${t.id}')">Mark Paid</button>` : '✔ Paid'}
                </td>
              </tr>
            `;
          }).join('');
    }
  }

  async markSalaryPaid(transactionId) {
    const res = await this.fetchApi('/api/salary-transactions/pay', {
      method: 'POST',
      body: JSON.stringify({ transactionId })
    });
    if (res) {
      await this.fetchAllData();
      this.renderAll();
    }
  }

  async handleSetGovAllocation(e) {
    e.preventDefault();
    const payload = Object.fromEntries(new FormData(e.target).entries());
    payload.allocatedLoads = Number(payload.allocatedLoads);
    const res = await this.fetchApi('/api/disposal-sites/allocations', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    if (res) {
      e.target.reset();
      await this.fetchAllData();
      this.renderAll();
      alert(`Saved load allocation (${res.allocatedLoads} loads) for ${res.vehicleReg} @ ${res.plantName}.`);
    }
  }

  async updateRepairStatus(requestId, status) {
    const res = await this.fetchApi('/api/repair-requests/status', {
      method: 'POST',
      body: JSON.stringify({ requestId, status })
    });
    if (res) {
      await this.fetchAllData();
      this.renderAll();
    }
  }

  populateModalSelects() {
    // Customers select for Job Dispatch
    const custSelect = document.getElementById('dispatch-customer-select');
    if (custSelect) {
      custSelect.innerHTML = this.data.customers.map(c => `
        <option value="${c.id}">${c.name} (${c.customerCode} - ${c.city})</option>
      `).join('');
    }

    // Vehicle select for Job Dispatch
    const vehSelect = document.getElementById('dispatch-vehicle-select');
    if (vehSelect) {
      vehSelect.innerHTML = this.data.vehicles.map(v => `
        <option value="${v.id}">${v.registrationNumber} — ${v.make} (${v.tankCapacityLiters}L)</option>
      `).join('');
    }

    // Drivers select for Job Dispatch
    const driverSelect = document.getElementById('dispatch-driver-select');
    if (driverSelect) {
      driverSelect.innerHTML = this.data.drivers.map(d => `
        <option value="${d.id}">${d.callingName} (${d.employeeNumber} - ${d.assignedVehicleReg})</option>
      `).join('');
    }

    // Disposal Sites select
    const dispSelect = document.getElementById('dispatch-disposal-select');
    if (dispSelect) {
      dispSelect.innerHTML = this.data.disposalSites.map(s => `
        <option value="${s.id}">${s.name} (${s.standardFeeLkr === 0 ? 'Free' : 'LKR ' + s.standardFeeLkr})</option>
      `).join('');
    }

    // Payment Customer Select
    const payCustSelect = document.getElementById('payment-customer-select');
    if (payCustSelect) {
      const prev = payCustSelect.value;
      payCustSelect.innerHTML = this.data.customers.map(c => `
        <option value="${c.id}">${c.name} — Balance: ${this.formatLkr(c.currentOutstandingBalanceLkr)}</option>
      `).join('');
      if (prev && this.data.customers.some(c => c.id === prev)) {
        payCustSelect.value = prev;
      }
      if (payCustSelect.value) {
        this.populatePaymentInvoicesSelect(payCustSelect.value);
      }
    }

    // Assign Job modal selects
    const assignVehSelect = document.getElementById('assign-vehicle-select');
    if (assignVehSelect) {
      assignVehSelect.innerHTML = this.data.vehicles.map(v => `
        <option value="${v.id}">${v.registrationNumber} — ${v.make} (${v.tankCapacityLiters}L)</option>
      `).join('');
    }
    const assignDriverSelect = document.getElementById('assign-driver-select');
    if (assignDriverSelect) {
      assignDriverSelect.innerHTML = this.data.drivers.map(d => `
        <option value="${d.id}">${d.callingName} (${d.employeeNumber})</option>
      `).join('');
    }

    // Payment Driver Select
    const payDriverSelect = document.getElementById('payment-driver-select');
    if (payDriverSelect) {
      payDriverSelect.innerHTML = `<option value="">Direct Office / Bank</option>` + this.data.drivers.map(d => `
        <option value="${d.id}">${d.callingName}</option>
      `).join('');
    }

    // Fuel modal selects
    const fuelVehSelect = document.getElementById('fuel-vehicle-select');
    if (fuelVehSelect) {
      fuelVehSelect.innerHTML = this.data.vehicles.map(v => `
        <option value="${v.id}">${v.registrationNumber}</option>
      `).join('');
    }

    const fuelDriverSelect = document.getElementById('fuel-driver-select');
    if (fuelDriverSelect) {
      fuelDriverSelect.innerHTML = this.data.drivers.map(d => `
        <option value="${d.id}">${d.callingName}</option>
      `).join('');
    }

    // Gov Plant Load Allocation selects
    const allocVehSelect = document.getElementById('alloc-vehicle-select');
    if (allocVehSelect) {
      allocVehSelect.innerHTML = this.data.vehicles.map(v => `<option value="${v.id}">${v.registrationNumber}</option>`).join('');
    }
    const allocSiteSelect = document.getElementById('alloc-site-select');
    if (allocSiteSelect) {
      allocSiteSelect.innerHTML = this.data.disposalSites
        .filter(s => s.siteType === 'municipal_plant')
        .map(s => `<option value="${s.id}">${s.name}</option>`)
        .join('');
    }
  }

  // --- Modals Management ---
  openModal(modalId) {
    const el = document.getElementById(modalId);
    if (el) el.classList.add('active');
  }

  closeModal(modalId) {
    const el = document.getElementById(modalId);
    if (el) el.classList.remove('active');
  }

  handleVehicleChange(vehicleId) {
    const veh = this.getVehicle(vehicleId);
    if (veh && veh.assignedDriverId) {
      const driverSelect = document.getElementById('dispatch-driver-select');
      if (driverSelect) {
        driverSelect.value = veh.assignedDriverId;
      }
    }
  }

  openDispatchForCustomer(customerId) {
    this.openModal('modal-create-job');
    const custSelect = document.getElementById('dispatch-customer-select');
    if (custSelect) {
      custSelect.value = customerId;
    }
  }

  populatePaymentInvoicesSelect(customerId, selectedInvoiceId = '') {
    const invSelect = document.getElementById('payment-invoice-select');
    if (!invSelect) return;
    const unpaid = this.data.invoices.filter(
      i => i.customerId === customerId && Number(i.outstandingBalanceLkr || 0) > 0
    );
    invSelect.innerHTML = `<option value="">Auto-allocate oldest unpaid invoice</option>` +
      unpaid.map(i => `<option value="${i.id}">${i.invoiceNumber} — Pending ${this.formatLkr(i.outstandingBalanceLkr)}</option>`).join('');
    if (selectedInvoiceId) {
      invSelect.value = selectedInvoiceId;
    }
  }

  handlePaymentCustomerChange(customerId) {
    this.populatePaymentInvoicesSelect(customerId);
    const firstUnpaid = this.data.invoices.find(
      i => i.customerId === customerId && Number(i.outstandingBalanceLkr || 0) > 0
    );
    const payAmountInput = document.getElementById('payment-amount-input');
    if (payAmountInput && firstUnpaid) {
      payAmountInput.value = firstUnpaid.outstandingBalanceLkr;
    }
  }

  openPaymentForInvoice(invoiceId) {
    const inv = this.data.invoices.find(i => i.id === invoiceId);
    if (inv) {
      this.openModal('modal-record-payment');
      const payCustSelect = document.getElementById('payment-customer-select');
      const payAmountInput = document.getElementById('payment-amount-input');
      if (payCustSelect) payCustSelect.value = inv.customerId;
      this.populatePaymentInvoicesSelect(inv.customerId, inv.id);
      if (payAmountInput) payAmountInput.value = inv.outstandingBalanceLkr;
    }
  }

  openAssignJob(jobId) {
    const job = this.data.jobs.find(j => j.id === jobId);
    if (!job) return;
    this.populateModalSelects();
    const idEl = document.getElementById('assign-job-id');
    const titleEl = document.getElementById('assign-job-title');
    const vehEl = document.getElementById('assign-vehicle-select');
    const drvEl = document.getElementById('assign-driver-select');
    const priceEl = document.getElementById('assign-job-price');
    const notesEl = document.getElementById('assign-job-notes');
    if (idEl) idEl.value = job.id;
    if (titleEl) titleEl.innerText = `Assign Driver & Vehicle — ${job.jobNumber}`;
    if (vehEl) vehEl.value = job.vehicleId;
    if (drvEl) drvEl.value = job.driverId;
    if (priceEl) priceEl.value = job.jobPriceLkr !== null && job.jobPriceLkr !== undefined ? job.jobPriceLkr : '';
    if (notesEl) notesEl.value = job.notes || '';
    this.openModal('modal-assign-job');
  }

  async handleAssignJob(e) {
    e.preventDefault();
    const formData = new FormData(e.target);
    const payload = Object.fromEntries(formData.entries());
    const res = await this.fetchApi('/api/jobs/assign', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    if (res) {
      this.closeModal('modal-assign-job');
      await this.fetchAllData();
      this.renderAll();
      alert(`Updated driver & vehicle assignment for ${res.jobNumber}.`);
    }
  }

  calculateFuelTotal() {
    const liters = parseFloat(document.getElementById('fuel-liters-input')?.value || 0);
    const rate = parseFloat(document.getElementById('fuel-cost-input')?.value || 0);
    const totalInput = document.getElementById('fuel-total-input');
    if (totalInput) totalInput.value = (liters * rate).toFixed(2);
  }

  // --- Actions ---
  async handleCreateCustomer(e) {
    e.preventDefault();
    const formData = new FormData(e.target);
    const payload = Object.fromEntries(formData.entries());
    payload.paymentTermsDays = parseInt(payload.paymentTermsDays || '0', 10);

    const res = await this.fetchApi('/api/customers', {
      method: 'POST',
      body: JSON.stringify(payload)
    });

    if (res) {
      this.closeModal('modal-create-customer');
      e.target.reset();
      await this.fetchAllData();
      this.renderAll();
      alert(`Customer ${res.name} (${res.customerCode}) registered successfully!`);
    }
  }

  async handleCreateJob(e) {
    e.preventDefault();
    const formData = new FormData(e.target);
    const payload = Object.fromEntries(formData.entries());
    payload.customerTurnSalaryRateLkr = parseFloat(payload.customerTurnSalaryRateLkr || '1000');
    if (payload.jobPriceLkr !== undefined && payload.jobPriceLkr !== '') {
      payload.jobPriceLkr = parseFloat(payload.jobPriceLkr);
    } else {
      delete payload.jobPriceLkr;
    }

    const res = await this.fetchApi('/api/jobs', {
      method: 'POST',
      body: JSON.stringify(payload)
    });

    if (res) {
      this.closeModal('modal-create-job');
      e.target.reset();
      await this.fetchAllData();
      this.renderAll();
      alert(`Job ${res.jobNumber} successfully dispatched to driver mobile!`);
    }
  }

  async quickAdvanceJob(jobId, newStatus) {
    if (!newStatus) return;
    const res = await this.fetchApi('/api/jobs/transition', {
      method: 'POST',
      body: JSON.stringify({ jobId, newStatus })
    });
    if (res) {
      await this.fetchAllData();
      this.renderAll();
    }
  }

  async generateInvoiceFromJob(jobId, customRate = null) {
    const payload = { jobId };
    if (customRate !== null && customRate !== undefined && customRate !== '') {
      payload.ratePerLoadLkr = parseFloat(customRate);
    }
    const res = await this.fetchApi('/api/invoices/generate', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    if (res) {
      await this.fetchAllData();
      this.renderAll();
      this.viewPrintInvoice(res.id);
    }
  }

  async handleRecordPayment(e) {
    e.preventDefault();
    const formData = new FormData(e.target);
    const payload = Object.fromEntries(formData.entries());
    payload.amountLkr = parseFloat(payload.amountLkr);
    if (!payload.invoiceId) delete payload.invoiceId;
    if (!payload.collectedByDriverId) delete payload.collectedByDriverId;

    const res = await this.fetchApi('/api/payments', {
      method: 'POST',
      body: JSON.stringify(payload)
    });

    if (res) {
      this.closeModal('modal-record-payment');
      e.target.reset();
      await this.fetchAllData();
      this.renderAll();
      alert(`Payment ${res.paymentNumber} of LKR ${res.amountLkr.toLocaleString()} recorded successfully!`);
    }
  }

  async verifyHandover(handoverId) {
    if (!confirm('Verify driver cash handover and accept into company ledger?')) return;
    const res = await this.fetchApi('/api/handovers/verify', {
      method: 'POST',
      body: JSON.stringify({ handoverId })
    });
    if (res) {
      await this.fetchAllData();
      this.renderAll();
      alert(`Handover ${res.handoverNumber} verified successfully!`);
    }
  }

  async handleRecordFuel(e) {
    e.preventDefault();
    const formData = new FormData(e.target);
    const payload = Object.fromEntries(formData.entries());
    payload.litersFilled = parseFloat(payload.litersFilled);
    payload.costPerLiterLkr = parseFloat(payload.costPerLiterLkr);
    payload.totalCostLkr = parseFloat(payload.totalCostLkr);
    payload.currentOdometerKm = parseInt(payload.currentOdometerKm, 10);
    payload.refuelDate = new Date().toISOString().split('T')[0];

    const res = await this.fetchApi('/api/fuel-logs', {
      method: 'POST',
      body: JSON.stringify(payload)
    });

    if (res) {
      this.closeModal('modal-record-fuel');
      e.target.reset();
      await this.fetchAllData();
      this.renderAll();
      alert('Fuel refueling record logged successfully!');
    }
  }

  async inspectEvidence(jobId) {
    const job = this.data.jobs.find(j => j.id === jobId);
    if (!job) return;

    const cust = this.getCustomer(job.customerId);
    const driver = this.getDriver(job.driverId);
    const veh = this.getVehicle(job.vehicleId);
    const site = this.getDisposalSite(job.disposalSiteId);

    const modalTitle = document.getElementById('evidence-modal-title');
    const modalContent = document.getElementById('evidence-modal-content');

    if (modalTitle) modalTitle.innerText = `Evidence Dossier — ${job.jobNumber}`;
    if (modalContent) {
      modalContent.innerHTML = `
        <div style="margin-bottom: 16px;">
          <h4 style="color: var(--primary); margin-bottom: 4px;">${cust ? cust.name : 'Customer'}</h4>
          <p style="font-size: 12px; color: var(--text-muted);">${cust ? cust.serviceAddress : ''} ${cust && cust.primaryPhone ? `| 📞 ${cust.primaryPhone}` : ''}</p>
        </div>

        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px; font-size: 13px; background: #f8fafc; padding: 12px; border-radius: 6px; margin-bottom: 12px;">
          <div><strong>Vehicle:</strong> ${veh ? veh.registrationNumber : 'N/A'} (${veh ? veh.make : ''})</div>
          <div><strong>Driver:</strong> ${driver ? driver.fullName : 'N/A'}</div>
          <div><strong>Disposal Site:</strong> ${site ? site.name : 'Depot'}</div>
          <div><strong>Turn Salary:</strong> ${job.driverSalaryTurnCredited ? '✅ Credited LKR 1,000' : '⏳ Pending'}</div>
          <div><strong>Loads Completed:</strong> ${job.loadsCompleted}</div>
          <div><strong>Liters Pumped:</strong> ${job.litersPumped.toLocaleString()} Liters</div>
          <div><strong>Odometer Start:</strong> ${job.odometerStartKm ? `${Number(job.odometerStartKm).toLocaleString()} KM` : 'N/A'}</div>
          <div><strong>Odometer End:</strong> ${job.odometerEndKm ? `${Number(job.odometerEndKm).toLocaleString()} KM` : 'N/A'}</div>
        </div>

        ${job.notes ? `
          <div style="background: #fffbeb; border: 1px solid #fde68a; padding: 10px 12px; border-radius: 6px; font-size: 12px; margin-bottom: 14px;">
            <strong>📝 Job Notes:</strong> ${job.notes}
          </div>
        ` : ''}

        <h4 style="margin-bottom: 8px;">Proof of Service Photos</h4>
        <div class="photo-preview-grid">
          <div class="photo-box">
            <strong>Pre-Suction Evidence (On-Site Arrival)</strong>
            ${job.preSuctionPhotoUrl ? `
              <img src="${job.preSuctionPhotoUrl}" alt="Pre-Suction Photo">
            ` : `<p style="padding: 40px 0; color: var(--text-muted);">No pre-suction photo uploaded</p>`}
          </div>
          <div class="photo-box">
            <strong>Post-Suction / Sludge Discharged</strong>
            ${job.postSuctionPhotoUrl ? `
              <img src="${job.postSuctionPhotoUrl}" alt="Post-Suction Photo">
            ` : `<p style="padding: 40px 0; color: var(--text-muted);">No post-suction photo uploaded</p>`}
          </div>
        </div>

        <div id="evidence-stage-timeline" style="margin-top: 14px; font-size: 12px; color: var(--text-muted);">
          Loading stage timeline...
        </div>
      `;
    }

    this.openModal('modal-evidence-viewer');

    const stages = await this.fetchApi(`/api/jobs/stages?jobId=${encodeURIComponent(job.id)}`);
    const timelineEl = document.getElementById('evidence-stage-timeline');
    if (timelineEl) {
      if (Array.isArray(stages) && stages.length > 0) {
        timelineEl.innerHTML = `
          <h4 style="color: var(--primary); margin-bottom: 6px;">Stage History</h4>
          ${stages.map(st => `
            <div style="padding: 6px 8px; border-left: 3px solid var(--primary); background: #f8fafc; margin-bottom: 6px;">
              <strong>${st.stageName.replace(/_/g, ' ').toUpperCase()}</strong>
              <span style="color: var(--text-muted);"> — ${new Date(st.stageTimestamp).toLocaleString()}</span>
              ${st.odometerKm ? ` | Odo: ${Number(st.odometerKm).toLocaleString()} KM` : ''}
              ${st.notes ? `<div style="color:#334155; margin-top:2px;">Note: ${st.notes}</div>` : ''}
            </div>
          `).join('')}
        `;
      } else {
        timelineEl.innerHTML = '<span>No stage transitions recorded yet.</span>';
      }
    }
  }

  viewPrintInvoice(invoiceId) {
    const inv = this.data.invoices.find(i => i.id === invoiceId);
    if (!inv) return;

    const cust = this.getCustomer(inv.customerId);
    const job = this.data.jobs.find(j => j.id === inv.jobId);
    const modalContent = document.getElementById('invoice-modal-content');

    if (modalContent) {
      modalContent.innerHTML = `
        <div class="printable-invoice">
          <div class="invoice-header">
            <div>
              <div class="invoice-title">DW TRANSPORT SERVICES (PVT) LTD</div>
              <p style="font-size: 12px; color: #475569;">
                Gully Bowser, Sludge Suction & Industrial Wastewater Transport<br>
                123 Negombo Road, Ja-Ela, Gampaha District, Western Province<br>
                Tel: +94 77 123 4567 | Reg: PV-123456 | TIN: 100200300
              </p>
            </div>
            <div style="text-align: right;">
              <h2 style="color: #1e3a8a; font-size: 20px;">TAX INVOICE</h2>
              <p><strong>${inv.invoiceNumber}</strong></p>
              <p style="font-size: 12px;">Date: ${inv.issueDate}</p>
              <p style="font-size: 12px;">Due: ${inv.dueDate}</p>
            </div>
          </div>

          <div class="invoice-details-grid">
            <div>
              <strong>BILLED TO:</strong><br>
              <strong>${cust ? cust.name : 'Valued Customer'}</strong><br>
              ${cust ? cust.serviceAddress : ''}<br>
              ${cust ? cust.city : ''}, Sri Lanka<br>
              Phone: ${cust ? cust.primaryPhone : ''}
            </div>
            <div style="text-align: right;">
              <strong>SERVICE DETAILS:</strong><br>
              Reference Job: ${job ? job.jobNumber : 'N/A'}<br>
              Loads: ${job ? job.loadsCompleted : 1} Load(s)<br>
              Payment Terms: ${cust ? cust.paymentTermsDays : 0} Days
            </div>
          </div>

          <table class="data-table" style="margin-bottom: 20px;">
            <thead>
              <tr>
                <th>Description</th>
                <th>Quantity</th>
                <th>Unit Price (LKR)</th>
                <th style="text-align: right;">Total Amount (LKR)</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Gully Bowser Wastewater / Septic Tank Extraction & Safe Municipal Disposal</td>
                <td>${job ? (job.loadsCompleted || 1) : 1} Load</td>
                <td>${(inv.subtotalLkr / Math.max(1, (job?.loadsCompleted || 1))).toLocaleString()}</td>
                <td style="text-align: right; font-weight: 700;">${inv.subtotalLkr.toLocaleString()}</td>
              </tr>
            </tbody>
            <tfoot>
              <tr>
                <td colspan="3" style="text-align: right; font-weight: 700;">Subtotal:</td>
                <td style="text-align: right; font-weight: 700;">LKR ${inv.subtotalLkr.toLocaleString()}</td>
              </tr>
              <tr>
                <td colspan="3" style="text-align: right; font-weight: 700;">Paid Amount:</td>
                <td style="text-align: right; color: #059669; font-weight: 700;">LKR ${inv.paidAmountLkr.toLocaleString()}</td>
              </tr>
              <tr style="font-size: 15px; background: #f8fafc;">
                <td colspan="3" style="text-align: right; font-weight: 700; color: #1e3a8a;">Balance Due:</td>
                <td style="text-align: right; font-weight: 700; color: #1e3a8a;">LKR ${inv.outstandingBalanceLkr.toLocaleString()}</td>
              </tr>
            </tfoot>
          </table>

          <div style="border-top: 1px dashed #cbd5e1; padding-top: 12px; font-size: 11px; color: #475569;">
            <strong>Bank Remittance Details:</strong> Commercial Bank of Ceylon, Ja-Ela Branch | Account: 8001234567 | A/C Name: DW Transport Services (Pvt) Ltd<br>
            Please reference invoice number on your bank transfer slip and email confirmation to <em>accounts@dwtransport.lk</em>.
          </div>
        </div>
      `;
    }

    this.openModal('modal-invoice-viewer');
  }

  async resetDemo() {
    if (!confirm('Reset all operational data back to the clean DW Transport pilot seed?')) return;
    const res = await this.fetchApi('/api/reset', { method: 'POST' });
    if (res) {
      await this.fetchAllData();
      this.renderAll();
      alert('Pilot demo data has been reset to initial state.');
    }
  }
}

// Instantiate on window load
window.app = new AdminApp();
