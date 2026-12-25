'use strict';

/* ==========================================================================
   LegalArg-Annotator · Spec 001「账号注册登录与登录后导航」
   原生 JS 单页原型：本地内存状态 + 哈希路由，无任何外部依赖。
   ========================================================================== */

/* --------------------------------------------------------------------------
   图标：统一的内联 SVG 线性图标
   -------------------------------------------------------------------------- */

const ICONS = {
  user: '<path d="M20 21a8 8 0 0 0-16 0"/><circle cx="12" cy="7" r="4"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  'arrow-right': '<path d="M5 12h14M13 6l6 6-6 6"/>',
  'arrow-left': '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  'alert-circle': '<circle cx="12" cy="12" r="9"/><path d="M12 8v4.6M12 16h.01"/>',
  'check-circle': '<circle cx="12" cy="12" r="9"/><path d="m8.4 12.1 2.4 2.4 4.8-5.2"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  'chevron-down': '<path d="m6 9 6 6 6-6"/>',
  'log-out': '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>',
  shield: '<path d="M12 3 4.5 6v5.4c0 4.4 3.1 7.6 7.5 9.6 4.4-2 7.5-5.2 7.5-9.6V6L12 3Z"/><path d="M9.4 12.2 11.2 14l3.5-3.9"/>',
  file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>'
};

function icon(name, size = 18, extraClass = '') {
  return `<svg class="od-icon${extraClass ? ' ' + extraClass : ''}" style="--od-icon-size:${size}px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[name] || ''}</svg>`;
}

/* --------------------------------------------------------------------------
   基础工具
   -------------------------------------------------------------------------- */

const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

function esc(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, (ch) => ESC_MAP[ch]);
}

function announce(message) {
  const region = document.getElementById('live-region');
  if (!region) return;
  region.textContent = '';
  window.setTimeout(() => {
    region.textContent = message;
  }, 30);
}

/* --------------------------------------------------------------------------
   合成演示账号与路由规则
   -------------------------------------------------------------------------- */

const DEMO_PASSWORD = 'demo1234';

const DEMO_ACCOUNTS = [
  { key: 'user', id: 'demo_user', password: DEMO_PASSWORD, type: 'user', bits: [], label: '普通用户' },
  { key: 'teacher', id: 'demo_teacher', password: DEMO_PASSWORD, type: 'user', bits: ['teacher'], label: '教师' },
  { key: 'student', id: 'demo_student', password: DEMO_PASSWORD, type: 'user', bits: ['student'], label: '学生' },
  { key: 'expert', id: 'demo_expert', password: DEMO_PASSWORD, type: 'user', bits: ['expert'], label: '专家' },
  { key: 'admin', id: 'admin', password: DEMO_PASSWORD, type: 'admin', bits: [], label: '系统管理员' }
];

const BIT_LABELS = { teacher: '教师', student: '学生', expert: '专家' };

const LOGIN_ERROR = {
  title: '用户名或密码不正确',
  message: '请检查用户名和密码后重新输入。系统不会提示具体是用户名还是密码错误。',
  code: '401 · INVALID_CREDENTIALS'
};

const TAKEN_ERROR = {
  message: '该用户名已被占用，请更换一个用户名后重试。',
  code: '409 · ACCOUNT_TAKEN'
};

const ROUTES = {
  '/login': { public: true },
  '/register': { public: true },
  '/my-tasks': {
    title: '我的任务',
    desc: '你接手的标注工作将集中在这里。',
    placeholder: '「我的任务」是普通用户登录后的默认落点。',
    rule: '普通用户（含教师、学生、专家权限位）可访问；系统管理员不可访问。'
  },
  '/guides': {
    title: '指南列表',
    desc: '浏览平台提供的标注指南与规范说明。',
    placeholder: '「指南列表」是普通用户与系统管理员共有的导航入口。',
    rule: '普通用户与系统管理员均可访问。'
  },
  '/assignments': {
    title: '作业列表',
    desc: '面向教师与学生权限位开放的作业入口。',
    placeholder: '「作业列表」只对教师或学生权限位开放，专家权限本身不会增加此入口。',
    rule: '仅普通用户且具备教师或学生权限位时可访问。'
  },
  '/admin/tasks': {
    title: '任务管理',
    desc: '管理员管理平台任务的入口。',
    placeholder: '「任务管理」是系统管理员登录后的默认落点。',
    rule: '仅系统管理员可访问。'
  },
  '/admin/users': {
    title: '用户管理',
    desc: '管理员查看与维护账号的入口。',
    placeholder: '「用户管理」只出现在系统管理员的导航中。',
    rule: '仅系统管理员可访问。'
  }
};

const PROTECTED_ROUTE_ORDER = ['/my-tasks', '/guides', '/assignments', '/admin/tasks', '/admin/users'];
const GUARD_ROUTE_ORDER = ['/my-tasks', '/guides', '/assignments', '/admin/tasks', '/admin/users'];

/* --------------------------------------------------------------------------
   状态
   -------------------------------------------------------------------------- */

function freshLogin(prefill = '') {
  return {
    username: prefill,
    password: '',
    fieldErrors: {},
    showSummary: false,
    formError: null,
    submitting: false
  };
}

function freshRegister() {
  return {
    username: '',
    password: '',
    fieldErrors: {},
    showSummary: false,
    success: null,
    submitting: false
  };
}

const state = {
  route: '/login',
  user: null,
  pendingPath: null,
  routeNotice: null,
  accountMenuOpen: false,
  demoCollapsed: false,
  guardTarget: null,
  authTimer: null,
  login: freshLogin(),
  register: freshRegister(),
  registered: new Map()
};

/* --------------------------------------------------------------------------
   账号与身份
   -------------------------------------------------------------------------- */

function allAccounts() {
  return DEMO_ACCOUNTS.concat(Array.from(state.registered.values()));
}

function accountTaken(username) {
  return allAccounts().some((account) => account.id === username);
}

function findAccountForLogin(username, password) {
  return allAccounts().find((account) => account.id === username && account.password === password) || null;
}

function toUser(account) {
  return {
    id: account.id,
    type: account.type,
    bits: Array.isArray(account.bits) ? account.bits.slice() : []
  };
}

function bitLabels(user) {
  return (user.bits || []).map((bit) => BIT_LABELS[bit]).filter(Boolean);
}

function identityLabel(user) {
  if (!user) return '未登录';
  if (user.type === 'admin') return '系统管理员';
  const bits = bitLabels(user);
  return bits.length ? `普通用户（${bits.join('、')}权限位）` : '普通用户';
}

