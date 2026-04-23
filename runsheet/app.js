/* Daily Runsheet - App Logic  v2026-04-23a */

const APP_VERSION = '2026-04-23a';
const API_BASE = window.location.origin;
let plan = null;
const LONG_PRESS_MS = 500;
let modalSelected = new Set();
let currentModalItem = null;
let _loadSeq = 0;  // race guard: only the latest loadPlan() renders

const CATEGORY_ICONS = {
  gym: '💪', walk: '🚶', meal: '🍽️', prep: '🔪',
  cleaning: '🧹', nsdr: '😌', 'brain-building': '🧠',
  custom: '📌', coffee: '☕', shopping: '🛒',
  shower: '🚿', laundry: '👕'
};

let _foodOptions = null;
let _foodOptionsDate = null;

async function getFoodOptions() {
  const today = new Date().toDateString();
  if (_foodOptions && _foodOptionsDate === today) return _foodOptions;
  try {
    const resp = await apiFetch(API_BASE + '/api/runsheet/food-options');
    if (resp.ok) {
      _foodOptions = await resp.json();
      _foodOptionsDate = today;
    }
  } catch (e) {
    console.warn('Could not load food options:', e);
  }
  return _foodOptions || {};
}

function apiFetch(url, init = {}) {
  return fetch(url, {
    ...init,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(init.headers || {}) }
  });
}

async function init() {
  // Unregister any leftover service workers
  if ('serviceWorker' in navigator) {
    const regs = await navigator.serviceWorker.getRegistrations();
    for (const r of regs) r.unregister();
  }

  // Show version in header for debugging
  console.log('Runsheet version:', APP_VERSION);

  // Handle browser back button: close open modals instead of navigating away
  window.addEventListener('popstate', () => {
    if (document.getElementById('foodModal').classList.contains('open')) {
      closeFoodModal(false);
    } else if (document.getElementById('checkinModal').classList.contains('open')) {
      closeCheckinModal(false);
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' &&
        !document.getElementById('app').classList.contains('hidden')) {
      loadPlan();
    }
  });

  document.getElementById('loginBtn').addEventListener('click', doLogin);
  document.getElementById('passwordInput').addEventListener('keydown', e => {
    if (e.key === 'Enter') doLogin();
  });
  document.getElementById('usernameInput').addEventListener('keydown', e => {
    if (e.key === 'Enter') document.getElementById('passwordInput').focus();
  });

  document.getElementById('addBtn').addEventListener('click', toggleAddBar);
  document.getElementById('addItemSubmit').addEventListener('click', addItem);
  document.getElementById('addItemInput').addEventListener('keydown', e => {
    if (e.key === 'Enter') addItem();
  });

  document.getElementById('foodModalClose').addEventListener('click', () => closeFoodModal(true));
  document.getElementById('foodModalBack').addEventListener('click', () => {
    // Go back to top-level options
    document.getElementById('veggieBowlPanel').classList.add('hidden');
    document.getElementById('otherInputPanel').classList.add('hidden');
    document.getElementById('foodModalBack').classList.add('hidden');
    document.getElementById('foodModalConfirm').classList.add('hidden');
    _modalSelectedOption = null;
    const opts = _foodOptions || {};
    const mealOpts = opts[_modalMealType] || {};
    renderTopLevelOptions(currentModalItem, mealOpts);
  });
  document.getElementById('foodModal').addEventListener('click', e => {
    if (e.target === e.currentTarget) closeFoodModal(true);
  });
  document.getElementById('checkinModal').addEventListener('click', e => {
    if (e.target === e.currentTarget) closeCheckinModal(true);
  });
  buildScales();

  // Check existing session
  try {
    const resp = await apiFetch(API_BASE + '/api/runsheet/today');
    if (resp.status === 200) {
      plan = await resp.json();
      showApp();
      renderPlan();
      return;
    }
  } catch (e) {}
  showLogin();
}

function showLogin() {
  document.getElementById('loginScreen').classList.remove('hidden');
  document.getElementById('app').classList.add('hidden');
  document.getElementById('itemList').innerHTML = '';
}

function showApp() {
  document.getElementById('loginScreen').classList.add('hidden');
  document.getElementById('app').classList.remove('hidden');
  // Show version stamp
  const vEl = document.getElementById('versionStamp');
  if (vEl) vEl.textContent = 'v' + APP_VERSION;
}

