/* ==========================================================================
   LegalArg-Annotator · 交互逻辑
   视图切换、任务筛选与创建、切割工作台、裁定工作台、登录注册、弹窗与反馈
   ========================================================================== */
(function () {
  'use strict';

  const D = window.LegalArgData;
  if (!D) {
    console.error('LegalArg 演示数据未加载。');
    return;
  }

  const {
    ICONS, STATUS_META, INITIAL_TASKS, GUIDE_DATA, ASSIGNMENT_DATA,
    ADMIN_USERS, CUT_SOURCE_UNITS, ADJ_CASES
  } = D;

  const ANN = { A: '甲', B: '乙', C: '丙' };
  const VIEW_TITLES = {
    guide: '设计基线',
    tasks: '我的任务',
    workbench: '标注工作台',
    adjudication: '裁定工作台',
    guides: '指南列表',
    assignments: '作业列表',
    'admin-tasks': '任务管理',
    'admin-users': '用户管理'
  };
  const VIEW_NAV = {
    guide: 'guide', tasks: 'tasks', workbench: 'tasks', adjudication: 'tasks',
    guides: 'guides', assignments: 'assignments',
    'admin-tasks': 'admin-tasks', 'admin-users': 'admin-users'
  };
  const ROLE_LABELS = {
    student: '学生 · 标注员',
    teacher: '教师 · 任务负责人',
    researcher: '研究者 · 标注员'
  };
  const ASSIGNMENT_START_TASK = { a1: 't1', a3: 't6', a4: 't4' };
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  const CUT_TOTAL_LEN = CUT_SOURCE_UNITS.reduce((n, t) => n + t.length, 0);
  const CUT_INITIAL_ISSUES = CUT_SOURCE_UNITS.filter(t => cutUnitIssue(t)).length;

  const state = {
    authenticated: true,
    view: 'tasks',
    role: 'researcher',
    user: { name: '林知远', email: 'lin.zhiyuan@example.edu', baseTitle: '研究者 · 标注员' },
    userMenuOpen: false,
    authMode: 'login',

    tasks: deepCopy(INITIAL_TASKS),
    taskFilters: { q: '', role: 'all', status: 'all' },
    taskPreview: 'normal',
    taskRetryToken: 0,
    taskRetryTimer: null,
    guideFilter: 'all',
    assignmentTab: 'all',
    assignments: deepCopy(ASSIGNMENT_DATA),
    adminTaskStage: 'all',
    adminUserFilter: 'all',
    adminUsers: deepCopy(ADMIN_USERS),

    cut: null,
    unitSeq: 0,
    splitRatio: 0.56,
    adj: null,
    modal: null
  };

  let pendingFocus = null;
  let modalLastFocus = null;
  let modalSkipRestore = false;
  let authTimer = null;
  let splitDrag = null;

  /* ── 1. 工具 ───────────────────────────────────────────────── */
  function qs(sel, root) { return (root || document).querySelector(sel); }
  function qsa(sel, root) { return Array.from((root || document).querySelectorAll(sel)); }
  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  }
  function deepCopy(obj) { return JSON.parse(JSON.stringify(obj)); }
  function pad2(n) { return String(n).padStart(2, '0'); }
  function nowHM() {
    const d = new Date();
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function toISODate(d) {
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function todayISO() { return toISODate(new Date()); }
  function addDaysISO(days) {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return toISODate(d);
  }
  function shortDateCN(iso) {
    const parts = String(iso || '').split('-');
    if (parts.length !== 3) return iso || '';
    return Number(parts[1]) + ' 月 ' + Number(parts[2]) + ' 日';
  }
  function icon(name, cls) {
    const path = ICONS[name] || ICONS.info;
    return '<svg class="od-icon ' + (cls || 'icon-md') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + path + '</svg>';
  }
  function findTask(id) { return state.tasks.find(t => t.id === id) || null; }
  function setPendingFocus(sel) { pendingFocus = sel; }
  function restorePendingFocus() {
    if (!pendingFocus) return false;
    const sel = pendingFocus;
    pendingFocus = null;
    try {
      const el = qs(sel);
      if (el && !el.disabled) {
        el.focus({ preventScroll: true });
        return true;
      }
    } catch (err) { /* 选择器失效时回退到标题 */ }
    return false;
  }
  function prefersReducedMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  function setHTML(el, html) { if (el) el.innerHTML = html; }

  /* ── 2. 轻提示 ─────────────────────────────────────────────── */
  function showToast(message, type) {
    const region = qs('#toast-region');
    if (!region) return;
    const kind = type === 'success' ? 'success' : type === 'error' ? 'error' : 'info';
    const iconName = kind === 'success' ? 'check' : kind === 'error' ? 'alert' : 'info';
    const toast = document.createElement('div');
    toast.className = 'toast is-' + kind;
    toast.innerHTML = icon(iconName, 'icon-sm') + '<span>' + esc(message) + '</span>';
    region.appendChild(toast);
    const remove = () => {
      toast.classList.add('is-leaving');
      setTimeout(() => { if (toast.parentNode) toast.parentNode.removeChild(toast); }, 200);
    };
    setTimeout(remove, kind === 'error' ? 4200 : 3200);
  }

  /* ── 3. 弹窗 ───────────────────────────────────────────────── */
  function openModal(opts) {
    const dlg = qs('#app-dialog');
    if (!dlg) return;
    if (dlg.open) return;
    modalLastFocus = document.activeElement && document.activeElement.focus ? document.activeElement : null;
    dlg.classList.toggle('od-dialog-wide', opts.size === 'wide');
    const eyebrow = opts.eyebrow ? '<div class="dialog-eyebrow">' + esc(opts.eyebrow) + '</div>' : '';
    const sub = opts.sub ? '<p class="dialog-sub" id="dialog-sub">' + esc(opts.sub) + '</p>' : '';
    dlg.innerHTML =
      '<div class="dialog-head">' +
        '<div class="dialog-head-main">' + eyebrow +
          '<h2 class="dialog-title" id="dialog-title">' + esc(opts.title) + '</h2>' + sub +
        '</div>' +
        '<button type="button" class="dialog-close" data-action="modal-close" aria-label="关闭弹窗">' + icon('x', 'icon-md') + '</button>' +
      '</div>' +
      '<div class="dialog-body">' + (opts.body || '') + '</div>' +
      '<div class="dialog-foot">' + (opts.footer || '<button type="button" class="btn btn-secondary" data-action="modal-close">关闭</button>') + '</div>';
    dlg.setAttribute('aria-labelledby', 'dialog-title');
    if (opts.sub) dlg.setAttribute('aria-describedby', 'dialog-sub'); else dlg.removeAttribute('aria-describedby');
    if (typeof dlg.showModal === 'function') dlg.showModal();
    else dlg.setAttribute('open', '');
    const auto = opts.autofocus ? qs(opts.autofocus, dlg) : null;
    const target = auto || qs('.dialog-close', dlg);
    if (target) target.focus({ preventScroll: true });
  }

  function closeModal(opts) {
    const dlg = qs('#app-dialog');
    if (!dlg) return;
    modalSkipRestore = !!(opts && opts.skipFocus);
    if (dlg.open && typeof dlg.close === 'function') dlg.close();
    else {
      dlg.removeAttribute('open');
      dlg.innerHTML = '';
    }
  }

  function fieldErrorHTML(id) {
    return '<p class="field-error" id="' + id + '-error" hidden>' + icon('alert', 'icon-xs') + '<span></span></p>';
  }
  function setFormError(id, message) {
    const input = document.getElementById(id);
    const err = document.getElementById(id + '-error');
    if (input) {
      input.classList.toggle('is-error', !!message);
      input.setAttribute('aria-invalid', message ? 'true' : 'false');
    }
    if (err) {
      err.hidden = !message;
      const span = err.querySelector('span');
      if (span) span.textContent = message || '';
    }
  }

  /* ── 4. 顶栏、角色与视图切换 ───────────────────────────────── */
  function renderTopbar() {
    qsa('.primary-nav .nav-item').forEach(btn => {
      const on = VIEW_NAV[state.view] === btn.dataset.view;
      btn.classList.toggle('is-active', on);
      if (on) btn.setAttribute('aria-current', 'page'); else btn.removeAttribute('aria-current');
    });
    qsa('[data-admin-only]').forEach(el => { el.hidden = state.role !== 'admin'; });
    qsa('.role-btn').forEach(btn => {
      const on = btn.dataset.role === state.role;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const name = state.user.name || '林知远';
    const nameEl = qs('#user-chip-name'); if (nameEl) nameEl.textContent = name;
    const avatarEl = qs('#user-avatar'); if (avatarEl) avatarEl.textContent = name.slice(0, 1);
    const roleEl = qs('#user-chip-role');
    if (roleEl) roleEl.textContent = state.role === 'admin' ? '管理员 · 系统管理' : state.user.baseTitle;
    const emailEl = qs('#user-email'); if (emailEl) emailEl.textContent = state.user.email;
    const menuNameEl = qs('#user-menu-name'); if (menuNameEl) menuNameEl.textContent = name;
  }

  function syncVisibility() {
    const shell = qs('#app-shell');
    const auth = qs('#auth-screen');
    if (shell) shell.hidden = !state.authenticated;
    if (auth) auth.hidden = state.authenticated;
    if (state.authenticated) {
      qsa('.view').forEach(v => { v.hidden = v.dataset.view !== state.view; });
    }
  }

  function closeUserMenu() {
    const menu = qs('#user-menu');
    const chip = qs('#user-chip');
    if (menu) menu.hidden = true;
    if (chip) chip.setAttribute('aria-expanded', 'false');
    state.userMenuOpen = false;
  }

  function toggleUserMenu() {
    state.userMenuOpen = !state.userMenuOpen;
    const menu = qs('#user-menu');
    const chip = qs('#user-chip');
    if (menu) menu.hidden = !state.userMenuOpen;
    if (chip) chip.setAttribute('aria-expanded', state.userMenuOpen ? 'true' : 'false');
    if (state.userMenuOpen && menu) {
      const first = menu.querySelector('[role="menuitem"]');
      if (first) first.focus({ preventScroll: true });
    }
  }

  function setRole(role) {
    if (role !== 'admin' && role !== 'researcher') return;
    if (state.role === role) return;
    state.role = role;
    closeUserMenu();
    let changedView = false;
    if (role === 'researcher' && (state.view === 'admin-tasks' || state.view === 'admin-users')) {
      state.view = 'tasks';
      changedView = true;
    }
    renderTopbar();
    if (changedView) navigate('tasks');
    showToast(role === 'admin' ? '已切换至管理员视角，可访问任务管理与用户管理' : '已切换至研究者视角', 'info');
  }

  function navigate(view, opts) {
    opts = opts || {};
    if (!state.authenticated) return;
    if (!VIEW_TITLES[view]) view = 'tasks';
    if ((view === 'admin-tasks' || view === 'admin-users') && state.role !== 'admin') {
      state.role = 'admin';
    }
    if (view === 'adjudication' && !state.adj) loadAdjCase('t2');
    if (view !== 'tasks' && state.taskPreview === 'loading') {
      clearTimeout(state.taskRetryTimer);
      state.taskRetryToken++;
      state.taskPreview = 'normal';
    }
    state.view = view;
    closeUserMenu();
    syncVisibility();
    const hadPending = pendingFocus !== null;

    if (view === 'tasks') renderTasksPage();
    else if (view === 'workbench') renderWorkbench({ resetScroll: !!opts.resetScroll });
    else if (view === 'adjudication') renderAdjudication({ resetScroll: !!opts.resetScroll });
    else if (view === 'guides') renderGuides();
    else if (view === 'assignments') renderAssignments();
    else if (view === 'admin-tasks' || view === 'admin-users') renderAdmin();
    else if (view === 'guide') renderStyleGuide();

    renderTopbar();
    document.title = VIEW_TITLES[view] + ' · LegalArg';
    window.scrollTo(0, 0);
    if (!hadPending) {
      const h1 = qs('#view-' + view + ' h1');
      if (h1 && opts.focus !== false) {
        h1.setAttribute('tabindex', '-1');
        h1.focus({ preventScroll: true });
      }
    }
  }

  /* ── 5. 登录 / 注册 ────────────────────────────────────────── */
  function setAuthError(id, message) {
    const input = document.getElementById(id);
    const err = document.getElementById(id + '-error');
    if (!input || !err) return;
    input.classList.toggle('is-error', !!message);
    input.setAttribute('aria-invalid', message ? 'true' : 'false');
    err.hidden = !message;
    const span = err.querySelector('span');
    if (span) span.textContent = message || '';
  }

  function authFieldValue(id) {
    const el = document.getElementById(id);
    return el ? el.value.trim() : '';
  }

  function authFieldMessage(id) {
    const v = authFieldValue(id);
    if (id === 'login-email') {
      if (!v) return '请输入登录邮箱。';
      if (!EMAIL_RE.test(v)) return '邮箱格式不正确，请输入形如 name@example.edu 的地址。';
      return '';
    }
    if (id === 'login-password') {
      if (!v) return '请输入密码。';
      if (v.length < 6) return '密码至少需要 6 位字符。';
      return '';
    }
    if (id === 'register-name') {
      if (!v) return '请输入姓名或昵称。';
      if (v.length < 2) return '姓名至少需要 2 个字符。';
      return '';
    }
    if (id === 'register-email') {
      if (!v) return '请输入邮箱地址，用于登录与接收作业提醒。';
      if (!EMAIL_RE.test(v)) return '邮箱格式不正确，请输入形如 name@example.edu 的地址。';
      return '';
    }
    if (id === 'register-password') {
      if (!v) return '请设置登录密码。';
      if (v.length < 6) return '密码至少需要 6 位字符。';
      return '';
    }
    if (id === 'register-confirm') {
      if (!v) return '请再次输入密码以确认。';
      if (v !== authFieldValue('register-password')) return '两次输入的密码不一致，请重新确认。';
      return '';
    }
    return '';
  }

  function validateAuthField(id) {
    const msg = authFieldMessage(id);
    setAuthError(id, msg);
    return !msg;
  }

  function clearAuthErrors() {
    ['login-email', 'login-password', 'register-name', 'register-email', 'register-password', 'register-confirm']
      .forEach(id => setAuthError(id, ''));
  }

  function setAuthButton(btnId, labelId, spinnerId, loading, labelText) {
    const btn = qs('#' + btnId);
    if (!btn) return;
    btn.disabled = loading;
    btn.classList.toggle('is-loading', loading);
    btn.setAttribute('aria-busy', loading ? 'true' : 'false');
    const sp = qs('#' + spinnerId);
    if (sp) sp.hidden = !loading;
    const lab = qs('#' + labelId);
    if (lab) lab.textContent = labelText;
  }

  function renderAuthMode() {
    qsa('.auth-tab').forEach(tab => {
      const on = tab.dataset.mode === state.authMode;
      tab.classList.toggle('is-active', on);
      tab.setAttribute('aria-selected', on ? 'true' : 'false');
      tab.setAttribute('tabindex', on ? '0' : '-1');
    });
    const loginPanel = qs('#login-panel');
    const registerPanel = qs('#register-panel');
    if (loginPanel) loginPanel.hidden = state.authMode !== 'login';
    if (registerPanel) registerPanel.hidden = state.authMode !== 'register';
  }

  function resetAuthButtons() {
    setAuthButton('login-submit', 'login-submit-label', 'login-spinner', false, '登录');
    setAuthButton('register-submit', 'register-submit-label', 'register-spinner', false, '创建账号');
  }

  function showAuth(mode) {
    clearTimeout(authTimer);
    resetAuthButtons();
    state.authMode = mode === 'register' ? 'register' : 'login';
    state.authenticated = false;
    closeUserMenu();
    clearAuthErrors();
    syncVisibility();
    renderAuthMode();
    document.title = '登录 · LegalArg';
    window.scrollTo(0, 0);
    setTimeout(() => {
      const id = state.authMode === 'login' ? 'login-email' : 'register-name';
      const el = document.getElementById(id);
      if (el) el.focus({ preventScroll: true });
    }, 0);
  }

  function enterAppDemo() {
    clearTimeout(authTimer);
    resetAuthButtons();
    state.authenticated = true;
    syncVisibility();
    navigate(state.view || 'tasks');
    showToast('已返回应用预览', 'info');
  }

  function logout() {
    state.role = 'researcher';
    if (state.view === 'admin-tasks' || state.view === 'admin-users') state.view = 'tasks';
    closeUserMenu();
    renderTopbar();
    showAuth('login');
  }

  function handleLoginSubmit(e) {
    e.preventDefault();
    const okEmail = validateAuthField('login-email');
    const okPwd = validateAuthField('login-password');
    if (!okEmail || !okPwd) {
      const bad = qs('#login-email.is-error') || qs('#login-password.is-error');
      if (bad) bad.focus();
      return;
    }
    setAuthButton('login-submit', 'login-submit-label', 'login-spinner', true, '正在登录…');
    clearTimeout(authTimer);
    authTimer = setTimeout(() => {
      setAuthButton('login-submit', 'login-submit-label', 'login-spinner', false, '登录');
      const email = authFieldValue('login-email');
      state.user = { name: '林知远', email: email, baseTitle: '研究者 · 标注员' };
      state.role = 'researcher';
      state.authenticated = true;
      state.view = 'tasks';
      clearAuthErrors();
      navigate('tasks', { focus: false });
      const h1 = qs('#view-tasks h1');
      if (h1) { h1.setAttribute('tabindex', '-1'); h1.focus({ preventScroll: true }); }
      showToast('欢迎回来，' + state.user.name, 'success');
    }, 450);
  }

  function handleRegisterSubmit(e) {
    e.preventDefault();
    const ids = ['register-name', 'register-email', 'register-password', 'register-confirm'];
    let firstBad = null;
    ids.forEach(id => {
      const ok = validateAuthField(id);
      if (!ok && !firstBad) firstBad = document.getElementById(id);
    });
    if (firstBad) { firstBad.focus(); return; }
    const name = authFieldValue('register-name');
    const email = authFieldValue('register-email');
    const roleKey = (qs('#register-role') && qs('#register-role').value) || 'researcher';
    setAuthButton('register-submit', 'register-submit-label', 'register-spinner', true, '正在创建…');
    clearTimeout(authTimer);
    authTimer = setTimeout(() => {
      setAuthButton('register-submit', 'register-submit-label', 'register-spinner', false, '创建账号');
      state.user = { name: name, email: email, baseTitle: ROLE_LABELS[roleKey] || ROLE_LABELS.researcher };
      state.role = 'researcher';
      state.authenticated = true;
      state.view = 'tasks';
      state.taskFilters = { q: '', role: 'all', status: 'all' };
      state.taskPreview = 'normal';
      clearAuthErrors();
      const form = qs('#register-form');
      if (form) form.reset();
      const roleSel = qs('#register-role');
      if (roleSel) roleSel.value = 'researcher';
      navigate('tasks', { focus: false });
      const h1 = qs('#view-tasks h1');
      if (h1) { h1.setAttribute('tabindex', '-1'); h1.focus({ preventScroll: true }); }
      showToast('账号已创建，欢迎 ' + name, 'success');
    }, 480);
  }

  function togglePassword(targetId) {
    const input = document.getElementById(targetId);
    if (!input) return;
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    const btn = qs('[data-action="toggle-password"][data-target="' + targetId + '"]');
    if (btn) {
      btn.setAttribute('aria-label', show ? '隐藏密码' : '显示密码');
      btn.setAttribute('aria-pressed', show ? 'true' : 'false');
      btn.innerHTML = icon(show ? 'eyeOff' : 'eye', 'icon-md');
    }
    input.focus({ preventScroll: true });
  }

  function openForgotModal() {
    openModal({
      eyebrow: '登录帮助',
      title: '找回密码',
      body: '<div class="alert alert-info">' + icon('info', 'icon-sm') +
        '<div class="alert-body"><span class="alert-title">演示环境不发送重置邮件</span><span class="alert-desc">请直接使用登录页预填的演示账号，或切换到「注册」创建新账号后进入原型。</span></div></div>' +
        '<dl class="detail-kv"><dt>演示账号</dt><dd>lin.zhiyuan@example.edu</dd><dt>演示密码</dt><dd>legalarg2026</dd></dl>',
      footer: '<button type="button" class="btn btn-primary" data-action="modal-close">知道了</button>'
    });
  }

  /* ── 6. 我的任务 ───────────────────────────────────────────── */
  function statusBadge(status) {
    const meta = STATUS_META[status] || { cls: 'badge-neutral', dot: true };
    const mark = meta.icon ? icon(meta.icon, 'icon-xs') : '<span class="badge-dot"></span>';
    return '<span class="badge ' + meta.cls + '">' + mark + esc(status) + '</span>';
  }

  function stageDots(task) {
    const cur = task.status === '已完成' ? 4 : task.stage;
    return '<span class="stage-mini" aria-hidden="true">' + [1, 2, 3].map(i =>
      '<span class="stage-dot ' + (i < cur ? 'is-done' : i === cur ? 'is-current' : '') + '"></span>'
    ).join('') + '</span>';
  }

  function taskActionMeta(task) {
    if (task.status === '已完成') return { action: 'open-task', label: '查看归档', cls: 'btn-secondary' };
    if (task.stage === 1) {
      return task.status === '已打回'
        ? { action: 'task-primary', label: '重新切割', cls: 'btn-secondary' }
        : { action: 'task-primary', label: '进入工作台', cls: 'btn-primary' };
    }
    if (task.stage === 3) return { action: 'task-primary', label: '进入裁定', cls: 'btn-primary' };
    return { action: 'task-primary', label: '继续标注', cls: 'btn-secondary' };
  }

  function hasActiveTaskFilters() {
    const f = state.taskFilters;
    return !!(f.q.trim() || f.role !== 'all' || f.status !== 'all');
  }

  function filterTasks() {
    const f = state.taskFilters;
    const q = f.q.trim().toLowerCase();
    return state.tasks.filter(t => {
      if (f.role !== 'all' && t.myRole !== f.role) return false;
      if (f.status !== 'all' && t.status !== f.status) return false;
      if (q) {
        const hay = (t.name + ' ' + t.caseNo + ' ' + t.creator + ' ' + t.myRole).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
  }

  function renderTasksPage() {
    const root = qs('#view-tasks');
    if (!root) return;
    const f = state.taskFilters;
    const roles = ['all', '标注员', '裁定员', '复核员', '负责人'];
    const statuses = ['all', '切割中', '标注中', '待裁定', '已完成', '已打回'];
    const total = state.tasks.length;
    const activeCount = state.tasks.filter(t => ['切割中', '标注中', '待裁定'].includes(t.status)).length;
    const adjCount = state.tasks.filter(t => t.myRole === '裁定员' && t.status === '待裁定').length;
    const returnedCount = state.tasks.filter(t => t.status === '已打回').length;
    const previews = [['normal', '正常'], ['loading', '加载中'], ['empty', '空结果'], ['error', '错误']];

    root.innerHTML =
      '<div class="page-shell">' +
        '<header class="page-head">' +
          '<div class="page-head-main">' +
            '<p class="eyebrow eyebrow-rule">工作台 · TASKS</p>' +
            '<h1 tabindex="-1">我的任务</h1>' +
            '<p class="page-lead">继续切割与裁定，或查看已完成的教学案例。按任务名、角色与状态组合筛选，列表与统计始终来自同一份任务数据。</p>' +
          '</div>' +
          '<div class="page-head-actions">' +
            '<button type="button" class="btn btn-primary" data-action="open-create-task">' + icon('plus', 'icon-sm') + '创建任务</button>' +
          '</div>' +
        '</header>' +
        '<section class="stats-strip" aria-label="任务概览">' +
          '<div class="stat-cell"><span class="stat-value">' + total + '<small>项</small></span><span class="stat-label">全部任务</span></div>' +
          '<div class="stat-cell"><span class="stat-value">' + activeCount + '<small>项</small></span><span class="stat-label">进行中 · 切割 / 标注 / 待裁定</span></div>' +
          '<div class="stat-cell"><span class="stat-value">' + adjCount + '<small>项</small></span><span class="stat-label">待我裁定</span></div>' +
          '<div class="stat-cell"><span class="stat-value">' + returnedCount + '<small>项</small></span><span class="stat-label">已打回待处理</span></div>' +
        '</section>' +
        '<section class="filter-card" aria-label="筛选任务">' +
          '<div class="filter-row">' +
            '<div class="filter-field is-search"><label for="task-search">任务名称</label>' +
              '<div class="input-icon-wrap">' + icon('search', 'icon-sm') +
                '<input class="input" id="task-search" type="search" placeholder="搜索任务名称、案卷编号或创建者" value="' + esc(f.q) + '" data-filter="q" autocomplete="off">' +
              '</div></div>' +
            '<div class="filter-field is-role"><label for="task-role-filter">我的角色</label><div class="select-wrap">' +
              '<select id="task-role-filter" class="select" data-change="task-filter" data-filter="role">' +
                roles.map(r => '<option value="' + r + '"' + (f.role === r ? ' selected' : '') + '>' + (r === 'all' ? '全部角色' : r) + '</option>').join('') +
              '</select>' + icon('chevronDown', 'icon-sm') + '</div></div>' +
            '<div class="filter-field is-status"><label for="task-status-filter">任务状态</label><div class="select-wrap">' +
              '<select id="task-status-filter" class="select" data-change="task-filter" data-filter="status">' +
                statuses.map(s => '<option value="' + s + '"' + (f.status === s ? ' selected' : '') + '>' + (s === 'all' ? '全部状态' : s) + '</option>').join('') +
              '</select>' + icon('chevronDown', 'icon-sm') + '</div></div>' +
            '<div class="filter-actions"><button type="button" class="btn btn-ghost btn-sm" id="task-reset-filter" data-action="reset-filters">' + icon('refresh', 'icon-sm') + '重置筛选</button></div>' +
          '</div>' +
          '<div class="filter-meta-row">' +
            '<div class="result-count" id="task-count-text" role="status" aria-live="polite"></div>' +
            '<div class="preview-switch"><span class="preview-switch-label">示例状态</span>' +
              '<div class="seg-control" role="group" aria-label="列表状态示例">' +
                previews.map(p => '<button type="button" class="seg-btn" data-action="set-task-preview" data-preview="' + p[0] + '" aria-pressed="' + (state.taskPreview === p[0] ? 'true' : 'false') + '">' + p[1] + '</button>').join('') +
              '</div>' +
            '</div>' +
          '</div>' +
        '</section>' +
        '<div id="task-results"></div>' +
      '</div>';

    updateTaskResults();
    restorePendingFocus();
  }

  function syncTaskPreviewButtons() {
    qsa('[data-action="set-task-preview"]').forEach(b => {
      b.setAttribute('aria-pressed', b.dataset.preview === state.taskPreview ? 'true' : 'false');
    });
  }

  function updateTaskResults() {
    const holder = qs('#task-results');
    if (!holder) return;
    syncTaskPreviewButtons();
    const resetBtn = qs('#task-reset-filter');
    if (resetBtn) resetBtn.disabled = !hasActiveTaskFilters();
    const countEl = qs('#task-count-text');
    const preview = state.taskPreview;

    if (preview === 'loading') {
      if (countEl) countEl.textContent = '正在加载任务列表…';
      holder.innerHTML =
        '<div class="task-skeleton" role="status" aria-label="任务列表加载中">' +
          '<div class="progress is-indeterminate" aria-hidden="true"><span></span></div>' +
          [0, 1, 2, 3].map(i =>
            '<div class="task-skeleton-row">' +
              '<span class="skeleton" style="width:34px;height:34px;border-radius:50%"></span>' +
              '<span style="flex:1;display:flex;flex-direction:column;gap:8px"><span class="skeleton" style="width:' + (54 - i * 7) + '%"></span><span class="skeleton" style="width:' + (30 - i * 3) + '%"></span></span>' +
              '<span class="skeleton" style="width:74px;height:24px;border-radius:999px"></span>' +
            '</div>'
          ).join('') +
        '</div>';
      return;
    }

    if (preview === 'empty') {
      if (countEl) countEl.textContent = '示例状态：空结果';
      holder.innerHTML =
        '<div class="state-panel is-empty" role="status">' +
          '<div class="state-icon">' + icon('fileText', 'icon-lg') + '</div>' +
          '<h2 class="state-title">这里还没有任务</h2>' +
          '<p class="state-desc">当前是空结果示例。创建第一个标注任务，系统会自动按句号与分号完成预切，随后即可进入切割工作台。</p>' +
          '<div class="state-actions"><button type="button" class="btn btn-primary" data-action="open-create-task">' + icon('plus', 'icon-sm') + '创建任务</button>' +
          '<button type="button" class="btn btn-secondary" data-action="set-task-preview" data-preview="normal">返回正常列表</button></div>' +
        '</div>';
      return;
    }

    if (preview === 'error') {
      if (countEl) countEl.textContent = '示例状态：加载失败';
      holder.innerHTML =
        '<div class="state-panel is-error" role="alert">' +
          '<div class="state-icon">' + icon('alert', 'icon-lg') + '</div>' +
          '<h2 class="state-title">任务列表加载失败</h2>' +
          '<p class="state-desc">未能连接到任务服务（示例状态）。已保留你的筛选条件，可直接重新加载；若仍失败，请稍后再试。</p>' +
          '<div class="state-actions"><button type="button" class="btn btn-primary" data-action="retry-tasks">' + icon('refresh', 'icon-sm') + '重新加载</button>' +
          '<button type="button" class="btn btn-secondary" data-action="set-task-preview" data-preview="normal">返回正常列表</button></div>' +
        '</div>';
      return;
    }

    const filtered = filterTasks();
    if (countEl) {
      countEl.innerHTML = '共 <strong>' + state.tasks.length + '</strong> 条任务 · 当前显示 <strong>' + filtered.length + '</strong> 条';
    }
    if (!filtered.length) {
      holder.innerHTML =
        '<div class="state-panel">' +
          '<div class="state-icon">' + icon('search', 'icon-lg') + '</div>' +
          '<h2 class="state-title">没有符合条件的任务</h2>' +
          '<p class="state-desc">当前筛选条件下没有匹配结果。可以放宽角色或状态条件，或清除关键词后重试。</p>' +
          '<div class="state-actions"><button type="button" class="btn btn-secondary" data-action="reset-filters">' + icon('refresh', 'icon-sm') + '重置筛选</button></div>' +
        '</div>';
      return;
    }

    const rows = filtered.map(taskRowHTML).join('');
    holder.innerHTML =
      '<div class="task-table" role="table" aria-label="我的任务列表">' +
        '<div class="task-thead" role="row">' +
          '<div role="columnheader">任务名称</div><div role="columnheader">创建者</div><div role="columnheader">我的角色</div>' +
          '<div role="columnheader">阶段 / 细分状态</div><div role="columnheader">状态</div><div role="columnheader">更新时间</div><div role="columnheader">操作</div>' +
        '</div>' + rows +
      '</div>';
  }

  function taskRowHTML(t) {
    const act = taskActionMeta(t);
    return '<div class="task-row" role="row" id="task-row-' + esc(t.id) + '">' +
      '<div class="task-cell task-cell-name" role="cell">' +
        '<button type="button" class="task-name-btn" data-action="open-task" data-task-id="' + esc(t.id) + '">' +
          '<span class="task-title">' + esc(t.name) + '</span>' +
          '<span class="task-sub">' + esc(t.caseNo) + ' · ' + esc(t.court) + '</span>' +
        '</button>' +
      '</div>' +
      '<div class="task-cell" role="cell"><span class="cell-label">创建者</span><span class="task-creator"><span class="avatar avatar-sm" aria-hidden="true">' + esc(t.creator.slice(0, 1)) + '</span><span>' + esc(t.creator) + '</span></span></div>' +
      '<div class="task-cell" role="cell"><span class="cell-label">我的角色</span><span class="tag">' + esc(t.myRole) + '</span></div>' +
      '<div class="task-cell" role="cell"><span class="cell-label">阶段 / 细分状态</span><div class="task-stage">' + stageDots(t) + '<span class="stage-text">' + esc(t.stageLabel) + '阶段 · ' + esc(t.subStatus) + '</span></div></div>' +
      '<div class="task-cell" role="cell"><span class="cell-label">状态</span>' + statusBadge(t.status) + '</div>' +
      '<div class="task-cell task-updated" role="cell"><span class="cell-label">更新时间</span>' + esc(t.updated) + '</div>' +
      '<div class="task-cell task-action-cell" role="cell"><button type="button" class="btn btn-sm ' + act.cls + '" data-action="' + act.action + '" data-task-id="' + esc(t.id) + '">' + esc(act.label) + (act.action === 'task-primary' ? icon('arrowRight', 'icon-xs') : '') + '</button></div>' +
    '</div>';
  }

  function resetTaskFilters() {
    state.taskFilters = { q: '', role: 'all', status: 'all' };
    const q = qs('[data-filter="q"]');
    const role = qs('#task-role-filter');
    const status = qs('#task-status-filter');
    if (q) q.value = '';
    if (role) role.value = 'all';
    if (status) status.value = 'all';
    updateTaskResults();
    if (q) q.focus({ preventScroll: true });
    showToast('已重置任务筛选条件', 'info');
  }

  function setTaskPreview(preview) {
    if (!['normal', 'loading', 'empty', 'error'].includes(preview)) return;
    state.taskPreview = preview;
    state.taskRetryToken++;
    clearTimeout(state.taskRetryTimer);
    updateTaskResults();
  }

  function retryTasks() {
    state.taskPreview = 'loading';
    const token = ++state.taskRetryToken;
    updateTaskResults();
    clearTimeout(state.taskRetryTimer);
    state.taskRetryTimer = setTimeout(() => {
      if (token !== state.taskRetryToken || state.taskPreview !== 'loading') return;
      state.taskPreview = 'normal';
      updateTaskResults();
      const normalBtn = qs('[data-action="set-task-preview"][data-preview="normal"]');
      if (normalBtn) normalBtn.focus({ preventScroll: true });
      showToast('任务列表已重新加载', 'success');
    }, 650);
  }

  function routeTaskPrimary(taskId) {
    const t = findTask(taskId);
    if (!t) return;
    if (t.status === '已完成') { openTaskModal(taskId); return; }
    if (t.stage === 1) enterCut(taskId, 1);
    else if (t.stage === 3) enterAdjudication(taskId);
    else enterCut(taskId, 2);
  }

  function openTaskModal(taskId) {
    const t = findTask(taskId);
    if (!t) return;
    const act = taskActionMeta(t);
    const timeline = (t.timeline || []).map(item => {
      const dotCls = item.state === 'done' ? '' : item.state === 'warn' ? ' is-warn' : ' is-muted';
      return '<li><span class="timeline-dot' + dotCls + '" aria-hidden="true"></span><div><strong>' + esc(item.label) + '</strong><span>' + esc(item.desc) + '</span></div></li>';
    }).join('');
    const body =
      '<div class="detail-block">' +
        '<div class="alert ' + (t.status === '已打回' ? 'alert-warn' : t.status === '已完成' ? 'alert-success' : 'alert-info') + '">' +
          icon(t.status === '已打回' ? 'alert' : t.status === '已完成' ? 'check' : 'info', 'icon-sm') +
          '<div class="alert-body"><span class="alert-title">' + esc(t.stageLabel) + '阶段 · ' + esc(t.status) + '</span><span class="alert-desc">' + esc(t.subStatus) + '</span></div>' +
        '</div>' +
        '<dl class="detail-kv">' +
          '<dt>案卷编号</dt><dd>' + esc(t.caseNo) + '</dd>' +
          '<dt>承办法院</dt><dd>' + esc(t.court) + '</dd>' +
          '<dt>创建者</dt><dd>' + esc(t.creator) + '</dd>' +
          '<dt>我的角色</dt><dd>' + esc(t.myRole) + '</dd>' +
          '<dt>截止日期</dt><dd>' + esc(t.deadline || '未设置') + '</dd>' +
        '</dl>' +
        '<div><h3 class="card-title" style="margin-bottom:6px">任务说明</h3><p style="font-size:14px;line-height:1.8;color:var(--muted)">' + esc(t.description) + '</p></div>' +
        '<div><h3 class="card-title" style="margin-bottom:10px">任务进展</h3><ul class="detail-timeline">' + timeline + '</ul></div>' +
      '</div>';
    let footer = '<button type="button" class="btn btn-secondary" data-action="modal-close">关闭</button>';
    if (act.action === 'task-primary' && t.status !== '已完成') {
      footer += '<button type="button" class="btn btn-primary" data-action="modal-task-go" data-task-id="' + esc(t.id) + '">' +
        esc(act.label === '继续标注' ? '进入阶段预览' : act.label) + icon('arrowRight', 'icon-sm') + '</button>';
    }
    openModal({ eyebrow: '任务详情', title: t.name, body: body, footer: footer, size: 'wide' });
  }

  function openCreateTaskModal() {
    const minDate = todayISO();
    const defaultDue = addDaysISO(7);
    const body =
      '<form id="create-task-form" class="detail-block" novalidate>' +
        '<div class="field"><label for="ct-name">任务名称 <span class="req" aria-hidden="true">*</span></label>' +
          '<input class="input" id="ct-name" type="text" placeholder="例如：买卖合同逾期付款违约金认定" autocomplete="off" aria-required="true" aria-describedby="ct-name-error">' +
          fieldErrorHTML('ct-name') +
        '</div>' +
        '<div class="form-grid-2">' +
          '<div class="field"><label for="ct-case">案卷编号（选填）</label><input class="input" id="ct-case" type="text" placeholder="例如：（2026）明民初 0451 号" autocomplete="off"></div>' +
          '<div class="field"><label for="ct-deadline">截止日期 <span class="req" aria-hidden="true">*</span></label><input class="input" id="ct-deadline" type="date" min="' + minDate + '" value="' + defaultDue + '" aria-required="true" aria-describedby="ct-deadline-error">' + fieldErrorHTML('ct-deadline') + '</div>' +
        '</div>' +
        '<div class="form-grid-2">' +
          '<div class="field"><label for="ct-role">我的角色</label><div class="select-wrap"><select class="select" id="ct-role"><option>负责人</option><option>标注员</option><option>裁定员</option><option>复核员</option></select>' + icon('chevronDown', 'icon-sm') + '</div></div>' +
          '<div class="field"><label for="ct-type">案件类型</label><div class="select-wrap"><select class="select" id="ct-type"><option>民事 · 合同</option><option>民事 · 侵权</option><option>商事 · 公司</option><option>劳动争议</option><option>知识产权</option></select>' + icon('chevronDown', 'icon-sm') + '</div></div>' +
        '</div>' +
        '<div class="field"><label for="ct-desc">任务说明（选填）</label><textarea class="textarea" id="ct-desc" placeholder="说明标注范围、截止要求或需要特别留意的规则…"></textarea></div>' +
      '</form>';
    const footer =
      '<span class="foot-note">创建后默认进入切割阶段</span>' +
      '<button type="button" class="btn btn-secondary" data-action="modal-close">取消</button>' +
      '<button type="button" class="btn btn-primary" data-action="submit-create-task">' + icon('plus', 'icon-sm') + '创建任务</button>';
    openModal({ eyebrow: '新建任务', title: '创建标注任务', sub: '填写基本信息，系统会将新任务加入「我的任务」并置于列表首位。', body: body, footer: footer, autofocus: '#ct-name' });
  }

  function submitCreateTask() {
    const nameEl = qs('#ct-name');
    const deadlineEl = qs('#ct-deadline');
    if (!nameEl || !deadlineEl) return;
    const name = nameEl.value.trim();
    const deadline = deadlineEl.value;
    let ok = true;
    let firstBad = null;
    if (name.length < 4) {
      setFormError('ct-name', '请输入至少 4 个字的任务名称，便于在列表中识别。');
      ok = false; firstBad = firstBad || nameEl;
    } else setFormError('ct-name', '');
    if (!deadline) {
      setFormError('ct-deadline', '请选择截止日期。');
      ok = false; firstBad = firstBad || deadlineEl;
    } else setFormError('ct-deadline', '');
    if (!ok) { if (firstBad) firstBad.focus(); return; }

    const id = 't' + Date.now();
    const caseNo = (qs('#ct-case') && qs('#ct-case').value.trim()) || '（2026）明民初 新收 001 号';
    const role = (qs('#ct-role') && qs('#ct-role').value) || '负责人';
    const caseType = (qs('#ct-type') && qs('#ct-type').value) || '民事 · 合同';
    const desc = (qs('#ct-desc') && qs('#ct-desc').value.trim()) ||
      '由 ' + state.user.name + ' 创建的合成教学案例任务，类型：' + caseType + '。';
    const newTask = {
      id: id, name: name, caseNo: caseNo, court: '教学案例库 · 待分配承办法院',
      creator: state.user.name, myRole: role, stage: 1, stageLabel: '切割', status: '切割中',
      subStatus: '新建任务 · 等待进入切割工作台', updated: '刚刚', deadline: deadline,
      description: desc,
      timeline: [
        { label: '任务已创建', desc: state.user.name + ' · 刚刚', state: 'done' },
        { label: '等待进入切割工作台', desc: '系统尚未完成预切', state: 'current' }
      ]
    };
    state.tasks.unshift(newTask);
    state.taskFilters = { q: '', role: 'all', status: 'all' };
    state.taskPreview = 'normal';
    state.taskRetryToken++;
    closeModal({ skipFocus: true });
    setPendingFocus('#task-row-' + id + ' .task-action-cell .btn');
    renderTasksPage();
    showToast('任务已创建，已加入「我的任务」', 'success');
  }

  /* ── 7. 标注工作台 · 切割阶段 ──────────────────────────────── */
  function cutUnitIssue(text) {
    const t = String(text || '').trim();
    if (/^关于[^。；]{2,14}。$/.test(t)) return '标题独立成段';
    if (/；$/.test(t)) return '分号片段未合并';
    if (t.length < 6) return '单元过短';
    return '';
  }

  function freshCutUnits() {
    return CUT_SOURCE_UNITS.map((text, i) => ({ id: 'u' + (i + 1), text: text }));
  }

  function unitsMatchInitial(units) {
    if (units.length !== CUT_SOURCE_UNITS.length) return false;
    return units.every((u, i) => u.text === CUT_SOURCE_UNITS[i]);
  }

  function evaluateCut(units) {
    const issues = units.map(u => cutUnitIssue(u.text));
    const issueCount = issues.filter(Boolean).length;
    const count = units.length;
    const countOk = count >= 10 && count <= 15;
    const len = units.reduce((n, u) => n + u.text.length, 0);
    const coverage = CUT_TOTAL_LEN ? Math.min(100, Math.round((len / CUT_TOTAL_LEN) * 100)) : 100;
    const coverageOk = coverage === 100;
    const ok = issueCount === 0 && countOk && coverageOk;
    const resolved = Math.max(0, CUT_INITIAL_ISSUES - issueCount);
    let progress = ok ? 100 : Math.min(95, Math.round((resolved / CUT_INITIAL_ISSUES) * 100));
    return { issues, issueCount, count, countOk, coverage, coverageOk, ok, resolved, progress };
  }

  function enterCut(taskId, stage) {
    const task = findTask(taskId) || state.tasks[0];
    const wantedStage = stage === 2 ? 2 : 1;
    const existing = state.cut && task && state.cut.taskId === task.id;
    if (existing) {
      state.cut.stage = wantedStage;
      if (task.stage > 1 && task.status !== '已打回') state.cut.submitted = true;
    } else {
      const preSubmitted = task && task.stage > 1 && task.status !== '已打回';
      state.cut = {
        taskId: task ? task.id : 't1',
        stage: wantedStage,
        units: freshCutUnits(),
        selected: [],
        history: [],
        activeUnitId: null,
        submitted: !!preSubmitted,
        dirty: false,
        savedAt: null
      };
    }
    navigate('workbench', { resetScroll: true });
  }

  function stepperHTML(activeStage, opts) {
    opts = opts || {};
    const mode = opts.mode || 'static';
    const steps = [
      { stage: 1, n: '01', name: '切割', desc: '划分论证单元' },
      { stage: 2, n: '02', name: '要素 / 标签', desc: '标注要素与关系' },
      { stage: 3, n: '03', name: '裁定', desc: '拼装并确认版本' }
    ];
    const items = steps.map(s => {
      let cls = '';
      let indexHTML = s.n;
      let done = false;
      if (s.stage < activeStage) done = true;
      if (mode === 'cut') {
        if (s.stage === 1 && activeStage === 1 && opts.cutSubmitted) done = true;
        if (s.stage === activeStage) {
          cls += ' is-current';
          if (s.stage === 1 && opts.cutSubmitted) cls += ' is-done';
        }
      } else if (mode === 'adjudication') {
        if (s.stage === 3) {
          cls += ' is-current';
          if (opts.adjDone) { cls += ' is-done'; done = true; }
        }
      } else if (mode === 'mini') {
        if (s.stage === activeStage) cls += ' is-current';
      }
      if (done) { cls += ' is-done'; indexHTML = icon('check', 'icon-xs'); }
      const descHTML = opts.compact ? '' : '<span class="step-desc">' + esc(s.desc) + '</span>';
      const inner = '<span class="step-index">' + indexHTML + '</span><span class="step-copy"><span class="step-name">' + esc(s.name) + '</span>' + descHTML + '</span>';
      let control;
      if (mode === 'cut') {
        control = '<button type="button" class="step" data-action="stepper-go" data-stage="' + s.stage + '"' + (s.stage === activeStage ? ' aria-current="step"' : '') + '>' + inner + '</button>';
      } else {
        control = '<span class="step-static">' + inner + '</span>';
      }
      return '<li class="step-item' + cls + '">' + control + '</li>';
    }).join('');
    return '<ol class="stepper" aria-label="三阶段标注流程">' + items + '</ol>';
  }

  function renderWorkbench(opts) {
    opts = opts || {};
    const root = qs('#view-workbench');
    if (!root || !state.cut) return;
    const cut = state.cut;
    const task = findTask(cut.taskId) || {
      id: cut.taskId, name: '网络服务合同违约金调减争议 · 裁判理由切割',
      caseNo: '（2026）明民终 0142 号', court: '明州市中级人民法院', creator: '周明远'
    };
    const prevDoc = qs('#cut-doc-scroll') ? qs('#cut-doc-scroll').scrollTop : 0;
    const prevSide = qs('.pane-side-body') ? qs('.pane-side-body').scrollTop : 0;
    const prevList = qs('#cut-unit-list') ? qs('#cut-unit-list').scrollTop : 0;

    const pct = Math.round(state.splitRatio * 100);
    const stageName = cut.stage === 2 ? '要素 / 标签' : '切割';
    const saveState = cut.submitted
      ? { cls: 'is-submitted', text: cut.savedAt ? '已提交 · ' + cut.savedAt : '已提交' }
      : cut.dirty ? { cls: 'is-dirty', text: '有未保存修改' }
      : cut.savedAt ? { cls: 'is-saved', text: '草稿已保存 ' + cut.savedAt }
      : { cls: '', text: '尚未保存' };
    const adjTarget = ADJ_CASES[cut.taskId] ? cut.taskId : 't2';

    const headActions = cut.stage === 1
      ? '<span class="save-state ' + saveState.cls + '"><span class="dot"></span>' + esc(saveState.text) + '</span>' +
        '<button type="button" class="btn btn-secondary btn-sm" data-action="save-cut-draft"' + (cut.submitted ? ' disabled' : '') + '>' + icon('save', 'icon-sm') + '保存草稿</button>' +
        '<button type="button" class="btn btn-primary btn-sm" data-action="submit-cut"' + (cut.submitted ? ' disabled' : '') + '>' + icon('send', 'icon-sm') + (cut.submitted ? '已提交' : '提交切割结果') + '</button>'
      : '<span class="badge ' + (cut.submitted ? 'badge-success' : 'badge-neutral') + '">' + (cut.submitted ? icon('check', 'icon-xs') + '切割结果已提交' : '结构预览 · 只读') + '</span>' +
        '<button type="button" class="btn btn-primary btn-sm" data-action="go-adjudication" data-task-id="' + esc(adjTarget) + '">' + icon('layers', 'icon-sm') + '前往裁定工作台</button>';

    const head =
      '<header class="wb-head">' +
        '<div class="wb-head-top">' +
          '<button type="button" class="btn btn-ghost btn-back btn-sm" data-action="go-view" data-view="tasks">' + icon('arrowLeft', 'icon-sm') + '返回我的任务</button>' +
          '<div class="wb-context">' +
            '<p class="eyebrow eyebrow-rule">' + esc(task.caseNo) + ' · ' + esc(task.court) + ' · 合成示例文本</p>' +
            '<div class="wb-title-row"><h1 tabindex="-1">' + esc(task.name) + '</h1>' +
              '<span class="badge badge-info"><span class="badge-dot"></span>阶段 ' + cut.stage + ' / 3 · ' + stageName + '</span>' +
              '<span class="tag">负责人 ' + esc(task.creator) + '</span></div>' +
          '</div>' +
          '<div class="wb-head-actions">' + headActions + '</div>' +
        '</div>' +
        '<div class="wb-head-bottom">' +
          stepperHTML(cut.stage, { mode: 'cut', cutSubmitted: cut.submitted }) +
          '<div class="seg-control wb-switch" role="group" aria-label="工作台切换">' +
            '<button type="button" class="seg-btn" data-action="switch-workbench" data-target="cut" aria-pressed="true">标注工作台</button>' +
            '<button type="button" class="seg-btn" data-action="switch-workbench" data-target="adjudication" aria-pressed="false">裁定工作台</button>' +
          '</div>' +
        '</div>' +
      '</header>';

    root.innerHTML = '<div class="workbench">' + head + (cut.stage === 2 ? stage2HTML(task, cut) : cutWorkspaceHTML(task, cut, pct)) + '</div>';

    if (!opts.resetScroll) {
      const d = qs('#cut-doc-scroll'); if (d) d.scrollTop = prevDoc;
      const s = qs('.pane-side-body'); if (s) s.scrollTop = prevSide;
      const l = qs('#cut-unit-list'); if (l) l.scrollTop = prevList;
    }
    restorePendingFocus();
  }

  function cutSelectionInfo(cut) {
    const idxs = cut.units.map((u, i) => cut.selected.includes(u.id) ? i : -1).filter(i => i >= 0);
    const contiguous = idxs.length >= 2 && (idxs[idxs.length - 1] - idxs[0] + 1 === idxs.length);
    return { idxs: idxs, contiguous: contiguous };
  }

  function cutWorkspaceHTML(task, cut, pct) {
    const ev = evaluateCut(cut.units);
    const sel = cutSelectionInfo(cut);
    const changed = !unitsMatchInitial(cut.units) || cut.history.length > 0 || cut.selected.length > 0;
    const hint = cut.selected.length === 0
      ? '点击单元加框选择；选中<strong>相邻</strong>单元后可合并为一个论证单元。'
      : cut.selected.length === 1
        ? '已选 1 个单元 · 再选择相邻单元即可合并。'
        : sel.contiguous
          ? '已选 <strong>' + cut.selected.length + ' 个相邻单元</strong> · 可合并为 1 个论证单元。'
          : '所选项<strong>不相邻</strong> · 请取消多选，或改选连续单元后再合并。';

    const unitsHTML = cut.units.map((u, i) => {
      const issue = cutUnitIssue(u.text);
      const isSel = cut.selected.includes(u.id);
      const isActive = cut.activeUnitId === u.id;
      return '<button type="button" class="cut-unit' + (issue ? ' is-warning' : '') + (isSel ? ' is-selected' : '') + (isActive ? ' is-active' : '') + '" data-action="toggle-unit" data-unit-id="' + esc(u.id) + '" aria-pressed="' + (isSel ? 'true' : 'false') + '"' + (cut.submitted ? ' disabled' : '') + '>' +
        '<span class="unit-no">' + pad2(i + 1) + '</span>' +
        '<span class="unit-body"><span class="unit-text">' + esc(u.text) + '</span>' +
        (issue ? '<span class="unit-flag">' + icon('alert', 'icon-xs') + esc(issue) + '</span>' : '') +
        '</span>' +
        '<span class="unit-check' + (isSel ? '' : ' is-empty') + '" aria-hidden="true">' + icon('check', 'icon-xs') + '</span>' +
      '</button>';
    }).join('');

    const countText = ev.countOk ? '当前 ' + ev.count + ' 个 · 符合 10–15 个要求' : ev.count > 15 ? '当前 ' + ev.count + ' 个 · 需合并至 15 个以内' : '当前 ' + ev.count + ' 个 · 少于 10 个，请撤销合并';
    const issueText = ev.issueCount === 0 ? '所有标题句与分号片段均已并入完整论证' : '仍有 ' + ev.issueCount + ' 处标题句或分号片段待合并';
    const countBadge = ev.countOk
      ? '<span class="badge badge-xs badge-success">' + icon('check', 'icon-xs') + '合规</span>'
      : '<span class="badge badge-xs badge-warn">' + icon('alert', 'icon-xs') + '待调整</span>';
    const issueBadge = ev.issueCount === 0
      ? '<span class="badge badge-xs badge-success">' + icon('check', 'icon-xs') + '通过</span>'
      : '<span class="badge badge-xs badge-warn">' + icon('alert', 'icon-xs') + '待合并</span>';
    const coverageBadge = ev.coverageOk
      ? '<span class="badge badge-xs badge-success">' + icon('check', 'icon-xs') + '通过</span>'
      : '<span class="badge badge-xs badge-danger">' + icon('alert', 'icon-xs') + '异常</span>';

    const sideProgress =
      '<div class="side-card">' +
        '<div class="side-card-head"><span class="side-card-title">本次切割进度</span>' +
          (ev.ok ? '<span class="badge badge-xs badge-success">' + icon('check', 'icon-xs') + '校验通过</span>' : '<span class="badge badge-xs badge-info"><span class="badge-dot"></span>调整中</span>') +
        '</div>' +
        '<div class="cut-progress-top">' +
          '<div class="big-num">' + ev.resolved + '<small>/ ' + CUT_INITIAL_ISSUES + ' 处边界已处理</small></div>' +
          '<div class="progress-note">' + cut.units.length + ' 个单元<br>建议 10–15 个</div>' +
        '</div>' +
        '<div class="progress' + (ev.ok ? ' is-success' : '') + '" role="progressbar" aria-label="切割完整度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + ev.progress + '"><span style="width:' + ev.progress + '%"></span></div>' +
        '<div class="metric-row">' +
          '<div class="metric-chip"><span>合并操作</span><strong>' + cut.history.length + ' 次</strong></div>' +
          '<div class="metric-chip"><span>全文覆盖</span><strong>' + ev.coverage + '%</strong></div>' +
          '<div class="metric-chip"><span>待处理边界</span><strong>' + ev.issueCount + ' 处</strong></div>' +
        '</div>' +
      '</div>';

    const sideValidation =
      '<div class="side-card" id="cut-validation" tabindex="-1">' +
        '<div class="side-card-head"><span class="side-card-title">完整性校验</span>' +
          (ev.ok ? '<span class="badge badge-xs badge-success">' + icon('check', 'icon-xs') + '可提交</span>' : '<span class="badge badge-xs badge-warn">' + icon('alert', 'icon-xs') + '未通过</span>') +
        '</div>' +
        '<ul class="check-list">' +
          '<li class="check-item ' + (ev.countOk ? 'is-pass' : 'is-fail') + '"><span class="check-icon">' + icon(ev.countOk ? 'check' : 'alert', 'icon-xs') + '</span><span class="check-copy"><strong>单元数量</strong><span>' + esc(countText) + '</span></span></li>' +
          '<li class="check-item ' + (ev.issueCount === 0 ? 'is-pass' : 'is-fail') + '"><span class="check-icon">' + icon(ev.issueCount === 0 ? 'check' : 'alert', 'icon-xs') + '</span><span class="check-copy"><strong>边界完整性</strong><span>' + esc(issueText) + '</span></span></li>' +
          '<li class="check-item ' + (ev.coverageOk ? 'is-pass' : 'is-fail') + '"><span class="check-icon">' + icon(ev.coverageOk ? 'check' : 'alert', 'icon-xs') + '</span><span class="check-copy"><strong>原文覆盖</strong><span>' + ev.coverage + '% · 合并只调整边界，不改写原文</span></span></li>' +
        '</ul>' +
        (ev.ok
          ? '<div class="alert alert-success validation-foot">' + icon('check', 'icon-sm') + '<div class="alert-body"><span class="alert-title">切割完整，可以提交</span><span class="alert-desc">提交后任务将进入要素 / 标签阶段。</span></div></div>'
          : '<div class="alert validation-foot">' + icon('info', 'icon-sm') + '<div class="alert-body"><span class="alert-title">继续调整切割边界</span><span class="alert-desc">合并孤立标题与分号片段，并把单元总数控制在 10–15 个。</span></div></div>') +
      '</div>';

    const sideList =
      '<div class="side-card is-grow">' +
        '<div class="side-card-head"><span class="side-card-title">切割单元</span><span class="side-card-aux">' + cut.units.length + ' UNITS</span></div>' +
        '<div class="unit-list" id="cut-unit-list">' +
          cut.units.map((u, i) => {
            const issue = cutUnitIssue(u.text);
            return '<button type="button" class="unit-list-item' + (u.id === cut.activeUnitId ? ' is-active' : '') + '" data-action="locate-unit" data-unit-id="' + esc(u.id) + '" title="' + esc(u.text) + '">' +
              '<span class="unit-list-no">' + pad2(i + 1) + '</span>' +
              '<span class="unit-list-text od-truncate">' + esc(u.text) + '</span>' +
              '<span class="unit-list-flag' + (issue ? '' : ' is-empty') + '" aria-hidden="true"></span>' +
            '</button>';
          }).join('') +
        '</div>' +
      '</div>';

    const sideRules =
      '<div class="side-card is-rules">' +
        '<div class="side-card-head"><span class="side-card-title">规则提示</span><span class="side-card-aux">RULE 03</span></div>' +
        '<ul class="rule-list">' +
          '<li><strong>一个单元只表达一个完整的论证步骤</strong>，避免把事实归纳与法律评价混在同一长段。</li>' +
          '<li><strong>标题句与分号片段单独成段时必须合并</strong>，与相邻的完整句组成语义单元。</li>' +
          '<li><strong>合并只调整边界，不改写原文</strong>；最终保留 10–15 个单元。</li>' +
        '</ul>' +
      '</div>';

    const sideSubmit = cut.submitted
      ? '<div class="side-card" id="cut-submit-state" tabindex="-1">' +
          '<div class="side-card-head"><span class="side-card-title">提交状态</span><span class="badge badge-xs badge-success">' + icon('check', 'icon-xs') + '已提交</span></div>' +
          '<div class="submit-state is-ok">' + icon('check', 'icon-sm') + '<div><strong>' + (cut.savedAt ? '已于 ' + esc(cut.savedAt) + ' 提交' : '切割结果已提交') + '</strong>切割结果已保存，任务进入要素 / 标签阶段。</div></div>' +
          '<div class="side-card-actions"><button type="button" class="btn btn-primary btn-sm" data-action="set-workbench-stage" data-stage="2">前往要素 / 标签阶段' + icon('arrowRight', 'icon-sm') + '</button></div>' +
        '</div>'
      : '<div class="side-card" id="cut-submit-state" tabindex="-1">' +
          '<div class="side-card-head"><span class="side-card-title">提交状态</span>' +
            (cut.dirty ? '<span class="badge badge-xs badge-warn">' + icon('alert', 'icon-xs') + '未保存</span>' : cut.savedAt ? '<span class="badge badge-xs badge-info"><span class="badge-dot"></span>草稿已保存</span>' : '<span class="badge badge-xs badge-neutral"><span class="badge-dot"></span>尚未保存</span>') +
          '</div>' +
          '<div class="submit-state ' + (cut.dirty ? 'is-warn' : cut.savedAt ? 'is-ok' : '') + '">' + icon(cut.dirty ? 'alert' : cut.savedAt ? 'check' : 'info', 'icon-sm') +
            '<div><strong>' + (cut.dirty ? '有未保存的修改' : cut.savedAt ? '草稿保存于 ' + esc(cut.savedAt) : '尚未保存草稿') + '</strong>' +
            (ev.ok ? '完整性校验已通过，可直接提交至下一阶段。' : '完成全部合并并通过校验后，方可提交至下一阶段。') + '</div>' +
          '</div>' +
        '</div>';

    return '<div class="cut-grid" id="cut-grid" data-split-left="' + pct + '" style="--split-left:' + pct + '%">' +
      '<section class="pane pane-warm" aria-label="裁判理由原文">' +
        '<div class="pane-head">' +
          '<div class="pane-title">' + icon('fileText', 'icon-sm') + '裁判理由 · 原文</div>' +
          '<div class="pane-legend">' +
            '<span class="legend-item"><span class="legend-swatch is-warn"></span>边界待合并</span>' +
            '<span class="legend-item"><span class="legend-swatch is-sel"></span>已选择</span>' +
            '<span class="legend-item"><span class="legend-swatch is-plain"></span>预切单元</span>' +
          '</div>' +
        '</div>' +
        '<div class="cut-toolbar">' +
          '<div class="cut-hint" id="cut-hint" aria-live="polite">' + hint + '</div>' +
          '<div class="cut-toolbar-actions">' +
            '<button type="button" class="btn btn-primary btn-sm" data-action="merge-units"' + (sel.contiguous && !cut.submitted ? '' : ' disabled') + '>' + icon('merge', 'icon-sm') + '合并所选</button>' +
            '<button type="button" class="btn btn-ghost btn-sm" data-action="undo-cut"' + (cut.history.length && !cut.submitted ? '' : ' disabled') + '>' + icon('undo', 'icon-sm') + '撤销一步</button>' +
            '<button type="button" class="btn btn-ghost btn-sm" data-action="reset-cut"' + (changed && !cut.submitted ? '' : ' disabled') + '>' + icon('refresh', 'icon-sm') + '恢复预切</button>' +
          '</div>' +
        '</div>' +
        '<div class="doc-scroll" id="cut-doc-scroll">' +
          '<article class="doc-sheet">' +
            '<div class="doc-sheet-head"><span class="doc-sheet-title">裁 判 理 由</span><span class="doc-sheet-no">' + esc(task.caseNo) + ' · 合成示例文本</span></div>' +
            unitsHTML +
            '<div class="doc-end">全文完</div>' +
          '</article>' +
        '</div>' +
      '</section>' +
      '<div class="splitter" role="separator" aria-orientation="vertical" aria-label="调整原文区与操作区宽度，可用左右方向键微调" aria-valuemin="42" aria-valuemax="64" aria-valuenow="' + pct + '" tabindex="0" data-splitter>' +
        '<span class="splitter-grip" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>' +
      '</div>' +
      '<aside class="pane" aria-label="切割操作区">' +
        '<div class="pane-head"><div class="pane-title">切割操作</div><span class="pane-meta">' + (cut.selected.length ? '已选 ' + cut.selected.length + ' 个单元' : '未选择单元') + '</span></div>' +
        '<div class="pane-side-body">' + sideProgress + sideValidation + sideList + sideRules + sideSubmit + '</div>' +
      '</aside>' +
    '</div>';
  }

  function stage2HTML(task, cut) {
    const TAG_POOL = [
      ['争议焦点', '争点归纳'], ['程序阶段'], ['法律依据', '规范援引'], ['事实认定', '证据评价'],
      ['争点归纳'], ['履行期限', '关键事实'], ['事实认定'], ['法律评价', '违约认定'],
      ['抗辩审查', '证据评价'], ['争点归纳'], ['约定条款', '计算标准'], ['当事人主张'],
      ['裁判规则', '综合衡量'], ['损失认定', '酌定调整'], ['程序事项'], ['费用负担'], ['裁判结论']
    ];
    const list = cut.units.map((u, i) => {
      const tags = TAG_POOL[i % TAG_POOL.length];
      return '<div class="tagged-unit">' +
        '<div class="tagged-row"><span class="tagged-no">单元 ' + pad2(i + 1) + '</span>' +
          tags.map((t, k) => '<span class="tag ' + (k === 0 ? 'tag-ink' : '') + '">' + esc(t) + '</span>').join('') +
          (cutUnitIssue(u.text) ? '<span class="tag tag-cinnabar">边界仍待合并</span>' : '') +
        '</div>' +
        '<p>' + esc(u.text) + '</p>' +
      '</div>';
    }).join('');
    return '<div class="stage2-card">' +
      '<div class="stage2-head">' +
        '<div><p class="eyebrow eyebrow-rule">阶段 2 / 3 · 信息结构预览</p>' +
          '<h2>要素 / 标签标注</h2>' +
          '<p>本页展示切割完成后进入下一阶段的信息结构，标签为合成示例。当前原型聚焦切割阶段，完整的要素选择与关系连线编辑不在本次实现范围内。</p>' +
        '</div>' +
        '<span class="badge ' + (cut.submitted ? 'badge-success' : 'badge-neutral') + '">' + (cut.submitted ? icon('check', 'icon-xs') + '切割结果已提交' : '尚未提交切割结果') + '</span>' +
      '</div>' +
      '<div class="stage2-grid">' +
        '<div><div class="side-card-head"><span class="side-card-title">' + esc(task.name) + ' · 当前 ' + cut.units.length + ' 个单元</span><span class="side-card-aux">READ ONLY</span></div>' +
          '<div class="stage2-list">' + list + '</div></div>' +
        '<div class="stage2-aside">' +
          '<div class="stage2-note"><h3>下一步可以做什么</h3><ul class="rule-list">' +
            '<li>为每个单元选择<strong>核心要素</strong>：争议焦点、法律依据、事实认定或裁判结论。</li>' +
            '<li>在相邻单元之间补充<strong>关系类型</strong>：支持、限定、反驳或推导。</li>' +
            '<li>三份标注提交后进入<strong>裁定阶段</strong>，系统会自动计算两两一致率并展示差异项。</li>' +
          '</ul></div>' +
          '<div class="stage2-note"><h3>当前状态</h3><p>' +
            (cut.submitted ? '切割结果已提交，可继续进入裁定工作台查看拼装式裁定与一致率门槛示例。' : '切割结果尚未提交。你可以先返回切割阶段完成合并与校验，或直接前往裁定工作台查看演示批次。') +
          '</p><div class="side-card-actions">' +
            '<button type="button" class="btn btn-secondary btn-sm" data-action="set-workbench-stage" data-stage="1">' + icon('arrowLeft', 'icon-sm') + '返回切割阶段</button>' +
            '<button type="button" class="btn btn-primary btn-sm" data-action="go-adjudication" data-task-id="' + (ADJ_CASES[cut.taskId] ? cut.taskId : 't2') + '">前往裁定工作台' + icon('arrowRight', 'icon-sm') + '</button>' +
          '</div></div>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function toggleUnit(unitId) {
    const cut = state.cut;
    if (!cut || cut.submitted) return;
    const exists = cut.units.some(u => u.id === unitId);
    if (!exists) return;
    cut.activeUnitId = unitId;
    const at = cut.selected.indexOf(unitId);
    if (at >= 0) cut.selected.splice(at, 1); else cut.selected.push(unitId);
    cut.dirty = true;
    setPendingFocus('.cut-unit[data-unit-id="' + unitId + '"]');
    renderWorkbench();
  }

  function mergeSelectedUnits() {
    const cut = state.cut;
    if (!cut || cut.submitted) return;
    const info = cutSelectionInfo(cut);
    if (info.idxs.length < 2) { showToast('请先选择至少两个相邻的切割单元', 'info'); return; }
    if (!info.contiguous) { showToast('只能合并相邻的切割单元，请取消不相邻的选择', 'error'); return; }
    const first = info.idxs[0];
    const count = info.idxs.length;
    const mergedText = info.idxs.map(i => cut.units[i].text).join('');
    cut.history.push(cut.units.map(u => ({ id: u.id, text: u.text })));
    const newId = 'm' + (++state.unitSeq);
    const mergedUnit = { id: newId, text: mergedText };
    cut.units.splice(first, count, mergedUnit);
    cut.selected = [];
    cut.activeUnitId = newId;
    cut.dirty = true;
    setPendingFocus('.cut-unit[data-unit-id="' + newId + '"]');
    renderWorkbench();
    const el = qs('.cut-unit[data-unit-id="' + newId + '"]');
    if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
    showToast('已合并 ' + count + ' 个相邻单元', 'success');
  }

  function undoCut() {
    const cut = state.cut;
    if (!cut || cut.submitted || !cut.history.length) return;
    const prev = cut.history.pop();
    cut.units = prev;
    cut.selected = [];
    cut.activeUnitId = null;
    cut.dirty = true;
    setPendingFocus('[data-action="undo-cut"]');
    renderWorkbench();
    showToast('已撤销上一次合并', 'info');
  }

  function resetCut() {
    const cut = state.cut;
    if (!cut || cut.submitted) return;
    if (unitsMatchInitial(cut.units) && !cut.history.length && !cut.selected.length) {
      showToast('当前已经是预切状态', 'info');
      return;
    }
    cut.units = freshCutUnits();
    cut.selected = [];
    cut.history = [];
    cut.activeUnitId = null;
    cut.dirty = true;
    setPendingFocus('[data-action="reset-cut"]');
    renderWorkbench();
    showToast('已恢复为 ' + CUT_SOURCE_UNITS.length + ' 个预切单元', 'info');
  }

  function locateCutUnit(unitId) {
    const cut = state.cut;
    if (!cut) return;
    if (!cut.units.some(u => u.id === unitId)) return;
    cut.activeUnitId = unitId;
    setPendingFocus('[data-action="locate-unit"][data-unit-id="' + unitId + '"]');
    renderWorkbench();
    const el = qs('.cut-unit[data-unit-id="' + unitId + '"]');
    if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
  }

  function saveCutDraft() {
    const cut = state.cut;
    if (!cut) return;
    if (cut.submitted) { showToast('切割结果已提交，无需再保存草稿', 'info'); return; }
    cut.savedAt = nowHM();
    cut.dirty = false;
    setPendingFocus('[data-action="save-cut-draft"]');
    renderWorkbench();
    showToast('切割草稿已保存（' + cut.savedAt + '）', 'success');
  }

  function advanceTaskAfterCut(taskId) {
    const t = findTask(taskId);
    if (!t) return;
    if (t.stage === 1) {
      t.stage = 2;
      t.stageLabel = '标注';
      t.status = '标注中';
      t.subStatus = '切割已完成 · 待要素标注';
      t.updated = '刚刚';
      t.timeline = [
        { label: '切割阶段完成', desc: state.user.name + ' · 刚刚 · ' + state.cut.units.length + ' 个单元', state: 'done' },
        { label: '要素 / 标签标注', desc: '当前阶段 · 等待标注员继续', state: 'current' },
        { label: '裁定', desc: '尚未开始', state: 'todo' }
      ];
    }
  }

  function submitCut() {
    const cut = state.cut;
    if (!cut || cut.submitted) return;
    const ev = evaluateCut(cut.units);
    if (!ev.ok) {
      const reason = !ev.countOk ? '单元数量需在 10–15 个之间' : ev.issueCount > 0 ? '仍有 ' + ev.issueCount + ' 处边界待合并' : '原文覆盖异常';
      showToast('尚不能提交：' + reason, 'error');
      setPendingFocus('#cut-validation');
      renderWorkbench();
      const v = qs('#cut-validation');
      if (v && v.scrollIntoView) v.scrollIntoView({ block: 'nearest' });
      return;
    }
    cut.submitted = true;
    cut.savedAt = nowHM();
    cut.dirty = false;
    cut.selected = [];
    advanceTaskAfterCut(cut.taskId);
    setPendingFocus('#cut-submit-state');
    renderWorkbench();
    const submitCard = qs('#cut-submit-state');
    if (submitCard && submitCard.scrollIntoView) submitCard.scrollIntoView({ block: 'nearest' });
    showToast('切割结果已提交，任务已进入要素 / 标签阶段', 'success');
  }

  function goAdjudication(taskId) {
    const id = ADJ_CASES[taskId] ? taskId : 't2';
    enterAdjudication(id);
  }

  /* 分隔条拖拽与键盘调整 */
  function applySplitRatio(ratio) {
    const grid = qs('#cut-grid');
    if (!grid) return;
    const pct = Math.round(Math.max(0.42, Math.min(0.64, ratio)) * 100);
    state.splitRatio = pct / 100;
    grid.style.setProperty('--split-left', pct + '%');
    grid.dataset.splitLeft = String(pct);
    const sp = qs('[data-splitter]');
    if (sp) sp.setAttribute('aria-valuenow', String(pct));
  }

  function startSplitDrag(e) {
    const sp = e.target.closest('[data-splitter]');
    const grid = qs('#cut-grid');
    if (!sp || !grid) return;
    e.preventDefault();
    const rect = grid.getBoundingClientRect();
    splitDrag = { startX: e.clientX, startRatio: state.splitRatio, width: rect.width, handle: sp };
    sp.classList.add('is-dragging');
    document.body.classList.add('is-resizing');
    window.addEventListener('pointermove', onSplitDragMove);
    window.addEventListener('pointerup', endSplitDrag);
    window.addEventListener('pointercancel', endSplitDrag);
  }

  function onSplitDragMove(e) {
    if (!splitDrag || !splitDrag.width) return;
    applySplitRatio(splitDrag.startRatio + (e.clientX - splitDrag.startX) / splitDrag.width);
  }

  function endSplitDrag() {
    if (splitDrag && splitDrag.handle) splitDrag.handle.classList.remove('is-dragging');
    splitDrag = null;
    document.body.classList.remove('is-resizing');
    window.removeEventListener('pointermove', onSplitDragMove);
    window.removeEventListener('pointerup', endSplitDrag);
    window.removeEventListener('pointercancel', endSplitDrag);
  }

  /* ── 8. 裁定工作台 ─────────────────────────────────────────── */
  function loadAdjCase(id) {
    const c = ADJ_CASES[id] || ADJ_CASES.t2;
    state.adj = {
      taskId: c.id,
      selections: deepCopy(c.initial),
      baseline: deepCopy(c.baseline),
      activeDiffId: c.diffs[0].id,
      roundStatus: 'idle',
      dirty: false,
      savedAt: null,
      returnReason: ''
    };
  }

  function enterAdjudication(taskId, opts) {
    const id = ADJ_CASES[taskId] ? taskId : 't2';
    if (!state.adj || state.adj.taskId !== id) loadAdjCase(id);
    navigate('adjudication', { resetScroll: true, focus: !(opts && opts.focus === false) });
  }

  function calcAgreement(caseData, selections) {
    const total = caseData.diffs.length;
    const counts = { A: 0, B: 0, C: 0 };
    let highImpact = [];
    caseData.diffs.forEach(d => {
      const cand = d.candidates.find(c => c.id === selections[d.id]);
      const support = cand ? cand.support : [];
      ['A', 'B', 'C'].forEach(k => { if (support.includes(k)) counts[k]++; });
      if (!cand || support.length <= 1) highImpact.push(d.id);
    });
    const rates = {
      A: Math.round((counts.A / total) * 100),
      B: Math.round((counts.B / total) * 100),
      C: Math.round((counts.C / total) * 100)
    };
    const min = Math.min(rates.A, rates.B, rates.C);
    const threshold = caseData.threshold;
    return {
      total: total, counts: counts, rates: rates, min: min, threshold: threshold,
      pass: min >= threshold, highImpact: highImpact
    };
  }

  function syncAdjTask(taskId, ag, caseData) {
    const t = findTask(taskId);
    if (!t) return;
    if (state.adj.roundStatus === 'adopted') {
      t.stage = 3; t.stageLabel = '裁定'; t.status = '已完成';
      t.subStatus = '已确认采纳 · 两两一致率最小值 ' + ag.min + '%';
      t.updated = '刚刚';
      if (t.timeline && t.timeline.length) {
        t.timeline[t.timeline.length - 1] = { label: '确认采纳', desc: state.user.name + ' · 刚刚 · 两两一致率最小值 ' + ag.min + '%', state: 'done' };
      }
    } else if (state.adj.roundStatus === 'returned') {
      const r = state.adj.returnReason || '未填写原因';
      t.stage = 3; t.stageLabel = '裁定'; t.status = '已打回';
      t.subStatus = '已全部打回 · ' + (r.length > 16 ? r.slice(0, 16) + '…' : r);
      t.updated = '刚刚';
      if (t.timeline && t.timeline.length) {
        t.timeline[t.timeline.length - 1] = { label: '已全部打回', desc: '原因：' + r, state: 'warn' };
      }
    } else if (state.adj.roundStatus === 'idle') {
      t.stage = 3; t.stageLabel = '裁定'; t.status = '待裁定';
      t.subStatus = '三份标注已提交 · 差异待重新裁定';
      t.updated = '刚刚';
      if (t.timeline && t.timeline.length) {
        t.timeline[t.timeline.length - 1] = { label: '等待裁定', desc: '可重新开始裁定并调整差异项选择', state: 'current' };
      }
    }
  }

  function renderAdjudication(opts) {
    opts = opts || {};
    const root = qs('#view-adjudication');
    if (!root) return;
    if (!state.adj) loadAdjCase('t2');
    const adj = state.adj;
    const c = ADJ_CASES[adj.taskId] || ADJ_CASES.t2;
    const task = findTask(c.id) || { id: c.id, name: c.title, caseNo: c.caseNo, creator: '周明远', status: '待裁定' };
    const ag = calcAgreement(c, adj.selections);
    const round = adj.roundStatus;
    const editable = round === 'active';
    const isFinal = round === 'adopted' || round === 'returned';
    const canAdopt = round === 'active' && ag.pass;
    const diffById = {};
    c.diffs.forEach(d => { diffById[d.id] = d; });
    const activeIdx = Math.max(0, c.diffs.findIndex(d => d.id === adj.activeDiffId));
    const activeId = c.diffs[activeIdx] ? c.diffs[activeIdx].id : c.diffs[0].id;
    const pct = Math.round((Object.keys(adj.selections).length / c.diffs.length) * 100);

    const prevOrig = qs('#adj-orig-scroll') ? qs('#adj-orig-scroll').scrollTop : 0;
    const prevList = qs('#adj-diff-list') ? qs('#adj-diff-list').scrollTop : 0;
    const prevPrev = qs('#adj-preview-scroll') ? qs('#adj-preview-scroll').scrollTop : 0;

    const saveText = round === 'adopted'
      ? { cls: 'is-submitted', text: adj.savedAt ? '已确认采纳 · ' + adj.savedAt : '已确认采纳' }
      : round === 'returned'
        ? { cls: 'is-dirty', text: adj.savedAt ? '已全部打回 · ' + adj.savedAt : '已全部打回' }
        : round === 'active'
          ? adj.dirty ? { cls: 'is-dirty', text: '有未保存修改' } : adj.savedAt ? { cls: 'is-saved', text: '草稿已保存 ' + adj.savedAt } : { cls: '', text: '裁定进行中 · 未保存' }
          : { cls: '', text: '尚未开始裁定' };

    const startLabel = round === 'idle' ? '开始裁定' : round === 'active' ? '裁定进行中' : round === 'adopted' ? '已确认采纳' : '已全部打回';
    const confirmTitle = round === 'idle' ? '请先点击「开始裁定」' : round === 'active' && !ag.pass ? '两两一致率最小值 ' + ag.min + '% 低于 ' + c.threshold + '% 门槛' : round === 'adopted' ? '本轮已确认采纳' : round === 'returned' ? '本轮已打回，可重新开始裁定' : '确认后生成本批次最终裁定版本';

    const headActions =
      '<span class="save-state ' + saveText.cls + '"><span class="dot"></span>' + esc(saveText.text) + '</span>' +
      '<button type="button" class="btn btn-sm ' + (round === 'idle' ? 'btn-primary' : 'btn-secondary') + '" data-action="adj-start"' + (round === 'idle' ? '' : ' disabled') + '>' + icon('play', 'icon-sm') + startLabel + '</button>' +
      '<button type="button" class="btn btn-secondary btn-sm" data-action="adj-save"' + (editable ? '' : ' disabled') + '>' + icon('save', 'icon-sm') + '保存草稿</button>' +
      '<button type="button" class="btn btn-primary btn-sm" data-action="adj-adopt"' + (canAdopt ? '' : ' disabled') + ' title="' + esc(confirmTitle) + '">' + icon('check', 'icon-sm') + '确认采纳</button>' +
      '<button type="button" class="btn btn-danger btn-sm" data-action="adj-return"' + (editable ? '' : ' disabled') + '>' + icon('undo', 'icon-sm') + '全部打回</button>';

    const caseOptions = [
      ['t2', '达标示例 · 租赁合同解除权'],
      ['t6', '低于门槛示例 · 物业收益归属']
    ].map(o => '<option value="' + o[0] + '"' + (o[0] === c.id ? ' selected' : '') + '>' + o[1] + '</option>').join('');

    let banner = '';
    if (round === 'adopted') {
      banner = '<div class="alert alert-success wb-banner" role="status">' + icon('check', 'icon-sm') +
        '<div class="alert-body"><span class="alert-title">已确认采纳：两两一致率最小值 ' + ag.min + '% ' + (ag.min === c.threshold ? '≥' : '>') + ' ' + c.threshold + '%，最终裁定版本已生成</span>' +
        '<span class="alert-desc">本轮差异项已锁定并通知三位标注员；如需重新演示，可再次开始裁定。</span>' +
        '<div class="alert-actions"><button type="button" class="btn btn-secondary btn-sm" data-action="adj-restart">' + icon('refresh', 'icon-sm') + '重新开始裁定</button></div></div></div>';
    } else if (round === 'returned') {
      banner = '<div class="alert alert-warn wb-banner" role="status">' + icon('alert', 'icon-sm') +
        '<div class="alert-body"><span class="alert-title">已全部打回，等待标注员修订</span>' +
        '<span class="alert-desc">打回原因：' + esc(adj.returnReason) + '</span>' +
        '<div class="alert-actions"><button type="button" class="btn btn-secondary btn-sm" data-action="adj-restart">' + icon('refresh', 'icon-sm') + '重新开始裁定</button></div></div></div>';
    }

    const head =
      '<header class="wb-head">' +
        '<div class="wb-head-top">' +
          '<button type="button" class="btn btn-ghost btn-back btn-sm" data-action="go-view" data-view="tasks">' + icon('arrowLeft', 'icon-sm') + '返回我的任务</button>' +
          '<div class="wb-context">' +
            '<p class="eyebrow eyebrow-rule">' + esc(c.caseNo) + ' · ' + esc(c.court) + ' · 合成示例文本</p>' +
            '<div class="wb-title-row"><h1 tabindex="-1">' + esc(task.name) + '</h1>' +
              '<span class="badge badge-warn"><span class="badge-dot"></span>阶段 3 / 3 · 裁定</span>' +
              statusBadge(round === 'adopted' ? '已完成' : round === 'returned' ? '已打回' : '待裁定') +
              '<span class="tag">批次 ' + (c.id === 't6' ? '低一致率复核' : '首轮裁定') + '</span></div>' +
          '</div>' +
          '<div class="wb-head-actions">' + headActions + '</div>' +
        '</div>' +
        '<div class="wb-head-bottom">' +
          stepperHTML(3, { mode: 'adjudication', adjDone: round === 'adopted' }) +
          '<div class="wb-head-tools">' +
            '<label class="adj-case-label" for="adj-case-select">裁定任务</label>' +
            '<div class="select-wrap adj-case-select"><select id="adj-case-select" class="select" data-change="adj-case">' + caseOptions + '</select>' + icon('chevronDown', 'icon-sm') + '</div>' +
            '<div class="seg-control wb-switch" role="group" aria-label="工作台切换">' +
              '<button type="button" class="seg-btn" data-action="switch-workbench" data-target="cut" aria-pressed="false">标注工作台</button>' +
              '<button type="button" class="seg-btn" data-action="switch-workbench" data-target="adjudication" aria-pressed="true">裁定工作台</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
        banner +
      '</header>';

    const notice = round === 'idle'
      ? '<div class="alert alert-info pane-notice">' + icon('info', 'icon-sm') + '<div class="alert-body"><span class="alert-title">裁定尚未开始</span><span class="alert-desc">当前显示基线预览。点击顶部「开始裁定」后，可逐项选择采纳版本与基底，并实时查看一致率。</span></div></div>'
      : round === 'adopted'
        ? '<div class="alert alert-success pane-notice">' + icon('check', 'icon-sm') + '<div class="alert-body"><span class="alert-title">本轮已确认采纳</span><span class="alert-desc">差异项已锁定只读；可在顶部重新开始裁定。</span></div></div>'
        : round === 'returned'
          ? '<div class="alert alert-warn pane-notice">' + icon('alert', 'icon-sm') + '<div class="alert-body"><span class="alert-title">本轮已全部打回</span><span class="alert-desc">差异项已锁定只读；重新开始裁定后可继续调整。</span></div></div>'
          : '';

    const origHTML = c.paragraphs.map(p =>
      '<p class="orig-para"><span class="orig-para-no">' + esc(p.no) + '</span>' + p.segments.map(seg => {
        if (!seg.diffId) return esc(seg.text);
        const d = diffById[seg.diffId];
        const on = seg.diffId === activeId;
        return '<button type="button" class="orig-diff' + (on ? ' is-active' : '') + '" data-action="adj-locate-diff" data-diff-id="' + seg.diffId + '" data-index="' + pad2(d.index) + '" aria-pressed="' + (on ? 'true' : 'false') + '" title="差异 ' + pad2(d.index) + '：' + esc(d.title) + '">' + esc(seg.text) + '</button>';
      }).join('') + '</p>'
    ).join('');

    const leftPane =
      '<section class="pane pane-warm" aria-label="原文与差异定位">' +
        '<div class="pane-head"><div class="pane-title">' + icon('fileText', 'icon-sm') + '原文与差异定位</div><div class="pane-meta">共 ' + c.diffs.length + ' 处差异 · 点击朱砂标记定位</div></div>' +
        '<div class="adj-orig-scroll" id="adj-orig-scroll"><article class="adj-doc-sheet">' +
          '<div class="adj-doc-title"><strong>裁 判 理 由</strong><span class="doc-sheet-no">' + esc(c.court) + '</span></div>' + origHTML +
        '</article></div>' +
        '<div class="orig-nav">' +
          '<button type="button" class="btn btn-ghost btn-sm" data-action="adj-prev"' + (activeIdx <= 0 ? ' disabled' : '') + '>' + icon('chevronLeft', 'icon-sm') + '上一处</button>' +
          '<span class="orig-nav-label">当前定位 <strong>差异 ' + pad2(activeIdx + 1) + ' / ' + pad2(c.diffs.length) + '</strong></span>' +
          '<button type="button" class="btn btn-ghost btn-sm" data-action="adj-next"' + (activeIdx >= c.diffs.length - 1 ? ' disabled' : '') + '>下一处' + icon('chevronRight', 'icon-sm') + '</button>' +
        '</div>' +
      '</section>';

    const middlePane =
      '<section class="pane" aria-label="差异项清单">' +
        '<div class="pane-head"><div class="pane-title">' + icon('layers', 'icon-sm') + '差异项清单</div><div class="pane-meta">已选 ' + Object.keys(adj.selections).length + ' / ' + c.diffs.length + ' 项 · 门槛 ' + c.threshold + '%</div></div>' +
        notice +
        '<div class="adj-diff-list" id="adj-diff-list">' + c.diffs.map(d => diffCardHTML(c, adj, d, editable)).join('') + '</div>' +
      '</section>';

    const rightPane =
      '<aside class="pane" aria-label="当前裁定版本与一致率">' +
        '<div class="pane-head"><div class="pane-title">当前裁定版本</div><div class="pane-legend"><span class="legend-item"><span class="legend-swatch is-sel"></span>裁定采纳入选文本</span></div></div>' +
        '<div class="adj-preview-scroll" id="adj-preview-scroll">' +
          agreementCardHTML(c, adj, ag, activeId) +
          previewCardHTML(c, adj, activeId, pct) +
        '</div>' +
      '</aside>';

    root.innerHTML = '<div class="workbench">' + head +
      '<div class="adj-grid">' + leftPane + middlePane + rightPane + '</div>' +
    '</div>';

    if (!opts.resetScroll) {
      const o = qs('#adj-orig-scroll'); if (o) o.scrollTop = prevOrig;
      const l = qs('#adj-diff-list'); if (l) l.scrollTop = prevList;
      const p = qs('#adj-preview-scroll'); if (p) p.scrollTop = prevPrev;
    }
    restorePendingFocus();
    if (opts.scrollToDiff) scrollAdjDiffIntoView(opts.scrollToDiff);
  }

  function diffCardHTML(c, adj, d, editable) {
    const chosen = adj.selections[d.id];
    const chosenCand = d.candidates.find(x => x.id === chosen);
    const missing = ['A', 'B', 'C'].filter(k => !(chosenCand && chosenCand.support.includes(k)));
    const supportCount = 3 - missing.length;
    const active = d.id === adj.activeDiffId;
    const options = d.candidates.map(cand => {
      const selected = cand.id === chosen;
      const srcs = cand.sources.length
        ? cand.sources.map(s => '<span class="source-tag' + (selected ? ' is-accent' : '') + '">' + esc(s) + '</span>').join('')
        : '<span class="source-tag is-empty">无提交来源</span>';
      return '<label class="diff-option' + (selected ? ' is-selected' : '') + (editable ? '' : ' is-locked') + '">' +
        '<input type="radio" name="diff-' + d.id + '" value="' + cand.id + '" data-change="adj-select" data-diff-id="' + d.id + '"' + (selected ? ' checked' : '') + (editable ? '' : ' disabled') + ' aria-label="差异 ' + d.index + ' · ' + esc(cand.label) + '">' +
        '<span class="option-body">' +
          '<span class="option-meta"><span class="option-version">' + esc(cand.label) + '</span>' + srcs + '</span>' +
          '<span class="option-text">' + esc(cand.text) + '</span>' +
          '<span class="option-note">' + esc(cand.note) + '</span>' +
        '</span>' +
      '</label>';
    }).join('');
    return '<article class="diff-card' + (active ? ' is-active' : '') + '" id="diff-card-' + d.id + '" data-diff-id="' + d.id + '" tabindex="-1" aria-label="差异 ' + d.index + '：' + esc(d.title) + '">' +
      '<div class="diff-head"><span class="diff-no">差异 ' + pad2(d.index) + '</span><span class="tag">' + esc(d.type) + '</span>' +
        (supportCount === 3 ? '<span class="badge badge-xs badge-success">' + icon('check', 'icon-xs') + '三稿一致</span>' : '<span class="badge badge-xs badge-neutral"><span class="badge-dot"></span>' + supportCount + ' 稿支持 · ' + missing.map(k => ANN[k]).join('、') + '稿未覆盖</span>') +
      '</div>' +
      '<h3>' + esc(d.title) + '</h3>' +
      '<div class="diff-base"><div class="diff-base-meta"><strong>基底版本</strong><span class="source-tag">' + esc(d.baseVersion) + '</span></div><p>' + esc(d.baseText) + '</p></div>' +
      '<div class="diff-options" role="radiogroup" aria-label="差异 ' + d.index + ' 的采纳版本">' + options + '</div>' +
      (missing.length && chosenCand ? '<div class="diff-miss-note">当前选择下，' + missing.map(k => ANN[k] + '稿').join('、') + '不计入一致项。</div>' : '') +
    '</article>';
  }

  function agreementCardHTML(c, adj, ag, activeId) {
    const round = adj.roundStatus;
    const op = ag.pass ? (ag.min === c.threshold ? '≥' : '>') : '<';
    const verdictText = ag.pass
      ? '两两一致率最小值 ' + ag.min + '% ' + op + ' ' + c.threshold + '%，可确认采纳'
      : '两两一致率最小值 ' + ag.min + '% < ' + c.threshold + '%，暂不可确认采纳';
    const bars = ['A', 'B', 'C'].map(k =>
      '<div class="rate-row' + (ag.rates[k] < c.threshold ? ' is-low' : '') + '">' +
        '<span>与' + ANN[k] + '稿</span>' +
        '<div class="rate-track" role="img" aria-label="与' + ANN[k] + '稿一致率 ' + ag.rates[k] + '%"><span class="rate-fill" style="width:' + ag.rates[k] + '%"></span><span class="rate-threshold" style="left:' + c.threshold + '%"></span></div>' +
        '<strong>' + ag.rates[k] + '%</strong>' +
      '</div>'
    ).join('');
    let sub;
    if (ag.pass) {
      const tail = round === 'idle'
        ? '当前为基线预览，点击「开始裁定」后可调整选择。'
        : round === 'adopted'
          ? '本轮裁定已锁定；如需调整可重新开始裁定。'
          : round === 'returned'
            ? '本轮已全部打回，等待标注员修订。'
            : '当前选择满足门槛，可确认采纳或继续调整。';
      sub = '甲稿 ' + ag.counts.A + ' / ' + ag.total + ' 项一致，乙稿 ' + ag.counts.B + ' / ' + ag.total + ' 项，丙稿 ' + ag.counts.C + ' / ' + ag.total + ' 项。' + tail;
    } else {
      const gap = c.threshold - ag.min;
      let focusIds = ag.highImpact.slice();
      if (!focusIds.length) {
        focusIds = c.diffs.filter(d => {
          const cand = d.candidates.find(x => x.id === adj.selections[d.id]);
          return !cand || cand.support.length < 3;
        }).map(d => d.id);
      }
      const names = focusIds.slice(0, 3).map(id => {
        const d = c.diffs.find(x => x.id === id);
        return '差异 ' + pad2(d.index);
      }).join('、');
      sub = '较 ' + c.threshold + '% 门槛低 ' + gap + ' 个百分点。甲稿 ' + ag.counts.A + ' / ' + ag.total + ' 项一致，乙稿 ' + ag.counts.B + ' / ' + ag.total + ' 项，丙稿 ' + ag.counts.C + ' / ' + ag.total + ' 项。建议重点复核 ' + (names || '当前差异项') + '，或恢复基线选择。';
    }
    const stateText = round === 'idle' ? '基线预览' : round === 'adopted' ? '已确认采纳' : round === 'returned' ? '已全部打回' : '实时计算';
    const firstFocus = ag.highImpact[0] || activeId;
    const actionLink = !ag.pass && round !== 'returned'
      ? '<button type="button" class="link-btn" data-action="adj-locate-diff" data-diff-id="' + firstFocus + '">定位未一致差异' + icon('arrowRight', 'icon-xs') + '</button>'
      : '';
    return '<div class="card agreement-card ' + (ag.pass ? 'is-pass' : 'is-fail') + '" id="agreement-card">' +
      '<div class="agreement-top">' +
        '<div><div class="agreement-value">' + ag.min + '%<small>最小值</small></div><div class="agreement-label">两两一致率最小值 · 当前裁定版本与甲 / 乙 / 丙稿逐项比对</div></div>' +
        '<div class="agreement-rule">采纳门槛 <strong>' + c.threshold + '%</strong><br>' + stateText + '</div>' +
      '</div>' +
      '<div class="rate-bars">' + bars + '</div>' +
      '<div class="rate-scale"><span>0%</span><span>朱砂刻度 = 门槛 ' + c.threshold + '%</span><span>100%</span></div>' +
      '<div class="agreement-verdict" role="status" aria-live="polite">' + icon(ag.pass ? 'check' : 'alert', 'icon-sm') + '<span>' + verdictText + '</span></div>' +
      '<div class="agreement-sub">' + esc(sub) + '</div>' +
      '<div class="agreement-actions">' +
        '<button type="button" class="link-btn" data-action="adj-restore-baseline"' + (round === 'adopted' || round === 'returned' ? ' disabled' : '') + '>' + icon('refresh', 'icon-xs') + '恢复基线选择</button>' +
        actionLink +
      '</div>' +
    '</div>';
  }

  function previewCardHTML(c, adj, activeId, pct) {
    const diffById = {};
    c.diffs.forEach(d => { diffById[d.id] = d; });
    const paras = c.paragraphs.map(p => {
      const segs = p.segments.map(seg => {
        if (!seg.diffId) return esc(seg.text);
        const d = diffById[seg.diffId];
        const cand = d.candidates.find(x => x.id === adj.selections[seg.diffId]) || d.candidates[0];
        return '<span class="pv-diff' + (seg.diffId === activeId ? ' is-active' : '') + '" data-index="' + pad2(d.index) + '">' + esc(cand.text) + '</span>';
      }).join('');
      return '<p class="preview-para">' + segs + '</p>';
    }).join('');
    return '<div class="card preview-card">' +
      '<div class="preview-head"><span class="side-card-title">当前裁定版本 · 对比预览</span><span class="side-card-aux">' + Object.keys(adj.selections).length + ' / ' + c.diffs.length + ' 项</span></div>' +
      '<div class="preview-sheet">' + paras + '</div>' +
      '<div class="preview-legend"><span>墨蓝底纹 = 裁定采纳入选文本</span><span>上标编号对应差异项</span><span>已选 ' + Object.keys(adj.selections).length + ' / ' + c.diffs.length + ' 项</span></div>' +
    '</div>';
  }

  function scrollAdjDiffIntoView(diffId) {
    const card = qs('#diff-card-' + diffId);
    if (card && card.scrollIntoView) card.scrollIntoView({ block: 'nearest' });
    const orig = qs('.orig-diff[data-diff-id="' + diffId + '"]');
    if (orig && orig.scrollIntoView) orig.scrollIntoView({ block: 'nearest' });
    const pv = qs('.pv-diff.is-active');
    if (pv && pv.scrollIntoView) pv.scrollIntoView({ block: 'nearest' });
  }

  function locateAdjDiff(diffId) {
    const adj = state.adj;
    if (!adj || !ADJ_CASES[adj.taskId]) return;
    const c = ADJ_CASES[adj.taskId];
    if (!c.diffs.some(d => d.id === diffId)) return;
    adj.activeDiffId = diffId;
    setPendingFocus('#diff-card-' + diffId);
    renderAdjudication({ scrollToDiff: diffId });
  }

  function stepAdjDiff(delta) {
    const adj = state.adj;
    if (!adj) return;
    const c = ADJ_CASES[adj.taskId];
    const idx = c.diffs.findIndex(d => d.id === adj.activeDiffId);
    const next = Math.max(0, Math.min(c.diffs.length - 1, idx + delta));
    if (next === idx) return;
    const id = c.diffs[next].id;
    adj.activeDiffId = id;
    setPendingFocus('#diff-card-' + id);
    renderAdjudication({ scrollToDiff: id });
  }

  function handleAdjSelect(diffId, versionId) {
    const adj = state.adj;
    if (!adj || adj.roundStatus !== 'active') return;
    const c = ADJ_CASES[adj.taskId];
    const d = c.diffs.find(x => x.id === diffId);
    if (!d || !d.candidates.some(x => x.id === versionId)) return;
    const before = calcAgreement(c, adj.selections);
    adj.selections[diffId] = versionId;
    adj.activeDiffId = diffId;
    adj.dirty = true;
    const after = calcAgreement(c, adj.selections);
    setPendingFocus('input[name="diff-' + diffId + '"][value="' + versionId + '"]');
    renderAdjudication();
    if (before.pass && !after.pass) {
      showToast('两两一致率最小值降至 ' + after.min + '%，低于 ' + c.threshold + '% 门槛，确认采纳已禁用', 'error');
    } else if (!before.pass && after.pass) {
      showToast('两两一致率最小值回升至 ' + after.min + '%，已超过门槛，可确认采纳', 'success');
    }
  }

  function handleAdjCaseChange(id) {
    if (!ADJ_CASES[id]) return;
    const wasSame = state.adj && state.adj.taskId === id;
    if (!wasSame) loadAdjCase(id);
    const c = ADJ_CASES[id];
    const ag = calcAgreement(c, state.adj.selections);
    setPendingFocus('#adj-case-select');
    renderAdjudication({ resetScroll: true });
    showToast('已切换裁定任务：' + (id === 't6' ? '低于门槛示例（' + ag.min + '%）' : '达标示例（' + ag.min + '%）'), 'info');
  }

  function handleAdjStart() {
    const adj = state.adj;
    if (!adj || adj.roundStatus !== 'idle') return;
    const c = ADJ_CASES[adj.taskId];
    adj.roundStatus = 'active';
    adj.dirty = false;
    adj.savedAt = null;
    const ag = calcAgreement(c, adj.selections);
    setPendingFocus(ag.pass ? '[data-action="adj-adopt"]' : '[data-action="adj-save"]');
    renderAdjudication();
    if (ag.pass) showToast('裁定已开始。两两一致率最小值 ' + ag.min + '%，可确认采纳或继续调整', 'success');
    else showToast('裁定已开始。当前两两一致率最小值 ' + ag.min + '%，低于 ' + c.threshold + '% 门槛，请调整差异项或恢复基线选择', 'info');
  }

  function handleAdjSave() {
    const adj = state.adj;
    if (!adj || adj.roundStatus !== 'active') return;
    adj.savedAt = nowHM();
    adj.dirty = false;
    setPendingFocus('[data-action="adj-save"]');
    renderAdjudication();
    showToast('裁定草稿已保存（' + adj.savedAt + '）', 'success');
  }

  function restoreAdjBaseline() {
    const adj = state.adj;
    if (!adj || adj.roundStatus === 'adopted' || adj.roundStatus === 'returned') return;
    const c = ADJ_CASES[adj.taskId];
    const before = calcAgreement(c, adj.selections);
    adj.selections = deepCopy(adj.baseline);
    if (adj.roundStatus === 'active') adj.dirty = true;
    const after = calcAgreement(c, adj.selections);
    setPendingFocus('[data-action="adj-restore-baseline"]');
    renderAdjudication();
    showToast('已恢复基线选择，两两一致率最小值 ' + after.min + '%' + (after.pass ? '，可确认采纳' : '，仍低于门槛'), after.pass ? 'success' : 'info');
    return before;
  }

  function openAdoptModal() {
    const adj = state.adj;
    if (!adj || adj.roundStatus !== 'active') return;
    const c = ADJ_CASES[adj.taskId];
    const ag = calcAgreement(c, adj.selections);
    if (!ag.pass) {
      showToast('两两一致率最小值 ' + ag.min + '% 低于 ' + c.threshold + '%，暂不可确认采纳', 'error');
      return;
    }
    const noteDiffs = c.diffs.filter(d => {
      const cand = d.candidates.find(x => x.id === adj.selections[d.id]);
      return !cand || cand.support.length < 3;
    }).map(d => {
      const cand = d.candidates.find(x => x.id === adj.selections[d.id]);
      const missing = ['A', 'B', 'C'].filter(k => !cand.support.includes(k)).map(k => ANN[k] + '稿').join('、');
      return '差异 ' + pad2(d.index) + '（' + missing + '未覆盖）';
    }).join('、') || '无';
    const body =
      '<div class="dialog-summary">' +
        '<div><span>两两一致率最小值</span><strong>' + ag.min + '%</strong></div>' +
        '<div><span>采纳门槛</span><strong>' + c.threshold + '%</strong></div>' +
        '<div><span>本轮差异项</span><strong>' + ag.total + ' 处</strong></div>' +
      '</div>' +
      '<div class="alert alert-success">' + icon('check', 'icon-sm') + '<div class="alert-body"><span class="alert-title">两两一致率最小值 ' + ag.min + '% ' + (ag.min === c.threshold ? '≥' : '>') + ' ' + c.threshold + '%，可确认采纳</span><span class="alert-desc">确认后将生成本批次最终裁定版本，并通知三位标注员；本轮差异项随即锁定。</span></div></div>' +
      '<dl class="detail-kv"><dt>裁定任务</dt><dd>' + esc(taskNameForAdj(c)) + '</dd><dt>未覆盖全部稿件</dt><dd>' + esc(noteDiffs) + '</dd><dt>确认后状态</dt><dd>已完成 · 可在任务列表中查看归档；仍可重新开始裁定</dd></dl>';
    const footer =
      '<button type="button" class="btn btn-secondary" data-action="modal-close">再检查一下</button>' +
      '<button type="button" class="btn btn-primary" data-action="adj-adopt-confirm">' + icon('check', 'icon-sm') + '确认采纳</button>';
    openModal({ eyebrow: '确认采纳', title: '生成最终裁定版本？', sub: '请核对一致率与覆盖情况。', body: body, footer: footer, autofocus: '[data-action="adj-adopt-confirm"]' });
  }

  function taskNameForAdj(c) {
    const t = findTask(c.id);
    return t ? t.name : c.title;
  }

  function confirmAdopt() {
    const adj = state.adj;
    if (!adj || adj.roundStatus !== 'active') return;
    const c = ADJ_CASES[adj.taskId];
    const ag = calcAgreement(c, adj.selections);
    if (!ag.pass) { closeModal(); showToast('一致率低于门槛，无法确认采纳', 'error'); renderAdjudication(); return; }
    adj.roundStatus = 'adopted';
    adj.dirty = false;
    adj.savedAt = nowHM();
    syncAdjTask(adj.taskId, ag, c);
    closeModal({ skipFocus: true });
    setPendingFocus('[data-action="adj-restart"]');
    renderAdjudication();
    showToast('已确认采纳，最终裁定版本已生成（两两一致率最小值 ' + ag.min + '%）', 'success');
  }

  function openReturnModal() {
    const adj = state.adj;
    if (!adj || adj.roundStatus !== 'active') return;
    const c = ADJ_CASES[adj.taskId];
    const ag = calcAgreement(c, adj.selections);
    const chips = ['边界划分不一致，请复核分割单元', '法条援引格式不统一，请按规范全称修订', '关键金额或倍数计算需核对', '需补充中间论证步骤'];
    const body =
      '<div class="alert alert-warn">' + icon('alert', 'icon-sm') + '<div class="alert-body"><span class="alert-title">全部打回将退回三位标注员的全部差异项</span><span class="alert-desc">当前两两一致率最小值 ' + ag.min + '%，本轮裁定尚未确认采纳。打回后本轮差异项锁定，可重新开始裁定。</span></div></div>' +
      '<div class="field"><label for="adj-return-reason">打回原因 <span class="req" aria-hidden="true">*</span></label>' +
        '<textarea class="textarea" id="adj-return-reason" rows="3" placeholder="请说明需要标注员修订的具体问题，不少于 4 个字…" aria-required="true" aria-describedby="adj-return-error"></textarea>' +
        fieldErrorHTML('adj-return-error') +
      '</div>' +
      '<div><div class="filter-label" style="margin-bottom:6px">常用原因（点击填入）</div><div class="reason-chips">' +
        chips.map(r => '<button type="button" class="reason-chip" data-action="adj-fill-reason" data-reason="' + esc(r) + '">' + esc(r) + '</button>').join('') +
      '</div></div>';
    const footer =
      '<button type="button" class="btn btn-secondary" data-action="modal-close">取消</button>' +
      '<button type="button" class="btn btn-danger-solid" data-action="adj-return-confirm">' + icon('undo', 'icon-sm') + '确认全部打回</button>';
    openModal({ eyebrow: '全部打回', title: '打回本轮全部差异项？', sub: '请填写清晰、可执行的原因，方便标注员修订后重新提交。', body: body, footer: footer, autofocus: '#adj-return-reason' });
  }

  function fillReturnReason(reason) {
    const ta = qs('#adj-return-reason');
    if (!ta) return;
    const cur = ta.value.trim();
    ta.value = cur ? (cur.indexOf(reason) === -1 ? cur + '；' + reason : cur) : reason;
    setFormError('adj-return-reason', '');
    ta.focus({ preventScroll: true });
    try { ta.setSelectionRange(ta.value.length, ta.value.length); } catch (err) { /* 忽略 */ }
  }

  function confirmReturn() {
    const adj = state.adj;
    if (!adj || adj.roundStatus !== 'active') return;
    const ta = qs('#adj-return-reason');
    const reason = ta ? ta.value.trim() : '';
    if (reason.length < 4) {
      setFormError('adj-return-reason', '请填写不少于 4 个字的打回原因，说明需要标注员修订的具体问题。');
      if (ta) ta.focus();
      return;
    }
    const c = ADJ_CASES[adj.taskId];
    const ag = calcAgreement(c, adj.selections);
    adj.roundStatus = 'returned';
    adj.returnReason = reason;
    adj.dirty = false;
    adj.savedAt = nowHM();
    syncAdjTask(adj.taskId, ag, c);
    closeModal({ skipFocus: true });
    setPendingFocus('[data-action="adj-restart"]');
    renderAdjudication();
    showToast('已全部打回，三位标注员将收到修订通知', 'info');
  }

  function restartAdjudication() {
    const adj = state.adj;
    if (!adj) return;
    const c = ADJ_CASES[adj.taskId];
    adj.roundStatus = 'idle';
    adj.selections = deepCopy(c.baseline);
    adj.dirty = false;
    adj.savedAt = null;
    adj.returnReason = '';
    adj.activeDiffId = c.diffs[0].id;
    syncAdjTask(adj.taskId, calcAgreement(c, adj.selections), c);
    setPendingFocus('[data-action="adj-start"]');
    renderAdjudication({ resetScroll: true });
    showToast('已重新开始裁定，可调整差异项后再次确认采纳', 'info');
  }

  /* ── 9. 指南列表 ───────────────────────────────────────────── */
  function renderGuides() {
    const root = qs('#view-guides');
    if (!root) return;
    const cats = ['all', '标注规范', '裁定规则', '教学指南'];
    const list = GUIDE_DATA.filter(g => state.guideFilter === 'all' || g.category === state.guideFilter);
    const cards = list.map(g =>
      '<article class="guide-card">' +
        '<div class="guide-card-top"><span class="guide-index">' + esc(g.index) + ' / ' + esc(g.version) + '</span><span class="tag">' + esc(g.category) + '</span></div>' +
        '<h2>' + esc(g.title) + '</h2>' +
        '<p>' + esc(g.desc) + '</p>' +
        '<div class="guide-card-foot"><span class="guide-meta">更新于 ' + esc(g.updated) + ' · 约 ' + esc(g.readTime) + '</span>' +
          '<button type="button" class="btn btn-secondary btn-sm" data-action="open-guide" data-guide-id="' + esc(g.id) + '">阅读指南' + icon('arrowRight', 'icon-xs') + '</button></div>' +
      '</article>'
    ).join('');
    root.innerHTML =
      '<div class="page-shell">' +
        '<header class="page-head">' +
          '<div class="page-head-main"><p class="eyebrow eyebrow-rule">资料库 · GUIDES</p><h1 tabindex="-1">指南列表</h1>' +
            '<p class="page-lead">标注规范、裁定规则与教学说明，均以当前原型中的合成案例为示例。阅读后可直接回到工作台验证规则。</p></div>' +
          '<div class="page-head-actions"><span class="badge badge-neutral">' + GUIDE_DATA.length + ' 份指南 · 最近更新 12 月 12 日</span></div>' +
        '</header>' +
        '<div class="view-toolbar"><div class="filter-tabs" role="group" aria-label="指南分类">' +
          cats.map(cat => '<button type="button" class="filter-tab' + (state.guideFilter === cat ? ' is-active' : '') + '" data-action="set-guide-filter" data-filter="' + cat + '" aria-pressed="' + (state.guideFilter === cat ? 'true' : 'false') + '">' + (cat === 'all' ? '全部指南' : cat) + '</button>').join('') +
        '</div><span class="admin-toolbar-note">当前显示 ' + list.length + ' / ' + GUIDE_DATA.length + ' 份</span></div>' +
        (list.length ? '<div class="guide-grid">' + cards + '</div>' :
          '<div class="state-panel"><div class="state-icon">' + icon('book', 'icon-lg') + '</div><h2 class="state-title">该分类暂无指南</h2><p class="state-desc">可以切换到「全部指南」查看其他规范与教学说明。</p><div class="state-actions"><button type="button" class="btn btn-secondary" data-action="set-guide-filter" data-filter="all">查看全部指南</button></div></div>') +
      '</div>';
    restorePendingFocus();
  }

  function openGuideModal(guideId) {
    const g = GUIDE_DATA.find(x => x.id === guideId);
    if (!g) return;
    const body = '<article class="guide-article">' + g.sections.map(s =>
      (s.h ? '<h3>' + esc(s.h) + '</h3>' : '') +
      (s.p ? '<p>' + esc(s.p) + '</p>' : '') +
      (s.list ? '<ul>' + s.list.map(li => '<li>' + esc(li) + '</li>').join('') + '</ul>' : '')
    ).join('') + '</article>';
    const footer =
      '<button type="button" class="btn btn-secondary" data-action="modal-close">稍后再读</button>' +
      '<button type="button" class="btn btn-primary" data-action="guide-read-done">' + icon('check', 'icon-sm') + '读完了</button>';
    openModal({ eyebrow: g.index + ' · ' + g.category + ' · ' + g.version, title: g.title, sub: '更新于 ' + g.updated + ' · 约 ' + g.readTime, body: body, footer: footer, size: 'wide', autofocus: '[data-action="guide-read-done"]' });
  }

  /* ── 10. 作业列表 ──────────────────────────────────────────── */
  function assignmentFiltered() {
    return state.assignments.filter(a => {
      if (state.assignmentTab === 'todo') return a.role === 'student' && a.status !== '已截止';
      if (state.assignmentTab === 'published') return a.role === 'teacher' || a.owner === 'me';
      return true;
    });
  }

  function renderAssignments() {
    const root = qs('#view-assignments');
    if (!root) return;
    const tabs = [['all', '全部作业'], ['todo', '待我完成'], ['published', '我发布的']];
    const list = assignmentFiltered();
    const rows = list.map(a => {
      const pct = a.total > 0 ? Math.round((a.done / a.total) * 100) : 0;
      const isTeacher = a.role === 'teacher' || a.owner === 'me';
      const badgeCls = a.status === '进行中' ? 'badge-info' : a.status === '待批阅' ? 'badge-warn' : 'badge-neutral';
      const label = isTeacher ? '查看提交' : a.status === '已截止' ? '查看批阅' : '进入作答';
      const btnCls = a.status === '进行中' && !isTeacher ? 'btn-primary' : 'btn-secondary';
      const progressText = a.total > 0 ? a.done + ' / ' + a.total + ' · ' + pct + '%' : '等待学生加入';
      return '<article class="assignment-row">' +
        '<div class="assignment-main">' +
          '<div class="sg-tags" style="margin-bottom:7px"><span class="tag ' + (isTeacher ? 'tag-ink' : '') + '">' + (isTeacher ? '我发布的' : '我参与的') + '</span>' +
            '<span class="badge ' + badgeCls + '"><span class="badge-dot"></span>' + esc(a.status) + '</span></div>' +
          '<h2>' + esc(a.title) + '</h2>' +
          '<p class="sub">' + esc(a.course) + ' · ' + esc(a.teacher) + ' · ' + a.linkedTasks.length + ' 个关联任务</p>' +
        '</div>' +
        '<div class="assignment-progress">' +
          '<div class="assignment-progress-meta"><span>' + (isTeacher ? '已提交' : '我的进度') + '</span><span>' + esc(progressText) + '</span></div>' +
          '<div class="progress' + (pct === 100 ? ' is-success' : '') + '" role="progressbar" aria-label="作业进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '"><span style="width:' + pct + '%"></span></div>' +
        '</div>' +
        '<div class="assignment-due"><span>截止时间</span>' + esc(a.dueShort) + '</div>' +
        '<div class="assignment-action"><button type="button" class="btn btn-sm ' + btnCls + '" data-action="open-assignment" data-assignment-id="' + esc(a.id) + '">' + label + icon('arrowRight', 'icon-xs') + '</button></div>' +
      '</article>';
    }).join('');
    root.innerHTML =
      '<div class="page-shell">' +
        '<header class="page-head">' +
          '<div class="page-head-main"><p class="eyebrow eyebrow-rule">教学 · ASSIGNMENTS</p><h1 tabindex="-1">作业列表</h1>' +
            '<p class="page-lead">教师发布标注与裁定练习，学生进入工作台完成作答。截止时间、提交进度与批阅状态均来自同一份合成数据。</p></div>' +
          '<div class="page-head-actions"><button type="button" class="btn btn-primary" data-action="open-create-assignment">' + icon('plus', 'icon-sm') + '发布作业</button></div>' +
        '</header>' +
        '<div class="view-toolbar"><div class="filter-tabs" role="group" aria-label="作业分类">' +
          tabs.map(t => '<button type="button" class="filter-tab' + (state.assignmentTab === t[0] ? ' is-active' : '') + '" data-action="set-assignment-tab" data-tab="' + t[0] + '" aria-pressed="' + (state.assignmentTab === t[0] ? 'true' : 'false') + '">' + t[1] + '</button>').join('') +
        '</div><span class="admin-toolbar-note">当前显示 ' + list.length + ' / ' + state.assignments.length + ' 项作业</span></div>' +
        (list.length ? '<div class="assignment-list">' + rows + '</div>' :
          '<div class="state-panel"><div class="state-icon">' + icon('clipboard', 'icon-lg') + '</div><h2 class="state-title">这里暂时没有作业</h2><p class="state-desc">切换到「全部作业」查看已有练习，或点击右上角「发布作业」新建一项。</p><div class="state-actions"><button type="button" class="btn btn-secondary" data-action="set-assignment-tab" data-tab="all">查看全部作业</button></div></div>') +
      '</div>';
    restorePendingFocus();
  }

  function openAssignmentModal(id) {
    const a = state.assignments.find(x => x.id === id);
    if (!a) return;
    const isTeacher = a.role === 'teacher' || a.owner === 'me';
    const startTask = ASSIGNMENT_START_TASK[a.id] || 't1';
    const canStart = !isTeacher && a.status !== '已截止';
    const subs = (a.submissions || []).length
      ? a.submissions.map(s => {
          const muted = s.state === '未提交';
          return '<li><span class="timeline-dot' + (muted ? ' is-muted' : '') + '" aria-hidden="true"></span><div><strong>' + esc(s.name) + ' · ' + esc(s.state) + '</strong><span>' + esc(s.time) + '</span></div></li>';
        }).join('')
      : '<li><span class="timeline-dot is-muted" aria-hidden="true"></span><div><strong>暂无提交记录</strong><span>发布后将在这里显示学生提交进度。</span></div></li>';
    const body =
      '<div class="detail-block">' +
        '<div class="alert ' + (a.status === '待批阅' ? 'alert-warn' : a.status === '已截止' ? 'alert-info' : 'alert-info') + '">' + icon(a.status === '待批阅' ? 'clock' : 'clipboard', 'icon-sm') +
          '<div class="alert-body"><span class="alert-title">' + esc(a.status) + (canStart ? ' · 待你完成' : isTeacher ? ' · 由你发布' : '') + '</span><span class="alert-desc">' + esc(a.course) + ' · ' + esc(a.teacher) + ' · 截止 ' + esc(a.dueShort) + '</span></div></div>' +
        '<p style="font-size:14px;line-height:1.8;color:var(--muted)">' + esc(a.description) + '</p>' +
        '<div><h3 class="card-title" style="margin-bottom:8px">关联任务</h3><div class="sg-tags">' + a.linkedTasks.map(t => '<span class="tag tag-ink">' + esc(t) + '</span>').join('') + '</div></div>' +
        '<div><h3 class="card-title" style="margin-bottom:8px">评分要点</h3><ul class="rule-list">' + a.rubric.map(r => '<li>' + esc(r) + '</li>').join('') + '</ul></div>' +
        '<div><h3 class="card-title" style="margin-bottom:10px">' + (isTeacher ? '提交情况' : '我的提交记录') + '</h3><ul class="detail-timeline">' + subs + '</ul></div>' +
      '</div>';
    let footer = '<button type="button" class="btn btn-secondary" data-action="modal-close">关闭</button>';
    if (canStart) {
      const label = startTask === 't6' ? '进入裁定练习' : '进入作答';
      footer += '<button type="button" class="btn btn-primary" data-action="assignment-start" data-assignment-id="' + esc(a.id) + '">' + label + icon('arrowRight', 'icon-sm') + '</button>';
    } else if (isTeacher) {
      if (a.total === 0 || a.done >= a.total) {
        footer += '<button type="button" class="btn btn-secondary" disabled>' + icon(a.total === 0 ? 'clock' : 'check', 'icon-sm') + (a.total === 0 ? '等待学生提交' : '已全部提交') + '</button>';
      } else {
        footer += '<button type="button" class="btn btn-primary" data-action="assignment-remind" data-assignment-id="' + esc(a.id) + '">' + icon('send', 'icon-sm') + '提醒未提交学生</button>';
      }
    }
    openModal({ eyebrow: '作业详情', title: a.title, body: body, footer: footer, size: 'wide' });
  }

  function startAssignment(id) {
    const a = state.assignments.find(x => x.id === id);
    if (!a) return;
    const taskId = ASSIGNMENT_START_TASK[a.id] || 't1';
    closeModal({ skipFocus: true });
    if (taskId === 't6') {
      enterAdjudication('t6');
      showToast('已进入裁定练习：物业服务合同业主共有部分收益归属', 'info');
    } else {
      enterCut(taskId, 1);
      showToast('已进入作答工作台：' + a.title, 'info');
    }
  }

  function openCreateAssignmentModal() {
    const taskOptions = state.tasks.map(t => '<option value="' + esc(t.id) + '">' + esc(t.name) + '</option>').join('');
    const body =
      '<form id="create-assignment-form" class="detail-block" novalidate>' +
        '<div class="field"><label for="ca-title">作业名称 <span class="req" aria-hidden="true">*</span></label>' +
          '<input class="input" id="ca-title" type="text" placeholder="例如：买卖合同违约金调整规则练习" autocomplete="off" aria-required="true" aria-describedby="ca-title-error">' + fieldErrorHTML('ca-title') +
        '</div>' +
        '<div class="form-grid-2">' +
          '<div class="field"><label for="ca-course">所属课程 <span class="req" aria-hidden="true">*</span></label>' +
            '<input class="input" id="ca-course" type="text" placeholder="例如：法律方法专题 · 2026 秋" autocomplete="off" aria-required="true" aria-describedby="ca-course-error">' + fieldErrorHTML('ca-course') +
          '</div>' +
          '<div class="field"><label for="ca-due">截止日期 <span class="req" aria-hidden="true">*</span></label>' +
            '<input class="input" id="ca-due" type="date" min="' + todayISO() + '" value="' + addDaysISO(10) + '" aria-required="true" aria-describedby="ca-due-error">' + fieldErrorHTML('ca-due') +
          '</div>' +
        '</div>' +
        '<div class="field"><label for="ca-task">关联任务</label><div class="select-wrap"><select class="select" id="ca-task">' + taskOptions + '</select>' + icon('chevronDown', 'icon-sm') + '</div></div>' +
        '<div class="field"><label for="ca-desc">作业说明（选填）</label><textarea class="textarea" id="ca-desc" placeholder="说明作答范围、提交要求或课堂讲评安排…"></textarea></div>' +
      '</form>';
    const footer =
      '<span class="foot-note">发布后出现在「我发布的」中</span>' +
      '<button type="button" class="btn btn-secondary" data-action="modal-close">取消</button>' +
      '<button type="button" class="btn btn-primary" data-action="submit-create-assignment">' + icon('send', 'icon-sm') + '发布作业</button>';
    openModal({ eyebrow: '发布作业', title: '布置新的教学作业', sub: '关联一个已有任务，学生进入详情后即可开始作答。', body: body, footer: footer, autofocus: '#ca-title' });
  }

  function submitCreateAssignment() {
    const titleEl = qs('#ca-title');
    const courseEl = qs('#ca-course');
    const dueEl = qs('#ca-due');
    if (!titleEl || !courseEl || !dueEl) return;
    let ok = true;
    let firstBad = null;
    const title = titleEl.value.trim();
    const course = courseEl.value.trim();
    const due = dueEl.value;
    if (title.length < 4) { setFormError('ca-title', '请输入至少 4 个字的作业名称。'); ok = false; firstBad = firstBad || titleEl; } else setFormError('ca-title', '');
    if (course.length < 2) { setFormError('ca-course', '请填写所属课程，便于学生识别。'); ok = false; firstBad = firstBad || courseEl; } else setFormError('ca-course', '');
    if (!due) { setFormError('ca-due', '请选择截止日期。'); ok = false; firstBad = firstBad || dueEl; } else setFormError('ca-due', '');
    if (!ok) { if (firstBad) firstBad.focus(); return; }

    const taskId = qs('#ca-task') ? qs('#ca-task').value : 't1';
    const task = findTask(taskId);
    const desc = (qs('#ca-desc') && qs('#ca-desc').value.trim()) || '由 ' + state.user.name + ' 发布的合成教学作业，请按评分要点完成标注与说明。';
    const id = 'a' + Date.now();
    const item = {
      id: id, title: title, course: course, teacher: state.user.name, due: due + ' 23:59',
      dueShort: shortDateCN(due) + ' 23:59', status: '进行中', role: 'teacher', owner: 'me',
      total: 0, done: 0, description: desc, linkedTasks: [task ? task.name : '网络服务合同违约金调减争议'],
      rubric: ['切割边界准确（40%）', '要素标签完整（35%）', '关系类型恰当（25%）'],
      submissions: []
    };
    state.assignments.unshift(item);
    state.assignmentTab = 'published';
    closeModal({ skipFocus: true });
    setPendingFocus('[data-action="open-assignment"][data-assignment-id="' + id + '"]');
    renderAssignments();
    showToast('作业已发布，可在「我发布的」中查看', 'success');
  }

  /* ── 11. 管理员视图 ────────────────────────────────────────── */
  function renderAdmin() {
    if (state.view === 'admin-tasks') renderAdminTasks();
    else renderAdminUsers();
  }

  function renderAdminTasks() {
    const root = qs('#view-admin-tasks');
    if (!root) return;
    const tabs = [['all', '全部阶段'], ['1', '切割阶段'], ['2', '标注阶段'], ['3', '裁定阶段']];
    const list = state.tasks.filter(t => state.adminTaskStage === 'all' || String(t.stage) === state.adminTaskStage);
    const rows = list.map(t =>
      '<div class="data-row is-tasks data-body-row" role="row">' +
        '<div role="cell"><div class="data-cell-main">' + esc(t.name) + '</div><div class="data-cell-sub">' + esc(t.caseNo) + '</div></div>' +
        '<div role="cell">' + esc(t.creator) + '</div>' +
        '<div role="cell"><span class="tag">' + esc(t.stageLabel) + '阶段</span></div>' +
        '<div role="cell">' + statusBadge(t.status) + '</div>' +
        '<div role="cell" class="data-cell-sub">' + esc(t.updated) + '</div>' +
        '<div role="cell" class="data-actions"><button type="button" class="btn btn-ghost btn-sm" data-action="open-task" data-task-id="' + esc(t.id) + '">查看</button></div>' +
      '</div>'
    ).join('');
    root.innerHTML =
      '<div class="page-shell">' +
        '<header class="page-head"><div class="page-head-main"><p class="eyebrow eyebrow-rule">管理 · ADMIN</p><h1 tabindex="-1">任务管理</h1>' +
          '<p class="page-lead">查看平台内全部合成任务、所处阶段与最新状态。仅管理员视角可见，普通用户导航中不会出现本入口。</p></div>' +
          '<div class="page-head-actions"><span class="badge badge-info">' + icon('shield', 'icon-xs') + '管理员视角</span></div></header>' +
        '<div class="admin-toolbar"><div class="filter-tabs" role="group" aria-label="按阶段筛选任务">' +
          tabs.map(t => '<button type="button" class="filter-tab' + (state.adminTaskStage === t[0] ? ' is-active' : '') + '" data-action="set-admin-task-stage" data-stage="' + t[0] + '" aria-pressed="' + (state.adminTaskStage === t[0] ? 'true' : 'false') + '">' + t[1] + '</button>').join('') +
        '</div><span class="admin-toolbar-note">共 ' + list.length + ' / ' + state.tasks.length + ' 条任务 · 合成数据</span></div>' +
        (list.length ?
          '<div class="data-table" role="table" aria-label="全部任务">' +
            '<div class="data-row is-tasks data-head" role="row"><div role="columnheader">任务名称</div><div role="columnheader">创建者</div><div role="columnheader">当前阶段</div><div role="columnheader">状态</div><div role="columnheader">更新时间</div><div role="columnheader">操作</div></div>' +
            rows +
          '</div>'
          : '<div class="state-panel"><div class="state-icon">' + icon('fileText', 'icon-lg') + '</div><h2 class="state-title">该阶段暂无任务</h2><p class="state-desc">可以切换到「全部阶段」查看所有任务。</p><div class="state-actions"><button type="button" class="btn btn-secondary" data-action="set-admin-task-stage" data-stage="all">查看全部阶段</button></div></div>') +
      '</div>';
    restorePendingFocus();
  }

  function renderAdminUsers() {
    const root = qs('#view-admin-users');
    if (!root) return;
    const tabs = [['all', '全部成员'], ['正常', '正常'], ['已停用', '已停用']];
    const list = state.adminUsers.filter(u => state.adminUserFilter === 'all' || u.status === state.adminUserFilter);
    const rows = list.map(u => {
      const active = u.status === '正常';
      return '<div class="data-row is-users data-body-row" role="row">' +
        '<div role="cell"><div class="task-creator"><span class="avatar avatar-sm" aria-hidden="true">' + esc(u.name.slice(0, 1)) + '</span><span class="data-cell-main">' + esc(u.name) + '</span></div></div>' +
        '<div role="cell" class="data-cell-sub">' + esc(u.email) + '</div>' +
        '<div role="cell"><span class="tag">' + esc(u.role) + '</span></div>' +
        '<div role="cell" class="data-cell-sub">' + esc(u.dept) + '</div>' +
        '<div role="cell">' + (active ? '<span class="badge badge-success"><span class="badge-dot"></span>正常</span>' : '<span class="badge badge-neutral"><span class="badge-dot"></span>已停用</span>') + '</div>' +
        '<div role="cell" class="data-actions"><button type="button" class="btn btn-ghost btn-sm" data-action="toggle-user-status" data-user-id="' + esc(u.id) + '">' + (active ? '停用' : '启用') + '</button></div>' +
      '</div>';
    }).join('');
    root.innerHTML =
      '<div class="page-shell">' +
        '<header class="page-head"><div class="page-head-main"><p class="eyebrow eyebrow-rule">管理 · ADMIN</p><h1 tabindex="-1">用户管理</h1>' +
          '<p class="page-lead">管理合成演示账号的角色与启用状态。停用后该成员无法登录，但历史标注与任务记录会保留。</p></div>' +
          '<div class="page-head-actions"><span class="badge badge-info">' + icon('users', 'icon-xs') + '共 ' + state.adminUsers.length + ' 位成员</span></div></header>' +
        '<div class="admin-toolbar"><div class="filter-tabs" role="group" aria-label="按状态筛选成员">' +
          tabs.map(t => '<button type="button" class="filter-tab' + (state.adminUserFilter === t[0] ? ' is-active' : '') + '" data-action="set-admin-user-filter" data-filter="' + t[0] + '" aria-pressed="' + (state.adminUserFilter === t[0] ? 'true' : 'false') + '">' + t[1] + '</button>').join('') +
        '</div><span class="admin-toolbar-note">当前显示 ' + list.length + ' / ' + state.adminUsers.length + ' 位成员 · 合成数据</span></div>' +
        (list.length ?
          '<div class="data-table" role="table" aria-label="全部成员">' +
            '<div class="data-row is-users data-head" role="row"><div role="columnheader">成员</div><div role="columnheader">邮箱</div><div role="columnheader">角色</div><div role="columnheader">所属单位</div><div role="columnheader">状态</div><div role="columnheader">操作</div></div>' +
            rows +
          '</div>'
          : '<div class="state-panel"><div class="state-icon">' + icon('users', 'icon-lg') + '</div><h2 class="state-title">没有符合条件的成员</h2><p class="state-desc">切换到「全部成员」查看所有账号。</p><div class="state-actions"><button type="button" class="btn btn-secondary" data-action="set-admin-user-filter" data-filter="all">查看全部成员</button></div></div>') +
      '</div>';
    restorePendingFocus();
  }

  function toggleAdminUser(userId) {
    const u = state.adminUsers.find(x => x.id === userId);
    if (!u) return;
    if (u.id === 'u1') {
      showToast('不能停用当前登录账号', 'error');
      return;
    }
    u.status = u.status === '正常' ? '已停用' : '正常';
    const stillVisible = state.adminUserFilter === 'all' || state.adminUserFilter === u.status;
    setPendingFocus(stillVisible
      ? '[data-action="toggle-user-status"][data-user-id="' + u.id + '"]'
      : '[data-action="set-admin-user-filter"][data-filter="' + state.adminUserFilter + '"]');
    renderAdmin();
    showToast('已' + (u.status === '正常' ? '启用' : '停用') + ' ' + u.name + ' 的账号', 'success');
  }

  /* ── 12. 风格指南 ──────────────────────────────────────────── */
  function renderStyleGuide() {
    const root = qs('#view-guide');
    if (!root) return;
    const swatches = [
      ['主强调 · 深墨蓝', '--accent', '#1f4e79', '主按钮、链接、当前选中', 'background:var(--accent)'],
      ['强调浅底', '--accent-soft', '#eef3f8', '选中行、信息提示', 'background:var(--accent-soft)'],
      ['批注朱砂', '--cinnabar', '#a33a2a', '差异标记、章序号、打回', 'background:var(--cinnabar)'],
      ['朱砂浅底', '--cinnabar-soft', '#fbefec', '待合并单元、差异句底', 'background:var(--cinnabar-soft)'],
      ['纸面', '--bg', '#ffffff', '页面与卡片底', 'background:var(--bg)'],
      ['暖白表面', '--surface', '#f6f5f4', '分区底、工作台底板', 'background:var(--surface)'],
      ['主文字', '--fg', 'rgba(0,0,0,.95)', '标题与正文', 'background:var(--fg)'],
      ['暖深灰', '--fg-2', '#31302e', '卡片标题、深色块', 'background:var(--fg-2)'],
      ['辅助文字', '--muted', '#615d59', '说明、元信息标签', 'background:var(--muted)'],
      ['元信息', '--meta', '#6f6a64', '占位、编号、时间', 'background:var(--meta)'],
      ['成功', '--success', '#16794a', '校验通过、已采纳', 'background:var(--success)'],
      ['警告', '--warn', '#a0500a', '待裁定、未保存', 'background:var(--warn)'],
      ['危险', '--danger', '#b42318', '失败、打回、低于门槛', 'background:var(--danger)']
    ];
    const swatchHTML = swatches.map(s =>
      '<div class="swatch"><span class="swatch-chip" style="' + s[4] + '"></span><span class="swatch-name">' + esc(s[0]) + '</span><span class="swatch-code">' + esc(s[1]) + ' · ' + esc(s[2]) + '</span><span class="swatch-role">' + esc(s[3]) + '</span></div>'
    ).join('');

    const typeRows = [
      ['type-display', '让每一次论证都有迹可循', '--font-display / 38px / 700 / 1.18 / -0.022em'],
      ['type-h2', '三阶段标注与拼装式裁定', '--font-display / 27px / 700 / 1.28 / -0.012em'],
      ['type-h3', '关于违约金调减的论证结构', '--font-display / 20px / 700 / 1.4 / -0.008em'],
      ['type-body', '本院认为，违约金的性质以补偿性为主、惩罚性为辅，应结合合同履行情况与当事人过错程度综合衡量。', '--font-body / 16px / 400 / 1.8'],
      ['type-ui', '保存草稿 · 确认采纳 · 全部打回', '--font-body / 14px / 600 / 1.5'],
      ['type-meta', '更新于 2026-12-20 · （2026）明民终 0287 号', '--font-body / 13px / 400 / 1.6'],
      ['type-num', '86% / 17 单元 / 07 处差异', '--font-display / 30px / 700 / 1.2 / tabular-nums']
    ].map(r => '<div class="type-row"><div class="type-sample ' + r[0] + '">' + esc(r[1]) + '</div><div class="type-spec">' + esc(r[2]) + '</div></div>').join('');

    const spacingRows = [
      [1, '4px'], [2, '8px'], [3, '12px'], [4, '16px'], [5, '20px'], [6, '24px'], [8, '32px'], [12, '48px'], [16, '64px']
    ].map(s =>
      '<div class="space-row"><span class="space-label">--space-' + s[0] + ' · ' + s[1] + '</span><span class="space-bar" style="width:var(--space-' + s[0] + ')"></span></div>'
    ).join('');

    const guideIndex = [
      ['sg-color', '01', '色彩'], ['sg-type', '02', '字体'], ['sg-space', '03', '间距与容器'],
      ['sg-components', '04', '组件'], ['sg-states', '05', '状态'], ['sg-map', '06', '移植对照']
    ];

    const btn = (label, cls, demo, iconName, extra) =>
      '<button type="button" class="btn ' + cls + '" data-action="guide-demo" data-demo="' + esc(demo || label) + '"' + (extra || '') + '>' + (iconName ? icon(iconName, 'icon-sm') : '') + label + '</button>';

    root.innerHTML =
      '<div class="page-shell">' +
        '<header class="page-head">' +
          '<div class="page-head-main"><p class="eyebrow eyebrow-rule">DESIGN BASELINE · V1.0</p><h1 tabindex="-1">设计基线</h1>' +
            '<p class="page-lead">「墨蓝案卷 · 朱批细线」——以 Notion 暖中性纸张感为底，用深墨蓝承担交互、朱砂红承担批注记忆点，面向长时间阅读与精确标注。下方变量与组件示例可直接迁移到 Vue 3 + Element Plus。</p></div>' +
          '<div class="page-head-actions"><span class="badge badge-neutral">1440 / 1280 桌面基准</span><button type="button" class="btn btn-secondary" data-action="go-view" data-view="tasks">查看我的任务' + icon('arrowRight', 'icon-sm') + '</button></div>' +
        '</header>' +

        '<nav class="guide-index" aria-label="风格指南章节">' +
          guideIndex.map(g => '<button type="button" data-action="scroll-guide" data-target="' + g[0] + '"><span class="idx">' + g[1] + '</span>' + g[2] + '</button>').join('') +
        '</nav>' +

        '<section class="sg-section" id="sg-color">' +
          '<div class="sg-head"><span class="sg-num">01</span><h2>色彩</h2><p>暖中性负责纸面与文字，深墨蓝是唯一交互强调色，朱砂只用于批注与边界提醒。</p></div>' +
          '<div class="sg-grid sg-cols-2">' +
            '<div class="sg-panel"><div class="sg-panel-title">语义色板 <code>assets/css/tokens.css</code></div><div class="swatch-grid">' + swatchHTML + '</div></div>' +
            '<div class="sg-panel sg-panel-warm">' +
              '<div class="sg-panel-title">用色原则</div>' +
              '<ul class="rule-list" style="gap:10px">' +
                '<li><strong>深墨蓝只给交互与当前焦点</strong>：主按钮、当前步骤、已选单元、链接。一屏之内不出现第二个同等饱和的强调色。</li>' +
                '<li><strong>朱砂是批注，不是按钮色</strong>：用于差异句、待合并边界、步骤序号与品牌小印；大面积底色保持纸白与暖白。</li>' +
                '<li><strong>正文对比度 ≥ 4.5:1</strong>：主文字使用暖黑 rgba(0,0,0,.95)，辅助文字使用 #615d59；状态从不只靠颜色，同时配有文字或图标。</li>' +
                '<li><strong>状态色只出现在语义位置</strong>：成功、警告、危险各自配浅底与边框；禁用按钮使用低饱和灰蓝，不与可用按钮争夺注意力。</li>' +
              '</ul>' +
              '<div class="sg-divider"></div>' +
              '<div class="sg-panel-title">状态色在组件中的样子</div>' +
              '<div class="sg-tags">' +
                '<span class="badge badge-info"><span class="badge-dot"></span>切割中</span>' +
                '<span class="badge badge-warn"><span class="badge-dot"></span>待裁定</span>' +
                '<span class="badge badge-success">' + icon('check', 'icon-xs') + '已完成</span>' +
                '<span class="badge badge-danger">' + icon('alert', 'icon-xs') + '已打回</span>' +
                '<span class="tag tag-ink">裁定员</span><span class="tag tag-cinnabar">边界待合并</span>' +
              '</div>' +
              '<p class="sg-caption">组件内一律通过 var(--*) 引用；除本页色板文档外，不在业务样式中散落原始色值。</p>' +
            '</div>' +
          '</div>' +
        '</section>' +

        '<section class="sg-section" id="sg-type">' +
          '<div class="sg-head"><span class="sg-num">02</span><h2>字体</h2><p>标题用思源宋体类系统字栈建立“案卷”气质，正文用苹方 / 微软雅黑保证屏读效率；不加载外链字体。</p></div>' +
          '<div class="sg-panel"><div class="sg-panel-title">层级样例 <code>--font-display / --font-body / --font-mono</code></div>' + typeRows +
            '<div class="sg-divider"></div>' +
            '<div class="sg-tags"><span class="tag">--font-display: Noto Serif SC / Source Han Serif SC / Songti SC / SimSun</span><span class="tag">--font-body: PingFang SC / Microsoft YaHei / Noto Sans SC</span><span class="tag">--font-mono: Cascadia Mono / SF Mono / Consolas</span></div>' +
          '</div>' +
        '</section>' +

        '<section class="sg-section" id="sg-space">' +
          '<div class="sg-head"><span class="sg-num">03</span><h2>间距与容器</h2><p>4px 基准的 8 步间距；容器最大 1360px，工作台在 1440 与 1280 宽度下三栏不被挤压。</p></div>' +
          '<div class="sg-grid sg-cols-2">' +
            '<div class="sg-panel"><div class="sg-panel-title">间距标尺 <code>--space-*</code></div>' + spacingRows +
              '<div class="sg-divider"></div>' +
              '<div class="sg-tags"><span class="tag">--container-max 1360px</span><span class="tag">--container-narrow 1120px</span><span class="tag">--gutter-desktop 32px</span><span class="tag">--gutter-compact 24px</span><span class="tag">--topbar-h 64px</span></div>' +
              '<p class="sg-caption">页面纵向节奏：页头 26–34px，区块间 24–40px；侧栏卡片内边距 14px，卡片间距 12px。</p>' +
            '</div>' +
            '<div class="sg-panel">' +
              '<div class="sg-panel-title">圆角 <code>--radius-*</code></div>' +
              '<div class="radius-row"><div class="radius-box r-sm">sm · 4</div><div class="radius-box r-md">md · 8</div><div class="radius-box r-lg">lg · 12</div><div class="radius-box r-pill">pill</div></div>' +
              '<div class="sg-divider"></div>' +
              '<div class="sg-panel-title">边框 <code>whisper border</code></div>' +
              '<div class="border-samples"><div class="border-box is-soft">--border-soft</div><div class="border-box is-base">--border</div><div class="border-box is-strong">--border-strong</div></div>' +
              '<div class="sg-divider"></div>' +
              '<div class="sg-panel-title">阴影 <code>--elev-*</code></div>' +
              '<div class="shadow-row"><div class="shadow-box shadow-raised">--elev-raised · 卡片</div><div class="shadow-box shadow-deep">--elev-deep · 弹窗</div></div>' +
            '</div>' +
          '</div>' +
        '</section>' +

        '<section class="sg-section" id="sg-components">' +
          '<div class="sg-head"><span class="sg-num">04</span><h2>组件</h2><p>按钮、输入、标签、卡片、进度与步骤条；示例按钮可点击查看反馈，禁用态不可触发。</p></div>' +
          '<div class="sg-grid sg-cols-2">' +
            '<div class="sg-panel"><div class="sg-panel-title">按钮 <code>.btn · primary / secondary / soft / ghost / danger</code></div>' +
              '<div class="sg-demo-row">' + btn('创建任务', 'btn-primary', '主按钮', 'plus') + btn('保存草稿', 'btn-secondary', '次按钮', 'save') + btn('恢复预切', 'btn-soft', '浅强调按钮', 'refresh') + btn('取消', 'btn-ghost', '幽灵按钮') + btn('全部打回', 'btn-danger', '危险按钮', 'undo') + '</div>' +
              '<div class="sg-demo-row" style="margin-top:10px"><button type="button" class="btn btn-primary" disabled>确认采纳（禁用）</button><button type="button" class="btn btn-primary is-loading" disabled aria-busy="true"><span class="spinner"></span>提交中…</button><button type="button" class="btn btn-secondary" disabled>已提交</button></div>' +
              '<p class="sg-caption">默认高度 36px，紧凑场景 30px；圆角 4px。悬停加深底色，按下位移 1px，键盘聚焦显示 3px 墨蓝光圈；禁用态使用低饱和灰蓝并保留文字可读。</p>' +
            '</div>' +
            '<div class="sg-panel"><div class="sg-panel-title">输入框与选择 <code>.field · .input · .select</code></div>' +
              '<div class="sg-field-grid">' +
                '<div class="field"><label for="sg-input-default">默认输入框</label><input class="input" id="sg-input-default" type="text" value="网络服务合同违约金调减争议"></div>' +
                '<div class="field"><label for="sg-input-error">错误示例</label><input class="input is-error" id="sg-input-error" type="text" value="" placeholder="请输入任务名称" aria-invalid="true" aria-describedby="sg-input-error-msg"><p class="field-error" id="sg-input-error-msg">' + icon('alert', 'icon-xs') + '<span>任务名称至少需要 4 个字。</span></p></div>' +
                '<div class="field"><label for="sg-input-disabled">禁用示例</label><input class="input" id="sg-input-disabled" type="text" value="已归档任务不可编辑" disabled></div>' +
                '<div class="field"><label for="sg-select-demo">下拉选择</label><div class="select-wrap"><select class="select" id="sg-select-demo"><option>待裁定</option><option>切割中</option><option>已完成</option></select>' + icon('chevronDown', 'icon-sm') + '</div></div>' +
              '</div>' +
              '<p class="sg-caption">输入框始终带持久标签；聚焦为墨蓝边框 + 光圈，错误状态同时显示图标与字段级说明，不只改变边框颜色。</p>' +
            '</div>' +
          '</div>' +
          '<div class="sg-grid sg-cols-3" style="margin-top:16px">' +
            '<div class="sg-panel"><div class="sg-panel-title">标签与状态徽章 <code>.tag · .badge</code></div>' +
              '<div class="sg-tags"><span class="tag">标注员</span><span class="tag">裁定员</span><span class="tag">复核员</span><span class="tag tag-ink">负责人</span><span class="tag tag-cinnabar">边界待合并</span></div>' +
              '<div class="sg-divider"></div>' +
              '<div class="sg-tags"><span class="badge badge-info"><span class="badge-dot"></span>切割中</span><span class="badge badge-info"><span class="badge-dot"></span>标注中</span><span class="badge badge-warn"><span class="badge-dot"></span>待裁定</span><span class="badge badge-success">' + icon('check', 'icon-xs') + '已完成</span><span class="badge badge-danger">' + icon('alert', 'icon-xs') + '已打回</span><span class="badge badge-neutral"><span class="badge-dot"></span>未开始</span></div>' +
              '<p class="sg-caption">徽章为胶囊形、12px 半粗体；状态必须带文字，且配圆点或图标，保证非色彩可辨。</p>' +
            '</div>' +
            '<div class="sg-panel"><div class="sg-panel-title">进度与步骤条 <code>.progress · .stepper</code></div>' +
              '<div class="sg-progress-row"><div class="sg-progress-meta"><span>达标 · 86%</span><span>门槛 80%</span></div><div class="progress is-success"><span style="width:86%"></span></div></div>' +
              '<div class="sg-progress-row"><div class="sg-progress-meta"><span>进行中 · 42%</span><span>要素标注 17 / 40</span></div><div class="progress"><span style="width:42%"></span></div></div>' +
              '<div class="sg-divider"></div>' +
              '<div style="overflow:hidden">' + stepperHTML(2, { mode: 'mini', compact: true }) + '</div>' +
              '<p class="sg-caption">当前步骤用墨蓝实心序号，已完成步骤用浅墨蓝 + 对勾，未开始步骤保持纸白描边。</p>' +
            '</div>' +
            '<div class="sg-panel sg-panel-warm"><div class="sg-panel-title">卡片 <code>.card · .card-warm</code></div>' +
              '<div class="sg-demo-stack">' +
                '<div class="sg-mini-card"><h3>本案争议焦点</h3><p>合同解除权行使期限与违约金调减的论证结构，按“事实—规范—评价—结论”拆分。</p></div>' +
                '<div class="sg-mini-card sg-mini-card-warm"><h3>裁定批注</h3><p>差异 05 的返还金额未扣除合理成本，建议恢复标注员甲、乙、丙共同提交的版本。</p></div>' +
              '</div>' +
              '<p class="sg-caption">标准卡片白底细边 + 12px 圆角；暖白卡片用于次级信息与批注，不叠加多余阴影。</p>' +
            '</div>' +
          '</div>' +
        '</section>' +

        '<section class="sg-section" id="sg-states">' +
          '<div class="sg-head"><span class="sg-num">05</span><h2>状态</h2><p>加载、空结果、错误与成功反馈；等待超过 300ms 使用骨架屏或进度条，空态说明原因并给出下一步。</p></div>' +
          '<div class="sg-grid sg-cols-4">' +
            '<div class="sg-state-card"><span class="sg-state-label">LOADING · 加载中</span>' +
              '<div class="sg-skeleton-lines"><span class="skeleton" style="width:78%"></span><span class="skeleton" style="width:56%"></span><span class="skeleton" style="width:86%"></span><span class="skeleton" style="width:44%"></span></div>' +
              '<div class="progress is-indeterminate" style="margin-top:14px" aria-hidden="true"><span></span></div>' +
              '<p class="sg-caption">列表骨架行 + 顶部不确定进度条，保留原有布局高度。</p>' +
            '</div>' +
            '<div class="sg-state-card"><span class="sg-state-label">EMPTY · 空结果</span>' +
              '<div class="sg-mini-empty"><div class="state-icon">' + icon('search', 'icon-sm') + '</div><strong>没有符合条件的任务</strong><span>放宽角色或状态条件后重试。</span>' +
                '<button type="button" class="btn btn-secondary btn-sm" data-action="guide-demo" data-demo="空态按钮">清除筛选</button></div>' +
            '</div>' +
            '<div class="sg-state-card"><span class="sg-state-label">ERROR · 加载失败</span>' +
              '<div class="sg-mini-error"><div class="state-icon">' + icon('alert', 'icon-sm') + '</div><strong>任务列表加载失败</strong><span>已保留筛选条件，可重新加载。</span>' +
                '<button type="button" class="btn btn-secondary btn-sm" data-action="guide-demo" data-demo="重试按钮">' + icon('refresh', 'icon-xs') + '重新加载</button></div>' +
            '</div>' +
            '<div class="sg-state-card"><span class="sg-state-label">FEEDBACK · 结果反馈</span>' +
              '<div class="sg-demo-stack">' +
                '<div class="alert alert-success">' + icon('check', 'icon-sm') + '<div class="alert-body"><span class="alert-title">草稿已保存</span><span class="alert-desc">切割进度已记录，可稍后继续。</span></div></div>' +
                '<div class="alert alert-danger">' + icon('alert', 'icon-sm') + '<div class="alert-body"><span class="alert-title">低于门槛，无法采纳</span><span class="alert-desc">两两一致率最小值 71% &lt; 80%。</span></div></div>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</section>' +

        '<section class="sg-section" id="sg-map">' +
          '<div class="sg-head"><span class="sg-num">06</span><h2>移植对照</h2><p>迁移到 Vue 3 + Element Plus 时，让主题变量与 CSS 变量指向同一组值，不要混用框架默认主色与圆角。</p></div>' +
          '<div class="sg-panel"><div class="sg-panel-title">本稿变量 → Element Plus 主题变量 <code>建议映射</code></div>' +
            '<table class="token-map"><thead><tr><th>本稿变量</th><th>建议映射</th><th>说明</th></tr></thead><tbody>' +
              '<tr><td>--accent / --accent-hover</td><td>--el-color-primary / --el-color-primary-dark-2</td><td>主按钮、链接、当前步骤；hover 使用更深的墨蓝</td></tr>' +
              '<tr><td>--success / --warn / --danger</td><td>--el-color-success / --el-color-warning / --el-color-danger</td><td>用于徽章、提示与校验；浅底自行声明为 *-soft</td></tr>' +
              '<tr><td>--fg / --muted / --bg / --surface</td><td>--el-text-color-primary / --el-text-color-regular / --el-bg-color / --el-fill-color-light</td><td>暖中性纸面与文字层级</td></tr>' +
              '<tr><td>--border</td><td>--el-border-color-light</td><td>1px 极细边框；输入框可用 --border-strong</td></tr>' +
              '<tr><td>--radius-sm / --radius-lg</td><td>--el-border-radius-base / --el-border-radius-round 之外的卡片圆角</td><td>按钮与输入 4px，卡片 10–12px</td></tr>' +
              '<tr><td>--font-display / --font-body</td><td>--el-font-family 与自定义标题类</td><td>标题使用宋体字栈，表单和表格保持无衬线字栈</td></tr>' +
              '<tr><td>--focus-ring</td><td>--el-input-focus-border-color + 自定义 box-shadow</td><td>所有可交互元素统一 3px 墨蓝光圈</td></tr>' +
            '</tbody></table>' +
          '</div>' +
        '</section>' +
      '</div>';
    restorePendingFocus();
  }

  function scrollGuideSection(targetId) {
    const el = document.getElementById(targetId);
    if (!el) return;
    el.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
  }

  /* ── 13. 事件委托与静态绑定 ────────────────────────────────── */
  const ACTIONS = {
    'go-view': el => navigate(el.dataset.view),
    'set-role': el => setRole(el.dataset.role),
    'toggle-user-menu': () => toggleUserMenu(),
    'open-auth': () => showAuth('login'),
    'logout': () => logout(),
    'enter-app-demo': () => enterAppDemo(),
    'set-auth-mode': el => {
      clearTimeout(authTimer);
      resetAuthButtons();
      state.authMode = el.dataset.mode === 'register' ? 'register' : 'login';
      clearAuthErrors();
      renderAuthMode();
      const first = document.getElementById(state.authMode === 'login' ? 'login-email' : 'register-name');
      if (first) first.focus({ preventScroll: true });
    },
    'toggle-password': el => togglePassword(el.dataset.target),
    'forgot-password': () => openForgotModal(),

    'open-create-task': () => openCreateTaskModal(),
    'submit-create-task': () => submitCreateTask(),
    'set-task-preview': el => setTaskPreview(el.dataset.preview),
    'retry-tasks': () => retryTasks(),
    'reset-filters': () => resetTaskFilters(),
    'task-primary': el => routeTaskPrimary(el.dataset.taskId),
    'open-task': el => openTaskModal(el.dataset.taskId),
    'modal-task-go': el => { const id = el.dataset.taskId; closeModal({ skipFocus: true }); routeTaskPrimary(id); },

    'stepper-go': el => {
      const stage = Number(el.dataset.stage) || 1;
      if (stage === 3) { goAdjudication(state.cut && ADJ_CASES[state.cut.taskId] ? state.cut.taskId : 't2'); return; }
      if (!state.cut) return;
      const wanted = stage === 2 ? 2 : 1;
      if (state.cut.stage === wanted) return;
      state.cut.stage = wanted;
      setPendingFocus('[data-action="stepper-go"][data-stage="' + state.cut.stage + '"]');
      renderWorkbench({ resetScroll: true });
    },
    'set-workbench-stage': el => {
      if (!state.cut) return;
      const stage = Number(el.dataset.stage) === 2 ? 2 : 1;
      state.cut.stage = stage;
      setPendingFocus('[data-action="stepper-go"][data-stage="' + stage + '"]');
      renderWorkbench({ resetScroll: true });
    },
    'switch-workbench': el => {
      if (el.dataset.target === 'adjudication') {
        goAdjudication(state.cut && ADJ_CASES[state.cut.taskId] ? state.cut.taskId : 't2');
      } else {
        const cutTask = state.cut && !ADJ_CASES[state.cut.taskId] ? state.cut.taskId : 't1';
        enterCut(cutTask, 1);
      }
    },
    'go-adjudication': el => goAdjudication(el.dataset.taskId),
    'save-cut-draft': () => saveCutDraft(),
    'submit-cut': () => submitCut(),
    'toggle-unit': el => toggleUnit(el.dataset.unitId),
    'merge-units': () => mergeSelectedUnits(),
    'undo-cut': () => undoCut(),
    'reset-cut': () => resetCut(),
    'locate-unit': el => locateCutUnit(el.dataset.unitId),

    'adj-start': () => handleAdjStart(),
    'adj-save': () => handleAdjSave(),
    'adj-adopt': () => openAdoptModal(),
    'adj-adopt-confirm': () => confirmAdopt(),
    'adj-return': () => openReturnModal(),
    'adj-return-confirm': () => confirmReturn(),
    'adj-fill-reason': el => fillReturnReason(el.dataset.reason),
    'adj-restart': () => restartAdjudication(),
    'adj-restore-baseline': () => restoreAdjBaseline(),
    'adj-locate-diff': el => locateAdjDiff(el.dataset.diffId),
    'adj-prev': () => stepAdjDiff(-1),
    'adj-next': () => stepAdjDiff(1),

    'set-guide-filter': el => {
      state.guideFilter = el.dataset.filter || 'all';
      setPendingFocus('[data-action="set-guide-filter"][data-filter="' + state.guideFilter + '"]');
      renderGuides();
    },
    'open-guide': el => openGuideModal(el.dataset.guideId),
    'guide-read-done': () => { closeModal(); showToast('已读完指南，可回到工作台验证规则', 'success'); },

    'set-assignment-tab': el => {
      state.assignmentTab = el.dataset.tab || 'all';
      setPendingFocus('[data-action="set-assignment-tab"][data-tab="' + state.assignmentTab + '"]');
      renderAssignments();
    },
    'open-create-assignment': () => openCreateAssignmentModal(),
    'submit-create-assignment': () => submitCreateAssignment(),
    'open-assignment': el => openAssignmentModal(el.dataset.assignmentId),
    'assignment-start': el => startAssignment(el.dataset.assignmentId),
    'assignment-remind': el => {
      const a = state.assignments.find(x => x.id === el.dataset.assignmentId);
      if (a) showToast('已向未提交成员发送提醒（演示）：' + a.title, 'success');
      closeModal();
    },

    'set-admin-task-stage': el => {
      state.adminTaskStage = el.dataset.stage || 'all';
      setPendingFocus('[data-action="set-admin-task-stage"][data-stage="' + state.adminTaskStage + '"]');
      renderAdmin();
    },
    'set-admin-user-filter': el => {
      state.adminUserFilter = el.dataset.filter || 'all';
      setPendingFocus('[data-action="set-admin-user-filter"][data-filter="' + state.adminUserFilter + '"]');
      renderAdmin();
    },
    'toggle-user-status': el => toggleAdminUser(el.dataset.userId),

    'scroll-guide': el => scrollGuideSection(el.dataset.target),
    'guide-demo': el => showToast('样式示例：' + (el.dataset.demo || '组件') + '（仅展示状态，不写入数据）', 'info'),
    'modal-close': () => closeModal()
  };

  function handleDocumentClick(e) {
    const actionEl = e.target.closest('[data-action]');
    if (!actionEl) {
      if (!e.target.closest('.user-menu-wrap')) closeUserMenu();
      return;
    }
    const fn = ACTIONS[actionEl.dataset.action];
    if (fn) fn(actionEl, e);
    else if (!e.target.closest('.user-menu-wrap')) closeUserMenu();
  }

  function handleDocumentChange(e) {
    const el = e.target.closest('[data-change]');
    if (!el) return;
    const kind = el.dataset.change;
    if (kind === 'task-filter') {
      const key = el.dataset.filter;
      if (key === 'role' || key === 'status') {
        state.taskFilters[key] = el.value;
        state.taskPreview = 'normal';
        updateTaskResults();
      }
    } else if (kind === 'adj-select') {
      handleAdjSelect(el.dataset.diffId, el.value);
    } else if (kind === 'adj-case') {
      handleAdjCaseChange(el.value);
    }
  }

  function handleDocumentInput(e) {
    const el = e.target;
    if (el.matches && el.matches('[data-filter="q"]')) {
      state.taskFilters.q = el.value;
      if (state.taskPreview !== 'normal') state.taskPreview = 'normal';
      updateTaskResults();
      return;
    }
    if (el.matches && el.matches('[data-validate]')) {
      if (el.classList.contains('is-error') && !authFieldMessage(el.id)) setAuthError(el.id, '');
      if (el.id === 'register-password') {
        const confirm = qs('#register-confirm');
        if (confirm && confirm.classList.contains('is-error') && !authFieldMessage('register-confirm')) setAuthError('register-confirm', '');
      }
      return;
    }
    if (el.id === 'adj-return-reason') {
      if (el.classList.contains('is-error') && el.value.trim().length >= 4) setFormError('adj-return-reason', '');
    }
  }

  function handleDocumentFocusOut(e) {
    const el = e.target;
    if (el.matches && el.matches('[data-validate]')) validateAuthField(el.id);
  }

  function handleDocumentKeydown(e) {
    if (e.key === 'Escape') {
      if (state.userMenuOpen) {
        closeUserMenu();
        const chip = qs('#user-chip');
        if (chip) chip.focus({ preventScroll: true });
      }
      return;
    }
    const sp = e.target.closest && e.target.closest('[data-splitter]');
    if (sp) {
      if (e.key === 'ArrowLeft') { e.preventDefault(); applySplitRatio(state.splitRatio - 0.03); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); applySplitRatio(state.splitRatio + 0.03); }
      else if (e.key === 'Home') { e.preventDefault(); applySplitRatio(0.42); }
      else if (e.key === 'End') { e.preventDefault(); applySplitRatio(0.64); }
      return;
    }
    const dlgOpen = qs('#app-dialog') && qs('#app-dialog').open;
    if (e.key === 'Enter' && dlgOpen && e.target.matches && e.target.matches('input, select')) {
      if (e.target.closest('#create-task-form')) { e.preventDefault(); submitCreateTask(); }
      else if (e.target.closest('#create-assignment-form')) { e.preventDefault(); submitCreateAssignment(); }
    }
  }

  function handleDocumentDblClick(e) {
    if (e.target.closest('[data-splitter]')) applySplitRatio(0.56);
  }

  function bindStaticEvents() {
    const loginForm = qs('#login-form');
    const registerForm = qs('#register-form');
    if (loginForm) loginForm.addEventListener('submit', handleLoginSubmit);
    if (registerForm) registerForm.addEventListener('submit', handleRegisterSubmit);

    const dlg = qs('#app-dialog');
    if (dlg) {
      dlg.addEventListener('click', e => { if (e.target === dlg) closeModal(); });
      dlg.addEventListener('close', () => {
        const skip = modalSkipRestore;
        modalSkipRestore = false;
        const prev = modalLastFocus;
        modalLastFocus = null;
        dlg.innerHTML = '';
        if (skip) return;
        if (prev && prev.isConnected && !prev.disabled) { prev.focus({ preventScroll: true }); return; }
        const h1 = qs('#view-' + state.view + ' h1');
        if (h1) { h1.setAttribute('tabindex', '-1'); h1.focus({ preventScroll: true }); }
      });
    }

    document.addEventListener('click', handleDocumentClick);
    document.addEventListener('change', handleDocumentChange);
    document.addEventListener('input', handleDocumentInput);
    document.addEventListener('focusout', handleDocumentFocusOut);
    document.addEventListener('keydown', handleDocumentKeydown);
    document.addEventListener('dblclick', handleDocumentDblClick);
    document.addEventListener('pointerdown', startSplitDrag);

    const authTabs = qsa('.auth-tab');
    authTabs.forEach(tab => tab.addEventListener('keydown', e => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      const target = state.authMode === 'login' ? 'register' : 'login';
      const btn = qs('.auth-tab[data-mode="' + target + '"]');
      if (btn) btn.click();
    }));
  }

  /* ── 14. 启动 ──────────────────────────────────────────────── */
  function init() {
    bindStaticEvents();
    renderTopbar();
    syncVisibility();
    navigate('tasks', { focus: false });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
