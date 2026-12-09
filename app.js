/**
 * Church Finance Management System - Frontend Application
 * Works out-of-the-box in Demo Mode, and syncs with Google Apps Script + Google Auth when configured.
 */

const STORAGE_KEYS = {
  CONFIG: 'cf_config_v1',
  DEMO_DATA: 'cf_demo_data_v1',
  OFFLINE_QUEUE: 'cf_offline_queue_v1',
  SESSION: 'cf_session_v1',
  LAST_EMAIL: 'cf_last_email',
  DEMO_FLAG: 'cf_demo_session'
};

// Optional: fill these in so every new device is pre-configured.
const DEFAULT_API_URL = '';
const DEFAULT_CLIENT_ID = '';

const FUNDS = [
  'General Fund',
  'Building Fund',
  'Charity Fund',
  'Mission Fund',
  'Special Event Fund'
];

const state = {
  config: {
    apiUrl: DEFAULT_API_URL,
    clientId: DEFAULT_CLIENT_ID,
    churchName: 'Prayer Power Ministry',
    approvalLimit: 5000
  },
  sessionKey: '',
  user: { email: 'demo@church.org', name: 'Church Admin', role: 'Admin' },
  income: [],
  expenses: [],
  transfers: [],
  donors: [],
  attachments: { inc: null, exp: null }
};

/* ==================== INITIALIZATION ==================== */

document.addEventListener('DOMContentLoaded', () => {
  registerServiceWorker();
  loadConfig();
  setDefaultDates();
  bindEvents();

  boot();
  updateOfflineBadge();
});

function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

function loadConfig() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.CONFIG) || '{}');
    Object.assign(state.config, saved);
  } catch (e) {}
  if (!state.config.apiUrl) state.config.apiUrl = DEFAULT_API_URL;
  if (!state.config.clientId) state.config.clientId = DEFAULT_CLIENT_ID;

  document.getElementById('cfgApiUrl').value = state.config.apiUrl || '';
  document.getElementById('cfgClientId').value = state.config.clientId || '';
  document.getElementById('cfgChurchName').value = state.config.churchName || 'Prayer Power Ministry';
  document.getElementById('cfgApprovalLimit').value = state.config.approvalLimit || 5000;
  updateChurchBranding();
}

function updateChurchBranding() {
  const name = state.config.churchName || 'Prayer Power Ministry';
  document.getElementById('sidebarChurchName').textContent = name;
  document.getElementById('churchSubtitle').textContent = `${name} • Financial Overview`;
}

function setDefaultDates() {
  const today = new Date().toISOString().split('T')[0];
  ['incDate', 'expDate', 'trfDate'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = today;
  });
}

/* ==================== NAVIGATION & EVENTS ==================== */

function bindEvents() {
  // Navigation buttons (sidebar + mobile bottom nav)
  document.querySelectorAll('[data-page]').forEach(btn => {
    btn.addEventListener('click', () => navigateTo(btn.dataset.page));
  });

  // Segmented entry tabs (Income / Expense / Transfer)
  document.querySelectorAll('[data-entry]').forEach(btn => {
    btn.addEventListener('click', () => switchEntryForm(btn.dataset.entry));
  });

  // Income dynamic fields
  document.getElementById('incType').addEventListener('change', toggleIncomeFields);
  document.getElementById('incAnonymous').addEventListener('change', () => {
    const isAnon = document.getElementById('incAnonymous').checked;
    document.getElementById('incDonor').disabled = isAnon;
    if (isAnon) document.getElementById('incDonor').value = '';
  });

  // Transfer dynamic fields
  document.getElementById('trfType').addEventListener('change', (e) => {
    const val = e.target.value;
    const fromEl = document.getElementById('trfFrom');
    const toEl = document.getElementById('trfTo');
    if (val === 'Cash-to-Bank') {
      fromEl.value = 'Cash-in-Hand';
      toEl.value = 'Bank Account';
    } else if (val === 'Bank-to-Cash') {
      fromEl.value = 'Bank Account';
      toEl.value = 'Cash-in-Hand';
    } else {
      fromEl.value = 'General Fund';
      toEl.value = 'Building Fund';
    }
  });

  // File inputs (Camera & Existing File)
  ['incCamera', 'incFile'].forEach(id => {
    document.getElementById(id).addEventListener('change', (e) => handleFileSelect(e, 'inc'));
  });
  ['expCamera', 'expFile'].forEach(id => {
    document.getElementById(id).addEventListener('change', (e) => handleFileSelect(e, 'exp'));
  });

  // Forms submit
  document.getElementById('formIncome').addEventListener('submit', submitIncome);
  document.getElementById('formExpense').addEventListener('submit', submitExpense);
  document.getElementById('formTransfer').addEventListener('submit', submitTransfer);

  // Filters & Search
  document.getElementById('searchQuery').addEventListener('input', renderTransactions);
  document.getElementById('filterType').addEventListener('change', renderTransactions);
  document.getElementById('filterFund').addEventListener('change', renderTransactions);
  document.getElementById('donorSearch').addEventListener('input', renderDonors);
  document.getElementById('analysisFund').addEventListener('change', renderAnalysis);
  document.getElementById('analysisRange').addEventListener('change', renderAnalysis);

  // Export & Settings
  document.getElementById('btnExportCsv').addEventListener('click', exportCsv);
  document.getElementById('btnSaveConfig').addEventListener('click', saveSettings);
  document.getElementById('btnSyncOffline').addEventListener('click', syncOfflineQueue);
  document.getElementById('btnResetDemo').addEventListener('click', resetDemoData);
  document.getElementById('btnResetZero').addEventListener('click', resetEverythingToZero);
  document.getElementById('btnAuth').addEventListener('click', () => (isLiveMode() ? signOut() : showLogin()));
  document.getElementById('btnDemo').addEventListener('click', startDemo);
  document.getElementById('btnLoginSetup').addEventListener('click', saveLoginSetup);
  document.getElementById('btnGoogle').addEventListener('click', openEmailDialog);
  document.getElementById('emailForm').addEventListener('submit', continueWithEmail);
  document.getElementById('btnEmailCancel').addEventListener('click', closeEmailDialog);
  document.getElementById('emailModal').addEventListener('click', (e) => { if (e.target.id === 'emailModal') closeEmailDialog(); });

  toggleIncomeFields();
}

