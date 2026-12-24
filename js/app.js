/* Visual-novel player + random Luogu-gated choices. Vanilla JS, no build step. */
(function () {
  'use strict';

  var L = window.LuoguLogic;
  var POOL = window.LUOGU_POOL || [];
  var poolByPid = {};
  POOL.forEach(function (p) { poolByPid[p.pid] = p; });

  var UNLOCK_KEY = 'vn-unlocks-v1';
  var ENDINGS_KEY = 'vn-endings-v1';
  var RUN_KEY = 'vn-run-v1';
  var IMPORTED_KEY = 'vn-imported-v1';

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  function lsGet(key, fallback) {
    try {
      var v = JSON.parse(window.localStorage.getItem(key) || 'null');
      return v == null ? fallback : v;
    } catch (e) { return fallback; }
  }
  function lsSet(key, value) {
    try { window.localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* private mode */ }
  }
  function lsObject(key) {
    var v = lsGet(key, null);
    return (v && typeof v === 'object' && !Array.isArray(v)) ? v : {};
  }
  function sanitizeTheme(theme) {
    return ['rain', 'stars', 'post', 'ext'].indexOf(theme) !== -1 ? theme : 'post';
  }
  function endingsTotalFor(story) {
    if (story && typeof story.endingsTotal === 'number' && story.endingsTotal >= 0) {
      return story.endingsTotal;
    }
    var count = 0;
    if (story && story.nodes) {
      Object.keys(story.nodes).forEach(function (id) {
        if (story.nodes[id] && story.nodes[id].type === 'ending') count += 1;
      });
    }
    return count;
  }
  function getImportedStories() {
    var v = lsGet(IMPORTED_KEY, []);
    if (!Array.isArray(v)) return [];
    return v.filter(function (s) { return s && typeof s === 'object' && s.id && s.nodes; });
  }
  function allStories() {
    return (window.STORIES || []).concat(getImportedStories());
  }
  function findStory(storyId) {
    var found = null;
    allStories().forEach(function (s) { if (s.id === storyId) found = s; });
    return found;
  }
  function reducedMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  var view = null;   // {story, nodeId, affection, historyNodeIds, pathChoices}
  var run = null;    // {runNonce, nodeNonces, assignments, snapshots} (persisted in localStorage)
  var typeTimer = null;
  var typing = false;
  var fullText = '';

  /* ---------------- Shelf & catalog rendering ---------------- */

  function endingsFor(storyId) {
    var all = lsObject(ENDINGS_KEY);
    return Array.isArray(all[storyId]) ? all[storyId] : [];
  }

  function savedRunFor(storyId) {
    var data = lsGet(RUN_KEY, null);
    if (!data || typeof data !== 'object' || !data.view || !data.run) return null;
    return data.view.storyId === storyId ? data : null;
  }

  function renderShelf() {
    var grid = $('story-grid');
    if (!grid) return;
    grid.innerHTML = '';
    allStories().forEach(function (story) {
      var got = endingsFor(story.id).length;
      var saved = savedRunFor(story.id);
      var badges = Array.isArray(story.badges) ? story.badges : [];
      var card = document.createElement('article');
      card.className = 'card';
      card.innerHTML =
        '<div class="cover theme-' + sanitizeTheme(story.theme) + '">' +
          '<span class="cover-sub">' + (story.imported ? '导入作品 · 已自动加洛谷锁' : '站内可玩 · 无需下载') + '</span>' +
          '<span class="cover-title">' + esc(story.title) + '</span>' +
        '</div>' +
        '<div class="card-body">' +
          '<p class="tagline">' + esc(story.tagline) + '</p>' +
          '<div class="meta">' + esc(story.cast) + ' · ' + esc(story.minutes) + '</div>' +
          '<div class="meta">结局收集：' + got + ' / ' + endingsTotalFor(story) + '</div>' +
          '<div class="badges">' + badges.map(function (b) {
            return '<span class="badge">' + esc(b) + '</span>';
          }).join('') + '</div>' +
          '<div class="card-actions">' +
            '<button type="button" class="btn btn-primary" data-start="' + esc(story.id) + '">开始游玩</button>' +
            (saved ? '<button type="button" class="btn btn-ghost" data-continue="' + esc(story.id) + '">继续游玩</button>' : '') +
            (story.imported
              ? '<button type="button" class="btn btn-ghost btn-small" data-export-import="' + esc(story.id) + '">导出</button>' +
                '<button type="button" class="btn btn-ghost btn-small" data-delete-import="' + esc(story.id) + '">删除导入</button>'
              : '') +
          '</div>' +
        '</div>';
      grid.appendChild(card);
    });
    grid.querySelectorAll('[data-start]').forEach(function (btn) {
      btn.addEventListener('click', function () { startStory(btn.getAttribute('data-start'), false); });
    });
    grid.querySelectorAll('[data-continue]').forEach(function (btn) {
      btn.addEventListener('click', function () { startStory(btn.getAttribute('data-continue'), true); });
    });
    grid.querySelectorAll('[data-export-import]').forEach(function (btn) {
      btn.addEventListener('click', function () { exportImportedStory(btn.getAttribute('data-export-import')); });
    });
    grid.querySelectorAll('[data-delete-import]').forEach(function (btn) {
      btn.addEventListener('click', function () { deleteImportedStory(btn.getAttribute('data-delete-import')); });
    });
  }

  function persistImported(list) {
    try {
      window.localStorage.setItem(IMPORTED_KEY, JSON.stringify(list));
      return true;
    } catch (e) {
      return false;
    }
  }

  function exportImportedStory(storyId) {
    var story = findStory(storyId);
    if (!story) return;
    var blob = new Blob([JSON.stringify(story, null, 2)], { type: 'application/json' });
    var url = window.URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = String(story.id).replace(/[^\w\-]+/g, '-') + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { window.URL.revokeObjectURL(url); }, 500);
  }

  function deleteImportedStory(storyId) {
    var story = findStory(storyId);
    if (!story || !story.imported) return;
    if (!window.confirm('删除导入作品「' + story.title + '」？本机保存的副本与已收集的相关结局将被清除。')) return;
    var list = getImportedStories().filter(function (s) { return s.id !== storyId; });
    persistImported(list);
    var endings = lsObject(ENDINGS_KEY);
    delete endings[storyId];
    lsSet(ENDINGS_KEY, endings);
    if (savedRunFor(storyId)) clearSavedRun();
    if (view && view.story && view.story.id === storyId) {
      view = null;
      run = null;
      if (typeTimer) { clearInterval(typeTimer); typeTimer = null; }
      $('player-section').classList.add('hidden');
    }
    renderShelf();
  }

  function renderCatalog() {
    var grid = $('catalog-grid');
    grid.innerHTML = '';
    window.EXTERNAL_CATALOG.forEach(function (work) {
      var card = document.createElement('article');
      card.className = 'card';
      card.innerHTML =
        '<div class="cover theme-ext">' +
          '<span class="cover-sub">官方发行页 · 站外游玩</span>' +
          '<span class="cover-title">' + esc(work.title) + '</span>' +
        '</div>' +
        '<div class="card-body">' +
          '<div class="meta">开发：' + esc(work.developer) + ' · ' + esc(work.price) + ' · ' + esc(work.length) + '</div>' +
          '<p class="desc">' + esc(work.desc) + '</p>' +
          '<div class="badges">' + work.badges.map(function (b) {
            return '<span class="badge">' + esc(b) + '</span>';
          }).join('') + '</div>' +
          '<div class="meta">语言：' + esc(work.lang) + '</div>' +
          (work.engine ? '<div class="meta">引擎：' + esc(work.engine) + '</div>' : '') +
          (work.importHint ? '<p class="desc">📥 在本站导入（使用你自己的副本）：' + esc(work.importHint) + '</p>' : '') +
          '<div class="card-actions">' +
            '<a class="btn btn-primary" href="' + esc(work.url) + '" target="_blank" rel="noopener noreferrer">去官方页游玩 ↗</a>' +
            '<a class="btn btn-ghost" href="#import">去导入端口 ↗</a>' +
          '</div>' +
        '</div>';
      grid.appendChild(card);
    });
  }

  /* ---------------- Run persistence ---------------- */

  function saveRun() {
    if (!view || !run) return;
    // Persisted in localStorage so "continue" survives closing/reopening the tab.
    lsSet(RUN_KEY, {
      view: {
        storyId: view.story.id, nodeId: view.nodeId, affection: view.affection,
        // Cap persisted history/snapshots so looping stories cannot grow
        // localStorage without bound; the in-memory session keeps full state.
        historyNodeIds: view.historyNodeIds.slice(-1000),
        pathChoices: view.pathChoices
      },
      run: {
        runNonce: run.runNonce,
        nodeNonces: run.nodeNonces,
        assignments: run.assignments,
        snapshots: run.snapshots.slice(-500)
      }
    });
  }

  function clearSavedRun() {
    try { window.localStorage.removeItem(RUN_KEY); } catch (e) { /* ignore */ }
    try { window.sessionStorage.removeItem(RUN_KEY); } catch (e) { /* legacy */ }
  }

  var memoryUnlocks = {};
  function unlockKey(nodeId, idx) {
    return (run ? run.runNonce : 'ended') + ':' + nodeId + ':' + idx;
  }
  function getUnlock(nodeId, idx) {
    var key = unlockKey(nodeId, idx);
    var all = lsObject(UNLOCK_KEY);
    var record = all[key] || memoryUnlocks[key];
    if (!record || typeof record !== 'object' || !record.canonicalUrl) return null;
    // Defensive: never render a stored URL that is not a valid Luogu record link.
    var parsed = L.parseLuoguLink(record.canonicalUrl, record.pid || '');
    if (!parsed.ok) return null;
    record.tier = ['online', 'list', 'manual'].indexOf(record.tier) !== -1 ? record.tier : 'manual';
    return record;
  }
  function putUnlock(nodeId, idx, record) {
    var key = unlockKey(nodeId, idx);
    // Always remember in memory first: if localStorage is unavailable or
    // full, the unlock must not silently vanish on the next render.
    memoryUnlocks[key] = record;
    var all = lsObject(UNLOCK_KEY);
    // Prune stale entries so per-run unlock keys cannot grow forever.
    var cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
    var keys = Object.keys(all).filter(function (k) {
      var t = Date.parse(all[k] && all[k].at || '');
      return !isNaN(t) && t >= cutoff;
    }).sort(function (a, b) {
      return Date.parse(all[b].at || '') - Date.parse(all[a].at || '');
    }).slice(0, 500);
    var pruned = {};
    keys.forEach(function (k) { pruned[k] = all[k]; });
    pruned[key] = record;
    lsSet(UNLOCK_KEY, pruned);
  }
  function removeUnlock(nodeId, idx) {
    var key = unlockKey(nodeId, idx);
    delete memoryUnlocks[key];
    var all = lsObject(UNLOCK_KEY);
    delete all[key];
    lsSet(UNLOCK_KEY, all);
  }

  /* ---------------- Story flow ---------------- */

  function normalizeRun(raw) {
    var r = (raw && typeof raw === 'object') ? raw : {};
    return {
      runNonce: (typeof r.runNonce === 'string' && r.runNonce) ? r.runNonce : L.makeNonce(),
      nodeNonces: (r.nodeNonces && typeof r.nodeNonces === 'object') ? r.nodeNonces : {},
      assignments: (r.assignments && typeof r.assignments === 'object') ? r.assignments : {},
      snapshots: Array.isArray(r.snapshots) ? r.snapshots : []
    };
  }

  function startStory(storyId, resume) {
    var story = findStory(storyId);
    if (!story || !story.nodes) return;

    var restored = resume ? savedRunFor(storyId) : null;
    if (restored && restored.run && restored.view && story.nodes[restored.view.nodeId]) {
      run = normalizeRun(restored.run);
      view = {
        story: story,
        nodeId: restored.view.nodeId,
        affection: (typeof restored.view.affection === 'number' && isFinite(restored.view.affection))
          ? restored.view.affection : 0,
        historyNodeIds: Array.isArray(restored.view.historyNodeIds)
          ? restored.view.historyNodeIds.filter(function (x) { return typeof x === 'string'; })
          : [restored.view.nodeId],
        pathChoices: Array.isArray(restored.view.pathChoices)
          ? restored.view.pathChoices.filter(function (x) { return typeof x === 'string'; })
          : []
      };
    } else {
      clearSavedRun();
      run = {
        runNonce: L.makeNonce(),
        nodeNonces: {},
        assignments: {},
        snapshots: []
      };
      view = {
        story: story,
        nodeId: story.start,
        affection: 0,
        historyNodeIds: [story.start],
        pathChoices: []
      };
    }

    $('player-section').classList.remove('hidden');
    $('ending-area').innerHTML = '';
    $('backlog-panel').classList.add('hidden');
    saveRun();
    renderNode();
    $('player-section').scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
  }

  function currentNode() {
    if (!view || !view.story || !view.story.nodes) return undefined;
    return view.story.nodes[view.nodeId];
  }

  function advance(nextId, choice) {
    if (!view || !run) return;
    run.snapshots.push({
      nodeId: view.nodeId,
      affection: view.affection,
      choiceLabel: choice ? choice.label : null,
      historyLength: view.historyNodeIds.length,
      pathLength: view.pathChoices.length
    });
    if (choice) {
      view.affection += choice.affection || 0;
      view.pathChoices.push(choice.label);
    }
    view.nodeId = nextId;
    view.historyNodeIds.push(nextId);
    saveRun();
    renderNode();
  }

  function goBack() {
    if (!view || !run || !run.snapshots.length) return;
    var snap = run.snapshots.pop();
    view.nodeId = snap.nodeId;
    view.affection = snap.affection;
    view.historyNodeIds = view.historyNodeIds.slice(0, snap.historyLength);
    view.pathChoices = view.pathChoices.slice(0, snap.pathLength);
    saveRun();
    renderNode();
  }

  function getAssignment(nodeId, count) {
    var effectiveCount = Math.min(count, POOL.length);
    var existing = run.assignments[nodeId];
    var valid = existing && Array.isArray(existing.pids) &&
      existing.pids.length === effectiveCount &&
      existing.pids.every(function (pid) { return !!poolByPid[pid]; }) &&
      (new Set(existing.pids)).size === effectiveCount &&
      !isNaN(Date.parse(existing.assignedAt || ''));
    if (!valid) {
      // Missing, stale (pool changed), or corrupt: draw a fresh assignment
      // for this run/node. This only happens before the player has been
      // shown a usable assignment for the node.
      var picked = L.assignProblems(POOL, effectiveCount);
      if (!run.nodeNonces[nodeId]) run.nodeNonces[nodeId] = L.makeNonce();
      run.assignments[nodeId] = {
        pids: picked.map(function (p) { return p.pid; }),
        assignedAt: new Date().toISOString()
      };
      saveRun();
    }
    return run.assignments[nodeId];
  }

  /* ---------------- Rendering a node ---------------- */

  function renderNode() {
    if (!view) return;
    var story = view.story;
    var node = currentNode();
    if (!node) {
      if (typeTimer) { clearInterval(typeTimer); typeTimer = null; }
      typing = false;
      $('player-story-title').textContent = story.title || '导入作品';
      $('player-node-title').textContent = '剧情节点丢失';
      $('speaker-label').textContent = '旁白';
      var lostBox = $('dialogue-text');
      lostBox.textContent = '（导入提示：这个剧情节点不存在或已被删除。请返回书架重新开始，或重新导入源文件。）';
      lostBox.classList.remove('caret');
      $('dialogue-hint').textContent = '';
      $('btn-next').classList.add('hidden');
      $('choices-wrap').classList.add('hidden');
      $('choices-list').innerHTML = '';
      return;
    }

    var stage = $('stage');
    var theme = sanitizeTheme(story.theme);
    stage.querySelector('.stage-bg').className = 'stage-bg stage-' + theme;
    $('stage-decor').textContent = theme === 'rain' ? '🌧️' : (theme === 'stars' ? '✨' : '💌');

    $('player-story-title').textContent = story.title;
    $('player-node-title').textContent = node.type === 'ending'
      ? node.endingTitle
      : ('「' + story.title + '」· ' + (speakerLabel(node) === '旁白' ? '叙事' : speakerLabel(node)));
    $('affection-count').textContent = view.affection;

    // Actors
    var heroine = (story.characters && story.characters.heroine) ||
      { name: '主角', initial: '主', color: '#e58bb1' };
    var hero = (story.characters && story.characters.hero) ||
      { name: '另一主角', initial: '角', color: '#6f9fd8' };
    setActor('actor-heroine', heroine, node.speaker === heroine.name);
    setActor('actor-hero', hero, node.speaker === hero.name);
    $('actor-heroine').classList.toggle('dim', node.speaker === hero.name);
    $('actor-hero').classList.toggle('dim', node.speaker === heroine.name);

    $('speaker-label').textContent = node.speaker || '旁白';
    fullText = node.text == null ? '' : String(node.text);
    startTypewriter();

    var isChoice = node.type === 'choice';
    var isEnding = node.type === 'ending';
    $('dialogue-hint').textContent = isChoice
      ? '请先解锁并选择下方选项 ▾'
      : (isEnding ? '结局 · 在下方查看' : '点击对话框或「下一步」继续 ▾');
    $('btn-next').classList.toggle('hidden', isChoice || isEnding);
    $('btn-back').disabled = !run || !run.snapshots.length;

    if (isChoice) {
      renderChoices(node);
    } else {
      $('choices-wrap').classList.add('hidden');
      $('choices-list').innerHTML = '';
    }

    if (isEnding) finishEnding(node);
    renderBacklog();
  }

  function speakerLabel(node) { return node.speaker || '旁白'; }

  function setActor(id, character, speaking) {
    var el = $(id);
    if (!el || !character) return;
    el.querySelector('.face').textContent = character.initial || '角';
    el.querySelector('.face').style.background =
      /^#[0-9a-f]{6}$/i.test(character.color || '') ? character.color : '#9b8aa5';
    el.querySelector('.name').textContent = (character.name || '角色') + (speaking ? ' 💬' : '');
  }

  function startTypewriter() {
    var box = $('dialogue-text');
    if (typeTimer) { clearInterval(typeTimer); typeTimer = null; }
    typing = true;
    if (reducedMotion()) {
      box.textContent = fullText;
      box.classList.remove('caret');
      typing = false;
      return;
    }
    box.textContent = '';
    box.classList.add('caret');
    var chars = Array.from(fullText);
    var i = 0;
    typeTimer = setInterval(function () {
      i += 1;
      box.textContent = chars.slice(0, i).join('');
      if (i >= chars.length) {
        clearInterval(typeTimer); typeTimer = null;
        typing = false;
        box.classList.remove('caret');
      }
    }, 16);
  }

  function completeTypewriter() {
    if (!typing) return false;
    if (typeTimer) { clearInterval(typeTimer); typeTimer = null; }
    $('dialogue-text').textContent = fullText;
    $('dialogue-text').classList.remove('caret');
    typing = false;
    return true;
  }

  function renderBacklog() {
    var panel = $('backlog-panel');
    if (!view) return;
    var html = '<h4>回顾本篇剧情</h4>';
    var history = view.historyNodeIds;
    if (history.length > 200) {
      html += '<div class="backlog-item">（仅显示最近 200 条，共 ' + history.length + ' 条。）</div>';
      history = history.slice(-200);
    }
    history.forEach(function (nodeId) {
      var node = view.story.nodes[nodeId];
      if (!node) return;
      html += '<div class="backlog-item"><span class="who">' + esc(node.speaker || '旁白') +
        '：</span>' + esc(node.text || '') + '</div>';
    });
    if (view.pathChoices.length) {
      html += '<div class="backlog-item"><span class="who">已走过的选项：</span>' +
        esc(view.pathChoices.join(' ／ ')) + '</div>';
    }
    panel.innerHTML = html;
  }

  /* ---------------- Choices + Luogu gating ---------------- */

  function tierBadge(tier) {
    if (tier === 'online') return '<span class="verif-badge verif-online">已在线核验 Accepted</span>';
    if (tier === 'list') return '<span class="verif-badge verif-manual">列表链接核验</span>';
    return '<span class="verif-badge verif-manual">格式核验 · 人工确认</span>';
  }

  function renderChoices(node) {
    var capturedNodeId = view.nodeId;
    var wrap = $('choices-wrap');
    var list = $('choices-list');
    wrap.classList.remove('hidden');
    list.innerHTML = '';

    var assignment = getAssignment(view.nodeId, node.choices.length);
    var when = new Date(assignment.assignedAt).toLocaleString('zh-CN');
    var cryptoNote = (L.hasCryptoRng && !L.hasCryptoRng())
      ? ' ⚠️ 当前浏览器没有密码学随机源，本组使用兼容回退随机，建议在 https 站点或现代浏览器中游玩。'
      : '';
    $('choices-head').innerHTML =
      '<p class="choices-title">选择下一步（每个选项都已随机绑定一道洛谷题）</p>' +
      '<p class="random-note">🎲 本组题目已于 <code>' + esc(when) + '</code> 从 ' +
      POOL.length + ' 道入门题中随机抽取（密码学随机源，不重复），在本篇重进此节点前不会更换，也不能自选或换题；重新开始本篇会重新抽取。未解锁的选项不可选。' + cryptoNote + '</p>';

    node.choices.forEach(function (choice, idx) {
      var pid = assignment.pids[idx] || POOL[idx % POOL.length].pid;
      var problem = poolByPid[pid] || {
        pid: pid, title: '题目数据缺失', level: '', url: 'https://www.luogu.com.cn/'
      };
      var unlock = getUnlock(view.nodeId, idx);
      var card = document.createElement('div');
      card.className = 'choice-card ' + (unlock ? 'unlocked' : 'locked');

      var main = '<button type="button" class="choice-main" data-choice-idx="' + idx + '"' +
        (unlock ? '' : ' disabled aria-disabled="true"') + '>' +
        '<span>' + (unlock ? '💗 ' : '🔒 ') + esc(choice.label) + '</span>' +
        (choice.sub ? '<span class="sub">' + esc(choice.sub) + '</span>' : '') +
        '</button>';

      if (!unlock) {
        card.innerHTML = main +
          '<div class="lock-panel">' +
            '<div>🔒 未解锁 · 随机题目：<span class="prob">' + esc(pid) + '《' + esc(problem.title) + '》</span>（' + esc(problem.level) + '） ' +
              '<a href="' + esc(problem.url) + '" target="_blank" rel="noopener noreferrer">去洛谷做这道题 ↗</a></div>' +
            '<div class="lock-form">' +
              '<input type="url" inputmode="url" autocomplete="off" spellcheck="false" ' +
                'aria-label="粘贴本题的洛谷通过记录链接" placeholder="粘贴本题的洛谷通过（Accepted）记录链接" data-url-input="' + idx + '">' +
              '<button type="button" class="btn btn-primary btn-small" data-verify="' + idx + '">验证并解锁</button>' +
            '</div>' +
            '<label class="confirm-line"><input type="checkbox" data-confirm="' + idx + '">' +
              '<span>我确认：上面粘贴的链接真实存在，且对应 <strong>' + esc(pid) + '</strong> 的通过（Accepted）测试记录。</span></label>' +
            '<p class="example-url">单条记录链接示例：<code>https://www.luogu.com.cn/record/123456789</code></p>' +
            '<p class="msg" data-msg="' + idx + '" aria-live="polite"></p>' +
          '</div>';
      } else {
        card.innerHTML = main +
          '<div class="lock-panel">' +
            '<div class="unlocked-note">✓ 已解锁 · 随机题目 ' + esc(pid) + '《' + esc(problem.title) + '》' + tierBadge(unlock.tier) + '</div>' +
            '<div>解锁记录：<a href="' + esc(unlock.canonicalUrl) + '" target="_blank" rel="noopener noreferrer">打开这条洛谷记录 ↗</a>' +
              '（' + esc(new Date(unlock.at).toLocaleString('zh-CN')) + '） ' +
              '<button type="button" class="btn btn-ghost btn-small" data-remove-unlock="' + idx + '">移除解锁</button></div>' +
          '</div>';
      }
      list.appendChild(card);
    });

    // Wire events
    list.querySelectorAll('[data-choice-idx]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var idx = Number(btn.getAttribute('data-choice-idx'));
        // Defense in depth: re-check the lock at click time. No code path
        // advances through a choice without this check.
        if (!view || view.nodeId !== capturedNodeId) return;
        if (!getUnlock(capturedNodeId, idx)) return;
        advance(node.choices[idx].next, node.choices[idx]);
      });
    });
    list.querySelectorAll('[data-verify]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        handleVerify(node, Number(btn.getAttribute('data-verify')));
      });
    });
    list.querySelectorAll('[data-remove-unlock]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        removeUnlock(capturedNodeId, Number(btn.getAttribute('data-remove-unlock')));
        if (view && view.nodeId === capturedNodeId) renderChoices(node);
      });
    });
    list.querySelectorAll('[data-url-input]').forEach(function (input) {
      input.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          handleVerify(node, Number(input.getAttribute('data-url-input')));
        }
      });
    });
  }

  function setMsg(idx, text, kind) {
    var msg = document.querySelector('[data-msg="' + idx + '"]');
    if (!msg) return;
    msg.textContent = text;
    msg.className = 'msg ' + (kind || 'info');
  }

  function doUnlock(nodeId, node, idx, parsed, tier) {
    var assignment = getAssignment(nodeId, node.choices.length);
    putUnlock(nodeId, idx, {
      pid: assignment.pids[idx] || POOL[idx % POOL.length].pid,
      canonicalUrl: parsed.canonicalUrl,
      tier: tier,
      at: new Date().toISOString()
    });
    if (view && view.nodeId === nodeId && currentNode() === node) {
      renderChoices(node);
    }
  }

  function tryOnlineVerify(recordId, expectedPid) {
    if (typeof fetch !== 'function') {
      return Promise.resolve({ outcome: 'unknown' });
    }
    var controller = null;
    var timer = null;
    var options = { credentials: 'omit' };
    if (typeof AbortController !== 'undefined') {
      controller = new AbortController();
      options.signal = controller.signal;
      timer = setTimeout(function () { controller.abort(); }, 8000);
    }
    return fetch('https://www.luogu.com.cn/record/' + recordId + '?_contentOnly=1', options)
      .then(function (res) {
        if (!res.ok) {
          if (timer) clearTimeout(timer);
          return { outcome: 'unknown' };
        }
        // Keep the abort timer armed while the body streams in.
        return res.text().then(function (text) {
          if (timer) clearTimeout(timer);
          var data = L.extractRecordData(text);
          var evaluated = L.evaluateRecordData(data, expectedPid);
          if (evaluated.verdict === 'verified' || evaluated.verdict === 'verified-no-pid') {
            return { outcome: 'verified', message: evaluated.message };
          }
          if (evaluated.verdict === 'mismatch' || evaluated.verdict === 'not-accepted') {
            return { outcome: evaluated.verdict, message: evaluated.message };
          }
          return { outcome: 'unknown' };
        }).catch(function () {
          if (timer) clearTimeout(timer);
          return { outcome: 'unknown' };
        });
      })
      .catch(function () {
        if (timer) clearTimeout(timer);
        // Cross-origin / login / network: the record data could not be read from here.
        return { outcome: 'unknown' };
      });
  }

  function handleVerify(node, idx) {
    if (!view || !run) return;
    var startNodeId = view.nodeId;
    var startRunNonce = run.runNonce;
    var assignment = getAssignment(startNodeId, node.choices.length);
    var pid = assignment.pids[idx];
    var input = document.querySelector('[data-url-input="' + idx + '"]');
    var confirmBox = document.querySelector('[data-confirm="' + idx + '"]');
    if (!input) return;

    var parsed = L.parseLuoguLink(input.value, pid);
    if (!parsed.ok) {
      setMsg(idx, parsed.error, 'err');
      input.focus();
      return;
    }

    if (parsed.kind === 'list') {
      if (!confirmBox.checked) {
        setMsg(idx, '题目与 status=12 已确认。请勾选上方确认（列表中包含你的 Accepted 记录）后再验证。', 'info');
        return;
      }
      doUnlock(startNodeId, node, idx, parsed, 'list');
      return;
    }

    setMsg(idx, '正在核验这条记录……（尝试读取洛谷评测页；若浏览器阻止跨域读取，会转入人工确认）', 'info');
    tryOnlineVerify(parsed.recordId, pid).then(function (result) {
      // The player may have navigated away while verification was in
      // flight; never unlock a node/run other than the one started with.
      if (!view || !run || view.nodeId !== startNodeId || run.runNonce !== startRunNonce) return;
      if (result.outcome === 'verified') {
        doUnlock(startNodeId, node, idx, parsed, 'online');
      } else if (result.outcome === 'mismatch' || result.outcome === 'not-accepted') {
        setMsg(idx, '未解锁：' + result.message, 'err');
      } else if (!confirmBox.checked) {
        setMsg(idx, '未能在线读取该记录（洛谷可能因跨域或登录限制拒绝了本站读取）。请确认链接真实后，勾选上方确认，再点击「验证并解锁」；若记录显示非 Accepted 或题目不符，本站不会解锁。', 'info');
      } else {
        doUnlock(startNodeId, node, idx, parsed, 'manual');
      }
    });
  }

  /* ---------------- Ending ---------------- */

  function finishEnding(node) {
    var story = view.story;
    var all = lsObject(ENDINGS_KEY);
    var list = Array.isArray(all[story.id]) ? all[story.id] : [];
    if (list.indexOf(node.endingTitle) === -1) {
      list.push(node.endingTitle);
      all[story.id] = list;
      lsSet(ENDINGS_KEY, all);
    }
    var pathChoices = view.pathChoices.slice();
    var historyNodeIds = view.historyNodeIds.slice();

    // Ending reached: the run is complete. A replay gets fresh random problems.
    run = null;
    clearSavedRun();
    renderShelf();

    var area = $('ending-area');
    area.innerHTML =
      '<div class="ending-panel">' +
        '<h4>🎉 ' + esc(node.endingTitle) + '</h4>' +
        '<p>好感度合计：💗 ' + view.affection + ' · 已收集结局 ' + list.length + ' / ' + endingsTotalFor(story) + '</p>' +
        (pathChoices.length
          ? '<ul class="path-list">' + pathChoices.map(function (c) { return '<li>' + esc(c) + '</li>'; }).join('') + '</ul>'
          : '') +
        '<p style="margin:12px 0 0"><button type="button" class="btn btn-primary" id="btn-replay">再玩一次（重新随机抽题）</button> ' +
        '<button type="button" class="btn btn-ghost" id="btn-to-shelf">返回书架</button> ' +
        '<a class="btn btn-ghost" href="#catalog">看站外原作导览</a></p>' +
      '</div>';
    $('btn-replay').addEventListener('click', function () { startStory(story.id, false); });
    $('btn-to-shelf').addEventListener('click', function () {
      $('play').scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth' });
    });
    $('btn-back').disabled = true;
    void historyNodeIds;
  }

  /* ---------------- Import port ---------------- */

  var pendingImport = null;

  function readFileText(file) {
    if (file && typeof file.text === 'function') return file.text();
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(String(reader.result || '')); };
      reader.onerror = function () { reject(new Error('读取文件失败。')); };
      reader.readAsText(file);
    });
  }

  function readFilesText(fileList) {
    var files = Array.prototype.slice.call(fileList || []);
    return Promise.all(files.map(function (f) { return readFileText(f); })).then(function (texts) {
      return texts.join('\n\n');
    });
  }

  function selectedFiles() {
    var input = $('import-file');
    return input && input.files ? Array.prototype.slice.call(input.files) : [];
  }

  function filesLabel(files) {
    if (!files.length) return '';
    if (files.length === 1) return files[0].name;
    return files[0].name + ' 等 ' + files.length + ' 个文件';
  }

  function setImportMessage(text, kind) {
    var el = $('import-msg');
    if (!el) return;
    el.textContent = text || '';
    el.className = 'msg ' + (kind || 'info');
  }

  function renderImportReport(result) {
    var report = $('import-report');
    if (!report) return;
    report.classList.remove('hidden');
    $('import-report-title').textContent =
      '已解析：' + result.story.title + '（' + result.formatLabel + '）';
    $('import-report-stats').textContent =
      '节点 ' + result.stats.nodes + ' 个 · 选项节点 ' + result.stats.choiceNodes +
      ' 个（共 ' + result.stats.choiceOptions + ' 个选项，全部已自动加入洛谷锁） · 结局 ' +
      result.stats.endings + ' 个';
    var list = $('import-report-warnings');
    list.innerHTML = '';
    (result.warnings || []).forEach(function (w) {
      var li = document.createElement('li');
      li.textContent = w;
      list.appendChild(li);
    });
    $('import-report-warnings-wrap').classList.toggle('hidden', !(result.warnings || []).length);
    setImportMessage('预览无误后加入书架：作品只保存在本机浏览器，可随时在书架卡片上删除或导出备份。', 'info');
  }

  function handleImportText(text, filename) {
    var format = ($('import-format') && $('import-format').value) || 'auto';
    pendingImport = null;
    if (!window.VnImporters) {
      setImportMessage('导入器未能加载，请刷新页面后重试。', 'err');
      return;
    }
    try {
      var result = window.VnImporters.parseImport(format, text, filename);
      pendingImport = result;
      renderImportReport(result);
    } catch (e) {
      var report = $('import-report');
      if (report) report.classList.add('hidden');
      setImportMessage('导入失败：' + (e && e.message ? e.message : '未知错误'), 'err');
    }
  }

  function addPendingImport(playNow) {
    if (!pendingImport) {
      setImportMessage('请先选择文件或粘贴文本并点击「解析预览」。', 'err');
      return;
    }
    var story = JSON.parse(JSON.stringify(pendingImport.story));
    var existing = {};
    allStories().forEach(function (s) { existing[s.id] = 1; });
    var baseId = story.id || 'imported-story';
    var id = baseId;
    var n = 2;
    while (existing[id]) { id = baseId + '-' + n; n += 1; }
    story.id = id;
    var list = getImportedStories();
    list.push(story);
    if (!persistImported(list)) {
      setImportMessage('保存失败：浏览器本地存储空间不足。请先在书架上导出并删除一些已导入作品，或清理浏览器存储后重试。', 'err');
      return;
    }
    pendingImport = null;
    $('import-report').classList.add('hidden');
    renderShelf();
    setImportMessage('已导入「' + story.title + '」，出现在上方书架中，所有选项已自动加入洛谷锁。', 'ok');
    if (playNow) {
      startStory(story.id, false);
    } else {
      $('play').scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth' });
    }
  }

  function wireImportPort() {
    var fileInput = $('import-file');
    var textArea = $('import-text');
    var parseBtn = $('btn-import-parse');
    if (!fileInput || !parseBtn) return;

    fileInput.addEventListener('change', function () {
      var files = selectedFiles();
      if (!files.length) return;
      $('import-filename').textContent = filesLabel(files);
      readFilesText(files).then(function (text) {
        if (textArea) textArea.value = text;
        handleImportText(text, files[0].name);
      }).catch(function () {
        setImportMessage('读取文件失败，请换一种打开方式或改为粘贴文本。', 'err');
      });
    });

    parseBtn.addEventListener('click', function () {
      var files = selectedFiles();
      var text = textArea ? textArea.value : '';
      if (text && text.trim()) {
        handleImportText(text, files.length ? files[0].name : 'pasted-import.txt');
        return;
      }
      if (files.length) {
        readFilesText(files).then(function (t) { handleImportText(t, files[0].name); })
          .catch(function () { setImportMessage('读取文件失败，请改为粘贴文本。', 'err'); });
        return;
      }
      setImportMessage('请先选择脚本文件（可多选），或把脚本文本粘贴到下方文本框。', 'err');
    });

    var zone = $('import-dropzone');
    if (zone) {
      ['dragenter', 'dragover'].forEach(function (name) {
        zone.addEventListener(name, function (ev) {
          ev.preventDefault();
          zone.classList.add('drag-over');
        });
      });
      ['dragleave', 'drop'].forEach(function (name) {
        zone.addEventListener(name, function (ev) {
          ev.preventDefault();
          zone.classList.remove('drag-over');
        });
      });
      zone.addEventListener('drop', function (ev) {
        var files = ev.dataTransfer && ev.dataTransfer.files
          ? Array.prototype.slice.call(ev.dataTransfer.files) : [];
        if (!files.length) return;
        $('import-filename').textContent = filesLabel(files);
        readFilesText(files).then(function (text) {
          if (textArea) textArea.value = text;
          handleImportText(text, files[0].name);
        }).catch(function () {
          setImportMessage('读取文件失败，请改为粘贴文本。', 'err');
        });
      });
    }

    document.querySelectorAll('[data-sample]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var url = btn.getAttribute('data-sample');
        var name = btn.getAttribute('data-sample-name') || 'sample.txt';
        if (typeof fetch !== 'function') {
          setImportMessage('当前浏览器不支持 fetch 加载示例，请点示例的下载链接保存后，再用文件选择导入。', 'err');
          return;
        }
        fetch(url).then(function (res) {
          if (!res.ok) throw new Error('sample not found');
          return res.text();
        }).then(function (text) {
          if (textArea) textArea.value = text;
          handleImportText(text, name);
        }).catch(function () {
          setImportMessage('示例文件加载失败（本地 file:// 打开时 fetch 会被浏览器拦截）。请改用页面预览地址打开本站，或点示例的下载链接保存后，再用上方文件选择导入。', 'err');
        });
      });
    });

    var addPlay = $('btn-import-add-play');
    var addShelf = $('btn-import-add-shelf');
    if (addPlay) addPlay.addEventListener('click', function () { addPendingImport(true); });
    if (addShelf) addShelf.addEventListener('click', function () { addPendingImport(false); });
  }

  /* ---------------- Global wiring ---------------- */

  function init() {
    renderShelf();
    renderCatalog();
    wireImportPort();

    $('dialogue-box').addEventListener('click', function () {
      if (!view) return;
      if (completeTypewriter()) return;
      var node = currentNode();
      if (node && !node.type && node.next) advance(node.next, null);
    });
    document.addEventListener('keydown', function (ev) {
      if (!view) return;
      // Never hijack keys from interactive controls: pressing Space/Enter
      // on a button/link/input must trigger only that control, not also
      // advance the dialogue (double-advance bug).
      var t = ev.target;
      if (t && /INPUT|TEXTAREA|SELECT|BUTTON/.test(t.tagName || '')) return;
      if (t && t.closest && t.closest('a,button,input,textarea,select,[contenteditable="true"]')) return;
      if (ev.key === ' ' || ev.key === 'Enter') {
        if (completeTypewriter()) { ev.preventDefault(); return; }
        var node = currentNode();
        if (node && !node.type && node.next) { ev.preventDefault(); advance(node.next, null); }
      }
    });
    $('btn-next').addEventListener('click', function () {
      if (!view) return;
      if (completeTypewriter()) return;
      var node = currentNode();
      if (node && !node.type && node.next) advance(node.next, null);
    });
    $('btn-back').addEventListener('click', goBack);
    $('btn-backlog').addEventListener('click', function () {
      renderBacklog();
      $('backlog-panel').classList.toggle('hidden');
    });
    $('btn-restart').addEventListener('click', function () {
      if (!view) return;
      if (window.confirm('重新开始本篇？本篇的随机题目与解锁记录将重新抽取，已收集的结局保留。')) {
        startStory(view.story.id, false);
      }
    });
    $('btn-exit').addEventListener('click', function () {
      $('play').scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth' });
      renderShelf();
    });
    $('btn-clear-unlocks').addEventListener('click', function () {
      var all = lsObject(UNLOCK_KEY);
      var seen = {};
      Object.keys(all).forEach(function (k) { seen[k] = 1; });
      Object.keys(memoryUnlocks).forEach(function (k) { seen[k] = 1; });
      var n = Object.keys(seen).length;
      memoryUnlocks = {};
      lsSet(UNLOCK_KEY, {});
      var msg = $('clear-unlocks-msg');
      msg.textContent = n
        ? '已清除本机保存的 ' + n + ' 条选项解锁记录。已收集的结局不会被清除。'
        : '本机目前没有保存的解锁记录。';
      if (view && currentNode() && currentNode().type === 'choice') renderChoices(currentNode());
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