async function doLogin() {
  const username = document.getElementById('usernameInput').value.trim();
  const password = document.getElementById('passwordInput').value;
  const errEl = document.getElementById('loginError');

  if (!username || !password) {
    errEl.textContent = 'Please enter username and password';
    return;
  }

  try {
    await fetch(API_BASE + '/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ username, password }).toString(),
      credentials: 'include',
      redirect: 'manual'
    });

    const check = await apiFetch(API_BASE + '/api/runsheet/today');
    if (check.status === 200) {
      errEl.textContent = '';
      plan = await check.json();
      showApp();
      renderPlan();
    } else {
      errEl.textContent = 'Wrong username or password';
    }
  } catch (e) {
    errEl.textContent = 'Connection failed';
  }
}

async function loadPlan() {
  const seq = ++_loadSeq;
  try {
    const resp = await apiFetch(API_BASE + '/api/runsheet/today');
    if (seq !== _loadSeq) return false;
    if (resp.status === 401) { showLogin(); return false; }
    plan = await resp.json();
    renderPlan();
    return true;
  } catch (e) {
    if (seq !== _loadSeq) return false;
    document.getElementById('itemList').innerHTML =
      '<div class="loading">Could not load plan</div>';
    return false;
  }
}

function renderPlan() {
  if (!plan) return;

  const d = new Date(plan.date + 'T12:00:00');
  const days = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  document.getElementById('dayLabel').textContent = days[d.getDay()] + ' \u2014 ' + (plan.day_type || '');

  const items = (plan.items || []).slice().sort((a, b) => {
    const aInactive = a.status !== 'pending' ? 1 : 0;
    const bInactive = b.status !== 'pending' ? 1 : 0;
    if (aInactive !== bInactive) return aInactive - bInactive;
    return a.order - b.order;
  });
  const done = items.filter(i => i.status === 'done').length;
  const total = items.length;
  const pct = total ? Math.round(done / total * 100) : 0;
  document.getElementById('progressFill').style.width = pct + '%';
  document.getElementById('progressLabel').textContent = done + ' / ' + total;

  const currentIdx = items.findIndex(i => i.status === 'pending');
  buildInsertOptions(items);

  const list = document.getElementById('itemList');
  list.innerHTML = '';

  const pendingIds = items.filter(i => i.status === 'pending').map(i => i.id);

  items.forEach((item, idx) => {
    const card = document.createElement('div');
    card.className = 'item-card';
    card.dataset.id = item.id;
    if (item.status === 'done') card.classList.add('done');
    else if (item.status === 'skipped') card.classList.add('skipped');
    else if (idx === currentIdx) card.classList.add('current');

    const icon = CATEGORY_ICONS[item.category] || '📋';
    const statusIcon = item.status === 'done' ? '✓' : item.status === 'skipped' ? '—' : '';
    const metaHtml = item.food_choice && item.food_choice.meal_option
      ? '<div class="item-meta">→ ' + _optionLabel(item.food_choice.meal_option) + '</div>'
      : (item.food_choice && item.food_choice.custom_label
        ? '<div class="item-meta">→ ' + item.food_choice.custom_label + '</div>' : '');

    let reorderHtml = '';
    if (item.status === 'pending') {
      const pIdx = pendingIds.indexOf(item.id);
      const canUp = pIdx > 0;
      const canDown = pIdx < pendingIds.length - 1;
      reorderHtml =
        '<div class="reorder-btns">' +
        '<button type="button" class="reorder-btn up-btn" data-id="' + item.id + '"' +
          (canUp ? '' : ' disabled') + ' title="Move up">↑</button>' +
        '<button type="button" class="reorder-btn down-btn" data-id="' + item.id + '"' +
          (canDown ? '' : ' disabled') + ' title="Move down">↓</button>' +
        '</div>';
    }

    card.innerHTML =
      '<div class="item-icon">' + icon + '</div>' +
      '<div class="item-content"><div class="item-label">' + item.label + '</div>' + metaHtml + '</div>' +
      reorderHtml +
      '<div class="item-status-icon">' + statusIcon + '</div>';

    if (item.status === 'pending') {
      let pressStart = 0, pressTimeout = null, didLongPress = false;
      card.addEventListener('pointerdown', e => {
        if (e.target.closest('.reorder-btns')) return;
        pressStart = Date.now(); didLongPress = false;
        pressTimeout = setTimeout(() => {
          didLongPress = true; skipItem(item.id);
          card.style.transform = 'scale(0.97)';
          setTimeout(() => card.style.transform = '', 150);
        }, LONG_PRESS_MS);
      });
      card.addEventListener('pointerup', e => {
        if (e.target.closest('.reorder-btns')) return;
        clearTimeout(pressTimeout);
        if (!didLongPress && Date.now() - pressStart < LONG_PRESS_MS) handleItemTap(item);
      });
      card.addEventListener('pointerleave', () => clearTimeout(pressTimeout));

      card.querySelectorAll('.up-btn').forEach(btn => {
        btn.addEventListener('click', e => { e.stopPropagation(); moveItem(item.id, -1, items); });
      });
      card.querySelectorAll('.down-btn').forEach(btn => {
        btn.addEventListener('click', e => { e.stopPropagation(); moveItem(item.id, +1, items); });
      });
    } else if (item.status === 'done' || item.status === 'skipped') {
      card.style.cursor = 'pointer';
      card.addEventListener('click', () => {
        if (item.status === 'done' && item.food_choice && item.food_choice.meal_type) {
          reopenFoodModal(item);
        } else {
          resetItem(item.id);
        }
      });
    }

    list.appendChild(card);
  });

  if (currentIdx >= 0) {
    setTimeout(() => {
      const cards = list.querySelectorAll('.item-card');
      if (cards[currentIdx]) cards[currentIdx].scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 100);
  }
}

// ---- Up/Down reorder ----

async function moveItem(itemId, direction, sortedItems) {
  const pending = sortedItems.filter(i => i.status === 'pending');
  const pIdx = pending.findIndex(i => i.id === itemId);
  if (pIdx < 0) return;
  const newPIdx = pIdx + direction;
  if (newPIdx < 0 || newPIdx >= pending.length) return;

  const swapped = [...pending];
  [swapped[pIdx], swapped[newPIdx]] = [swapped[newPIdx], swapped[pIdx]];

  let pCursor = 0;
  const finalOrder = sortedItems.map(i => {
    if (i.status !== 'pending') return i.id;
    return swapped[pCursor++].id;
  });

  try {
    await apiFetch(API_BASE + '/api/runsheet/edit', {
      method: 'POST',
      body: JSON.stringify([{ action: 'reorder', new_order: finalOrder }])
    });
    loadPlan();
  } catch (e) {
    showToast('Reorder failed', true);
  }
}

// ---- Item actions ----

function handleItemTap(item) {
  if (item.category === 'meal' && item.food_choice) {
    const fc = item.food_choice;
    // Open modal if not yet logged (meal_option null for non-snack, sub_choices null for snack)
    const notLogged = !fc.meal_option && !fc.sub_choices;
    if (notLogged) {
      openFoodModal(item);
      return;
    }
  }
  completeItem(item.id);
  if (item.category === 'gym') setTimeout(() => openCheckinModal(), 600);
}

async function completeItem(itemId) {
  try {
    const resp = await apiFetch(API_BASE + '/api/runsheet/item/' + itemId + '/complete', { method: 'POST' });
    if (!resp.ok) {
      const detail = await resp.text().catch(() => '');
      showToast('Complete err ' + resp.status + ': ' + detail.substring(0, 80), true);
      return;
    }
    showToast('Done ✓'); loadPlan();
  } catch (e) {
    showToast('Complete net err: ' + (e.message || 'unknown'), true);
  }
}

async function skipItem(itemId) {
  try {
    const resp = await apiFetch(API_BASE + '/api/runsheet/item/' + itemId + '/skip', { method: 'POST' });
    if (!resp.ok) {
      const detail = await resp.text().catch(() => '');
      showToast('Skip err ' + resp.status + ': ' + detail.substring(0, 80), true);
      return;
    }
    showToast('Skipped'); loadPlan();
  } catch (e) {
    showToast('Skip net err: ' + (e.message || 'unknown'), true);
  }
}

async function resetItem(itemId) {
  try {
    const resp = await apiFetch(API_BASE + '/api/runsheet/item/' + itemId + '/reset', { method: 'POST' });
    if (!resp.ok) {
      const detail = await resp.text().catch(() => '');
      showToast('Reset err ' + resp.status + ': ' + detail.substring(0, 80), true);
      return;
    }
    showToast('Reopened'); loadPlan();
  } catch (e) {
    showToast('Reset net err: ' + (e.message || 'unknown'), true);
  }
}

// ---- Food Choice Modal (Redesigned) ----

let _modalMealType = null;
let _modalSelectedOption = null;
let _modalSubChoices = {};   // for veggie bowl sub-selections
let _modalSnackItems = new Set();  // for snack multi-select
let _modalSnackVeg = new Set();
let _modalSnackFruit = new Set();

function reopenFoodModal(item) {
  apiFetch(API_BASE + '/api/runsheet/item/' + item.id + '/reset', { method: 'POST' })
    .then(() => apiFetch(API_BASE + '/api/runsheet/today').then(r => r.json()))
    .then(freshPlan => {
      plan = freshPlan;
      const freshItem = (freshPlan.items || []).find(i => i.id === item.id);
      if (freshItem) openFoodModal(freshItem);
    })
    .catch(() => openFoodModal(item));
}

async function openFoodModal(item) {
  currentModalItem = item;
  _modalMealType = item.food_choice ? item.food_choice.meal_type : null;
  _modalSelectedOption = null;
  _modalSubChoices = {};
  _modalSnackItems = new Set();
  _modalSnackVeg = new Set();
  _modalSnackFruit = new Set();

  document.getElementById('foodModalTitle').textContent = item.label;
  document.getElementById('veggieBowlPanel').classList.add('hidden');
  document.getElementById('otherInputPanel').classList.add('hidden');
  document.getElementById('foodModalBack').classList.add('hidden');
  document.getElementById('foodModalConfirm').classList.add('hidden');
  document.getElementById('foodModalConfirm').disabled = true;

  const opts = await getFoodOptions();
  const mealOpts = opts[_modalMealType] || {};

  if (_modalMealType === 'snack') {
    renderSnackSheet(item, mealOpts);
  } else {
    renderTopLevelOptions(item, mealOpts);
  }

  history.pushState({ modal: 'food' }, '');
  document.getElementById('foodModal').classList.add('open');
}

function renderTopLevelOptions(item, mealOpts) {
  const grid = document.getElementById('foodChoiceGrid');
  grid.innerHTML = '';
  const subtitle = { breakfast: 'What are you having for breakfast?', lunch: 'What are you having for lunch?', dinner: 'What are you having for dinner?', other: 'Log this meal' };
  document.getElementById('foodModalSubtitle').textContent = subtitle[_modalMealType] || 'What are you having?';

  (mealOpts.options || []).forEach(opt => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'choice-btn';
    btn.textContent = _optionLabel(opt);
    btn.addEventListener('click', () => onTopLevelSelect(item, mealOpts, opt));
    grid.appendChild(btn);
  });
}