function navigateTo(pageKey) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.getElementById(`page-${pageKey}`).classList.add('active');

  document.querySelectorAll('[data-page]').forEach(b => {
    b.classList.toggle('active', b.dataset.page === pageKey);
  });

  const titles = {
    dashboard: 'Dashboard',
    analysis: 'Financial Analysis',
    add: 'Add Financial Entry',
    transactions: 'Transactions & Reports',
    donors: 'Donor Directory',
    settings: 'Settings & Sync'
  };
  document.getElementById('pageTitle').textContent = titles[pageKey] || 'Dashboard';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function switchEntryForm(type) {
  document.querySelectorAll('[data-entry]').forEach(b => {
    b.classList.toggle('active', b.dataset.entry === type);
  });
  document.getElementById('formIncome').style.display = type === 'income' ? 'grid' : 'none';
  document.getElementById('formExpense').style.display = type === 'expense' ? 'grid' : 'none';
  document.getElementById('formTransfer').style.display = type === 'transfer' ? 'grid' : 'none';
}

function toggleIncomeFields() {
  const type = document.getElementById('incType').value;
  const isWeekly = type === 'Weekly Offering';
  document.getElementById('incServiceWrap').style.display = isWeekly ? 'flex' : 'none';
  document.getElementById('incCount1Wrap').style.display = isWeekly ? 'flex' : 'none';
  document.getElementById('incCount2Wrap').style.display = isWeekly ? 'flex' : 'none';
}

/* ==================== OPTIONAL FILE CAPTURE & COMPRESSION ==================== */

window.triggerFile = function (inputId) {
  document.getElementById(inputId).click();
};

window.clearAttachment = function (prefix) {
  state.attachments[prefix] = null;
  const preview = document.getElementById(`${prefix}Preview`);
  preview.style.display = 'none';
  preview.innerHTML = '';
};

async function handleFileSelect(event, prefix) {
  const file = event.target.files[0];
  if (!file) return;

  try {
    let attachment;
    if (file.type.startsWith('image/')) {
      attachment = await compressImage(file, 1200, 0.75);
    } else {
      const base64 = await readFileAsDataURL(file);
      attachment = { base64, mimeType: file.type || 'application/pdf', fileName: file.name };
    }

    state.attachments[prefix] = attachment;
    const preview = document.getElementById(`${prefix}Preview`);
    preview.style.display = 'flex';
    preview.innerHTML = `
      ${attachment.mimeType.startsWith('image/')
        ? `<img src="${attachment.base64}" alt="Preview" />`
        : `<div style="font-size:28px;">📄</div>`}
      <div style="flex:1; min-width:0;">
        <div style="font-size:13px; font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(attachment.fileName)}</div>
        <div style="font-size:12px; color:var(--text-muted);">Ready to attach</div>
      </div>
      <button type="button" class="btn btn-outline btn-sm" onclick="clearAttachment('${prefix}')">✕</button>
    `;
  } catch (err) {
    showToast('Could not process file. Please try another.');
  } finally {
    event.target.value = '';
  }
}

function readFileAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function compressImage(file, maxWidth, quality) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const base64 = canvas.toDataURL('image/jpeg', quality);
        resolve({
          base64,
          mimeType: 'image/jpeg',
          fileName: file.name.replace(/\.[^.]+$/, '') + '.jpg'
        });
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/* ==================== DATA LOADING (DEMO & LIVE) ==================== */

function isLiveMode() {
  return Boolean(state.config.apiUrl && state.sessionKey);
}

async function loadDemoOrLive() {
  const badge = document.getElementById('modeBadge');
  updateAuthButton();
  if (isLiveMode()) {
    badge.textContent = 'Live Sync';
    badge.className = 'badge badge-live';
    try {
      const data = await callApi('getInitData', {});
      state.user = data.user;
      state.income = data.income || [];
      state.expenses = data.expenses || [];
      state.transfers = data.transfers || [];
      state.donors = data.donors || [];
      document.getElementById('roleBadge').textContent = state.user.role;
      renderAll();
      return;
    } catch (err) {
      if (err.message === 'SESSION_EXPIRED') { signOutLocal('Your session ended. Please sign in again.'); return; }
      showToast('Live sync failed: ' + err.message);
    }
  }

  badge.textContent = 'Demo Mode';
  badge.className = 'badge badge-demo';
  loadDemoData();
  renderAll();
}

function loadDemoData() {
  const saved = localStorage.getItem(STORAGE_KEYS.DEMO_DATA);
  if (saved) {
    const parsed = JSON.parse(saved);
    state.income = parsed.income || [];
    state.expenses = parsed.expenses || [];
    state.transfers = parsed.transfers || [];
    state.donors = parsed.donors || [];
    return;
  }

  // Seed realistic sample data including Telugu Unicode text to verify rendering
  const month = new Date().toISOString().slice(0, 7);
  state.income = [
    {
      ID: 'INC-DEMO-1', Date: `${month}-01`, EntryType: 'Weekly Offering',
      ServiceType: 'Sunday Worship', Fund: 'General Fund', Account: 'Cash-in-Hand',
      PaymentMode: 'Cash', Amount: 18500, DonorName: 'Sunday Congregation',
      IsAnonymous: 'FALSE', Purpose: 'Sunday Offering', CountedBy1: 'Samuel',
      CountedBy2: 'Prakash', ReceiptNo: 'RCP-2026-0001', Notes: 'ఆదివారపు కానుకలు', Status: 'Active'
    },
    {
      ID: 'INC-DEMO-2', Date: `${month}-03`, EntryType: 'Individual Donation',
      ServiceType: '', Fund: 'Building Fund', Account: 'Bank Account',
      PaymentMode: 'UPI', Amount: 10000, DonorName: 'రమేష్ బాబు (Ramesh Babu)',
      IsAnonymous: 'FALSE', Purpose: 'New Hall Construction', RefNo: 'UPI61239845',
      ReceiptNo: 'RCP-2026-0002', Notes: 'మందిర నిర్మాణం కొరకు', Status: 'Active'
    },
    {
      ID: 'INC-DEMO-3', Date: `${month}-05`, EntryType: 'Special Collection',
      ServiceType: '', Fund: 'Charity Fund', Account: 'Bank Account',
      PaymentMode: 'Bank Transfer', Amount: 5000, DonorName: 'Anonymous',
      IsAnonymous: 'TRUE', Purpose: 'Widows & Needy Support', ReceiptNo: 'RCP-2026-0003',
      Notes: '', Status: 'Active'
    }
  ];

  state.expenses = [
    {
      ID: 'EXP-DEMO-1', Date: `${month}-02`, Category: 'Electricity, Rent, and Utilities',
      Fund: 'General Fund', Account: 'Bank Account', PaymentMode: 'UPI',
      Amount: 3200, PaidTo: 'APSPDCL Electricity', Description: 'Monthly power bill',
      VoucherNo: 'VCH-2026-0001', ApprovalStatus: 'Approved', Notes: '', Status: 'Active'
    },
    {
      ID: 'EXP-DEMO-2', Date: `${month}-04`, Category: 'Gadgets and Equipment',
      Fund: 'General Fund', Account: 'Bank Account', PaymentMode: 'Bank Transfer',
      Amount: 7500, PaidTo: 'Grace Audio Systems', Description: 'Wireless Microphone Set',
      VoucherNo: 'VCH-2026-0002', ApprovalStatus: 'Pending', Notes: 'Needs Pastor approval (> ₹5,000)', Status: 'Active'
    }
  ];

  state.transfers = [
    {
      ID: 'TRF-DEMO-1', Date: `${month}-02`, TransferType: 'Cash-to-Bank',
      FromTarget: 'Cash-in-Hand', ToTarget: 'Bank Account', Amount: 15000,
      RefNo: 'DEP-8821', Notes: 'Deposited Sunday cash offering', Status: 'Active'
    }
  ];

  state.donors = [
    { DonorID: 'DNR-0001', Name: 'రమేష్ బాబు (Ramesh Babu)', TotalGiven: 10000, LastDonationDate: `${month}-03` }
  ];

  saveDemoData();
}