function identityTagsHtml(user) {
  if (user.type === 'admin') {
    return '<span class="pill pill--ink">系统管理员</span>';
  }
  const base = '<span class="pill pill--neutral">普通用户</span>';
  const bits = bitLabels(user)
    .map((label) => `<span class="pill pill--cinnabar">${esc(label)}</span>`)
    .join('');
  return base + bits;
}

function avatarChar(user) {
  if (!user) return '未';
  if (user.type === 'admin') return '管';
  const first = bitLabels(user)[0];
  return first ? first.charAt(0) : '普';
}

function accountDefaultPage(user) {
  return user && user.type === 'admin' ? '/admin/tasks' : '/my-tasks';
}

function navItems(user) {
  if (!user) return [];
  if (user.type === 'admin') return ['/admin/tasks', '/guides', '/admin/users'];
  const items = ['/my-tasks', '/guides'];
  if ((user.bits || []).some((bit) => bit === 'teacher' || bit === 'student')) {
    items.push('/assignments');
  }
  return items;
}

function canAccess(user, path) {
  const route = ROUTES[path];
  if (!user || !route || route.public) return false;
  if (path === '/guides') return true;
  if (user.type === 'admin') {
    return path === '/admin/tasks' || path === '/admin/users';
  }
  if (user.type === 'user') {
    if (path === '/my-tasks') return true;
    if (path === '/assignments') {
      return (user.bits || []).some((bit) => bit === 'teacher' || bit === 'student');
    }
  }
  return false;
}

function suggestedDeniedRoute(user) {
  if (!user) return '/my-tasks';
  const order = user.type === 'admin'
    ? ['/my-tasks', '/assignments', '/admin/users']
    : ['/admin/tasks', '/admin/users', '/assignments'];
  const found = order.find((path) => !canAccess(user, path));
  return found || '/guides';
}

function nextDemoUsername() {
  let index = 1;
  let name = 'new_user';
  while (accountTaken(name)) {
    index += 1;
    name = `new_user${index}`;
  }
  return name;
}

/* --------------------------------------------------------------------------
   地址栏与路由工具
   -------------------------------------------------------------------------- */

function normalizePath(path) {
  let clean = String(path || '').trim();
  if (!clean.startsWith('/')) clean = '/' + clean;
  if (clean.length > 1 && clean.endsWith('/')) clean = clean.slice(0, -1);
  return clean;
}

