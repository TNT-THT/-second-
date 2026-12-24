/*
 * Luogu link parsing / record-data extraction / unbiased random assignment.
 *
 * Pure logic shared by the browser app and `tests/logic.test.mjs`.
 * No problem statements are stored here — only problem ids, titles and links.
 */
(function (global) {
  'use strict';

  var ALLOWED_HOSTS = [
    'www.luogu.com.cn',
    'luogu.com.cn',
    'www.luogu.org',
    'luogu.org'
  ];

  function normalizePid(pid) {
    if (typeof pid !== 'string') return null;
    var m = pid.trim().toUpperCase().match(/^([BP]\d{3,})$/);
    return m ? m[1] : null;
  }

  function parseLuoguLink(input, expectedPid) {
    var expected = normalizePid(expectedPid || '');
    var text = (input == null ? '' : String(input)).trim();
    if (!text) {
      return { ok: false, error: '请先粘贴洛谷链接。' };
    }

    var url;
    try {
      url = new URL(text);
    } catch (e) {
      return { ok: false, error: '链接格式不正确，请粘贴完整的 https://www.luogu.com.cn/record/… 链接。' };
    }

    if (url.protocol !== 'https:') {
      return { ok: false, error: '只接受 https 链接，请复制浏览器地址栏里的洛谷链接。' };
    }
    if (url.username || url.password) {
      return { ok: false, error: '链接里不要包含账号信息。' };
    }
    if (ALLOWED_HOSTS.indexOf(url.host.toLowerCase()) === -1) {
      return { ok: false, error: '域名不是洛谷官网（luogu.com.cn / luogu.org），已拒绝。' };
    }

    var path = url.pathname;

    // Single submission record: /record/123456789 (an optional leading R is tolerated)
    var recordMatch = path.match(/^\/record\/?R?(\d{5,12})\/?$/i);
    if (recordMatch) {
      return {
        ok: true,
        kind: 'record',
        recordId: recordMatch[1],
        expectedPid: expected,
        canonicalUrl: 'https://www.luogu.com.cn/record/' + recordMatch[1]
      };
    }

    // Filtered record list: /record/list?pid=P1046&status=12  (12 = Accepted)
    if (/^\/record\/list\/?$/.test(path)) {
      var pid = normalizePid(url.searchParams.get('pid') || '');
      if (!pid) {
        return { ok: false, error: '记录列表链接缺少 pid 参数，无法确认题目。' };
      }
      if (expected && pid !== expected) {
        return { ok: false, error: '这条列表链接对应的是 ' + pid + '，不是本选项随机到的 ' + expected + '。' };
      }
      var status = url.searchParams.get('status') || '';
      var statuses = status.split(',').map(function (s) { return s.trim(); }).filter(Boolean);
      // The whole filter must be exactly status=12: a mixed filter such as
      // status=12,6 would also list non-Accepted records, so it cannot
      // prove the "passed" requirement on its own.
      if (!statuses.length || !statuses.every(function (s) { return s === '12'; })) {
        return { ok: false, error: '记录列表链接需要且只能带 status=12（只看已通过 Accepted），当前筛选不符合。' };
      }
      return {
        ok: true,
        kind: 'list',
        recordId: null,
        pid: pid,
        expectedPid: expected,
        canonicalUrl: 'https://www.luogu.com.cn/record/list?pid=' + pid + '&status=12'
      };
    }

    return {
      ok: false,
      error: '只接受单条评测记录链接（/record/数字）或带 pid + status=12 的记录列表链接。'
    };
  }

  function findPid(node, depth) {
    if (!node || typeof node !== 'object' || depth > 4) return null;
    if (typeof node.pid === 'string') {
      var p = normalizePid(node.pid);
      if (p) return p;
    }
    if (node.problem && typeof node.problem === 'object') {
      var fromProblem = findPid(node.problem, depth + 1);
      if (fromProblem) return fromProblem;
    }
    return null;
  }

  function normalizeRecord(rec) {
    if (!rec || typeof rec !== 'object') return null;
    var statusRaw = rec.status;
    var accepted = statusRaw === 12 || statusRaw === '12' ||
      (typeof statusRaw === 'string' && /^(accepted|ac)$/i.test(statusRaw.trim()));
    var known = typeof statusRaw === 'number' || (typeof statusRaw === 'string' && statusRaw.trim() !== '');
    return {
      statusRaw: statusRaw,
      knownStatus: known,
      accepted: accepted,
      pid: findPid(rec, 0),
      score: (typeof rec.score === 'number' ? rec.score : null)
    };
  }

  function extractRecordData(input) {
    var obj = null;

    if (input && typeof input === 'object') {
      obj = input;
    } else if (typeof input === 'string') {
      var text = input;
      // Luogu pages embed the payload as JSON.parse(decodeURIComponent("..."))
      var m = text.match(/JSON\.parse\(decodeURIComponent\("([^"]*)"\)\)/);
      if (m) {
        try {
          obj = JSON.parse(decodeURIComponent(m[1]));
        } catch (e) { obj = null; }
      }
      if (!obj) {
        try { obj = JSON.parse(text); } catch (e) { obj = null; }
      }
      if (!obj) return null;
    } else {
      return null;
    }

    var candidates = [
      obj.data && obj.data.record,
      obj.currentData && obj.currentData.record,
      obj.record,
      obj.currentData && obj.currentData.records && obj.currentData.records.result &&
        obj.currentData.records.result[0],
      obj.data && obj.data.records && obj.data.records.result &&
        obj.data.records.result[0],
      Array.isArray(obj.result) ? obj.result[0] : null
    ];
    for (var i = 0; i < candidates.length; i++) {
      var normalized = normalizeRecord(candidates[i]);
      if (normalized && normalized.knownStatus) return normalized;
    }
    return null;
  }

  function evaluateRecordData(data, expectedPid) {
    var expected = normalizePid(expectedPid || '');
    if (!data) return { verdict: 'unknown', message: '未能从洛谷页面读取到评测数据。' };
    if (data.pid && expected && data.pid !== expected) {
      return {
        verdict: 'mismatch',
        message: '这条记录对应的是 ' + data.pid + '，不是本选项随机到的 ' + expected + '。'
      };
    }
    if (!data.knownStatus) {
      return { verdict: 'unknown', message: '未能确认这条记录的状态。' };
    }
    if (!data.accepted) {
      return {
        verdict: 'not-accepted',
        message: '这条记录的状态不是 Accepted（通过），状态码为 ' + String(data.statusRaw) + '。'
      };
    }
    return {
      verdict: data.pid ? 'verified' : 'verified-no-pid',
      message: data.pid
        ? '已在线核验：题目 ' + data.pid + '，状态 Accepted。'
        : '已在线核验：状态 Accepted（记录数据未返回题号）。'
    };
  }

  /* ---- Randomness: crypto-strong unbiased integers (rejection sampling) ---- */

  function hasCryptoRng() {
    var cryptoObj = global.crypto;
    return !!(cryptoObj && typeof cryptoObj.getRandomValues === 'function');
  }

  function defaultRandInt(maxExclusive) {
    var cryptoObj = global.crypto;
    if (!cryptoObj || typeof cryptoObj.getRandomValues !== 'function') {
      // Fallback for non-secure contexts only; GitHub Pages (https) always has crypto.
      return Math.floor(Math.random() * maxExclusive);
    }
    var limit = Math.floor(4294967296 / maxExclusive) * maxExclusive;
    var buf = new Uint32Array(1);
    var value;
    do {
      cryptoObj.getRandomValues(buf);
      value = buf[0];
    } while (value >= limit);
    return value % maxExclusive;
  }

  function shuffle(arr, randInt) {
    var copy = arr.slice();
    var rnd = randInt || defaultRandInt;
    for (var i = copy.length - 1; i > 0; i--) {
      var j = rnd(i + 1);
      var tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  // Uniformly random, distinct problems for one choice group.
  function assignProblems(pool, count, randInt) {
    if (!Array.isArray(pool) || count < 1 || count > pool.length) {
      throw new Error('assignProblems: count out of range');
    }
    return shuffle(pool, randInt).slice(0, count);
  }

  function makeNonce(randInt) {
    var rnd = randInt || defaultRandInt;
    var hex = '0123456789abcdef';
    var out = '';
    for (var i = 0; i < 12; i++) out += hex[rnd(16)];
    return out;
  }

  var api = {
    ALLOWED_HOSTS: ALLOWED_HOSTS,
    normalizePid: normalizePid,
    parseLuoguLink: parseLuoguLink,
    extractRecordData: extractRecordData,
    evaluateRecordData: evaluateRecordData,
    hasCryptoRng: hasCryptoRng,
    defaultRandInt: defaultRandInt,
    shuffle: shuffle,
    assignProblems: assignProblems,
    makeNonce: makeNonce
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  global.LuoguLogic = api;
})(typeof window !== 'undefined' ? window : globalThis);