function saveDemoData() {
  localStorage.setItem(STORAGE_KEYS.DEMO_DATA, JSON.stringify({
    income: state.income,
    expenses: state.expenses,
    transfers: state.transfers,
    donors: state.donors
  }));
}

function resetDemoData() {
  localStorage.removeItem(STORAGE_KEYS.DEMO_DATA);
  loadDemoData();
  renderAll();
  showToast('Demo data loaded.');
}

async function resetEverythingToZero() {
  const confirmed = confirm(
    'Are you sure you want to reset EVERYTHING to zero?\n\nThis will clear all Income, Expenses, Transfers, and Donors.'
  );
  if (!confirmed) return;

  if (isLiveMode()) {
    try {
      await callApi('resetAllToZero', {});
      localStorage.removeItem(STORAGE_KEYS.OFFLINE_QUEUE);
      updateOfflineBadge();
      await loadDemoOrLive();
      showToast('All Google Sheets records reset to zero.');
    } catch (err) {
      showToast('Error: ' + err.message);
    }
    return;
  }

  state.income = [];
  state.expenses = [];
  state.transfers = [];
  state.donors = [];
  saveDemoData();
  localStorage.removeItem(STORAGE_KEYS.OFFLINE_QUEUE);
  updateOfflineBadge();
  renderAll();
  showToast('All balances and records reset to zero.');
}

/* ==================== FORM SUBMISSIONS ==================== */

async function submitIncome(e) {
  e.preventDefault();
  const isAnon = document.getElementById('incAnonymous').checked;
  const mode = document.getElementById('incMode').value;
  const payload = {
    date: document.getElementById('incDate').value,
    entryType: document.getElementById('incType').value,
    serviceType: document.getElementById('incService').value,
    fund: document.getElementById('incFund').value,
    account: mode === 'Cash' ? 'Cash-in-Hand' : 'Bank Account',
    paymentMode: mode,
    amount: Number(document.getElementById('incAmount').value),
    donorName: isAnon ? 'Anonymous' : document.getElementById('incDonor').value.trim(),
    isAnonymous: isAnon,
    purpose: document.getElementById('incPurpose').value.trim(),
    refNo: document.getElementById('incRef').value.trim(),
    countedBy1: document.getElementById('incCount1').value.trim(),
    countedBy2: document.getElementById('incCount2').value.trim(),
    notes: document.getElementById('incNotes').value.trim(),
    attachment: state.attachments.inc
  };

  if (!navigator.onLine && isLiveMode()) {
    queueOffline('addIncome', payload);
    e.target.reset();
    clearAttachment('inc');
    setDefaultDates();
    return;
  }

  if (isLiveMode()) {
    try {
      const res = await callApi('addIncome', payload);
      showToast(`Saved! Receipt: ${res.receiptNo}`);
      await loadDemoOrLive();
    } catch (err) {
      showToast('Error: ' + err.message);
      return;
    }
  } else {
    const id = 'INC-' + Date.now();
    const receiptNo = `RCP-2026-${String(state.income.length + 1).padStart(4, '0')}`;
    state.income.unshift({
      ID: id, Date: payload.date, EntryType: payload.entryType,
      ServiceType: payload.serviceType, Fund: payload.fund,
      Account: payload.account, PaymentMode: payload.paymentMode,
      Amount: payload.amount, DonorName: payload.donorName || 'Anonymous',
      IsAnonymous: isAnon ? 'TRUE' : 'FALSE', Purpose: payload.purpose,
      RefNo: payload.refNo, CountedBy1: payload.countedBy1, CountedBy2: payload.countedBy2,
      ReceiptNo: receiptNo, AttachmentURL: payload.attachment ? payload.attachment.base64 : '',
      Notes: payload.notes, Status: 'Active'
    });
    if (!isAnon && payload.donorName) {
      const existing = state.donors.find(d => d.Name.toLowerCase() === payload.donorName.toLowerCase());
      if (existing) {
        existing.TotalGiven = Number(existing.TotalGiven) + payload.amount;
        existing.LastDonationDate = payload.date;
      } else {
        state.donors.push({
          DonorID: `DNR-${state.donors.length + 1}`,
          Name: payload.donorName,
          TotalGiven: payload.amount,
          LastDonationDate: payload.date
        });
      }
    }
    saveDemoData();
    renderAll();
    showToast(`Income saved (${receiptNo})`);
  }

  e.target.reset();
  clearAttachment('inc');
  setDefaultDates();
  toggleIncomeFields();
}