function _optionLabel(opt) {
  const labels = {
    hot_oatmeal: 'Hot Oatmeal', cold_oatmeal: 'Cold Oatmeal',
    veggie_bowl: 'Veggie Bowl', curry: 'Curry', spaghetti_squash: 'Spaghetti Squash',
    caesar_salad: 'Caesar Salad', mexican_bowl: 'Mexican Bowl',
    other: 'Other (custom)'
  };
  return labels[opt] || opt.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

function onTopLevelSelect(item, mealOpts, opt) {
  _modalSelectedOption = opt;

  if (opt === 'other') {
    showOtherPanel(item);
    return;
  }

  const subChoices = (mealOpts.sub_choices || {})[opt];
  if (opt === 'veggie_bowl' && subChoices) {
    showVeggieBowlPanel(item, subChoices);
    return;
  }

  if (subChoices && subChoices.fruit) {
    showFruitPicker(item, subChoices.fruit);
    return;
  }

  // No sub-choices — confirm directly
  submitFoodChoice(item, _modalMealType, opt, null, null, null);
}

function showFruitPicker(item, fruits) {
  const grid = document.getElementById('foodChoiceGrid');
  grid.innerHTML = '';
  document.getElementById('foodModalSubtitle').textContent = 'Pick a fruit';
  document.getElementById('foodModalBack').classList.remove('hidden');

  fruits.forEach(f => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'choice-btn';
    btn.textContent = f;
    btn.addEventListener('click', () => {
      submitFoodChoice(item, _modalMealType, _modalSelectedOption, { fruit: f }, null, null);
    });
    grid.appendChild(btn);
  });
}