function pathFromLocation() {
  const raw = window.location.hash.replace(/^#/, '');
  if (!raw || !raw.startsWith('/')) return null;
  return normalizePath(raw);
}

function syncUrl(path) {
  const target = '#' + path;
  if (window.location.hash === target) return;
  try {
    window.history.replaceState(null, '', target);
  } catch (error) {
    try {
      window.location.hash = target;
    } catch (innerError) {
      /* 沙箱预览可能禁止写入地址栏，视图仍由本地状态驱动 */
    }
  }
}

/* --------------------------------------------------------------------------
   认证计时器与表单忙碌态
   -------------------------------------------------------------------------- */

function cancelAuthTimer() {
  if (state.authTimer !== null) {
    window.clearTimeout(state.authTimer);
    state.authTimer = null;
  }
}

function scheduleAuth(delay, callback) {
  cancelAuthTimer();
  state.authTimer = window.setTimeout(() => {
    state.authTimer = null;
    callback();
  }, delay);
}

function setFormBusy(kind, busy) {
  const form = document.getElementById(`${kind}-form`);
  if (!form) return;
  form.setAttribute('aria-busy', busy ? 'true' : 'false');

  const inputs = form.querySelectorAll('input');
  inputs.forEach((input) => {
    input.disabled = busy;
  });

  const button = form.querySelector('button[type="submit"]');
  if (button) {
    button.disabled = busy;
    button.classList.toggle('is-loading', busy);
    const label = button.querySelector('.btn-label');
    if (label) {
      if (busy) {
        label.textContent = kind === 'login' ? '正在登录…' : '正在注册…';
      } else {
        label.textContent = kind === 'login' ? '登录' : '创建账号';
      }
    }
    const spinner = button.querySelector('.btn-spinner');
    if (spinner) spinner.hidden = !busy;
    const buttonIcon = button.querySelector('.btn-icon');
    if (buttonIcon) buttonIcon.hidden = busy;
  }

  const switchLink = document.querySelector('.auth-switch .text-link');
  if (switchLink) {
    if (busy) {
      switchLink.setAttribute('aria-disabled', 'true');
      switchLink.tabIndex = -1;
      switchLink.classList.add('is-disabled');
    } else {
      switchLink.removeAttribute('aria-disabled');
      switchLink.removeAttribute('tabindex');
      switchLink.classList.remove('is-disabled');
    }
  }
}

/* --------------------------------------------------------------------------
   模板片段
   -------------------------------------------------------------------------- */

function brandLockup(inverse, clickable) {
  const classes = `brand${inverse ? ' brand--inverse' : ''}`;
  const inner = '<span class="brand-seal" aria-hidden="true">法</span><span class="brand-name">LegalArg<span class="brand-name__sub">Annotator</span></span>';
  if (clickable) {
    return `<button type="button" class="${classes}" data-action="go-home" aria-label="LegalArg-Annotator，返回默认页面">${inner}</button>`;
  }
  return `<div class="${classes}">${inner}</div>`;
}

function noticeHtml(notice) {
  if (!notice) return '';
  const type = notice.type === 'denied' ? 'denied' : notice.type === 'success' ? 'success' : 'info';
  const iconName = type === 'denied' ? 'shield' : type === 'success' ? 'check-circle' : 'info';
  const role = type === 'denied' ? 'alert' : 'status';
  return `<div class="notice notice--${type}" id="route-notice" role="${role}" tabindex="-1">
    <span class="notice__icon" aria-hidden="true">${icon(iconName, 20)}</span>
    <div class="notice__body">
      <p class="notice__title">${esc(notice.title)}</p>
      <p class="notice__text">${esc(notice.message)}</p>
    </div>
    <button type="button" class="icon-btn" data-action="dismiss-notice" aria-label="关闭提示">${icon('x', 16)}</button>
  </div>`;
}

function fieldErrorHtml(error) {
  if (!error) return '';
  const code = error.code ? `<span class="error-code">${esc(error.code)}</span>` : '';
  return `<span class="field-error__icon" aria-hidden="true">${icon('alert-circle', 15)}</span><span>${esc(error.message)}</span>${code}`;
}

function errorSummaryHtml(kind, errors) {
  const entries = Object.keys(errors).map((field) => ({ field, error: errors[field] }));
  if (!entries.length) return '';
  const items = entries
    .map(({ field, error }) => {
      const id = `${kind}-${field}`;
      return `<li><a href="#${id}" data-focus-field="${id}">${esc(error.message)}</a></li>`;
    })
    .join('');
  return `<div class="error-summary" id="${kind}-error-summary" role="alert" tabindex="-1" aria-labelledby="${kind}-error-summary-title">
    <p class="error-summary__title" id="${kind}-error-summary-title">请修正以下问题后再提交</p>
    <ul>${items}</ul>
  </div>`;
}

function fieldHtml(kind, field, label, type, value, error, iconName, autocomplete, placeholder) {
  const id = `${kind}-${field}`;
  const errorId = `${id}-error`;
  const attributes = [
    `id="${id}"`,
    `name="${field}"`,
    `type="${type}"`,
    `value="${esc(value)}"`,
    `data-auth-field="${field}"`,
    `data-auth-kind="${kind}"`,
    `autocomplete="${autocomplete}"`,
    `placeholder="${placeholder}"`,
    'spellcheck="false"',
    'autocapitalize="off"',
    'required',
    'aria-required="true"'
  ];
  if (error) {
    attributes.push('aria-invalid="true"', `aria-describedby="${errorId}"`);
  }
  return `<div class="field${error ? ' has-error' : ''}">
    <label for="${id}"><span>${label}</span><span class="field-req" aria-hidden="true">必填</span></label>
    <div class="input-shell">
      ${icon(iconName, 18, 'input-icon')}
      <input ${attributes.join(' ')}>
    </div>
    <p class="field-error" id="${errorId}"${error ? '' : ' hidden'}>${fieldErrorHtml(error)}</p>
  </div>`;
}

function demoAccountsHtml() {
  const items = DEMO_ACCOUNTS.map((account) => `<button type="button" class="demo-account" data-action="fill-demo" data-account="${account.key}" aria-label="填入${account.label}演示账号 ${account.id}">
      <span class="demo-account__who"><span class="demo-account__label">${account.label}</span><code>${account.id}</code></span>
      <span class="demo-account__fill" aria-hidden="true">填入</span>
    </button>`).join('');

  return `<section class="demo-accounts" aria-labelledby="demo-accounts-title">
    <div class="demo-accounts__head">
      <h2 id="demo-accounts-title"><span class="demo-tag">原型演示</span>合成演示账号</h2>
      <span class="demo-accounts__pwd">密码均为 <code>${DEMO_PASSWORD}</code></span>
    </div>
    <div class="demo-accounts__grid">${items}</div>
    <p class="demo-accounts__note">仅用于预览不同身份的导航与权限，不代表真实认证机制。</p>
  </section>`;
}

function brandPanel(isRegister) {
  const copy = isRegister
    ? {
        kicker: 'Spec 001 · 创建账号',
        title: '从一枚清晰的账号，<br>开始你的标注工作。',
        lead: '注册只会创建一个普通用户账号，不包含任何权限位；完成后即可前往登录。'
      }
    : {
        kicker: 'Spec 001 · 账号入口',
        title: '回到你的案头，<br>继续有条理地标注与推演。',
        lead: '登录后，系统会根据你的账号类型与权限位，呈现对应的导航与工作入口。'
      };

  return `<aside class="auth-brand" aria-label="LegalArg-Annotator 品牌介绍">
    ${brandLockup(true, false)}
    <div class="brand-copy">
      <p class="brand-kicker">${copy.kicker}</p>
      <p class="brand-title">${copy.title}</p>
      <p class="brand-lead">${copy.lead}</p>
    </div>
    <div class="dossier-visual" aria-hidden="true">
      <div class="dossier-sheet">
        <span class="dossier-tab">案卷 · 甲</span>
        <span class="dossier-rule dossier-rule--ink"></span>
        <span class="dossier-rule" style="width:88%"></span>
        <span class="dossier-rule" style="width:72%"></span>
        <span class="dossier-rule" style="width:80%"></span>
        <span class="dossier-rule" style="width:54%"></span>
        <span class="dossier-seal">法</span>
      </div>
    </div>
    <p class="auth-brand__foot">LegalArg-Annotator · Spec 001 交互原型</p>
  </aside>`;
}

function loginFormHtml() {
  const form = state.login;
  const errors = form.fieldErrors;
  const summary = form.showSummary && Object.keys(errors).length ? errorSummaryHtml('login', errors) : '';
  const alert = form.formError
    ? `<div class="form-alert" id="login-form-error" role="alert" tabindex="-1">
        <span class="form-alert__icon" aria-hidden="true">${icon('alert-circle', 20)}</span>
        <div class="form-alert__body">
          <p class="form-alert__title">${esc(form.formError.title)}</p>
          <p class="form-alert__text">${esc(form.formError.message)}</p>
          <p class="form-alert__code">${esc(form.formError.code)}</p>
        </div>
      </div>`
    : '';

  return `<div class="auth-heading">
      <p class="eyebrow">账号登录 <span class="eyebrow-en" lang="en">LOGIN</span></p>
      <h1 id="auth-title" tabindex="-1">登录你的账号</h1>
      <p class="auth-lead">使用用户名和密码进入 LegalArg-Annotator。</p>
    </div>
    ${noticeHtml(state.routeNotice)}
    <form class="auth-form" id="login-form" data-auth-form="login" novalidate>
      ${summary}
      ${alert}
      ${fieldHtml('login', 'username', '用户名', 'text', form.username, errors.username, 'user', 'username', '请输入用户名')}
      ${fieldHtml('login', 'password', '密码', 'password', form.password, errors.password, 'lock', 'current-password', '请输入密码')}
      <button type="submit" class="btn btn-primary btn-block" id="login-submit">
        <span class="btn-spinner" hidden aria-hidden="true"></span>
        <span class="btn-label">登录</span>
        <span class="btn-icon" aria-hidden="true">${icon('arrow-right', 18)}</span>
      </button>
    </form>
    <p class="auth-switch">还没有账号？<a class="text-link" href="#/register" data-link="/register">前往注册</a></p>`;
}

function registerFormHtml() {
  const form = state.register;
  const errors = form.fieldErrors;
  const summary = form.showSummary && Object.keys(errors).length ? errorSummaryHtml('register', errors) : '';

  return `<div class="auth-heading">
      <p class="eyebrow">账号注册 <span class="eyebrow-en" lang="en">REGISTER</span></p>
      <h1 id="auth-title" tabindex="-1">创建普通用户账号</h1>
      <p class="auth-lead">只需设置用户名和密码。注册后的账号为普通用户，不包含任何权限位。</p>
    </div>
    ${noticeHtml(state.routeNotice)}
    <form class="auth-form" id="register-form" data-auth-form="register" novalidate>
      ${summary}
      ${fieldHtml('register', 'username', '用户名', 'text', form.username, errors.username, 'user', 'username', '设置一个用户名')}
      ${fieldHtml('register', 'password', '密码', 'password', form.password, errors.password, 'lock', 'new-password', '设置登录密码')}
      <button type="submit" class="btn btn-primary btn-block" id="register-submit">
        <span class="btn-spinner" hidden aria-hidden="true"></span>
        <span class="btn-label">创建账号</span>
        <span class="btn-icon" aria-hidden="true">${icon('arrow-right', 18)}</span>
      </button>
    </form>
    <p class="auth-switch">已有账号？<a class="text-link" href="#/login" data-link="/login">返回登录</a></p>`;
}

function registerSuccessHtml(success) {
  return `<div class="success-panel">
    <div class="success-mark" aria-hidden="true">${icon('check-circle', 28)}</div>
    <p class="eyebrow">注册成功 <span class="eyebrow-en" lang="en">ACCOUNT CREATED</span></p>
    <h1 id="auth-title" tabindex="-1">账号已创建</h1>
    <p class="auth-lead">新账号已按普通用户创建，当前没有任何权限位。请前往登录页，使用刚设置的密码登录。</p>
    <dl class="success-facts">
      <div><dt>用户名</dt><dd><code>${esc(success.username)}</code></dd></div>
      <div><dt>账号类型</dt><dd>普通用户</dd></div>
      <div><dt>权限位</dt><dd>无</dd></div>
    </dl>
    <button type="button" class="btn btn-primary btn-block" data-action="go-login-after-register">
      <span class="btn-label">前往登录</span>
      <span class="btn-icon" aria-hidden="true">${icon('arrow-right', 18)}</span>
    </button>
    <p class="auth-switch"><a class="text-link" href="#/login" data-link="/login">返回登录</a></p>
  </div>`;
}

function renderAuth() {
  const isRegister = state.route === '/register';
  let content = '';

  if (isRegister && state.register.success) {
    content = registerSuccessHtml(state.register.success);
  } else if (isRegister) {
    content = registerFormHtml();
  } else {
    content = loginFormHtml();
  }

  return `<div class="auth-page">
    ${brandPanel(isRegister)}
    <main class="auth-panel" id="main-content" tabindex="-1">
      <div class="auth-panel__inner">
        <div class="auth-topline">
          <span>账号入口</span>
          <code class="route-chip">${state.route}</code>
        </div>
        <div class="auth-form-wrap">
          ${content}
        </div>
        ${!isRegister ? demoAccountsHtml() : ''}
      </div>
    </main>
  </div>`;
}

function accountMenuHtml(user) {
  const isAdmin = user.type === 'admin';
  const bits = bitLabels(user);
  return `<div class="account-menu" id="account-menu" role="menu" aria-labelledby="account-trigger"${state.accountMenuOpen ? '' : ' hidden'}>
    <div class="account-menu__head" role="none">
      <span class="avatar avatar--lg" aria-hidden="true">${avatarChar(user)}</span>
      <div class="account-menu__who">
        <p class="account-menu__id">${esc(user.id)}</p>
        <p class="account-menu__type">${esc(identityLabel(user))}</p>
      </div>
    </div>
    <dl class="account-menu__facts" role="none">
      <div><dt>账号类型</dt><dd>${isAdmin ? '系统管理员' : '普通用户'}</dd></div>
      <div><dt>权限位</dt><dd>${isAdmin ? '不适用' : (bits.length ? bits.join('、') : '无')}</dd></div>
    </dl>
    <div class="account-menu__divider" role="separator"></div>
    <button type="button" class="menu-item" role="menuitem" data-action="logout">
      ${icon('log-out', 17)}
      <span>退出登录</span>
    </button>
  </div>`;
}

function placeholderHtml(route, user) {
  return `<section class="placeholder-sheet" aria-labelledby="placeholder-title">
    <div class="placeholder-sheet__top">
      <span class="pill pill--ink">内容占位</span>
      <span class="placeholder-spec">Spec 001 · 导航基线</span>
    </div>
    <div class="placeholder-sheet__main">
      <span class="placeholder-icon" aria-hidden="true">${icon('file', 26)}</span>
      <h2 id="placeholder-title">内容将在后续 Spec 实现</h2>
      <p>${route.placeholder} 本页仅用于确认导航入口、默认落点与访问权限，具体功能内容将在后续 Spec 中定义。</p>
    </div>
    <dl class="placeholder-meta">
      <div><dt>当前身份</dt><dd>${esc(identityLabel(user))}</dd></div>
      <div><dt>访问规则</dt><dd>${route.rule}</dd></div>
      <div><dt>当前路由</dt><dd><code>${state.route}</code></dd></div>
    </dl>
    <div class="placeholder-lines" aria-hidden="true"><span></span><span></span><span></span></div>
  </section>`;
}

function renderApp() {
  const user = state.user;
  const route = ROUTES[state.route];
  const items = navItems(user);
  const active = state.route;
  const workspace = user.type === 'admin' ? '管理工作区' : '个人工作区';

  const navHtml = items
    .map((path) => {
      const isActive = path === active;
      return `<a class="nav-link${isActive ? ' is-active' : ''}" href="#${path}" data-link="${path}"${isActive ? ' aria-current="page"' : ''}>${ROUTES[path].title}</a>`;
    })
    .join('');

  return `<div class="app-shell">
    <header class="app-header">
      <div class="app-header__inner">
        ${brandLockup(false, true)}
        <nav class="app-nav" aria-label="主导航">${navHtml}</nav>
        <div class="account-area">
          <button type="button" class="account-trigger${state.accountMenuOpen ? ' is-open' : ''}" id="account-trigger" data-action="toggle-account-menu" aria-haspopup="menu" aria-expanded="${state.accountMenuOpen ? 'true' : 'false'}" aria-controls="account-menu">
            <span class="avatar" aria-hidden="true">${avatarChar(user)}</span>
            <span class="account-text">
              <span class="account-id" title="${esc(user.id)}">${esc(user.id)}</span>
              <span class="account-tags">${identityTagsHtml(user)}</span>
            </span>
            <span class="account-chevron" aria-hidden="true">${icon('chevron-down', 16)}</span>
          </button>
          ${accountMenuHtml(user)}
        </div>
      </div>
    </header>
    <main class="app-main" id="main-content" tabindex="-1">
      ${noticeHtml(state.routeNotice)}
      <div class="page-head">
        <p class="page-eyebrow">
          <span class="eyebrow-mark" aria-hidden="true"></span>
          <span>${workspace}</span>
          <code class="route-path">${state.route}</code>
        </p>
        <h1 id="page-title" tabindex="-1">${route.title}</h1>
        <p class="page-desc">${route.desc}</p>
      </div>
      ${placeholderHtml(route, user)}
    </main>
  </div>`;
}

function demoBarHtml() {
  const isApp = Boolean(state.user) && state.route !== '/login' && state.route !== '/register';
  let activeKey = null;
  if (isApp) {
    activeKey = state.user.type === 'admin' ? 'admin' : ((state.user.bits || [])[0] || 'user');
  }

  const identityButtons = DEMO_ACCOUNTS.map((account) => {
    const pressed = isApp && activeKey === account.key;
    return `<button type="button" class="demo-id" id="demo-id-${account.key}" data-action="preview-identity" data-identity="${account.key}" aria-pressed="${pressed ? 'true' : 'false'}">${pressed ? icon('check-circle', 14) : ''}${account.label}</button>`;
  }).join('');

  let secondaryRow = '';

  if (isApp) {
    const target = state.guardTarget || suggestedDeniedRoute(state.user);
    const options = GUARD_ROUTE_ORDER.map((path) => {
      const selected = path === target ? ' selected' : '';
      return `<option value="${path}"${selected}>${ROUTES[path].title}（${path}）</option>`;
    }).join('');

    secondaryRow = `<div class="demo-row demo-row--secondary">
      <span class="demo-label">路由守卫</span>
      <label class="sr-only" for="guard-target">选择要模拟访问的目标路由</label>
      <span class="demo-select-wrap">
        <select id="guard-target" class="demo-select">${options}</select>
        ${icon('chevron-down', 15)}
      </span>
      <button type="button" class="demo-btn demo-btn--primary" data-action="try-guard">尝试访问</button>
      <span class="demo-divider" aria-hidden="true"></span>
      <button type="button" class="demo-btn" data-action="open-account-menu">展开账号菜单</button>
      <span class="demo-hint">选择当前身份无权访问的页面，可预览拒绝反馈</span>
    </div>`;
  } else if (state.route === '/register') {
    secondaryRow = `<div class="demo-row demo-row--secondary">
      <span class="demo-label">注册页状态</span>
      <button type="button" class="demo-btn" data-action="register-shortcut" data-mode="default">默认</button>
      <button type="button" class="demo-btn" data-action="register-shortcut" data-mode="errors">字段错误</button>
      <button type="button" class="demo-btn" data-action="register-shortcut" data-mode="loading">提交中</button>
      <button type="button" class="demo-btn" data-action="register-shortcut" data-mode="taken">用户名已占用</button>
      <span class="demo-hint">「提交中」约 1.8 秒后显示注册成功；用户名 demo_user 可预览 409</span>
    </div>`;
  } else {
    secondaryRow = `<div class="demo-row demo-row--secondary">
      <span class="demo-label">登录页状态</span>
      <button type="button" class="demo-btn" data-action="login-shortcut" data-mode="default">默认</button>
      <button type="button" class="demo-btn" data-action="login-shortcut" data-mode="loading">登录中</button>
      <button type="button" class="demo-btn" data-action="login-shortcut" data-mode="invalid">凭据错误</button>
      <span class="demo-divider" aria-hidden="true"></span>
      <button type="button" class="demo-btn demo-btn--primary" data-action="login-shortcut" data-mode="guard">未登录访问受保护页</button>
      <span class="demo-hint">「登录中」约 1.8 秒后以教师身份进入「我的任务」</span>
    </div>`;
  }

  return `<aside class="demo-bar${state.demoCollapsed ? ' is-collapsed' : ''}" id="demo-bar" aria-label="原型演示控件，非正式界面">
    <div class="demo-row demo-row--primary">
      <div class="demo-proto"><strong>原型演示</strong><span>非正式界面</span></div>
      <span class="demo-label">预览身份</span>
      <div class="demo-seg" role="group" aria-label="预览身份（原型演示）">${identityButtons}</div>
      <span class="demo-hint demo-hint--wide">仅用于预览，不代表正式界面功能</span>
      <button type="button" class="demo-collapse" data-action="toggle-demo" aria-expanded="${state.demoCollapsed ? 'false' : 'true'}" aria-controls="demo-rows"><span class="demo-collapse__label">${state.demoCollapsed ? '展开' : '收起'}</span></button>
    </div>
    <div class="demo-rows" id="demo-rows"${state.demoCollapsed ? ' hidden' : ''}>${secondaryRow}</div>
  </aside>`;
}

/* --------------------------------------------------------------------------
   渲染
   -------------------------------------------------------------------------- */

function render(options = {}) {
  const app = document.getElementById('app');
  if (!app) return;

  const isAuth = !state.user || state.route === '/login' || state.route === '/register';
  app.innerHTML = (isAuth ? renderAuth() : renderApp()) + demoBarHtml();
  document.body.dataset.view = isAuth ? 'auth' : 'app';
  document.body.classList.toggle('demo-collapsed', state.demoCollapsed);

  if (options.focus) {
    if (options.scrollTop !== false) window.scrollTo(0, 0);
    const target = document.querySelector(options.focus);
    if (target) {
      try {
        target.focus({ preventScroll: options.scrollTop === false });
      } catch (error) {
        target.focus();
      }
    }
  }
}

/* --------------------------------------------------------------------------
   账号菜单
   -------------------------------------------------------------------------- */

function setAccountMenu(open, options = {}) {
  state.accountMenuOpen = Boolean(open);
  const button = document.getElementById('account-trigger');
  const menu = document.getElementById('account-menu');

  if (button) {
    button.setAttribute('aria-expanded', state.accountMenuOpen ? 'true' : 'false');
    button.classList.toggle('is-open', state.accountMenuOpen);
  }
  const focusWasInMenu = Boolean(menu && menu.contains(document.activeElement));
  if (menu) menu.hidden = !state.accountMenuOpen;

  if (state.accountMenuOpen && options.focusMenu && menu) {
    const item = menu.querySelector('[role="menuitem"]');
    if (item) item.focus();
  } else if (!state.accountMenuOpen && button) {
    if (options.returnFocus || focusWasInMenu) button.focus();
  }
}

function toggleAccountMenu() {
  setAccountMenu(!state.accountMenuOpen);
}

/* --------------------------------------------------------------------------
   页面进入、身份切换与退出
   -------------------------------------------------------------------------- */

function enterAfterLogin(account) {
  cancelAuthTimer();
  const user = toUser(account);
  const target = state.pendingPath;
  state.pendingPath = null;
  state.user = user;
  state.login = freshLogin();
  state.register = freshRegister();
  state.accountMenuOpen = true;
  state.guardTarget = suggestedDeniedRoute(user);

  let path = accountDefaultPage(user);
  let notice = null;

  if (target) {
    if (canAccess(user, target)) {
      path = target;
      notice = {
        type: 'success',
        title: '登录成功',
        message: `已进入你此前要访问的「${ROUTES[target].title}」。`
      };
    } else {
      notice = {
        type: 'denied',
        title: '无法访问该页面',
        message: `当前账号（${identityLabel(user)}）无权访问「${ROUTES[target].title}」，已返回你有权限的页面。`
      };
    }
  }

  state.route = path;
  state.routeNotice = notice;
  syncUrl(path);
  render({ focus: notice ? '#route-notice, #page-title' : '#page-title' });
  announce(notice ? `${notice.title}。${notice.message}` : `登录成功，已进入${ROUTES[path].title}。`);
}

function previewIdentity(key) {
  const account = DEMO_ACCOUNTS.find((item) => item.key === key);
  if (!account) return;

  cancelAuthTimer();
  const user = toUser(account);
  const wasLoggedIn = Boolean(state.user);
  state.guardTarget = suggestedDeniedRoute(user);
  let announcement = '';

  if (!wasLoggedIn) {
    const target = state.pendingPath;
    state.pendingPath = null;
    state.user = user;
    state.login = freshLogin();
    state.register = freshRegister();
    state.accountMenuOpen = true;

    let path = accountDefaultPage(user);
    let notice = null;

    if (target) {
      if (canAccess(user, target)) {
        path = target;
        notice = {
          type: 'success',
          title: '已进入目标页面',
          message: `当前预览身份为${identityLabel(user)}，可访问「${ROUTES[target].title}」。`
        };
      } else {
        notice = {
          type: 'denied',
          title: '无法访问该页面',
          message: `当前预览身份（${identityLabel(user)}）无权访问「${ROUTES[target].title}」，已返回你有权限的页面。`
        };
      }
    }

    state.route = path;
    state.routeNotice = notice;
    syncUrl(path);
    render({ focus: `#demo-id-${key}`, scrollTop: false });
    announcement = notice
      ? `${notice.title}。${notice.message}`
      : `已切换为${identityLabel(user)}，进入${ROUTES[path].title}。`;
  } else {
    const current = state.route;
    let path = current;
    let notice = null;

    if (!ROUTES[current] || ROUTES[current].public || !canAccess(user, current)) {
      path = accountDefaultPage(user);
      notice = {
        type: 'denied',
        title: '无法访问该页面',
        message: `已切换为${identityLabel(user)}，当前账号无权继续访问原页面，已返回你有权限的页面。`
      };
    } else {
      notice = {
        type: 'info',
        title: '预览身份已切换',
        message: `当前预览身份为${identityLabel(user)}，可继续访问「${ROUTES[current].title}」。`
      };
    }

    state.user = user;
    state.route = path;
    state.routeNotice = notice;
    state.pendingPath = null;
    state.accountMenuOpen = false;
    syncUrl(path);
    render({ focus: `#demo-id-${key}`, scrollTop: false });
    announcement = `${notice.title}。${notice.message}`;
  }

  announce(announcement);
}

function logout() {
  cancelAuthTimer();
  state.user = null;
  state.pendingPath = null;
  state.accountMenuOpen = false;
  state.guardTarget = null;
  state.login = freshLogin();
  state.register = freshRegister();
  state.route = '/login';
  state.routeNotice = {
    type: 'info',
    title: '已退出登录',
    message: '你已退出当前账号，请重新登录后继续。'
  };
  syncUrl('/login');
  render({ focus: '#route-notice, #auth-title' });
  announce('已退出登录。');
}

/* --------------------------------------------------------------------------
   路由与访问控制
   -------------------------------------------------------------------------- */

function navigate(rawPath, options = {}) {
  cancelAuthTimer();
  state.login.submitting = false;
  state.register.submitting = false;

  let path = normalizePath(rawPath);
  if (!ROUTES[path]) {
    path = state.user ? accountDefaultPage(state.user) : '/login';
  }
  const route = ROUTES[path];
  state.accountMenuOpen = false;

  const defaultFocus = state.user ? '#route-notice, #page-title' : '#route-notice, #auth-title';
  const focus = Object.prototype.hasOwnProperty.call(options, 'focus') ? options.focus : defaultFocus;

  if (route.public) {
    if (state.user) {
      const fallback = accountDefaultPage(state.user);
      state.route = fallback;
      state.routeNotice = {
        type: 'info',
        title: '已处于登录状态',
        message: '当前账号已登录，已返回你的默认页面。'
      };
      syncUrl(fallback);
      render({ focus: '#route-notice, #page-title' });
      return;
    }

    if (path === '/register' && state.route !== '/register') {
      state.register = freshRegister();
    }
    if (path === '/login' && state.route !== '/login') {
      state.login = freshLogin(options.prefill || '');
    }
    if (path === '/login' && options.prefill) {
      state.login = freshLogin(options.prefill);
    }

    state.route = path;
    state.routeNotice = options.notice !== undefined ? options.notice : null;
    syncUrl(path);
    render({ focus });
    return;
  }

  if (!state.user) {
    if (state.route !== '/login') state.login = freshLogin();
    state.pendingPath = path;
    state.route = '/login';
    state.routeNotice = {
      type: 'info',
      title: '请先登录',
      message: `访问「${route.title}」需要先登录，已返回登录页。`
    };
    syncUrl('/login');
    render({ focus });
    announce(`请先登录。访问「${route.title}」需要先登录，已返回登录页。`);
    return;
  }

  if (!canAccess(state.user, path)) {
    const fallback = accountDefaultPage(state.user);
    state.route = fallback;
    state.routeNotice = {
      type: 'denied',
      title: '无法访问该页面',
      message: `当前账号（${identityLabel(state.user)}）无权访问「${route.title}」，已返回你有权限的页面。`
    };
    syncUrl(fallback);
    render({ focus });
    announce(`无法访问该页面。当前账号无权访问「${route.title}」，已返回你有权限的页面。`);
    return;
  }

  state.route = path;
  state.routeNotice = options.notice !== undefined ? options.notice : null;
  state.guardTarget = suggestedDeniedRoute(state.user);
  syncUrl(path);
  render({ focus });
}

/* --------------------------------------------------------------------------
   表单校验与提交
   -------------------------------------------------------------------------- */

function applyFieldError(kind, field, error) {
  const id = `${kind}-${field}`;
  const input = document.getElementById(id);
  const errorEl = document.getElementById(`${id}-error`);

  if (input) {
    const wrapper = input.closest('.field');
    if (wrapper) wrapper.classList.toggle('has-error', Boolean(error));
    if (error) {
      input.setAttribute('aria-invalid', 'true');
      input.setAttribute('aria-describedby', `${id}-error`);
    } else {
      input.removeAttribute('aria-invalid');
      input.removeAttribute('aria-describedby');
    }
  }

  if (errorEl) {
    if (error) {
      errorEl.innerHTML = fieldErrorHtml(error);
      errorEl.hidden = false;
    } else {
      errorEl.innerHTML = '';
      errorEl.hidden = true;
    }
  }
}

function hideSummary(kind) {
  state[kind].showSummary = false;
  const summary = document.getElementById(`${kind}-error-summary`);
  if (summary) summary.remove();
}

function handleAuthInput(event) {
  const input = event.target.closest ? event.target.closest('input[data-auth-field]') : null;
  if (!input) return;

  const kind = input.dataset.authKind;
  const field = input.dataset.authField;
  const store = state[kind];
  if (!store || store.submitting) return;

  store[field] = input.value;
  const hadFieldError = Boolean(store.fieldErrors[field]);
  if (hadFieldError) delete store.fieldErrors[field];
  if (store.showSummary) hideSummary(kind);
  if (hadFieldError) applyFieldError(kind, field, null);

  if (store.formError) {
    store.formError = null;
    const alertEl = document.getElementById(`${kind}-form-error`);
    if (alertEl) alertEl.remove();
  }
}

function handleAuthFocusOut(event) {
  const input = event.target.closest ? event.target.closest('input[data-auth-field]') : null;
  if (!input) return;

  const kind = input.dataset.authKind;
  const field = input.dataset.authField;
  const store = state[kind];
  if (!store || store.submitting) return;

  if (!input.value.trim()) {
    const error = field === 'username' ? { message: '请输入用户名。' } : { message: '请输入密码。' };
    store.fieldErrors[field] = error;
    if (store.showSummary) hideSummary(kind);
    applyFieldError(kind, field, error);
  } else {
    const current = store.fieldErrors[field];
    if (current && !current.code) {
      delete store.fieldErrors[field];
      if (store.showSummary) hideSummary(kind);
      applyFieldError(kind, field, null);
    }
  }
}

function syncFormValuesFromDom(kind) {
  const store = state[kind];
  const formEl = document.getElementById(`${kind}-form`);
  if (!store || !formEl) return;
  const usernameInput = formEl.querySelector('[data-auth-field="username"]');
  const passwordInput = formEl.querySelector('[data-auth-field="password"]');
  if (usernameInput) store.username = usernameInput.value;
  if (passwordInput) store.password = passwordInput.value;
}

function submitLogin(delay = 680) {
  const form = state.login;
  if (form.submitting) return;
  cancelAuthTimer();
  syncFormValuesFromDom('login');

  const username = form.username.trim();
  const password = form.password;
  const errors = {};

  if (!username) errors.username = { message: '请输入用户名。' };
  if (!password.trim()) errors.password = { message: '请输入密码。' };

  form.fieldErrors = errors;
  form.formError = null;
  form.showSummary = Object.keys(errors).length > 0;
  state.routeNotice = null;

  if (form.showSummary) {
    render({ focus: '#login-error-summary' });
    return;
  }

  const noticeEl = document.getElementById('route-notice');
  if (noticeEl) noticeEl.remove();

  form.submitting = true;
  setFormBusy('login', true);
  announce('正在登录，请稍候。');

  scheduleAuth(delay, () => {
    state.login.submitting = false;
    const account = findAccountForLogin(username, password);
    if (!account) {
      state.login.formError = LOGIN_ERROR;
      render({ focus: '#login-form-error' });
      announce('登录失败，用户名或密码不正确。');
      return;
    }
    enterAfterLogin(account);
  });
}

function submitRegister(delay = 720) {
  const form = state.register;
  if (form.submitting) return;
  cancelAuthTimer();
  syncFormValuesFromDom('register');

  const username = form.username.trim();
  const password = form.password;
  const errors = {};

  if (!username) errors.username = { message: '请输入用户名。' };
  if (!password.trim()) errors.password = { message: '请输入密码。' };

  form.fieldErrors = errors;
  form.success = null;
  form.showSummary = Object.keys(errors).length > 0;
  state.routeNotice = null;

  if (form.showSummary) {
    render({ focus: '#register-error-summary' });
    return;
  }

  if (accountTaken(username)) {
    form.fieldErrors = { username: TAKEN_ERROR };
    form.showSummary = true;
    render({ focus: '#register-error-summary' });
    announce('注册失败，该用户名已被占用。');
    return;
  }

  const noticeEl = document.getElementById('route-notice');
  if (noticeEl) noticeEl.remove();

  form.submitting = true;
  setFormBusy('register', true);
  announce('正在创建账号，请稍候。');

  scheduleAuth(delay, () => {
    state.register.submitting = false;

    if (accountTaken(username)) {
      state.register.fieldErrors = { username: TAKEN_ERROR };
      state.register.showSummary = true;
      render({ focus: '#register-error-summary' });
      announce('注册失败，该用户名已被占用。');
      return;
    }

    state.registered.set(username, {
      key: `registered-${username}`,
      id: username,
      password,
      type: 'user',
      bits: [],
      label: '普通用户'
    });
    state.register = freshRegister();
    state.register.success = { username };
    render({ focus: '#auth-title' });
    announce(`账号 ${username} 已创建，请前往登录。`);
  });
}

/* --------------------------------------------------------------------------
   原型演示快捷操作
   -------------------------------------------------------------------------- */

function fillDemoAccount(key) {
  const account = DEMO_ACCOUNTS.find((item) => item.key === key);
  if (!account) return;

  cancelAuthTimer();
  state.login = freshLogin(account.id);
  state.login.password = account.password;
  state.routeNotice = null;
  render({ focus: '#login-submit', scrollTop: false });
  announce(`已填入${account.label}演示账号 ${account.id}，按回车或点击登录即可进入。`);
}

function runLoginShortcut(mode) {
  cancelAuthTimer();
  state.login = freshLogin();
  state.register = freshRegister();
  state.routeNotice = null;

  if (mode === 'guard') {
    navigate('/my-tasks');
    return;
  }

  if (mode === 'default') {
    render({ focus: '#login-username', scrollTop: false });
    return;
  }

  if (mode === 'loading') {
    state.login = freshLogin('demo_teacher');
    state.login.password = DEMO_PASSWORD;
    render({ focus: null, scrollTop: false });
    submitLogin(1800);
    return;
  }

  if (mode === 'invalid') {
    state.login = freshLogin('demo_teacher');
    state.login.password = 'wrong-password';
    render({ focus: null, scrollTop: false });
    submitLogin(760);
  }
}

function runRegisterShortcut(mode) {
  cancelAuthTimer();
  state.register = freshRegister();
  state.routeNotice = null;

  if (mode === 'default') {
    render({ focus: '#register-username', scrollTop: false });
    return;
  }

  if (mode === 'errors') {
    render({ focus: null, scrollTop: false });
    submitRegister(0);
    return;
  }

  if (mode === 'loading') {
    state.register.username = nextDemoUsername();
    state.register.password = DEMO_PASSWORD;
    render({ focus: null, scrollTop: false });
    submitRegister(1800);
    return;
  }

  if (mode === 'taken') {
    state.register.username = 'demo_user';
    state.register.password = DEMO_PASSWORD;
    render({ focus: null, scrollTop: false });
    submitRegister(760);
  }
}

function handleTryGuard() {
  const select = document.getElementById('guard-target');
  const target = select ? select.value : state.guardTarget;
  if (!target) return;
  state.guardTarget = target;
  navigate(target);
}

function toggleDemoBar() {
  state.demoCollapsed = !state.demoCollapsed;
  document.body.classList.toggle('demo-collapsed', state.demoCollapsed);

  const bar = document.getElementById('demo-bar');
  if (bar) bar.classList.toggle('is-collapsed', state.demoCollapsed);

  const rows = document.getElementById('demo-rows');
  if (rows) rows.hidden = state.demoCollapsed;

  const button = bar ? bar.querySelector('[data-action="toggle-demo"]') : null;
  if (button) {
    button.setAttribute('aria-expanded', state.demoCollapsed ? 'false' : 'true');
    const label = button.querySelector('.demo-collapse__label');
    if (label) label.textContent = state.demoCollapsed ? '展开' : '收起';
  }
}

function dismissNotice() {
  state.routeNotice = null;
  const noticeEl = document.getElementById('route-notice');
  if (noticeEl) noticeEl.remove();
  const heading = document.getElementById(state.user ? 'page-title' : 'auth-title');
  if (heading) heading.focus();
}

function goLoginAfterRegister() {
  const success = state.register.success;
  const username = success ? success.username : '';
  navigate('/login', {
    prefill: username,
    notice: success
      ? {
          type: 'success',
          title: '注册成功',
          message: `账号「${username}」已创建，请使用刚设置的密码登录。`
        }
      : null
  });
}

function goHome() {
  if (state.user) {
    navigate(accountDefaultPage(state.user));
  } else {
    navigate('/login');
  }
}

function skipToMain() {
  const main = document.getElementById('main-content');
  if (main) main.focus();
}

/* --------------------------------------------------------------------------
   事件委托
   -------------------------------------------------------------------------- */

document.addEventListener('click', (event) => {
  const target = event.target;
  if (!(target instanceof Element)) return;

  if (state.accountMenuOpen && !target.closest('.account-area')) {
    setAccountMenu(false);
  }

  const focusLink = target.closest('[data-focus-field]');
  if (focusLink) {
    event.preventDefault();
    const field = document.getElementById(focusLink.dataset.focusField);
    if (field) field.focus();
    return;
  }

  const link = target.closest('[data-link]');
  if (link) {
    event.preventDefault();
    if (link.getAttribute('aria-disabled') === 'true') return;
    if (state.login.submitting || state.register.submitting) return;
    const path = link.dataset.link;
    if (path) navigate(path);
    return;
  }

  const actionEl = target.closest('[data-action]');
  if (!actionEl) return;

  const action = actionEl.dataset.action;
  switch (action) {
    case 'skip-main':
      skipToMain();
      break;
    case 'dismiss-notice':
      dismissNotice();
      break;
    case 'fill-demo':
      fillDemoAccount(actionEl.dataset.account);
      break;
    case 'go-home':
      goHome();
      break;
    case 'toggle-account-menu':
      toggleAccountMenu();
      break;
    case 'logout':
      logout();
      break;
    case 'go-login-after-register':
      goLoginAfterRegister();
      break;
    case 'toggle-demo':
      toggleDemoBar();
      break;
    case 'preview-identity':
      previewIdentity(actionEl.dataset.identity);
      break;
    case 'try-guard':
      handleTryGuard();
      break;
    case 'open-account-menu':
      setAccountMenu(true, { focusMenu: true });
      break;
    case 'login-shortcut':
      runLoginShortcut(actionEl.dataset.mode);
      break;
    case 'register-shortcut':
      runRegisterShortcut(actionEl.dataset.mode);
      break;
    default:
      break;
  }
});

document.addEventListener('submit', (event) => {
  const form = event.target.closest ? event.target.closest('form[data-auth-form]') : null;
  if (!form) return;
  event.preventDefault();
  const kind = form.dataset.authForm;
  if (kind === 'login') submitLogin();
  if (kind === 'register') submitRegister();
});

document.addEventListener('input', handleAuthInput);
document.addEventListener('focusout', handleAuthFocusOut);

document.addEventListener('change', (event) => {
  const target = event.target;
  if (target && target.id === 'guard-target') {
    state.guardTarget = target.value;
  }
});

let accountFocusInside = false;

document.addEventListener('focusin', (event) => {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const insideAccount = Boolean(target.closest('.account-area'));
  if (state.accountMenuOpen && !insideAccount && accountFocusInside) {
    setAccountMenu(false);
  }
  accountFocusInside = insideAccount;
});

document.addEventListener('keydown', (event) => {
  const target = event.target;

  if (event.key === 'Escape' && state.accountMenuOpen) {
    event.preventDefault();
    setAccountMenu(false, { returnFocus: true });
    return;
  }

  if (!(target instanceof Element)) return;

  const trigger = target.closest('#account-trigger');
  if (trigger && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
    event.preventDefault();
    if (!state.accountMenuOpen) setAccountMenu(true);
    const menu = document.getElementById('account-menu');
    const item = menu ? menu.querySelector('[role="menuitem"]') : null;
    if (item) item.focus();
    return;
  }

  const menu = target.closest('#account-menu');
  if (menu && (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End')) {
    event.preventDefault();
    const item = menu.querySelector('[role="menuitem"]');
    if (item) item.focus();
  }
});

window.addEventListener('hashchange', () => {
  const path = pathFromLocation();
  if (!path) return;
  if (path === state.route) return;
  cancelAuthTimer();
  state.login.submitting = false;
  state.register.submitting = false;
  navigate(path);
});

/* --------------------------------------------------------------------------
   启动
   -------------------------------------------------------------------------- */

(function init() {
  const initial = pathFromLocation();
  if (initial && ROUTES[initial]) {
    navigate(initial, { focus: null });
    return;
  }
  state.route = '/login';
  syncUrl('/login');
  render();
})();