async function submitExpense(e) {
  e.preventDefault();
  const mode = document.getElementById('expMode').value;
  const amount = Number(document.getElementById('expAmount').value);
  const payload = {
    date: document.getElementById('expDate').value,
    category: document.getElementById('expCategory').value,
    fund: document.getElementById('expFund').value,
    account: mode === 'Cash' ? 'Cash-in-Hand' : 'Bank Account',
    paymentMode: mode,
    amount,
    paidTo: document.getElementById('expPaidTo').value.trim(),
    description: document.getElementById('expDesc').value.trim(),
    notes: '',
    attachment: state.attachments.exp
  };

  if (!navigator.onLine && isLiveMode()) {
    queueOffline('addExpense', payload);
    e.target.reset();
    clearAttachment('exp');
    setDefaultDates();
    return;
  }

  if (isLiveMode()) {
    try {
      const res = await callApi('addExpense', payload);
      showToast(`Saved! Voucher: ${res.voucherNo} (${res.approvalStatus})`);
      await loadDemoOrLive();
    } catch (err) {
      showToast('Error: ' + err.message);
      return;
    }
  } else {
    const voucherNo = `VCH-2026-${String(state.expenses.length + 1).padStart(4, '0')}`;
    const needsApproval = amount > Number(state.config.approvalLimit || 5000);
    state.expenses.unshift({
      ID: 'EXP-' + Date.now(), Date: payload.date, Category: payload.category,
      Fund: payload.fund, Account: payload.account, PaymentMode: payload.paymentMode,
      Amount: payload.amount, PaidTo: payload.paidTo, Description: payload.description,
      VoucherNo: voucherNo, ApprovalStatus: needsApproval ? 'Pending' : 'Approved',
      AttachmentURL: payload.attachment ? payload.attachment.base64 : '', Status: 'Active'
    });
    saveDemoData();
    renderAll();
    showToast(`Expense saved (${voucherNo})`);
  }

  e.target.reset();
  clearAttachment('exp');
  setDefaultDates();
}

async function submitTransfer(e) {
  e.preventDefault();
  const payload = {
    date: document.getElementById('trfDate').value,
    transferType: document.getElementById('trfType').value,
    fromTarget: document.getElementById('trfFrom').value.trim(),
    toTarget: document.getElementById('trfTo').value.trim(),
    amount: Number(document.getElementById('trfAmount').value),
    refNo: document.getElementById('trfRef').value.trim(),
    notes: document.getElementById('trfNotes').value.trim()
  };

  if (isLiveMode()) {
    try {
      await callApi('addTransfer', payload);
      showToast('Transfer recorded.');
      await loadDemoOrLive();
    } catch (err) {
      showToast('Error: ' + err.message);
      return;
    }
  } else {
    state.transfers.unshift({
      ID: 'TRF-' + Date.now(), Date: payload.date, TransferType: payload.transferType,
      FromTarget: payload.fromTarget, ToTarget: payload.toTarget,
      Amount: payload.amount, RefNo: payload.refNo, Notes: payload.notes, Status: 'Active'
    });
    saveDemoData();
    renderAll();
    showToast('Transfer saved.');
  }

  e.target.reset();
  setDefaultDates();
}

/* ==================== RENDERING ==================== */

function renderAll() {
  renderDashboard();
  renderAnalysis();
  renderTransactions();
  renderDonors();
}

function renderDashboard() {
  const totalInc = state.income.reduce((s, r) => s + Number(r.Amount || 0), 0);
  const totalExp = state.expenses.reduce((s, r) => s + Number(r.Amount || 0), 0);
  const balance = totalInc - totalExp;

  let cashBal = 0;
  let bankBal = 0;

  state.income.forEach(r => {
    if (r.Account === 'Cash-in-Hand') cashBal += Number(r.Amount || 0);
    else bankBal += Number(r.Amount || 0);
  });
  state.expenses.forEach(r => {
    if (r.Account === 'Cash-in-Hand') cashBal -= Number(r.Amount || 0);
    else bankBal -= Number(r.Amount || 0);
  });
  state.transfers.forEach(t => {
    const amt = Number(t.Amount || 0);
    if (t.FromTarget === 'Cash-in-Hand') cashBal -= amt;
    if (t.FromTarget === 'Bank Account') bankBal -= amt;
    if (t.ToTarget === 'Cash-in-Hand') cashBal += amt;
    if (t.ToTarget === 'Bank Account') bankBal += amt;
  });

  document.getElementById('kpiIncome').textContent = fmtINR(totalInc);
  document.getElementById('kpiExpense').textContent = fmtINR(totalExp);
  document.getElementById('kpiBalance').textContent = fmtINR(balance);
  document.getElementById('kpiAccounts').innerHTML = `Cash: ${fmtINR(cashBal)}<br>Bank: ${fmtINR(bankBal)}`;

  // Fund balances
  const fundMap = {};
  FUNDS.forEach(f => (fundMap[f] = 0));
  state.income.forEach(r => (fundMap[r.Fund] = (fundMap[r.Fund] || 0) + Number(r.Amount || 0)));
  state.expenses.forEach(r => (fundMap[r.Fund] = (fundMap[r.Fund] || 0) - Number(r.Amount || 0)));
  state.transfers.filter(t => t.TransferType === 'Inter-Fund').forEach(t => {
    fundMap[t.FromTarget] = (fundMap[t.FromTarget] || 0) - Number(t.Amount || 0);
    fundMap[t.ToTarget] = (fundMap[t.ToTarget] || 0) + Number(t.Amount || 0);
  });

  document.getElementById('fundBalances').innerHTML = Object.entries(fundMap).map(([name, val]) => `
    <div class="fund-item">
      <div class="fund-name">${escapeHtml(name)}</div>
      <div class="fund-bal">${fmtINR(val)}</div>
    </div>
  `).join('');

  // Monthly Chart
  const monthMap = {};
  state.income.forEach(r => {
    const m = String(r.Date || '').slice(0, 7);
    if (!m) return;
    monthMap[m] = monthMap[m] || { inc: 0, exp: 0 };
    monthMap[m].inc += Number(r.Amount || 0);
  });
  state.expenses.forEach(r => {
    const m = String(r.Date || '').slice(0, 7);
    if (!m) return;
    monthMap[m] = monthMap[m] || { inc: 0, exp: 0 };
    monthMap[m].exp += Number(r.Amount || 0);
  });

  const months = Object.keys(monthMap).sort().slice(-6);
  const maxMonthVal = Math.max(1, ...months.map(m => Math.max(monthMap[m].inc, monthMap[m].exp)));
  document.getElementById('monthlyChart').innerHTML = months.length
    ? months.map(m => `
      <div class="bar-row">
        <div class="bar-meta"><span>${m}</span><span>+${fmtINR(monthMap[m].inc)} / -${fmtINR(monthMap[m].exp)}</span></div>
        <div class="bar-track"><div class="bar-fill" style="width:${(monthMap[m].inc / maxMonthVal) * 100}%; background:var(--income);"></div></div>
        <div class="bar-track"><div class="bar-fill" style="width:${(monthMap[m].exp / maxMonthVal) * 100}%; background:var(--expense);"></div></div>
      </div>
    `).join('')
    : '<p style="color:var(--text-muted); font-size:14px;">No monthly data yet.</p>';

  // Category Breakdown
  const catMap = {};
  state.expenses.forEach(r => {
    catMap[r.Category] = (catMap[r.Category] || 0) + Number(r.Amount || 0);
  });
  const cats = Object.entries(catMap).sort((a, b) => b[1] - a[1]);
  const maxCat = Math.max(1, ...cats.map(c => c[1]));
  document.getElementById('categoryChart').innerHTML = cats.length
    ? cats.map(([cat, amt]) => `
      <div class="bar-row">
        <div class="bar-meta"><span>${escapeHtml(cat)}</span><span>${fmtINR(amt)}</span></div>
        <div class="bar-track"><div class="bar-fill" style="width:${(amt / maxCat) * 100}%;"></div></div>
      </div>
    `).join('')
    : '<p style="color:var(--text-muted); font-size:14px;">No expenses recorded yet.</p>';
}