function showVeggieBowlPanel(item, subChoices) {
  document.getElementById('foodChoiceGrid').innerHTML = '';
  document.getElementById('foodModalSubtitle').textContent = 'Build your Veggie Bowl';
  document.getElementById('foodModalBack').classList.remove('hidden');
  document.getElementById('foodModalConfirm').classList.remove('hidden');
  document.getElementById('foodModalConfirm').disabled = false;  // None is valid for all sub-fields

  const panel = document.getElementById('veggieBowlPanel');
  panel.classList.remove('hidden');

  const sections = [
    { key: 'protein', label: 'Protein', items: subChoices.protein || [], containerId: 'veggieBowlProtein' },
    { key: 'beans',   label: 'Beans',   items: subChoices.beans   || [], containerId: 'veggieBowlBeans' },
    { key: 'grain',   label: 'Grain',   items: subChoices.grain   || [], containerId: 'veggieBowlGrain' },
    { key: 'vegetables', label: 'Veg',  items: subChoices.vegetables || [], containerId: 'veggieBowlVeg' },
  ];

  sections.forEach(({ key, label, items, containerId }) => {
    const container = document.getElementById(containerId);
    container.innerHTML = '';

    const lbl = document.createElement('span');
    lbl.className = 'veggie-row-label';
    lbl.textContent = label;
    container.appendChild(lbl);

    // None button (first, neutral style)
    const noneBtn = document.createElement('button');
    noneBtn.type = 'button';
    noneBtn.className = 'choice-btn none-btn selected';  // default selected = None
    noneBtn.textContent = 'None';
    noneBtn.addEventListener('click', () => {
      delete _modalSubChoices[key];
      container.querySelectorAll('.choice-btn').forEach(b => b.classList.remove('selected'));
      noneBtn.classList.add('selected');
    });
    container.appendChild(noneBtn);

    items.forEach(opt => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'choice-btn';
      btn.textContent = _optionLabel(opt);
      btn.addEventListener('click', () => {
        _modalSubChoices[key] = opt;
        container.querySelectorAll('.choice-btn').forEach(b => b.classList.remove('selected'));
        btn.classList.add('selected');
      });
      container.appendChild(btn);
    });
  });

  document.getElementById('foodModalConfirm').onclick = () => {
    submitFoodChoice(item, _modalMealType, 'veggie_bowl', Object.keys(_modalSubChoices).length ? _modalSubChoices : null, null, null);
  };
}

