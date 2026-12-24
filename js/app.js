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
  function reducedMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  var view = null;   // {story, nodeId, affection, historyNodeIds, pathChoices}
  var run = null;    // {runNonce, nodeNonces, assignments, snapshots} (persisted in sessionStorage)
  var typeTimer = null;
  var typing = false;
  var fullText = '';

  /* ---------------- Shelf & catalog rendering ---------------- */

  function endingsFor(storyId) {
    var all = lsGet(ENDINGS_KEY, {});
    return Array.isArray(all[storyId]) ? all[storyId] : [];
  }

  function savedRunFor(storyId) {
    try {
      var raw = window.sessionStorage.getItem(RUN_KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      return data && data.view && data.view.storyId === storyId ? data : null;
    } catch (e) { return null; }
  }

  function renderShelf() {
    var grid = $('story-grid');
    grid.innerHTML = '';
    window.STORIES.forEach(function (story) {
      var got = endingsFor(story.id).length;
      var saved = savedRunFor(story.id);
      var card = document.createElement('article');
      card.className = 'card';
      card.innerHTML =
        '<div class="cover theme-' + esc(story.theme) + '">' +
          '<span class="cover-sub">站内可玩 · 无需下载</span>' +
          '<span class="cover-title">' + esc(story.title) + '</span>' +
        '</div>' +
        '<div class="card-body">' +
          '<p class="tagline">' + esc(story.tagline) + '</p>' +
          '<div class="meta">' + esc(story.cast) + ' · ' + esc(story.minutes) + '</div>' +
          '<div class="meta">结局收集：' + got + ' / ' + story.endingsTotal + '</div>' +
          '<div class="badges">' + story.badges.map(function (b) {
            return '<span class="badge">' + esc(b) + '</span>';
          }).join('') + '</div>' +
          '<div class="card-actions">' +
            '<button type="button" class="btn btn-primary" data-start="' + esc(story.id) + '">开始游玩</button>' +
            (saved ? '<button type="button" class="btn btn-ghost" data-continue="' + esc(story.id) + '">继续游玩</button>' : '') +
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
          '<div class="card-actions">' +
            '<a class="btn btn-primary" href="' + esc(work.url) + '" target="_blank" rel="noopener noreferrer">去官方页游玩 ↗</a>' +
          '</div>' +
        '</div>';
      grid.appendChild(card);
    });
  }

  /* ---------------- Run persistence ---------------- */

  function saveRun() {
    if (!view || !run) return;
    try {
      window.sessionStorage.setItem(RUN_KEY, JSON.stringify({
        view: {
          storyId: view.story.id, nodeId: view.nodeId, affection: view.affection,
          historyNodeIds: view.historyNodeIds, pathChoices: view.pathChoices
        },
        run: run
      }));
    } catch (e) { /* storage unavailable: play still works in-memory */ }
  }

  function clearSavedRun() {
    try { window.sessionStorage.removeItem(RUN_KEY); } catch (e) { /* ignore */ }
  }

  function unlockKey(nodeId, idx) {
    return (run ? run.runNonce : 'ended') + ':' + nodeId + ':' + idx;
  }
  function getUnlock(nodeId, idx) {
    var all = lsGet(UNLOCK_KEY, {});
    return all[unlockKey(nodeId, idx)] || null;
  }
  function putUnlock(nodeId, idx, record) {
    var all = lsGet(UNLOCK_KEY, {});
    all[unlockKey(nodeId, idx)] = record;
    lsSet(UNLOCK_KEY, all);
  }
  function removeUnlock(nodeId, idx) {
    var all = lsGet(UNLOCK_KEY, {});
    delete all[unlockKey(nodeId, idx)];
    lsSet(UNLOCK_KEY, all);
  }

  /* ---------------- Story flow ---------------- */

  function startStory(storyId, resume) {
    var story = window.STORIES.find(function (s) { return s.id === storyId; });
    if (!story) return;

    var restored = resume ? savedRunFor(storyId) : null;
    if (restored && restored.run) {
      run = restored.run;
      view = {
        story: story,
        nodeId: restored.view.nodeId,
        affection: restored.view.affection || 0,
        historyNodeIds: restored.view.historyNodeIds || [],
        pathChoices: restored.view.pathChoices || []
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
    if (!run.assignments[nodeId]) {
      var picked = L.assignProblems(POOL, count);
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
    if (!node) return;

    var stage = $('stage');
    var theme = story.theme;
    stage.querySelector('.stage-bg').className = 'stage-bg stage-' + theme;
    $('stage-decor').textContent = theme === 'rain' ? '🌧️' : (theme === 'stars' ? '✨' : '💌');

    $('player-story-title').textContent = story.title;
    $('player-node-title').textContent = node.type === 'ending'
      ? node.endingTitle
      : ('「' + story.title + '」· ' + (speakerLabel(node) === '旁白' ? '叙事' : speakerLabel(node)));
    $('affection-count').textContent = view.affection;

    // Actors
    var heroine = story.characters.heroine;
    var hero = story.characters.hero;
    setActor('actor-heroine', heroine, node.speaker === heroine.name);
    setActor('actor-hero', hero, node.speaker === hero.name);
    $('actor-heroine').classList.toggle('dim', node.speaker === hero.name);
    $('actor-hero').classList.toggle('dim', node.speaker === heroine.name);

    $('speaker-label').textContent = node.speaker || '旁白';
    fullText = node.text || '';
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
    el.querySelector('.face').textContent = character.initial;
    el.querySelector('.face').style.background = character.color;
    el.querySelector('.name').textContent = character.name + (speaking ? ' 💬' : '');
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
    var i = 0;
    typeTimer = setInterval(function () {
      i += 1;
      box.textContent = fullText.slice(0, i);
      if (i >= fullText.length) {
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
    view.historyNodeIds.forEach(function (nodeId) {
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
    var wrap = $('choices-wrap');
    var list = $('choices-list');
    wrap.classList.remove('hidden');
    list.innerHTML = '';

    var assignment = getAssignment(view.nodeId, node.choices.length);
    var when = new Date(assignment.assignedAt).toLocaleString('zh-CN');
    $('choices-head').innerHTML =
      '<p class="choices-title">选择下一步（每个选项都已随机绑定一道洛谷题）</p>' +
      '<p class="random-note">🎲 本组题目已于 <code>' + esc(when) + '</code> 从 ' +
      POOL.length + ' 道入门题中随机抽取（密码学随机源，不重复），在本篇重进此节点前不会更换，也不能自选或换题；重新开始本篇会重新抽取。未解锁的选项不可选。</p>';

    node.choices.forEach(function (choice, idx) {
      var pid = assignment.pids[idx];
      var problem = poolByPid[pid];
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
        removeUnlock(view.nodeId, Number(btn.getAttribute('data-remove-unlock')));
        renderChoices(node);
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

  function doUnlock(node, idx, parsed, tier) {
    var assignment = getAssignment(view.nodeId, node.choices.length);
    putUnlock(view.nodeId, idx, {
      pid: assignment.pids[idx],
      canonicalUrl: parsed.canonicalUrl,
      tier: tier,
      at: new Date().toISOString()
    });
    renderChoices(node);
  }

  function tryOnlineVerify(recordId, expectedPid) {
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
        if (timer) clearTimeout(timer);
        if (!res.ok) return { outcome: 'unknown' };
        return res.text().then(function (text) {
          var data = L.extractRecordData(text);
          var evaluated = L.evaluateRecordData(data, expectedPid);
          if (evaluated.verdict === 'verified' || evaluated.verdict === 'verified-no-pid') {
            return { outcome: 'verified', message: evaluated.message };
          }
          if (evaluated.verdict === 'mismatch' || evaluated.verdict === 'not-accepted') {
            return { outcome: evaluated.verdict, message: evaluated.message };
          }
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
    var assignment = getAssignment(view.nodeId, node.choices.length);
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
      doUnlock(node, idx, parsed, 'list');
      return;
    }

    setMsg(idx, '正在核验这条记录……（尝试读取洛谷评测页；若浏览器阻止跨域读取，会转入人工确认）', 'info');
    tryOnlineVerify(parsed.recordId, pid).then(function (result) {
      if (!view || !run) return;
      if (result.outcome === 'verified') {
        doUnlock(node, idx, parsed, 'online');
      } else if (result.outcome === 'mismatch' || result.outcome === 'not-accepted') {
        setMsg(idx, '未解锁：' + result.message, 'err');
      } else if (!confirmBox.checked) {
        setMsg(idx, '未能在线读取该记录（洛谷可能因跨域或登录限制拒绝了本站读取）。请确认链接真实后，勾选上方确认，再点击「验证并解锁」；若记录显示非 Accepted 或题目不符，本站不会解锁。', 'info');
      } else {
        doUnlock(node, idx, parsed, 'manual');
      }
    });
  }

  /* ---------------- Ending ---------------- */

  function finishEnding(node) {
    var story = view.story;
    var all = lsGet(ENDINGS_KEY, {});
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
        '<p>好感度合计：💗 ' + view.affection + ' · 已收集结局 ' + list.length + ' / ' + story.endingsTotal + '</p>' +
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

  /* ---------------- Global wiring ---------------- */

  function init() {
    renderShelf();
    renderCatalog();

    $('dialogue-box').addEventListener('click', function () {
      if (!view) return;
      if (completeTypewriter()) return;
      var node = currentNode();
      if (node && !node.type && node.next) advance(node.next, null);
    });
    document.addEventListener('keydown', function (ev) {
      if (!view || ev.target && /INPUT|TEXTAREA/.test(ev.target.tagName || '')) return;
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
      var all = lsGet(UNLOCK_KEY, {});
      var n = Object.keys(all).length;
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