/* ==================== GRAPHIC ANALYSIS ==================== */

function renderAnalysis() {
  const fundFilter = document.getElementById('analysisFund').value;
  const rangeFilter = document.getElementById('analysisRange').value;
  const now = new Date();
  const curMonth = now.toISOString().slice(0, 7);
  const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1).toISOString().slice(0, 10);

  const inScope = (row) => {
    if (fundFilter !== 'ALL' && row.Fund !== fundFilter) return false;
    if (rangeFilter === 'MONTH' && !String(row.Date || '').startsWith(curMonth)) return false;
    if (rangeFilter === '6M' && String(row.Date || '') < sixMonthsAgo) return false;
    return true;
  };

  const incList = state.income.filter(inScope);
  const expList = state.expenses.filter(inScope);

  const totalInc = incList.reduce((s, r) => s + Number(r.Amount || 0), 0);
  const totalExp = expList.reduce((s, r) => s + Number(r.Amount || 0), 0);
  const net = totalInc - totalExp;

  // 1. Donut Chart: Incoming vs Outgoing
  document.getElementById('graphicRatio').innerHTML = buildDonutSvg([
    { label: 'Incoming', value: totalInc, color: '#059669' },
    { label: 'Outgoing', value: totalExp, color: '#dc2626' }
  ], 'Net Balance', fmtINR(net));

  // 2. Donut Chart: Payment Modes (Incoming)
  const modeColors = { Cash: '#1e3a8a', UPI: '#3b82f6', 'Bank Transfer': '#0891b2', Cheque: '#d97706' };
  const modeMap = {};
  incList.forEach(r => {
    const m = r.PaymentMode || 'Cash';
    modeMap[m] = (modeMap[m] || 0) + Number(r.Amount || 0);
  });
  const modeSegments = Object.entries(modeMap).map(([k, v]) => ({
    label: k, value: v, color: modeColors[k] || '#64748b'
  }));
  document.getElementById('graphicModes').innerHTML = buildDonutSvg(modeSegments, 'Incoming', fmtINR(totalInc));

  // 3. Grouped Bar Chart: Incoming vs Outgoing Trend (auto-group by Month or Day)
  const uniqueMonths = new Set([...incList, ...expList].map(r => String(r.Date || '').slice(0, 7)).filter(Boolean));
  const useDaily = uniqueMonths.size <= 1;
  const trendMap = {};

  incList.forEach(r => {
    const key = useDaily ? String(r.Date || '') : String(r.Date || '').slice(0, 7);
    if (!key) return;
    trendMap[key] = trendMap[key] || { inc: 0, exp: 0 };
    trendMap[key].inc += Number(r.Amount || 0);
  });
  expList.forEach(r => {
    const key = useDaily ? String(r.Date || '') : String(r.Date || '').slice(0, 7);
    if (!key) return;
    trendMap[key] = trendMap[key] || { inc: 0, exp: 0 };
    trendMap[key].exp += Number(r.Amount || 0);
  });

  document.getElementById('graphicTrend').innerHTML = buildGroupedBarSvg(trendMap, useDaily);

  // 4. Incoming by Fund
  const fundMap = {};
  incList.forEach(r => {
    fundMap[r.Fund] = (fundMap[r.Fund] || 0) + Number(r.Amount || 0);
  });
  const fundEntries = Object.entries(fundMap).sort((a, b) => b[1] - a[1]);
  const maxFund = Math.max(1, ...fundEntries.map(e => e[1]));
  document.getElementById('graphicFunds').innerHTML = fundEntries.length
    ? fundEntries.map(([f, v]) => `
      <div class="bar-row">
        <div class="bar-meta"><span>${escapeHtml(f)}</span><span>${fmtINR(v)}</span></div>
        <div class="bar-track"><div class="bar-fill" style="width:${(v / maxFund) * 100}%; background:var(--income);"></div></div>
      </div>`).join('')
    : '<p style="color:var(--text-muted); font-size:14px;">No incoming data in this range.</p>';

  // 5. Outgoing by Category
  const catMap = {};
  expList.forEach(r => {
    catMap[r.Category] = (catMap[r.Category] || 0) + Number(r.Amount || 0);
  });
  const catEntries = Object.entries(catMap).sort((a, b) => b[1] - a[1]);
  const maxCat = Math.max(1, ...catEntries.map(e => e[1]));
  document.getElementById('graphicCategories').innerHTML = catEntries.length
    ? catEntries.map(([c, v]) => `
      <div class="bar-row">
        <div class="bar-meta"><span>${escapeHtml(c)}</span><span>${fmtINR(v)}</span></div>
        <div class="bar-track"><div class="bar-fill" style="width:${(v / maxCat) * 100}%; background:var(--expense);"></div></div>
      </div>`).join('')
    : '<p style="color:var(--text-muted); font-size:14px;">No outgoing data in this range.</p>';
}

function buildDonutSvg(segments, centerLabel, centerValue) {
  const total = segments.reduce((s, seg) => s + seg.value, 0);
  const r = 56;
  const c = 2 * Math.PI * r;
  let offset = 0;

  const circles = total > 0
    ? segments.filter(s => s.value > 0).map(seg => {
        const dash = (seg.value / total) * c;
        const el = `<circle cx="80" cy="80" r="${r}" fill="transparent" stroke="${seg.color}" stroke-width="22" stroke-dasharray="${dash} ${c}" stroke-dashoffset="${-offset}" transform="rotate(-90 80 80)" />`;
        offset += dash;
        return el;
      }).join('')
    : `<circle cx="80" cy="80" r="${r}" fill="transparent" stroke="#e2e8f0" stroke-width="22" />`;

  const legend = segments.length
    ? segments.map(seg => {
        const pct = total > 0 ? Math.round((seg.value / total) * 100) : 0;
        return `
          <div class="legend-row">
            <span><span class="legend-dot" style="background:${seg.color};"></span>${escapeHtml(seg.label)}</span>
            <strong>${fmtINR(seg.value)} (${pct}%)</strong>
          </div>`;
      }).join('')
    : '<div class="legend-row"><span>No data available</span><strong>₹0</strong></div>';

  return `
    <svg width="160" height="160" viewBox="0 0 160 160" aria-label="${escapeHtml(centerLabel)}">
      ${circles}
      <text x="80" y="75" text-anchor="middle" font-size="11" fill="#64748b" font-weight="600">${escapeHtml(centerLabel)}</text>
      <text x="80" y="94" text-anchor="middle" font-size="14" fill="#0f172a" font-weight="700">${escapeHtml(centerValue)}</text>
    </svg>
    <div class="graphic-legend">${legend}</div>`;
}