function showOtherPanel(item) {
  document.getElementById('foodChoiceGrid').innerHTML = '';
  document.getElementById('foodModalSubtitle').textContent = 'What did you have?';
  document.getElementById('foodModalBack').classList.remove('hidden');
  document.getElementById('otherInputPanel').classList.remove('hidden');
  document.getElementById('foodModalConfirm').classList.remove('hidden');
  document.getElementById('foodModalConfirm').disabled = true;

  const labelInput = document.getElementById('otherLabel');
  const calInput = document.getElementById('otherCalories');
  labelInput.value = '';
  calInput.value = '';

  function checkOther() {
    const ok = labelInput.value.trim().length > 0 && calInput.value.trim().length > 0 && parseInt(calInput.value) >= 0;
    document.getElementById('foodModalConfirm').disabled = !ok;
  }
  labelInput.oninput = checkOther;
  calInput.oninput = checkOther;

  document.getElementById('foodModalConfirm').onclick = () => {
    const label = labelInput.value.trim();
    const cals = parseInt(calInput.value);
    if (!label || isNaN(cals)) return;
    submitFoodChoice(item, _modalMealType, 'other', null, label, cals);
  };
}

function renderSnackSheet(item, mealOpts) {
  const grid = document.getElementById('foodChoiceGrid');
  grid.innerHTML = '';
  document.getElementById('foodModalSubtitle').textContent = 'Pick your snacks (tap all that apply)';
  document.getElementById('foodModalConfirm').classList.remove('hidden');
  document.getElementById('foodModalConfirm').disabled = true;

  const subChoices = mealOpts.sub_choices || {};

  (mealOpts.options || []).forEach(opt => {
    const wrapper = document.createElement('div');
    wrapper.style.width = '100%';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'choice-btn';
    btn.style.width = '100%';
    btn.textContent = _optionLabel(opt);

    if (opt === 'vegetables' || opt === 'fruit') {
      const reveal = document.createElement('div');
      reveal.className = 'snack-reveal hidden';
      const optList = subChoices[opt] || [];
      optList.forEach(subOpt => {
        const sb = document.createElement('button');
        sb.type = 'button';
        sb.className = 'choice-btn';
        sb.textContent = subOpt;
        sb.addEventListener('click', () => {
          const store = opt === 'vegetables' ? _modalSnackVeg : _modalSnackFruit;
          if (store.has(subOpt)) { store.delete(subOpt); sb.classList.remove('selected'); }
          else { store.add(subOpt); sb.classList.add('selected'); }
          updateSnackConfirm();
        });
        reveal.appendChild(sb);
      });

      btn.addEventListener('click', () => {
        if (_modalSnackItems.has(opt)) {
          _modalSnackItems.delete(opt);
          btn.classList.remove('selected');
          reveal.classList.add('hidden');
        } else {
          _modalSnackItems.add(opt);
          btn.classList.add('selected');
          reveal.classList.remove('hidden');
        }
        updateSnackConfirm();
      });
      wrapper.appendChild(btn);
      wrapper.appendChild(reveal);
    } else if (opt === 'other') {
      const otherReveal = document.createElement('div');
      otherReveal.className = 'other-panel hidden';
      const li = document.createElement('input');
      li.type = 'text'; li.placeholder = 'What snack?'; li.maxLength = 200; li.className = 'other-input';
      const ci = document.createElement('input');
      ci.type = 'number'; ci.placeholder = 'Calories'; ci.min = 0; ci.max = 9999; ci.className = 'other-input';
      otherReveal.appendChild(li); otherReveal.appendChild(ci);
      li.oninput = ci.oninput = () => updateSnackConfirm();

      btn.addEventListener('click', () => {
        if (_modalSnackItems.has(opt)) {
          _modalSnackItems.delete(opt);
          btn.classList.remove('selected');
          otherReveal.classList.add('hidden');
        } else {
          _modalSnackItems.add(opt);
          btn.classList.add('selected');
          otherReveal.classList.remove('hidden');
        }
        updateSnackConfirm();
      });
      wrapper.appendChild(btn);
      wrapper.appendChild(otherReveal);
    } else {
      btn.addEventListener('click', () => {
        if (_modalSnackItems.has(opt)) { _modalSnackItems.delete(opt); btn.classList.remove('selected'); }
        else { _modalSnackItems.add(opt); btn.classList.add('selected'); }
        updateSnackConfirm();
      });
      wrapper.appendChild(btn);
    }

    grid.appendChild(wrapper);
  });

  function updateSnackConfirm() {
    const hasItems = _modalSnackItems.size > 0;
    // If "other" selected, require label+calories
    const otherOk = !_modalSnackItems.has('other') ||
      (() => {
        const li = grid.querySelector('.other-panel input[type=text]');
        const ci = grid.querySelector('.other-panel input[type=number]');
        return li && li.value.trim() && ci && ci.value.trim() && parseInt(ci.value) >= 0;
      })();
    document.getElementById('foodModalConfirm').disabled = !(hasItems && otherOk);
  }

  document.getElementById('foodModalConfirm').onclick = () => {
    const subC = {};
    if (_modalSnackVeg.size) subC.vegetables = [..._modalSnackVeg];
    if (_modalSnackFruit.size) subC.fruit = [..._modalSnackFruit];
    const items = [..._modalSnackItems].filter(o => o !== 'other' && o !== 'vegetables' && o !== 'fruit');
    if (items.length) subC.items = items;

    let customLabel = null, calories = null;
    if (_modalSnackItems.has('other')) {
      const li = grid.querySelector('.other-panel input[type=text]');
      const ci = grid.querySelector('.other-panel input[type=number]');
      customLabel = li ? li.value.trim() : null;
      calories = ci ? parseInt(ci.value) : null;
    }

    submitFoodChoice(item, 'snack', null, Object.keys(subC).length ? subC : null, customLabel, calories);
  };
}

