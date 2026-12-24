/*
 * Importers for common visual-novel script formats.
 *
 * Supported subsets (no code from any file is ever executed; all text is
 * sanitized to plain text):
 *   - json      Native story JSON (this site's format) or a generic
 *               {title, start, nodes} / scenes-array document.
 *   - twee      Twine Twee (.twee/.tw): :: Passage headers, [[links]].
 *               Passages with no outgoing links become endings.
 *   - renpy     Ren'Py (.rpy) subset: label blocks, say lines, menu:,
 *               jump/call/return. Python/$ statements and conditionals
 *               are stripped with warnings.
 *   - ink       Ink (.ink) subset: === knots ===, --- stitches ---,
 *               +/* choices with indented bodies, -> diverts, -> END.
 *   - text      Generic TXT script: `@label name` sections,
 *               `Name: text` dialogue, `选择：` blocks with `- label -> target`.
 *
 * Every formats' choices become ordinary engine choice nodes, so the
 * random-Luogu lock applies to imported options automatically.
 */
(function (global) {
  'use strict';

  var MAX_CHARS = 8000000;
  var MAX_NODES = 20000;
  var FORMAT_LABELS = {
    json: 'JSON',
    twee: 'Twine (Twee)',
    renpy: "Ren'Py (.rpy)",
    ink: 'Ink (.ink)',
    tyrano: 'TyranoScript (.ks)',
    text: '通用 TXT 脚本'
  };
  var PALETTE = ['#e58bb1', '#6f9fd8', '#b493e6', '#5fb4a5', '#e5989b', '#e8a94b'];
  var THEMES = ['rain', 'stars', 'post', 'ext'];
  var NARRATORS = ['', '旁白', 'narrator', 'narration', 'n'];

  function warn(ctx, message) {
    if (ctx.warnings.indexOf(message) === -1) ctx.warnings.push(message);
  }

  function decodeEntities(s) {
    return s.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z][a-zA-Z0-9]*);/g, function (whole, body) {
      if (body.charAt(0) === '#') {
        var code = body.charAt(1) === 'x' || body.charAt(1) === 'X'
          ? parseInt(body.slice(2), 16)
          : parseInt(body.slice(1), 10);
        if (isFinite(code) && code >= 0 && code <= 1114111) {
          try { return String.fromCodePoint(code); } catch (e) { return whole; }
        }
        return whole;
      }
      var named = {
        amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
        hellip: '…', mdash: '—', ndash: '–', lsquo: '‘', rsquo: '’',
        ldquo: '“', rdquo: '”', copy: '©'
      };
      var key = body.toLowerCase();
      return Object.prototype.hasOwnProperty.call(named, key) ? named[key] : whole;
    });
  }

  function stripHtml(input) {
    var s = String(input == null ? '' : input);
    s = s.replace(/<script[\s\S]*?<\/script\s*>/gi, ' ');
    s = s.replace(/<style[\s\S]*?<\/style\s*>/gi, ' ');
    s = s.replace(/<br\s*\/?>/gi, '\n');
    s = s.replace(/<\/(p|div|li|h[1-6]|tr|section|article)>/gi, '\n');
    s = s.replace(/<[^>]*>/g, ' ');
    s = decodeEntities(s);
    return s.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  function sanitizeText(input, maxLen) {
    var s = stripHtml(input).replace(/\s{3,}/g, function (m) {
      return m.indexOf('\n') !== -1 ? '\n\n' : ' ';
    });
    if (maxLen && s.length > maxLen) s = s.slice(0, maxLen);
    return s.trim();
  }

  function slugify(input) {
    var s = String(input == null ? '' : input).trim()
      .replace(/[\s"'`<>\[\]{}()|\\/:;*?#@$%^&+=~,!.]+/g, '-')
      .replace(/-+/g, '-').replace(/^-+|-+$/g, '');
    return s || 'node';
  }

  function fileBaseName(filename) {
    var name = String(filename || '').replace(/^.*[\\/]/, '');
    name = name.replace(/\.[^.]*$/, '');
    return sanitizeText(name, 80) || '导入作品';
  }

  function isDangerousId(id) {
    return id === '__proto__' || id === 'constructor' || id === 'prototype';
  }

  function isSafeNodeId(id) {
    return typeof id === 'string' && id.length >= 1 && id.length <= 80 &&
      !isDangerousId(id) &&
      /^[\w:\-.一-鿿぀-ヿ가-힯]+$/.test(id);
  }

  function Graph() {
    this.nodes = {};
    this.used = {};
    this.pendingCont = null;
  }
  Graph.prototype.uniqueId = function (base) {
    var b = sanitizeText(base, 80) || 'node';
    b = b.replace(/\s+/g, '-');
    if (isDangerousId(b)) b = 'node-' + b;
    var id = b;
    var n = 2;
    while (Object.prototype.hasOwnProperty.call(this.used, id)) {
      id = b + '_' + n;
      n += 1;
    }
    this.used[id] = 1;
    return id;
  };
  Graph.prototype.add = function (base, node) {
    var id = this.uniqueId(base);
    this.nodes[id] = node;
    return id;
  };
  Graph.prototype.reserveContinuation = function () {
    if (!this.pendingCont) this.pendingCont = this.uniqueId('cont');
    return this.pendingCont;
  };
  Graph.prototype.contReferenced = function () {
    if (!this.pendingCont) return false;
    var target = this.pendingCont;
    return Object.keys(this.nodes).some(function (id) {
      var n = this.nodes[id];
      if (!n) return false;
      if (n.next === target) return true;
      if (Array.isArray(n.choices)) {
        return n.choices.some(function (c) { return c.next === target; });
      }
      return false;
    }, this);
  };
  Graph.prototype.materializeContinuation = function (text, nextTarget) {
    if (!this.pendingCont) return null;
    var id = this.pendingCont;
    this.pendingCont = null;
    this.nodes[id] = {
      speaker: '旁白',
      text: text || '（导入提示：该分支在这里接续后文。）'
    };
    if (nextTarget) this.nodes[id].next = nextTarget;
    return id;
  };

  function linkNext(graph, fromId, toId) {
    var from = fromId && graph.nodes[fromId];
    if (from && !from.next && from.type !== 'choice' && from.type !== 'ending') {
      from.next = toId;
    }
  }

  /* ---------------- finalize: sanitize, resolve, validate ---------------- */

  function clampAffection(v) {
    var n = typeof v === 'number' && isFinite(v) ? Math.round(v) : 1;
    if (n < 0) n = 0;
    if (n > 5) n = 5;
    return n;
  }

  function sanitizeCharacter(raw, index) {
    var fallbackNames = ['主角', '另一主角'];
    var name = raw && typeof raw.name === 'string' ? sanitizeText(raw.name, 30) : '';
    if (!name) name = fallbackNames[index] || ('角色' + (index + 1));
    var firstChar = Array.from(name)[0] || '角';
    var initial = raw && typeof raw.initial === 'string' && sanitizeText(raw.initial, 4)
      ? Array.from(sanitizeText(raw.initial, 4))[0]
      : firstChar;
    var color = raw && typeof raw.color === 'string' && /^#[0-9a-f]{6}$/i.test(raw.color.trim())
      ? raw.color.trim()
      : PALETTE[index % PALETTE.length];
    return { name: name, initial: initial, color: color };
  }

  function finalizeStory(draft, ctx) {
    var rawNodes = (draft && draft.nodes && typeof draft.nodes === 'object') ? draft.nodes : {};
    var oldIds = Object.keys(rawNodes);
    if (!oldIds.length) throw new Error('文件中没有可用的剧情节点。');
    if (oldIds.length > MAX_NODES) {
      throw new Error('剧情节点过多（超过 ' + MAX_NODES + ' 个），请拆分文件后再导入。');
    }

    // Remap every node id to a safe id (also neutralizes __proto__ etc.).
    var idMap = Object.create(null);
    var usedNew = {};
    oldIds.forEach(function (oldId, i) {
      var base = isSafeNodeId(oldId) ? oldId : ('node_' + i);
      var nid = base;
      var n = 2;
      while (Object.prototype.hasOwnProperty.call(usedNew, nid)) {
        nid = base + '_' + n;
        n += 1;
      }
      usedNew[nid] = 1;
      idMap[oldId] = nid;
    });
    function mapTarget(target) {
      if (typeof target !== 'string' || !target.trim()) return null;
      var t = target.trim();
      return Object.prototype.hasOwnProperty.call(idMap, t) ? idMap[t] : t;
    }

    var nodes = {};
    oldIds.forEach(function (oldId) {
      var raw = rawNodes[oldId] || {};
      if (typeof raw.text === 'string' && raw.text.length > 5000) {
        warn(ctx, '部分节点的正文超过 5000 字，已截断（建议把长段落拆成多段）。');
      }
      if (Array.isArray(raw.choices) && raw.choices.length > 12) {
        warn(ctx, '部分选项节点的选项超过 12 个，已截断多余选项（每组选项自动绑定的洛谷题目数有限）。');
      }
      var node = {};
      node.speaker = sanitizeText(raw.speaker, 40) || '旁白';
      node.text = sanitizeText(raw.text, 5000);
      if (raw.type === 'ending') {
        node.type = 'ending';
        node.endingTitle = sanitizeText(raw.endingTitle, 120) || '结局';
      } else if (raw.type === 'choice' || Array.isArray(raw.choices)) {
        node.type = 'choice';
        var rawChoices = Array.isArray(raw.choices) ? raw.choices : [];
        node.choices = rawChoices.slice(0, 12).map(function (c, i) {
          var choice = {
            label: sanitizeText(c && c.label, 200) || ('选项 ' + (i + 1)),
            next: mapTarget(c && c.next),
            affection: clampAffection(c && c.affection)
          };
          var sub = sanitizeText(c && c.sub, 100);
          if (sub) choice.sub = sub;
          return choice;
        });
        if (!node.choices.length) {
          node.choices = [{ label: '继续', next: null, affection: 1 }];
          warn(ctx, '发现一个没有可用选项的选项节点，已补上「继续」选项。');
        }
      } else if (mapTarget(raw.next)) {
        node.next = mapTarget(raw.next);
      }
      nodes[idMap[oldId]] = node;
    });

    // Resolve missing targets to placeholder endings; give dangling
    // non-ending nodes a shared import-end placeholder.
    var missingCounter = 0;
    function placeholderFor(originalTarget) {
      var pid;
      do {
        missingCounter += 1;
        pid = 'missing_' + missingCounter;
      } while (Object.prototype.hasOwnProperty.call(nodes, pid));
      nodes[pid] = {
        type: 'ending',
        endingTitle: '占位结局 · ' + sanitizeText(originalTarget, 60),
        speaker: '旁白',
        text: '（导入提示：链接目标「' + sanitizeText(originalTarget, 80) +
          '」在源文件中不存在，已生成占位结局。源文件可能不完整，或该部分使用了本导入器不支持的语法。）'
      };
      warn(ctx, '目标「' + sanitizeText(originalTarget, 60) + '」不存在，已生成占位结局节点。');
      return pid;
    }
    function resolveTarget(target) {
      if (target && Object.prototype.hasOwnProperty.call(nodes, target)) return target;
      return placeholderFor(target || '（空目标）');
    }
    Object.keys(nodes).forEach(function (id) {
      var node = nodes[id];
      if (node.type === 'choice') {
        node.choices.forEach(function (c) { c.next = resolveTarget(c.next); });
      } else if (node.type !== 'ending') {
        node.next = resolveTarget(node.next);
      }
    });

    // Reachability from start.
    var startCandidate = mapTarget(draft.start);
    var start = (startCandidate && nodes[startCandidate])
      ? startCandidate
      : Object.keys(nodes)[0];
    if (draft.start && startCandidate !== start) {
      warn(ctx, '指定的起始节点不存在，已改用第一个剧情节点开始。');
    }
    var reachable = {};
    var queue = [start];
    while (queue.length) {
      var cur = queue.shift();
      if (!cur || reachable[cur] || !nodes[cur]) continue;
      reachable[cur] = 1;
      var cn = nodes[cur];
      if (cn.type === 'choice') cn.choices.forEach(function (c) { queue.push(c.next); });
      else if (cn.next) queue.push(cn.next);
    }
    var totalIds = Object.keys(nodes).length;
    var reachedCount = Object.keys(reachable).length;
    if (reachedCount < totalIds) {
      warn(ctx, '有 ' + (totalIds - reachedCount) + ' 个节点从开头无法到达（源文件中的孤立片段），已保留但暂时走不到。');
    }

    var endings = 0;
    var choiceNodes = 0;
    var choiceOptions = 0;
    var totalChars = 0;
    Object.keys(nodes).forEach(function (id) {
      var n = nodes[id];
      totalChars += (n.text || '').length;
      if (n.type === 'ending') endings += 1;
      if (n.type === 'choice') { choiceNodes += 1; choiceOptions += n.choices.length; }
    });
    if (!choiceNodes) {
      warn(ctx, '本文没有选项节点，将以纯阅读模式导入（没有可锁定的选项）。');
    }

    // Characters: draft-provided or derived from speakers.
    var characters = null;
    if (draft.characters && draft.characters.heroine && draft.characters.hero) {
      characters = {
        heroine: sanitizeCharacter(draft.characters.heroine, 0),
        hero: sanitizeCharacter(draft.characters.hero, 1)
      };
    } else {
      var speakers = [];
      Object.keys(nodes).forEach(function (id) {
        var sp = nodes[id].speaker;
        if (NARRATORS.indexOf(String(sp).toLowerCase()) === -1 &&
            speakers.indexOf(sp) === -1) speakers.push(sp);
      });
      characters = {
        heroine: sanitizeCharacter(speakers[0] ? { name: speakers[0] } : null, 0),
        hero: sanitizeCharacter(speakers[1] ? { name: speakers[1] } : null, 1)
      };
    }

    var title = sanitizeText(draft.title, 80) || fileBaseName(ctx.filename) || '导入作品';
    var minutes = Math.max(1, Math.round(totalChars / 500));
    var story = {
      id: sanitizeText(draft.id, 80) || ('imported-' + slugify(title)),
      title: title,
      theme: THEMES.indexOf(draft.theme) !== -1 ? draft.theme : 'post',
      minutes: '导入版 · 约 ' + minutes + ' 分钟',
      tagline: sanitizeText(draft.tagline, 140) ||
        ('从 ' + FORMAT_LABELS[ctx.format] + ' 文件「' + sanitizeText(ctx.filename, 60) + '」导入。'),
      cast: characters.heroine.name + ' × ' + characters.hero.name,
      badges: ['导入作品', FORMAT_LABELS[ctx.format], '选项已自动加洛谷锁'],
      endingsTotal: endings,
      start: start,
      characters: characters,
      nodes: nodes,
      imported: true,
      sourceFormat: ctx.format,
      sourceFileName: sanitizeText(ctx.filename, 80)
    };

    return {
      story: story,
      warnings: ctx.warnings.slice(),
      stats: {
        nodes: totalIds,
        choiceNodes: choiceNodes,
        choiceOptions: choiceOptions,
        endings: endings
      }
    };
  }

  /* ---------------- JSON ---------------- */

  function nodesFromScenesArray(scenes) {
    var nodes = Object.create(null);
    scenes.forEach(function (scene, i) {
      if (!scene || typeof scene !== 'object') return;
      var id = (typeof scene.id === 'string' && scene.id) ||
        (typeof scene.name === 'string' && scene.name) || ('scene_' + i);
      var node = {
        speaker: scene.speaker || scene.character || '旁白',
        text: scene.text != null ? scene.text : (scene.content != null ? scene.content : (scene.body || ''))
      };
      if (scene.ending || scene.type === 'ending') {
        node.type = 'ending';
        node.endingTitle = scene.endingTitle || scene.title || '结局';
      } else if (Array.isArray(scene.choices) || scene.type === 'choice') {
        node.type = 'choice';
        node.choices = (scene.choices || []).map(function (c) {
          if (typeof c === 'string') return { label: c, next: scene.next };
          return {
            label: c.label != null ? c.label : (c.text || ''),
            sub: c.sub,
            next: c.next != null ? c.next : (c.target || scene.next),
            affection: c.affection
          };
        });
      } else if (scene.next) {
        node.next = scene.next;
      }
      nodes[id] = node;
    });
    return nodes;
  }

  function parseJsonImport(text, ctx) {
    var data;
    try {
      data = JSON.parse(text);
    } catch (e) {
      throw new Error('JSON 解析失败：' + e.message);
    }
    var draft;
    if (Array.isArray(data)) {
      draft = { title: fileBaseName(ctx.filename), nodes: nodesFromScenesArray(data) };
    } else if (data && typeof data === 'object' && data.nodes && typeof data.nodes === 'object' && !Array.isArray(data.nodes)) {
      draft = data;
    } else if (data && typeof data === 'object' && Array.isArray(data.nodes)) {
      draft = Object.assign({}, data, { nodes: nodesFromScenesArray(data.nodes) });
    } else if (data && typeof data === 'object' && Array.isArray(data.scenes)) {
      draft = Object.assign({}, data, { nodes: nodesFromScenesArray(data.scenes) });
    } else if (data && typeof data === 'object' && Array.isArray(data.passages)) {
      draft = Object.assign({}, data, { nodes: nodesFromScenesArray(data.passages) });
    } else {
      throw new Error('JSON 结构不认识：需要本网站的单篇故事对象（含 nodes），或场景数组。');
    }
    return finalizeStory(draft, ctx);
  }

  /* ---------------- Twee ---------------- */

  function parseTweeLink(inner) {
    var display = inner;
    var target = inner;
    var pipe = inner.indexOf('|');
    var arrow = inner.indexOf('->');
    var backArrow = inner.indexOf('<-');
    if (pipe !== -1) {
      display = inner.slice(0, pipe);
      target = inner.slice(pipe + 1);
    } else if (arrow !== -1) {
      display = inner.slice(0, arrow);
      target = inner.slice(arrow + 2);
    } else if (backArrow !== -1) {
      target = inner.slice(0, backArrow);
      display = inner.slice(backArrow + 2);
    }
    return { display: sanitizeText(display, 200), target: target.trim() };
  }

  function parseTwee(text, ctx) {
    var lines = text.split(/\r\n|\r|\n/);
    var passages = [];
    var current = null;
    lines.forEach(function (line) {
      var header = line.match(/^::\s*(.+?)\s*(?:\[([^\]]*)\])?\s*(\{.*\})?\s*$/);
      if (header) {
        current = { name: header[1].trim(), bodyLines: [] };
        passages.push(current);
      } else if (current) {
        current.bodyLines.push(line);
      }
    });
    passages = passages.filter(function (p) {
      var lower = p.name.toLowerCase();
      return lower !== 'storydata' && lower !== 'storytitle';
    });
    if (!passages.length) throw new Error('没有找到任何 Twine 段落（:: 段落标题）。');

    var graph = new Graph();
    function passageId(name) { return 'passage:' + slugify(name); }
    var byName = {};
    var seenNames = {};
    passages.forEach(function (p) {
      if (seenNames[p.name]) warn(ctx, '段落名重复：「' + sanitizeText(p.name, 60) + '」在源文件中出现多次，后面的同名段落可能无法到达。');
      seenNames[p.name] = 1;
      byName[p.name] = passageId(p.name);
    });

    passages.forEach(function (p) {
      var rawBody = p.bodyLines.join('\n');
      var macroStripped = rawBody.replace(/<<[\s\S]*?>>/g, function () {
        warn(ctx, 'Twine 宏（<<…>>）已剥离：条件、变量等逻辑不会执行，剧情按静态文本导入。');
        return ' ';
      });
      var links = [];
      var linkRe = /\[\[([^\]]+)\]\]/g;
      var m;
      while ((m = linkRe.exec(macroStripped)) !== null) {
        links.push({ display: parseTweeLink(m[1]).display, target: parseTweeLink(m[1]).target, index: m.index });
      }
      var pid = byName[p.name];
      if (!links.length) {
        var endText = sanitizeText(macroStripped, 5000);
        graph.add(pid, {
          type: 'ending',
          endingTitle: '结局 · ' + sanitizeText(p.name, 60),
          speaker: '旁白',
          text: endText || '（本段没有正文。）'
        });
        return;
      }
      var choices = links.map(function (link) {
        return {
          label: link.display || link.target || '继续',
          next: byName[link.target] || passageId(link.target),
          affection: 1
        };
      });
      var preamble = sanitizeText(macroStripped.slice(0, links[0].index), 5000);
      if (preamble) {
        var firstId = graph.add(pid, { speaker: '旁白', text: preamble });
        var choiceId = graph.add(pid + '__choice', {
          type: 'choice', speaker: '旁白', text: '', choices: choices
        });
        graph.nodes[firstId].next = choiceId;
      } else {
        // The choice node itself takes the passage id, so [[links]] to this
        // passage land directly on its options (and get the Luogu lock).
        graph.add(pid, {
          type: 'choice',
          speaker: '旁白',
          text: sanitizeText(macroStripped.replace(/\[\[[^\]]+\]\]/g, ' '), 5000),
          choices: choices
        });
      }
    });

    var startPassage = passages.find(function (p) { return p.name.toLowerCase() === 'start'; }) || passages[0];
    return finalizeStory({
      title: fileBaseName(ctx.filename),
      start: byName[startPassage.name],
      nodes: graph.nodes
    }, ctx);
  }

  /* ---------------- Ren'Py (subset) ---------------- */

  function unescapeRenpy(s) {
    return String(s).replace(/\\(.)/g, function (whole, ch) {
      if (ch === 'n') return '\n';
      if (ch === 't') return '\t';
      return ch;
    });
  }

  function parseRenpy(text, ctx) {
    var lines = text.split(/\r\n|\r|\n/);
    var defineMap = {};
    var dm;
    var defineRe = /^\s*define\s+([A-Za-z_][\w.]*)\s*=\s*Character\(\s*(?:_\(\s*)?(?:"((?:[^"\\]|\\.)*)"|'([^']*)')/gm;
    while ((dm = defineRe.exec(text)) !== null) {
      defineMap[dm[1]] = unescapeRenpy(dm[2] != null ? dm[2] : (dm[3] || dm[1]));
    }

    function displayName(token) {
      if (!token) return '旁白';
      if (defineMap[token]) {
        var d = defineMap[token];
        if (NARRATORS.indexOf(token.toLowerCase()) !== -1 || NARRATORS.indexOf(d.toLowerCase()) !== -1) return '旁白';
        return d;
      }
      if (NARRATORS.indexOf(token.toLowerCase()) !== -1) return '旁白';
      return token;
    }

    // Split into label blocks.
    var blocks = [];
    var currentBlock = null;
    lines.forEach(function (line) {
      var lm = line.match(/^label\s+([\w.]+)\s*(?:\([^)]*\))?\s*:\s*(?:#.*)?$/);
      if (lm) {
        currentBlock = { name: lm[1], lines: [] };
        blocks.push(currentBlock);
      } else if (currentBlock) {
        currentBlock.lines.push(line);
      }
    });
    if (!blocks.length) throw new Error('没有找到任何 Ren\'Py label（形如 `label start:`）。');
    warn(ctx, "注意：这是 Ren'Py 子集导入——只处理 label / 对白 / menu / jump / return；Python、条件分支、screen/language 等会被剥离并在报告中提示。");

    var graph = new Graph();
    function labelNodeId(name) { return 'label:' + name; }
    // Say lines: optional speaker, optional expression/attribute tokens
    // (e.g. `eileen happy "hi"`), then the quoted text.
    var dialogueRe = /^(?:([A-Za-z_][\w.]*)[ \t]+(?:[A-Za-z_][\w.]*[ \t]+)*)?"((?:[^"\\]|\\.)*)"\s*(?:#.*)?$/;
    var strippedKinds = {};
    function noteStripped(kind) {
      if (!strippedKinds[kind]) {
        strippedKinds[kind] = 1;
        warn(ctx, '已剥离 Ren\'Py 的「' + kind + '」类语句（导入子集不执行代码）。');
      }
    }

    function buildBranch(bodyLines, base) {
      var state = { first: null, last: null, target: null, terminated: false };
      var seq = 0;
      function emitBranch(speaker, text) {
        var id = graph.add(base + '_' + (seq++), { speaker: speaker, text: text });
        if (state.last) linkNext(graph, state.last, id);
        if (!state.first) state.first = id;
        state.last = id;
        return id;
      }
      var i = 0;
      while (i < bodyLines.length && !state.terminated) {
        var raw = bodyLines[i];
        var trimmed = raw.trim();
        i += 1;
        if (!trimmed || trimmed.charAt(0) === '#') continue;
        var jump = trimmed.match(/^(?:jump|call)\s+([\w.]+)\s*(?:#.*)?$/);
        if (jump) {
          if (/^call\b/.test(trimmed)) warn(ctx, 'call 已按 jump 处理（导入子集没有返回栈）。');
          state.target = labelNodeId(jump[1]);
          state.terminated = true;
          break;
        }
        if (/^return\b/.test(trimmed)) {
          state.target = '__return__';
          state.terminated = true;
          break;
        }
        if (/^(scene|show|hide|play|stop|queue|with|pause|window|image|at|transform|python|\$)/.test(trimmed) ||
            /^(if|elif|else|while|for)\b.*:\s*(#.*)?$/.test(trimmed) || /^menu\s*:/.test(trimmed)) {
          noteStripped('场景/代码/条件/嵌套菜单');
          continue;
        }
        var say = trimmed.match(dialogueRe);
        if (say) {
          emitBranch(displayName(say[1]), sanitizeText(unescapeRenpy(say[2]), 5000));
          continue;
        }
        noteStripped('无法识别的语句');
      }
      return state;
    }

    blocks.forEach(function (block, blockIndex) {
      var base = labelNodeId(block.name);
      var fallthrough = blockIndex + 1 < blocks.length
        ? labelNodeId(blocks[blockIndex + 1].name)
        : '__import_end__';
      var last = null;
      var seq = 0;
      var terminated = false;

      var firstEmitted = false;
      function emitMain(speaker, text, forceBase) {
        var node = { speaker: speaker, text: text };
        var id;
        var wantsFill = graph.pendingCont && text && String(text).trim();
        if (!firstEmitted) {
          // The first node of a label MUST be exactly `label:<name>`,
          // because jump targets are computed from the label name alone.
          firstEmitted = true;
          if (wantsFill) {
            id = graph.pendingCont;
            graph.pendingCont = null;
            graph.nodes[id] = node;
            if (!graph.used[base]) {
              graph.used[base] = 1;
              graph.nodes[base] = node;
            }
          } else {
            id = graph.add(base, node);
          }
        } else if (wantsFill) {
          id = graph.pendingCont;
          graph.pendingCont = null;
          graph.nodes[id] = node;
        } else {
          id = graph.add(forceBase || (base + '_' + (seq++)), node);
        }
        graph.nodes[id] = node;
        if (last) linkNext(graph, last, id);
        last = id;
        return id;
      }

      var li = 0;
      var blines = block.lines;
      while (li < blines.length && !terminated) {
        var rawLine = blines[li];
        var trimmedLine = rawLine.trim();
        var indent = rawLine.length - rawLine.replace(/^\s+/, '').length;
        li += 1;
        if (!trimmedLine || trimmedLine.charAt(0) === '#') continue;

        var jumpMain = trimmedLine.match(/^(jump|call)\s+([\w.]+)\s*(?:#.*)?$/);
        if (jumpMain) {
          if (jumpMain[1] === 'call') warn(ctx, 'call 已按 jump 处理（导入子集没有返回栈）。');
          var jt = labelNodeId(jumpMain[2]);
          if (last) linkNext(graph, last, jt);
          else {
            var cid = emitMain('旁白', '……', base);
            graph.nodes[cid].next = jt;
          }
          terminated = true;
          break;
        }
        if (/^return\b/.test(trimmedLine)) {
          var eid = emitMain('旁白', '（源文件在此处 return，导入为结局。）', base + '_ending');
          graph.nodes[eid].type = 'ending';
          graph.nodes[eid].endingTitle = '结局 · ' + sanitizeText(block.name, 60);
          delete graph.nodes[eid].next;
          terminated = true;
          break;
        }
        if (/^menu\s*:\s*(?:#.*)?$/.test(trimmedLine)) {
          var entries = [];
          var curEntry = null;
          var promptLines = [];
          var sawCondition = false;
          while (li < blines.length) {
            var eraw = blines[li];
            var etrim = eraw.trim();
            if (!etrim) { li += 1; continue; }
            var eindent = eraw.length - eraw.replace(/^\s+/, '').length;
            if (eindent <= indent) break;
            var em = etrim.match(/^"((?:[^"\\]|\\.)*)"\s*(?:if\s+.+)?\s*:\s*(jump\s+([\w.]+))?\s*(?:#.*)?$/);
            if (em) {
              if (/"\s+if\s+/.test(etrim)) sawCondition = true;
              curEntry = { label: unescapeRenpy(em[1]), inlineJump: em[3] || null, body: [] };
              entries.push(curEntry);
            } else if (curEntry) {
              curEntry.body.push(eraw);
            } else if (dialogueRe.test(etrim)) {
              promptLines.push(etrim);
            }
            li += 1;
          }
          if (sawCondition) noteStripped('选项目带的 if 条件（已忽略条件，所有选项保留）');
          if (!entries.length) {
            warn(ctx, '发现一个空的 menu，已忽略。');
            continue;
          }
          promptLines.forEach(function (pline) {
            var pm = pline.match(dialogueRe);
            if (pm) emitMain(displayName(pm[1]), sanitizeText(unescapeRenpy(pm[2]), 5000));
          });
          var choiceNode = { type: 'choice', speaker: '旁白', text: '', choices: [] };
          var choiceId = emitMain('旁白', '', base + '_menu_' + (seq++));
          graph.nodes[choiceId] = choiceNode;
          graph.nodes[choiceId].type = 'choice';
          var contId = graph.reserveContinuation();
          entries.forEach(function (entry, entryIndex) {
            var branch = buildBranch(entry.body, base + '_menu' + entryIndex);
            var choice = { label: sanitizeText(entry.label, 200) || ('选项 ' + (entryIndex + 1)), next: null, affection: 1 };
            if (branch.target === '__return__') {
              var endId = graph.add(base + '_menu' + entryIndex + '_ending', {
                type: 'ending',
                endingTitle: '结局 · ' + sanitizeText(entry.label, 60),
                speaker: '旁白',
                text: '（源文件在此处 return，导入为结局。）'
              });
              if (branch.last) linkNext(graph, branch.last, endId);
              choice.next = branch.first || endId;
            } else if (branch.target) {
              if (branch.last) linkNext(graph, branch.last, branch.target);
              choice.next = branch.first || branch.target;
            } else if (branch.first) {
              linkNext(graph, branch.last, contId);
              choice.next = branch.first;
            } else if (entry.inlineJump) {
              choice.next = labelNodeId(entry.inlineJump);
            } else {
              choice.next = contId;
            }
            choiceNode.choices.push(choice);
          });
          last = choiceId;
          continue;
        }
        if (/^(if|elif|else)\b.*:\s*(?:#.*)?$/.test(trimmedLine)) {
          // Flatten conditionals: branch dialogue is imported in source
          // order; conditions cannot be evaluated during a static import.
          noteStripped('条件分支（if/else 条件被忽略、内容已平铺导入）');
          continue;
        }
        if (/^(while|for|python|init|screen|transform|style)\b.*:\s*(?:#.*)?$/.test(trimmedLine)) {
          noteStripped('循环/Python/screen 代码块');
          while (li < blines.length) {
            var nraw = blines[li];
            if (nraw.trim() === '') { li += 1; continue; }
            var nindent = nraw.length - nraw.replace(/^\s+/, '').length;
            if (nindent <= indent) break;
            li += 1;
          }
          continue;
        }
        if (/^(scene|show|hide|play|stop|queue|with|pause|window|image|at|transform|\$)/.test(trimmedLine)) {
          noteStripped('场景/代码语句');
          continue;
        }
        var sayMain = trimmedLine.match(dialogueRe);
        if (sayMain) {
          emitMain(displayName(sayMain[1]), sanitizeText(unescapeRenpy(sayMain[2]), 5000));
          continue;
        }
        noteStripped('无法识别的语句');
      }

      if (!terminated) {
        if (graph.pendingCont && graph.contReferenced()) {
          graph.materializeContinuation(null, fallthrough);
        } else if (graph.pendingCont) {
          graph.pendingCont = null;
        }
        if (last && graph.nodes[last] && !graph.nodes[last].next && graph.nodes[last].type !== 'choice' && graph.nodes[last].type !== 'ending') {
          graph.nodes[last].next = fallthrough;
        }
        if (!last) {
          var emptyId = graph.add(base, {
            speaker: '旁白',
            text: '（导入提示：标签「' + sanitizeText(block.name, 60) + '」是空的。）'
          });
          graph.nodes[emptyId].next = fallthrough;
        }
      }
    });

    var startBlock = blocks.find(function (b) { return b.name === 'start'; }) || blocks[0];
    return finalizeStory({
      title: fileBaseName(ctx.filename),
      start: labelNodeId(startBlock.name),
      nodes: graph.nodes
    }, ctx);
  }

  /* ---------------- Ink (subset) ---------------- */

  function inkBlockId(inkName) {
    var parts = String(inkName).trim().split('.').map(slugify);
    if (parts.length > 1) return 'knot:' + parts[0] + '__stitch:' + parts.slice(1).join('_');
    return 'knot:' + parts[0];
  }

  function parseInk(text, ctx) {
    warn(ctx, '注意：这是 Ink 子集导入——处理 knots/stitches、选择与 divert；外部函数、变量、条件花括号等高级语法会被剥离或按文本处理。');
    var lines = text.split(/\r\n|\r|\n/);
    var blocks = [];
    var current = { id: 'knot:__top__', lines: [] };
    blocks.push(current);
    lines.forEach(function (line) {
      var knot = line.match(/^===\s*([^=\s][^=]*?)\s*===\s*(?:#.*)?$/);
      var stitch = line.match(/^---\s*([^\s-][^-]*?)\s*---\s*(?:#.*)?$/);
      if (knot) {
        current = { id: inkBlockId(knot[1].trim()), lines: [] };
        blocks.push(current);
      } else if (stitch) {
        current = { id: inkBlockId(stitch[1].trim()), lines: [] };
        blocks.push(current);
      } else {
        current.lines.push(line);
      }
    });
    blocks = blocks.filter(function (b, idx) {
      if (idx > 0) return true;
      // Drop a leading top block that contains only blanks/comments.
      return b.lines.some(function (l) {
        var t = l.trim();
        return t && t.indexOf('//') !== 0;
      });
    });
    if (!blocks.length) throw new Error('没有找到任何 Ink 内容。');

    var graph = new Graph();
    function divertTarget(raw) {
      var t = String(raw || '').trim();
      if (/^(END|DONE)$/i.test(t)) return '__ending__';
      return inkBlockId(t);
    }

    blocks.forEach(function (block, blockIndex) {
      var fallthrough = blockIndex + 1 < blocks.length ? blocks[blockIndex + 1].id : '__import_end__';
      var last = null;
      var buffer = [];
      var seq = 0;
      var terminated = false;
      var firstEmitted = false;

      // The first node emitted in a block must be exactly block.id, because
      // diverts compute their target from the knot/stitch name alone.
      function addBlockNode(node, suffix) {
        var id;
        var wantsFill = graph.pendingCont && !node.type &&
          node.text && String(node.text).trim();
        if (wantsFill) {
          id = graph.pendingCont;
          graph.pendingCont = null;
          graph.nodes[id] = node;
          if (!firstEmitted && !graph.used[block.id]) {
            graph.used[block.id] = 1;
            graph.nodes[block.id] = node;
          }
        } else if (!firstEmitted) {
          id = graph.add(block.id, node);
        } else {
          id = graph.add(block.id + suffix, node);
        }
        firstEmitted = true;
        return id;
      }

      function emitTextNode() {
        if (!buffer.length) return null;
        var joined = buffer.join('\n');
        buffer = [];
        var node = { speaker: '旁白', text: sanitizeText(joined, 5000) };
        var id = addBlockNode(node, '_' + (seq++));
        if (last) linkNext(graph, last, id);
        last = id;
        return id;
      }

      function cleanLine(raw) {
        var s = raw;
        if (/^\s*\/\//.test(s)) return null;
        var hash = s.search(/\s#\s/);
        if (hash !== -1) s = s.slice(0, hash);
        // Trailing comment only when // is preceded by whitespace
        // (so https:// URLs in narrative text survive).
        s = s.replace(/\s+\/\/.*$/, '');
        return s.replace(/\s+$/, '');
      }

      var i = 0;
      var blines = block.lines;
      while (i < blines.length && !terminated) {
        var rawLine = blines[i];
        i += 1;
        var cleaned = cleanLine(rawLine);
        if (cleaned === null) continue;
        var trimmed = cleaned.trim();
        if (!trimmed) continue;

        var divert = trimmed.match(/^->\s*(\S+)\s*(?:#.*)?$/);
        if (divert) {
          var target = divertTarget(divert[1]);
          if (target === '__ending__') {
            var endNodeText = buffer.join('\n');
            buffer = [];
            var endId;
            if (endNodeText.trim()) {
              endId = emitTextNodeWith(endNodeText);
            } else {
              endId = addBlockNode({
                type: 'ending', endingTitle: '结局', speaker: '旁白', text: '（剧情结束）'
              }, '_ending_' + (seq++));
              if (last) linkNext(graph, last, endId);
              last = endId;
            }
            if (endId && graph.nodes[endId].type !== 'ending') {
              graph.nodes[endId].type = 'ending';
              graph.nodes[endId].endingTitle = '结局';
              delete graph.nodes[endId].next;
            }
          } else if (buffer.length) {
            emitTextNode();
            linkNext(graph, last, target);
          } else if (graph.pendingCont && graph.contReferenced()) {
            var cid = graph.materializeContinuation('……', target);
            last = cid;
          } else if (last) {
            graph.pendingCont = null;
            linkNext(graph, last, target);
          } else {
            graph.pendingCont = null;
            var nid = graph.add(block.id, { speaker: '旁白', text: '……' });
            firstEmitted = true;
            graph.nodes[nid].next = target;
            last = nid;
          }
          terminated = true;
          break;
        }

        if (/^[+*]+\s/.test(trimmed) || /^[+*]+\[/.test(trimmed)) {
          // Choice group: collect consecutive choices.
          var promptText = buffer.join('\n');
          buffer = [];
          var choiceNode = {
            type: 'choice', speaker: '旁白', text: sanitizeText(promptText, 5000), choices: []
          };
          var choiceId = addBlockNode(choiceNode, '_choice_' + (seq++));
          if (last) linkNext(graph, last, choiceId);
          last = choiceId;

          var contId = graph.reserveContinuation();
          var firstChoiceLine = trimmed;
          var guard = 0;
          var currentChoiceLine = firstChoiceLine;
          while (currentChoiceLine !== null && guard < 500) {
            guard += 1;
            var rest = currentChoiceLine.replace(/^[+*]+\s*/, '').replace(/^[+*]+/, '');
            var bracket = rest.match(/^\[([^\]]*)\]\s*(.*)$/);
            var label = bracket ? bracket[1] : rest;
            var inlineBody = bracket ? bracket[2] : '';
            var bodyLines = [];
            if (inlineBody.trim()) bodyLines.push(inlineBody.trim());
            var entryTarget = null;
            var nextChoiceLine = null;
            while (i < blines.length) {
              var braw = blines[i];
              var btrim = braw.trim();
              var bindent = braw.length - braw.replace(/^\s+/, '').length;
              if (btrim && bindent === 0) {
                var bdiv = cleanLine(braw).trim().match(/^->\s*(\S+)\s*(?:#.*)?$/);
                if (bdiv) {
                  entryTarget = divertTarget(bdiv[1]);
                  i += 1;
                } else if (/^[+*]+\s/.test(btrim) || /^[+*]+\[/.test(btrim)) {
                  nextChoiceLine = btrim;
                  i += 1;
                } else {
                  var bclean = cleanLine(braw);
                  if (bclean !== null && btrim && /^\S/.test(btrim)) {
                    // Unindented narrative after a choice body ends the choice
                    // in this subset; put the line back by rewinding one step.
                    // (We already consumed it, so handle it as next main line.)
                    nextChoiceLine = '__pushback__:' + btrim;
                    i += 1;
                  }
                }
                break;
              }
              var bclean2 = cleanLine(braw);
              i += 1;
              if (bclean2 === null) continue;
              if (!btrim) continue;
              var bdiv2 = btrim.match(/^->\s*(\S+)\s*(?:#.*)?$/);
              if (bdiv2) {
                entryTarget = divertTarget(bdiv2[1]);
                // consume following indented lines? divert ends the entry
                break;
              }
              if (/^[+*]+\s/.test(btrim)) {
                warn(ctx, '检测到嵌套选择，子集导入中已按正文文本处理。');
                bodyLines.push(btrim.replace(/^[+*]+\s*/, ''));
              } else {
                bodyLines.push(btrim);
              }
            }

            var choice = {
              label: sanitizeText(label, 200) || ('选项 ' + (choiceNode.choices.length + 1)),
              next: null,
              affection: 1
            };
            var bodyText = sanitizeText(bodyLines.join('\n'), 5000);
            if (entryTarget === '__ending__') {
              var bendId = graph.add(block.id + '_bending_' + (seq++), {
                type: 'ending', endingTitle: '结局', speaker: '旁白',
                text: bodyText || '（剧情结束）'
              });
              choice.next = bendId;
            } else if (bodyText) {
              var bid = graph.add(block.id + '_branch_' + (seq++), { speaker: '旁白', text: bodyText });
              if (entryTarget) graph.nodes[bid].next = entryTarget;
              else graph.nodes[bid].next = contId;
              choice.next = bid;
            } else if (entryTarget) {
              choice.next = entryTarget;
            } else {
              choice.next = contId;
            }
            choiceNode.choices.push(choice);

            if (nextChoiceLine && nextChoiceLine.indexOf('__pushback__:') === 0) {
              buffer.push(nextChoiceLine.slice('__pushback__:'.length));
              currentChoiceLine = null;
            } else if (nextChoiceLine) {
              currentChoiceLine = nextChoiceLine;
            } else {
              // This entry ended with a divert (or EOF). Sibling choices
              // may still follow at the same level: look ahead past
              // blanks/comments for the next +/* choice line.
              var sibling = null;
              while (i < blines.length) {
                var sraw = blines[i];
                var strim = sraw.trim();
                if (!strim || cleanLine(sraw) === null) { i += 1; continue; }
                if (/^[+*]+\s/.test(strim) || /^[+*]+\[/.test(strim)) {
                  sibling = strim;
                  i += 1;
                }
                break;
              }
              currentChoiceLine = sibling;
            }
          }
          continue;
        }

        if (/^(INCLUDE|VAR|CONST|LIST|EXTERNAL|TEMP)\b/.test(trimmed)) {
          warn(ctx, 'Ink 的 INCLUDE / VAR / CONST / LIST / EXTERNAL / TEMP 声明行已剥离（子集导入不执行变量与包含）。');
          continue;
        }

        buffer.push(trimmed);
      }

      function emitTextNodeWith(joined) {
        var node = { speaker: '旁白', text: sanitizeText(joined, 5000) };
        var id = addBlockNode(node, '_' + (seq++));
        if (last) linkNext(graph, last, id);
        last = id;
        return id;
      }

      if (!terminated) {
        if (buffer.length) emitTextNode();
        if (graph.pendingCont && graph.contReferenced()) {
          graph.materializeContinuation(null, fallthrough);
        } else if (graph.pendingCont) {
          graph.pendingCont = null;
        }
        else if (last && graph.nodes[last] && !graph.nodes[last].next &&
                 graph.nodes[last].type !== 'choice' && graph.nodes[last].type !== 'ending') {
          graph.nodes[last].next = fallthrough;
        }
        if (!last) {
          var onlyId = graph.add(block.id, { speaker: '旁白', text: '（导入提示：ink 段落为空。）' });
          graph.nodes[onlyId].next = fallthrough;
        }
      }
    });

    return finalizeStory({
      title: fileBaseName(ctx.filename),
      start: blocks[0].id,
      nodes: graph.nodes
    }, ctx);
  }

  /* ---------------- Generic TXT script ---------------- */

  function splitSpeaker(line) {
    var m = String(line).match(/^([^:：\n]{1,12})[:：]\s*(.+)$/);
    if (!m) return null;
    var who = m[1].trim();
    if (!who || /[。！？.!?,，、；]/.test(who)) return null;
    if (who === '选择' || who === '选项') return null;
    if (/^(https?|选择|选项)$/i.test(who)) return null;
    return { speaker: who, text: m[2].trim() };
  }

  function parsePlainText(text, ctx) {
    var lines = text.split(/\r\n|\r|\n/);
    var sections = [];
    var current = { name: null, lines: [] };
    sections.push(current);
    var metaTitle = null;
    lines.forEach(function (line) {
      var label = line.match(/^@label\s+(\S+)\s*$/);
      var heading = line.match(/^==\s*(.+?)\s*==\s*$/);
      var titleMeta = line.match(/^@title\s+(.+)$/);
      if (titleMeta && !metaTitle) metaTitle = titleMeta[1].trim();
      if (label || heading) {
        current = { name: label ? label[1] : heading[1].trim(), lines: [] };
        sections.push(current);
      } else {
        current.lines.push(line);
      }
    });
    sections = sections.filter(function (s, idx) {
      if (idx > 0 || s.name) return true;
      // Drop a leading preamble that is only blanks/comments/@title lines.
      return s.lines.some(function (l) {
        var t = l.trim();
        return t && t.charAt(0) !== '#' && !/^@(title|author|theme)\b/.test(t);
      });
    });
    if (!sections.length) throw new Error('没有找到任何剧情文本。');

    var graph = new Graph();
    function sectionFirstId(section, index) {
      return section.name ? ('label:' + slugify(section.name)) : ('section:' + index);
    }
    var startId = sectionFirstId(sections[0], 0);

    sections.forEach(function (section, sectionIndex) {
      var firstId = sectionFirstId(section, sectionIndex);
      var fallthrough = sectionIndex + 1 < sections.length
        ? sectionFirstId(sections[sectionIndex + 1], sectionIndex + 1)
        : '__import_end__';
      var last = null;
      var seq = 0;
      var firstEmitted = false;

      function emitNode(speaker, txt) {
        var node = { speaker: speaker, text: sanitizeText(txt, 5000) };
        var id;
        if (!firstEmitted) {
          id = graph.uniqueId(firstId);
          // uniqueId may suffix if a forward placeholder took it; graph starts empty so fine.
          graph.nodes[id] = node;
          firstEmitted = true;
          // Normalize: ensure the deterministic first id exists by renaming if needed.
          if (id !== firstId && !graph.nodes[firstId]) {
            graph.nodes[firstId] = node;
            delete graph.nodes[id];
            graph.used[firstId] = 1;
            id = firstId;
          }
        } else {
          id = graph.add(firstId + '_' + (seq++), node);
        }
        if (last) linkNext(graph, last, id);
        last = id;
        return id;
      }

      var i = 0;
      var slines = section.lines;
      while (i < slines.length) {
        var raw = slines[i];
        i += 1;
        var trimmed = raw.trim();
        if (!trimmed) continue;
        if (/^#/.test(trimmed)) continue;
        if (/^@(title|author|theme)\b/.test(trimmed)) continue;

        var isChoiceHeader = /^选择[:：]?\s*$/.test(trimmed);
        var entryMatch = trimmed.match(/^[-*•]\s*(.+)$/);
        if (isChoiceHeader || entryMatch) {
          var entries = [];
          if (entryMatch) {
            var parseEntry = function (em) {
              var body = em[1].trim();
              var arrowAt = body.lastIndexOf('->');
              if (arrowAt !== -1) {
                return {
                  label: body.slice(0, arrowAt).trim(),
                  target: body.slice(arrowAt + 2).trim()
                };
              }
              return { label: body, target: null };
            };
            entries.push(parseEntry(entryMatch));
          }
          while (i < slines.length) {
            var ntrim = slines[i].trim();
            var nm = ntrim.match(/^[-*•]\s*(.+)$/);
            if (nm) {
              var body2 = nm[1].trim();
              var arrowAt2 = body2.lastIndexOf('->');
              entries.push(arrowAt2 !== -1
                ? { label: body2.slice(0, arrowAt2).trim(), target: body2.slice(arrowAt2 + 2).trim() }
                : { label: body2, target: null });
              i += 1;
            } else if (!ntrim) {
              i += 1;
            } else {
              break;
            }
          }
          var choiceNode = {
            type: 'choice',
            speaker: '旁白',
            text: '请选择：',
            choices: entries.map(function (e) {
              return {
                label: sanitizeText(e.label, 200) || '继续',
                next: e.target ? ('label:' + slugify(e.target)) : fallthrough,
                affection: 1
              };
            })
          };
          var cid;
          if (!firstEmitted) {
            cid = graph.uniqueId(firstId);
            graph.nodes[cid] = choiceNode;
            if (cid !== firstId && !graph.nodes[firstId]) {
              graph.nodes[firstId] = choiceNode;
              delete graph.nodes[cid];
              cid = firstId;
            }
            firstEmitted = true;
          } else {
            cid = graph.add(firstId + '_choice_' + (seq++), choiceNode);
          }
          if (last) linkNext(graph, last, cid);
          last = cid;
          continue;
        }

        var dialogue = splitSpeaker(trimmed);
        if (dialogue) emitNode(dialogue.speaker, dialogue.text);
        else emitNode('旁白', trimmed);
      }

      if (!firstEmitted) {
        var eid = graph.uniqueId(firstId);
        graph.nodes[eid] = {
          speaker: '旁白',
          text: '（导入提示：这一段是空的。）'
        };
        if (!graph.nodes[firstId]) {
          graph.nodes[firstId] = graph.nodes[eid];
          delete graph.nodes[eid];
        }
        last = firstId;
      }
      if (last && sectionIndex === sections.length - 1 &&
          graph.nodes[last] && graph.nodes[last].type !== 'choice') {
        // The final section's last text node is the script's ending.
        graph.nodes[last].type = 'ending';
        graph.nodes[last].endingTitle = '结局' +
          (section.name ? ' · ' + sanitizeText(section.name, 60) : '');
        delete graph.nodes[last].next;
      } else if (last) {
        linkNext(graph, last, fallthrough);
      }
    });

    return finalizeStory({
      title: metaTitle || fileBaseName(ctx.filename),
      start: startId,
      nodes: graph.nodes
    }, ctx);
  }

  /* ---------------- TyranoScript (.ks, subset) ---------------- */

  function tyranoAttr(attrs, name) {
    var s = ' ' + String(attrs || '') + ' ';
    var needle = ' ' + name + '=';
    var i = s.indexOf(needle);
    if (i === -1) return '';
    var rest = s.slice(i + needle.length);
    var q = rest.charAt(0);
    if (q === '"' || q === "'") {
      var end = rest.indexOf(q, 1);
      return end === -1 ? rest.slice(1) : rest.slice(1, end);
    }
    var m = rest.match(/^[^\s\]]+/);
    return m ? m[0] : '';
  }

  function tyranoStripTags(s) {
    return String(s || '').replace(/\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function parseTyrano(text, ctx) {
    warn(ctx, '注意：这是 TyranoScript (.ks) 子集导入——只处理 *标签、文本行、[link] 选项与 [jump] 跳转；条件、变量、宏与插件标签会被剥离并在报告中提示。跨文件 jump（storage=）会指向占位结局。');
    var lines = text.split(/\r\n|\r|\n/);
    var blocks = [];
    var current = null;
    var seenLabels = {};
    lines.forEach(function (line) {
      var lm = line.match(/^\s*\*([^\s|\]]+)(?:\|[^\n]*)?\s*$/);
      if (lm) {
        var lname = lm[1].trim();
        if (seenLabels[lname]) {
          warn(ctx, '检测到重复的 *标签（多文件合并导入时，同名 jump 将指向第一个）：*' + lname);
        }
        seenLabels[lname] = 1;
        current = { name: lname, lines: [] };
        blocks.push(current);
      } else if (current) {
        current.lines.push(line);
      } else if (line.trim()) {
        current = { name: '__intro__', lines: [line] };
        blocks.push(current);
      }
    });
    if (!blocks.length) throw new Error('没有找到任何 TyranoScript 标签（形如 *start）或文本行。');

    var graph = new Graph();
    var strippedKinds = {};
    function noteTyranoStripped(kind) {
      if (!strippedKinds[kind]) {
        strippedKinds[kind] = 1;
        warn(ctx, '已剥离 TyranoScript 的「' + kind + '」类标签（导入子集不执行代码）。');
      }
    }
    function labelNodeId(name) {
      var b = sanitizeText('label:' + name, 80).replace(/\s+/g, '-');
      if (isDangerousId(b)) b = 'node-' + b;
      return b;
    }
    function jumpTargetId(attrs) {
      var storage = tyranoAttr(attrs, 'storage');
      var target = tyranoAttr(attrs, 'target').replace(/^\*/, '');
      if (storage) {
        noteTyranoStripped('跨文件 jump（storage=）');
        return '__import_end__';
      }
      return target ? labelNodeId(target) : '__import_end__';
    }

    blocks.forEach(function (block, blockIndex) {
      var fallthrough = blockIndex + 1 < blocks.length
        ? labelNodeId(blocks[blockIndex + 1].name)
        : '__import_end__';
      var last = null;
      var buffer = [];
      var seq = 0;
      var terminated = false;
      var firstEmitted = false;
      var openChoice = null;

      function emitNode(node, suffix) {
        var id;
        if (!firstEmitted) {
          id = graph.add(labelNodeId(block.name), node);
          firstEmitted = true;
        } else {
          id = graph.add(labelNodeId(block.name) + suffix, node);
        }
        if (last) linkNext(graph, last, id);
        last = id;
        return id;
      }
      function flushBuffer() {
        if (!buffer.length) return null;
        var txt = sanitizeText(buffer.join('\n'), 5000);
        buffer = [];
        if (!txt.trim()) return null;
        return emitNode({ speaker: '旁白', text: txt }, '_' + (seq++));
      }
      function ensureChoice() {
        flushBuffer();
        if (openChoice && last === openChoice) return openChoice;
        var node = { type: 'choice', speaker: '旁白', text: '', choices: [] };
        openChoice = emitNode(node, '_choice_' + (seq++));
        return openChoice;
      }
      function afterChoiceGroup() {
        return !!(openChoice && last === openChoice && !buffer.length);
      }

      for (var li = 0; li < block.lines.length && !terminated; li++) {
        var raw = block.lines[li];
        var trimmed = raw.trim();
        if (!trimmed) continue;
        if (trimmed.charAt(0) === ';' || trimmed.indexOf('//') === 0) continue;

        var linkRe = /\[link\b([^\]]*)\]([\s\S]*?)\[\/link\]/g;
        var linkMatch;
        var foundLink = false;
        while ((linkMatch = linkRe.exec(trimmed)) !== null) {
          foundLink = true;
          var cid = ensureChoice();
          var labelText = sanitizeText(tyranoStripTags(linkMatch[2]), 200) || '选项';
          graph.nodes[cid].choices.push({ label: labelText, next: jumpTargetId(linkMatch[1]), affection: 1 });
        }
        if (foundLink) continue;

        var jumpM = trimmed.match(/^\[jump\b([^\]]*)\]\s*$/);
        if (jumpM) {
          if (afterChoiceGroup()) {
            noteTyranoStripped('选项组之后的 jump（无从表达，已忽略跳转目标）');
            terminated = true;
            break;
          }
          flushBuffer();
          var jt = jumpTargetId(jumpM[1]);
          if (last) {
            linkNext(graph, last, jt);
          } else {
            var jid = emitNode({ speaker: '旁白', text: '……' }, '');
            graph.nodes[jid].next = jt;
          }
          terminated = true;
          break;
        }
        if (/^\[s\]\s*$/.test(trimmed)) {
          if (afterChoiceGroup()) {
            terminated = true;
            break;
          }
          flushBuffer();
          var endId = emitNode({
            type: 'ending',
            endingTitle: '结局 · ' + sanitizeText(block.name, 60),
            speaker: '旁白',
            text: '（源文件在此处以 [s] 停止，导入为结局。）'
          }, '_ending');
          delete graph.nodes[endId].next;
          terminated = true;
          break;
        }
        if (trimmed.charAt(0) === '[') {
          var rest = tyranoStripTags(trimmed);
          if (rest) {
            buffer.push(rest);
            openChoice = null;
          } else {
            noteTyranoStripped('场景/插件/条件标签');
          }
          continue;
        }
        if (trimmed.charAt(0) === '@') {
          var atext = sanitizeText(tyranoStripTags(trimmed.slice(1)), 5000);
          if (atext) buffer.push(atext);
          openChoice = null;
          continue;
        }
        buffer.push(sanitizeText(tyranoStripTags(trimmed), 5000));
        openChoice = null;
      }

      if (!terminated) {
        flushBuffer();
        if (last && graph.nodes[last] && !graph.nodes[last].next &&
            graph.nodes[last].type !== 'choice' && graph.nodes[last].type !== 'ending') {
          graph.nodes[last].next = fallthrough;
        }
        if (!last) {
          var emptyId = emitNode({
            speaker: '旁白',
            text: '（导入提示：标签「*' + sanitizeText(block.name, 60) + '」是空的。）'
          }, '');
          graph.nodes[emptyId].next = fallthrough;
        }
      }
    });

    var startBlock = null;
    blocks.forEach(function (b) { if (!startBlock && b.name === 'start') startBlock = b; });
    if (!startBlock) startBlock = blocks[0];
    return finalizeStory({
      title: fileBaseName(ctx.filename),
      start: labelNodeId(startBlock.name),
      nodes: graph.nodes
    }, ctx);
  }


  /* ---------------- Dispatch ---------------- */

  function detectFormat(filename, text) {
    var name = String(filename || '').toLowerCase();
    var ext = name.match(/\.([a-z0-9]+)$/);
    var e = ext ? ext[1] : '';
    if (e === 'json') return 'json';
    if (e === 'rpy') return 'renpy';
    if (e === 'twee' || e === 'tw') return 'twee';
    if (e === 'ink') return 'ink';
    if (e === 'ks') return 'tyrano';
    var body = String(text || '');
    var head = body.slice(0, 200000);
    var trimmed = head.trim();
    if (trimmed.charAt(0) === '{' || trimmed.charAt(0) === '[') return 'json';
    if (/(^|\n)::\s+\S/.test(head)) return 'twee';
    if (/(^|\n)label\s+[\w.]+\s*(?:\([^)]*\))?\s*:/.test(head) || /(^|\n)\s*menu\s*:/.test(head)) return 'renpy';
    if (/(^|\n)={2,}\s*\S/.test(head) || /(^|\n)\s*->\s*\w/.test(head)) return 'ink';
    if (/(^|\n)\*[\w.\-]+\s*(?:\|[^\n]*)?(?=\n|$)/.test(head) && /\[jump\s|\[link\s/.test(head)) return 'tyrano';
    if (e === 'txt' || e === 'md' || e === '') return 'text';
    return 'text';
  }

  function looksBinary(text) {
    var sample = String(text || '').slice(0, 100000);
    if (sample.indexOf('\0') !== -1) return true;
    var bad = 0;
    for (var i = 0; i < sample.length; i++) {
      var c = sample.charCodeAt(i);
      if ((c < 32 && c !== 9 && c !== 10 && c !== 13) || c === 0xfffd) bad += 1;
    }
    return sample.length > 0 && bad / sample.length > 0.01;
  }

  var BINARY_HINT = '这看起来不是 UTF-8 文本：可能是编译后的 Ren\'Py 脚本（.rpyc）或 UTF-16 编码的文本文件。本站只能解析 UTF-8 文本脚本——Ren\'Py 官方原作请先从 Steam 安装游戏，再用 unrpa 等工具把游戏 `game/` 目录里的 .rpyc 解包为 .rpy 文本后导入；若是文本被存成了 UTF-16，请另存为 UTF-8 后再导入。';

  function parseImport(format, text, filename) {
    if (typeof text !== 'string' || !text.trim()) throw new Error('文件是空的。');
    if (/\.rpyc$/i.test(String(filename || '')) || looksBinary(text)) {
      throw new Error(BINARY_HINT);
    }
    if (text.length > MAX_CHARS) {
      throw new Error('文件过大（超过约 ' + Math.round(MAX_CHARS / 1000000) + ' MB 文本）。同一作品的多个脚本文件可一次多选导入，请勿超过此上限。');
    }
    var fmt = format && format !== 'auto' ? format : detectFormat(filename, text);
    if (!FORMAT_LABELS[fmt]) throw new Error('不支持的格式：' + fmt);
    var ctx = {
      format: fmt,
      filename: filename || (FORMAT_LABELS[fmt] + ' 导入'),
      warnings: []
    };
    var result;
    if (fmt === 'json') result = parseJsonImport(text, ctx);
    else if (fmt === 'twee') result = parseTwee(text, ctx);
    else if (fmt === 'renpy') result = parseRenpy(text, ctx);
    else if (fmt === 'ink') result = parseInk(text, ctx);
    else if (fmt === 'tyrano') result = parseTyrano(text, ctx);
    else result = parsePlainText(text, ctx);
    result.format = fmt;
    result.formatLabel = FORMAT_LABELS[fmt];
    return result;
  }

  var api = {
    MAX_CHARS: MAX_CHARS,
    MAX_NODES: MAX_NODES,
    FORMAT_LABELS: FORMAT_LABELS,
    stripHtml: stripHtml,
    sanitizeText: sanitizeText,
    slugify: slugify,
    detectFormat: detectFormat,
    parseImport: parseImport,
    parseJsonImport: parseJsonImport,
    parseTwee: parseTwee,
    parseRenpy: parseRenpy,
    parseInk: parseInk,
    parseTyrano: parseTyrano,
    parsePlainText: parsePlainText,
    finalizeStory: finalizeStory
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  global.VnImporters = api;
})(typeof window !== 'undefined' ? window : globalThis);