function buildGroupedBarSvg(trendMap, useDaily) {
  const keys = Object.keys(trendMap).sort();
  if (!keys.length) {
    return '<p style="color:var(--text-muted); font-size:14px; text-align:center; padding:24px 0;">No incoming or outgoing data available yet.</p>';
  }

  const maxVal = Math.max(1, ...keys.map(k => Math.max(trendMap[k].inc, trendMap[k].exp)));
  const colW = 72;
  const width = Math.max(320, keys.length * colW + 40);
  const height = 210;
  const chartH = 140;
  const baseY = 165;

  const bars = keys.map((k, idx) => {
    const x = 24 + idx * colW;
    const incH = Math.round((trendMap[k].inc / maxVal) * chartH);
    const expH = Math.round((trendMap[k].exp / maxVal) * chartH);
    const shortLabel = useDaily ? k.slice(5) : k;
    return `
      <g>
        <rect x="${x}" y="${baseY - incH}" width="20" height="${incH}" rx="4" fill="#059669" />
        <rect x="${x + 24}" y="${baseY - expH}" width="20" height="${expH}" rx="4" fill="#dc2626" />
        <text x="${x + 22}" y="${baseY + 18}" text-anchor="middle" font-size="11" fill="#475569">${escapeHtml(shortLabel)}</text>
      </g>`;
  }).join('');

  return `
    <svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
      <line x1="16" y1="${baseY}" x2="${width - 16}" y2="${baseY}" stroke="#cbd5e1" stroke-width="1.5" />
      ${bars}
    </svg>
    <div style="display:flex; gap:16px; font-size:12px; color:var(--text-muted); margin-top:4px;">
      <span><span class="legend-dot" style="background:#059669;"></span>Incoming</span>
      <span><span class="legend-dot" style="background:#dc2626;"></span>Outgoing</span>
    </div>`;
}