async function submitFoodChoice(item, mealType, mealOption, subChoices, customLabel, calories) {
  const payload = {
    plan_item_id: item.id,
    meal_type: mealType,
    meal_option: mealOption || null,
    sub_choices: subChoices || null,
    custom_label: customLabel || null,
    calories: calories || null,
  };

  try {
    const fcResp = await apiFetch(API_BASE + '/api/runsheet/food-choice', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    if (!fcResp.ok) {
      const detail = await fcResp.text().catch(() => '');
      closeFoodModal(true);
      showToast('Food err ' + fcResp.status + ': ' + detail.substring(0, 80), true);
      return;
    }
    const compResp = await apiFetch(API_BASE + '/api/runsheet/item/' + item.id + '/complete', { method: 'POST' });
    if (!compResp.ok) {
      const detail = await compResp.text().catch(() => '');
      closeFoodModal(true);
      showToast('Done err ' + compResp.status + ': ' + detail.substring(0, 80), true);
      return;
    }
    closeFoodModal(true);
    const toastLabel = mealOption === 'other' ? (customLabel || 'Custom') :
      mealOption ? _optionLabel(mealOption) :
      mealType === 'snack' ? 'Snacks logged' : mealType;
    showToast(toastLabel + ' \u2014 done \u2713');
    loadPlan();
  } catch (e) {
    closeFoodModal(true);
    showToast('Net err: ' + (e.message || 'unknown'), true);
  }
}

function closeFoodModal(popBack) {
  document.getElementById('foodModal').classList.remove('open');
  document.getElementById('veggieBowlPanel').classList.add('hidden');
  document.getElementById('otherInputPanel').classList.add('hidden');
  document.getElementById('foodModalBack').classList.add('hidden');
  document.getElementById('foodModalConfirm').classList.add('hidden');
  if (popBack) history.back();
}

// ---- Check-in Modal ----

let checkinValues = { energy: null, mood: null };

function buildScales() {
  [['energyScale', ['😴','😐','🙂','😊','⚡'], 'energy'],
   ['moodScale',   ['😞','😕','😐','🙂','😄'], 'mood']
  ].forEach(([rowId, emojis, key]) => {
    const row = document.getElementById(rowId);
    [1,2,3,4,5].forEach(n => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'scale-btn'; btn.textContent = emojis[n-1]; btn.dataset.value = n;
      btn.addEventListener('click', () => {
        checkinValues[key] = n;
        row.querySelectorAll('.scale-btn').forEach(b => b.classList.remove('selected'));
        btn.classList.add('selected'); updateCheckinSubmit();
      });
      row.appendChild(btn);
    });
  });
  document.getElementById('checkinSubmit').addEventListener('click', submitCheckin);
}