function renderTransactions() {
  const query = document.getElementById('searchQuery').value.toLowerCase().trim();
  const typeFilter = document.getElementById('filterType').value;
  const fundFilter = document.getElementById('filterFund').value;

  const combined = [
    ...state.income.map(r => ({ ...r, _kind: 'Income' })),
    ...state.expenses.map(r => ({ ...r, _kind: 'Expense' })),
    ...state.transfers.map(r => ({ ...r, _kind: 'Transfer' }))
  ].sort((a, b) => String(b.Date).localeCompare(String(a.Date)));

  const filtered = combined.filter(item => {
    if (typeFilter !== 'ALL' && item._kind !== typeFilter) return false;
    if (fundFilter !== 'ALL' && item.Fund !== fundFilter) return false;
    if (query) {
      const hay = JSON.stringify(item).toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  const listEl = document.getElementById('txList');
  if (!filtered.length) {
    listEl.innerHTML = '<p style="color:var(--text-muted); text-align:center; padding:24px 0;">No matching records found.</p>';
    return;
  }

  listEl.innerHTML = filtered.map(item => {
    if (item._kind === 'Income') {
      return `
        <div class="tx-card">
          <div class="tx-top">
            <div>
              <div class="tx-title">${escapeHtml(item.DonorName || item.EntryType)}</div>
              <div class="tx-meta">${escapeHtml(item.Date)} • ${escapeHtml(item.Fund)} • ${escapeHtml(item.PaymentMode)} • ${escapeHtml(item.ReceiptNo || '')}</div>
              ${item.Purpose || item.Notes ? `<div class="tx-meta">${escapeHtml(item.Purpose || '')} ${escapeHtml(item.Notes || '')}</div>` : ''}
            </div>
            <div class="tx-amount text-income">+${fmtINR(item.Amount)}</div>
          </div>
          <div class="tx-actions">
            <button class="btn btn-outline btn-sm" onclick="shareReceipt('${item.ID}')">📤 Share Receipt</button>
            ${item.AttachmentURL ? `<button class="btn btn-outline btn-sm" onclick="viewAttachment('${item.ID}', 'Income')">📎 View Proof</button>` : ''}
            ${state.user.role === 'Admin' ? `<button class="btn btn-outline btn-sm" onclick="deleteRecord('Income', '${item.ID}')">🗑 Delete</button>` : ''}
          </div>
        </div>`;
    }
    if (item._kind === 'Expense') {
      const badgeClass = item.ApprovalStatus === 'Pending' ? 'badge-pending' : 'badge-approved';
      return `
        <div class="tx-card">
          <div class="tx-top">
            <div>
              <div class="tx-title">${escapeHtml(item.PaidTo)} <span class="badge ${badgeClass}">${escapeHtml(item.ApprovalStatus)}</span></div>
              <div class="tx-meta">${escapeHtml(item.Date)} • ${escapeHtml(item.Category)} • ${escapeHtml(item.Fund)} • ${escapeHtml(item.VoucherNo || '')}</div>
              ${item.Description ? `<div class="tx-meta">${escapeHtml(item.Description)}</div>` : ''}
            </div>
            <div class="tx-amount text-expense">-${fmtINR(item.Amount)}</div>
          </div>
          <div class="tx-actions">
            ${item.ApprovalStatus === 'Pending' && state.user.role === 'Admin'
              ? `<button class="btn btn-primary btn-sm" onclick="approveExpense('${item.ID}')">✓ Approve</button>` : ''}
            ${item.AttachmentURL ? `<button class="btn btn-outline btn-sm" onclick="viewAttachment('${item.ID}', 'Expense')">📎 View Bill</button>` : ''}
            ${state.user.role === 'Admin' ? `<button class="btn btn-outline btn-sm" onclick="deleteRecord('Expense', '${item.ID}')">🗑 Delete</button>` : ''}
          </div>
        </div>`;
    }
    return `
      <div class="tx-card">
        <div class="tx-top">
          <div>
            <div class="tx-title">🔄 ${escapeHtml(item.TransferType)}: ${escapeHtml(item.FromTarget)} → ${escapeHtml(item.ToTarget)}</div>
            <div class="tx-meta">${escapeHtml(item.Date)} ${item.RefNo ? '• Ref: ' + escapeHtml(item.RefNo) : ''}</div>
            ${item.Notes ? `<div class="tx-meta">${escapeHtml(item.Notes)}</div>` : ''}
          </div>
          <div class="tx-amount text-primary">${fmtINR(item.Amount)}</div>
        </div>
      </div>`;
  }).join('');
}

function renderDonors() {
  const q = document.getElementById('donorSearch').value.toLowerCase().trim();
  const list = state.donors.filter(d => !q || String(d.Name).toLowerCase().includes(q));
  const el = document.getElementById('donorList');

  if (!list.length) {
    el.innerHTML = '<p style="color:var(--text-muted); text-align:center; padding:24px 0;">No donors found.</p>';
    return;
  }

  el.innerHTML = list.map(d => `
    <div class="tx-card">
      <div class="tx-top">
        <div>
          <div class="tx-title">${escapeHtml(d.Name)}</div>
          <div class="tx-meta">Last donation: ${escapeHtml(d.LastDonationDate || '-')}</div>
        </div>
        <div class="tx-amount text-income">${fmtINR(d.TotalGiven)}</div>
      </div>
    </div>
  `).join('');
}

/* ==================== ACTIONS: RECEIPT SHARE, APPROVE, DELETE, EXPORT ==================== */

window.shareReceipt = async function (incomeId) {
  const rec = state.income.find(r => r.ID === incomeId);
  if (!rec) return;

  let pdfLink = '';
  if (isLiveMode()) {
    try {
      showToast('Generating PDF receipt...');
      const res = await callApi('generateReceiptPDF', { id: incomeId });
      pdfLink = res.pdfUrl;
    } catch (err) {
      showToast('PDF error: ' + err.message);
    }
  }

  const text = `${state.config.churchName} - Donation Receipt\nReceipt No: ${rec.ReceiptNo}\nDate: ${rec.Date}\nDonor: ${rec.DonorName}\nAmount: ${fmtINR(rec.Amount)}\nFund: ${rec.Fund}${pdfLink ? `\nPDF Receipt: ${pdfLink}` : ''}`;

  if (navigator.share) {
    try {
      await navigator.share({ title: `Receipt ${rec.ReceiptNo}`, text });
      return;
    } catch (e) {}
  }

  const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
  window.open(waUrl, '_blank');
};

window.viewAttachment = function (id, kind) {
  const arr = kind === 'Income' ? state.income : state.expenses;
  const item = arr.find(r => r.ID === id);
  if (!item || !item.AttachmentURL) return;

  if (item.AttachmentURL.startsWith('data:')) {
    const win = window.open();
    win.document.write(`<img src="${item.AttachmentURL}" style="max-width:100%; height:auto;" />`);
  } else {
    window.open(item.AttachmentURL, '_blank');
  }
};

window.approveExpense = async function (id) {
  if (isLiveMode()) {
    try {
      await callApi('approveExpense', { id });
      showToast('Expense approved.');
      await loadDemoOrLive();
    } catch (err) {
      showToast('Error: ' + err.message);
    }
  } else {
    const item = state.expenses.find(e => e.ID === id);
    if (item) {
      item.ApprovalStatus = 'Approved';
      saveDemoData();
      renderAll();
      showToast('Expense approved.');
    }
  }
};

window.deleteRecord = async function (entityType, id) {
  if (!confirm('Delete this entry?')) return;
  if (isLiveMode()) {
    try {
      await callApi('deleteEntry', { entityType, id });
      showToast('Deleted.');
      await loadDemoOrLive();
    } catch (err) {
      showToast('Error: ' + err.message);
    }
  } else {
    if (entityType === 'Income') state.income = state.income.filter(r => r.ID !== id);
    if (entityType === 'Expense') state.expenses = state.expenses.filter(r => r.ID !== id);
    saveDemoData();
    renderAll();
    showToast('Deleted.');
  }
};

function exportCsv() {
  const rows = [['Type', 'Date', 'Fund', 'Account', 'PaymentMode', 'Party/Donor', 'Category/Purpose', 'Amount', 'Ref/Receipt']];
  state.income.forEach(r => rows.push(['Income', r.Date, r.Fund, r.Account, r.PaymentMode, r.DonorName, r.Purpose || r.EntryType, r.Amount, r.ReceiptNo]));
  state.expenses.forEach(r => rows.push(['Expense', r.Date, r.Fund, r.Account, r.PaymentMode, r.PaidTo, r.Category, -Number(r.Amount), r.VoucherNo]));

  const csvContent = '\uFEFF' + rows.map(r => r.map(c => `"${String(c || '').replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Church_Finance_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/* ==================== GOOGLE AUTH & API ==================== */

/* ----- Login & session ----- */

function boot() {
  const key = localStorage.getItem(STORAGE_KEYS.SESSION);
  if (state.config.apiUrl && key) {
    state.sessionKey = key;
    hideLogin();
    loadDemoOrLive();
  } else if (sessionStorage.getItem(STORAGE_KEYS.DEMO_FLAG)) {
    hideLogin();
    loadDemoOrLive();
  } else {
    showLogin();
  }
}

function showLogin() {
  document.getElementById('loginApiUrl').value = state.config.apiUrl || '';
  document.getElementById('loginClientId').value = state.config.clientId || '';
  document.getElementById('loginScreen').hidden = false;
  initGoogleSignIn();
}

function hideLogin() {
  document.getElementById('loginScreen').hidden = true;
}

function setLoginMsg(text) {
  document.getElementById('loginMsg').textContent = text || '';
}

function updateAuthButton() {
  document.getElementById('btnAuth').textContent = isLiveMode() ? 'Sign out' : 'Sign in';
}

function startDemo() {
  sessionStorage.setItem(STORAGE_KEYS.DEMO_FLAG, '1');
  hideLogin();
  loadDemoOrLive();
}

function saveLoginSetup() {
  state.config.apiUrl = document.getElementById('loginApiUrl').value.trim();
  state.config.clientId = document.getElementById('loginClientId').value.trim();
  localStorage.setItem(STORAGE_KEYS.CONFIG, JSON.stringify(state.config));
  document.getElementById('cfgApiUrl').value = state.config.apiUrl;
  document.getElementById('cfgClientId').value = state.config.clientId;
  initGoogleSignIn();
}

function whenGoogleReady() {
  return new Promise((resolve, reject) => {
    let tries = 0;
    const timer = setInterval(() => {
      if (window.google && google.accounts && google.accounts.oauth2) { clearInterval(timer); resolve(); }
      else if (++tries > 100) { clearInterval(timer); reject(new Error('timeout')); }
    }, 100);
  });
}

function isValidClientId(id) {
  return /^\d+-[a-z0-9_-]+\.apps\.googleusercontent\.com$/i.test(id);
}

function initGoogleSignIn() {
  const btn = document.getElementById('btnGoogle');
  btn.disabled = true;
  state.config.apiUrl = (state.config.apiUrl || '').trim();
  state.config.clientId = (state.config.clientId || '').trim();
  if (!state.config.apiUrl || !state.config.clientId) {
    setLoginMsg('Add the Web App URL and Client ID under Connection settings.');
    document.getElementById('loginSetup').open = true;
    return;
  }
  if (!isValidClientId(state.config.clientId)) {
    setLoginMsg('The Client ID looks wrong. It should look like 123456789-abc...apps.googleusercontent.com. Copy it again from Google Cloud, under Clients.');
    document.getElementById('loginSetup').open = true;
    return;
  }
  setLoginMsg('');
  whenGoogleReady()
    .then(() => { btn.disabled = false; })
    .catch(() => setLoginMsg('Google sign-in could not load. Check your internet and reload the page.'));
}

function openEmailDialog() {
  const input = document.getElementById('signinEmail');
  input.value = localStorage.getItem(STORAGE_KEYS.LAST_EMAIL) || '';
  document.getElementById('emailErr').textContent = '';
  document.getElementById('emailModal').hidden = false;
  setTimeout(() => input.focus(), 60);
}

function closeEmailDialog() {
  document.getElementById('emailModal').hidden = true;
}

function continueWithEmail(e) {
  e.preventDefault();
  const email = document.getElementById('signinEmail').value.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    document.getElementById('emailErr').textContent = 'Enter a valid email address.';
    return;
  }
  localStorage.setItem(STORAGE_KEYS.LAST_EMAIL, email);
  closeEmailDialog();
  setLoginMsg('');
  state.tokenClient = google.accounts.oauth2.initTokenClient({
    client_id: state.config.clientId,
    scope: 'openid email profile',
    hint: email,
    callback: onGoogleToken,
    error_callback: (err) => {
      if (err && err.type === 'popup_failed_to_open') setLoginMsg('The sign-in pop-up was blocked. Allow pop-ups for this site and try again.');
    }
  });
  state.tokenClient.requestAccessToken();
}

function friendlyError(msg) {
  const m = /^Unauthorized: (.+?) is not registered/i.exec(msg);
  if (m) return m[1] + " isn't registered. Ask the admin to add this email, or tap Sign in and choose another account.";
  if (/failed to fetch|networkerror|load failed/i.test(msg)) return 'Cannot reach the server. Check your internet and the Web App URL.';
  if (/^Unauthorized/i.test(msg)) return "This Google account isn't registered. Ask the admin to add your email.";
  return msg;
}

async function onGoogleToken(resp) {
  if (!resp || resp.error || !resp.access_token) {
    if (resp && resp.error && resp.error !== 'access_denied') setLoginMsg('Google sign-in failed. Please try again.');
    return;
  }
  setLoginMsg('Signing in…');
  try {
    const out = await post({ action: 'login', accessToken: resp.access_token });
    state.sessionKey = out.sessionKey;
    state.user = out.user;
    localStorage.setItem(STORAGE_KEYS.SESSION, out.sessionKey);
    sessionStorage.removeItem(STORAGE_KEYS.DEMO_FLAG);
    setLoginMsg('');
    hideLogin();
    await loadDemoOrLive();
  } catch (e) {
    setLoginMsg(friendlyError(e.message));
  }
}

function signOutLocal(msg) {
  state.sessionKey = '';
  localStorage.removeItem(STORAGE_KEYS.SESSION);
  sessionStorage.removeItem(STORAGE_KEYS.DEMO_FLAG);
  state.income = []; state.expenses = []; state.transfers = []; state.donors = [];
  renderAll();
  updateAuthButton();
  showLogin();
  if (msg) setLoginMsg(msg);
}

async function signOut() {
  const key = state.sessionKey;
  try { if (key) await post({ action: 'logout', sessionKey: key }); } catch (e) {}
  signOutLocal();
}

async function post(body) {
  const res = await fetch(state.config.apiUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(body)
  });
  const json = await res.json();
  if (!json.ok) throw new Error(json.error || 'Request failed');
  return json.data;
}

async function callApi(action, data) {
  return post({ action, sessionKey: state.sessionKey, data, id: data?.id, entityType: data?.entityType });
}

function saveSettings() {
  state.config.apiUrl = document.getElementById('cfgApiUrl').value.trim();
  state.config.clientId = document.getElementById('cfgClientId').value.trim();
  state.config.churchName = document.getElementById('cfgChurchName').value.trim() || 'Prayer Power Ministry';
  state.config.approvalLimit = Number(document.getElementById('cfgApprovalLimit').value) || 5000;

  localStorage.setItem(STORAGE_KEYS.CONFIG, JSON.stringify(state.config));
  updateChurchBranding();
  if (state.config.clientId) initGoogleSignIn();
  loadDemoOrLive();
  showToast('Settings saved.');
}

/* ==================== OFFLINE DRAFT QUEUE ==================== */

function queueOffline(action, data) {
  const queue = JSON.parse(localStorage.getItem(STORAGE_KEYS.OFFLINE_QUEUE) || '[]');
  queue.push({ action, data, queuedAt: new Date().toISOString() });
  localStorage.setItem(STORAGE_KEYS.OFFLINE_QUEUE, JSON.stringify(queue));
  updateOfflineBadge();
  showToast('Offline: Saved locally. Tap Sync when online.');
}

function updateOfflineBadge() {
  const queue = JSON.parse(localStorage.getItem(STORAGE_KEYS.OFFLINE_QUEUE) || '[]');
  document.getElementById('offlineCount').textContent = queue.length;
}

async function syncOfflineQueue() {
  const queue = JSON.parse(localStorage.getItem(STORAGE_KEYS.OFFLINE_QUEUE) || '[]');
  if (!queue.length) return showToast('No offline drafts to sync.');
  if (!isLiveMode()) return showToast('Connect Live Sync first.');

  const remaining = [];
  for (const item of queue) {
    try {
      await callApi(item.action, item.data);
    } catch (e) {
      remaining.push(item);
    }
  }
  localStorage.setItem(STORAGE_KEYS.OFFLINE_QUEUE, JSON.stringify(remaining));
  updateOfflineBadge();
  await loadDemoOrLive();
  showToast(remaining.length ? `${remaining.length} drafts failed to sync.` : 'All offline drafts synced!');
}

/* ==================== UTILITIES ==================== */

function fmtINR(num) {
  return '₹' + Number(num || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

let toastTimer;
function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3000);
}