function updateCheckinSubmit() {
  document.getElementById('checkinSubmit').disabled = !(checkinValues.energy && checkinValues.mood);
}

function openCheckinModal() {
  checkinValues = { energy: null, mood: null };
  document.querySelectorAll('#energyScale .scale-btn, #moodScale .scale-btn').forEach(b => b.classList.remove('selected'));
  document.getElementById('checkinSubmit').disabled = true;
  history.pushState({ modal: 'checkin' }, '');
  document.getElementById('checkinModal').classList.add('open');
}

function closeCheckinModal(popBack) {
  document.getElementById('checkinModal').classList.remove('open');
  if (popBack) history.back();
}

async function submitCheckin() {
  closeCheckinModal(true);
  try {
    await apiFetch(API_BASE + '/api/checkin', { method: 'POST', body: JSON.stringify({ energy: checkinValues.energy, mood: checkinValues.mood }) });
    showToast('Check-in saved');
  } catch (e) { showToast('Check-in failed', true); }
}

// ---- Add Item ----

function toggleAddBar() {
  const bar = document.getElementById('addItemBar');
  const picker = document.getElementById('insertPicker');
  const isHidden = bar.classList.contains('hidden');
  bar.classList.toggle('hidden'); picker.classList.toggle('visible', isHidden);
  if (isHidden) document.getElementById('addItemInput').focus();
}

function buildInsertOptions(items) {
  const sel = document.getElementById('insertPosition');
  sel.innerHTML = '<option value="end">At the end</option>';
  items.filter(i => i.status === 'pending').forEach(item => {
    const opt = document.createElement('option');
    opt.value = item.id; opt.textContent = 'Before: ' + item.label;
    sel.appendChild(opt);
  });
}

async function addItem() {
  const input = document.getElementById('addItemInput');
  const label = input.value.trim();
  if (!label) return;
  try {
    await apiFetch(API_BASE + '/api/runsheet/edit', { method: 'POST', body: JSON.stringify([{ action: 'add', label, category: 'custom' }]) });
    input.value = ''; toggleAddBar(); showToast('Item added'); loadPlan();
  } catch (e) { showToast('Failed to add', true); }
}

// ---- Toast ----

function showToast(msg, warn) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.className = 'toast show' + (warn ? ' warn' : '');
  setTimeout(() => t.className = 'toast', 4000);
}

document.addEventListener('DOMContentLoaded', init);
