import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const L = require('../js/luogu.js');
const POOL = require('../js/problems.js');
const { STORIES, EXTERNAL_CATALOG } = require('../js/stories.js');

test('parseLuoguLink accepts a single record link', () => {
  const r = L.parseLuoguLink('https://www.luogu.com.cn/record/123456789', 'P1046');
  assert.equal(r.ok, true);
  assert.equal(r.kind, 'record');
  assert.equal(r.recordId, '123456789');
  assert.equal(r.canonicalUrl, 'https://www.luogu.com.cn/record/123456789');
});

test('parseLuoguLink tolerates an R prefix and trailing slash', () => {
  const r = L.parseLuoguLink(' https://www.luogu.com.cn/record/R98765432/ ', 'P1001');
  assert.equal(r.ok, true);
  assert.equal(r.recordId, '98765432');
});

test('parseLuoguLink rejects lookalike hosts and http', () => {
  assert.equal(L.parseLuoguLink('https://www.luogu.com.cn.evil.example/record/123456789', 'P1001').ok, false);
  assert.equal(L.parseLuoguLink('http://www.luogu.com.cn/record/123456789', 'P1001').ok, false);
  assert.equal(L.parseLuoguLink('https://fake-luogu.com/record/123456789', 'P1001').ok, false);
});

test('parseLuoguLink rejects non-record paths and empty input', () => {
  assert.equal(L.parseLuoguLink('https://www.luogu.com.cn/problem/P1001', 'P1001').ok, false);
  assert.equal(L.parseLuoguLink('', 'P1001').ok, false);
  assert.equal(L.parseLuoguLink('not a url', 'P1001').ok, false);
});

test('parseLuoguLink requires pid match and status=12 for list links', () => {
  const good = L.parseLuoguLink('https://www.luogu.com.cn/record/list?pid=P1046&status=12', 'P1046');
  assert.equal(good.ok, true);
  assert.equal(good.kind, 'list');
  assert.equal(good.pid, 'P1046');

  const wrongPid = L.parseLuoguLink('https://www.luogu.com.cn/record/list?pid=P1001&status=12', 'P1046');
  assert.equal(wrongPid.ok, false);
  assert.match(wrongPid.error, /P1001/);

  const noStatus = L.parseLuoguLink('https://www.luogu.com.cn/record/list?pid=P1046', 'P1046');
  assert.equal(noStatus.ok, false);
  assert.match(noStatus.error, /status=12/);
});

test('extractRecordData reads a direct record object', () => {
  const data = L.extractRecordData({
    data: { record: { status: 12, score: 100, problem: { pid: 'P1046' } } }
  });
  assert.equal(data.accepted, true);
  assert.equal(data.pid, 'P1046');
});

test('extractRecordData reads Luogu embedded JSON payloads', () => {
  const payload = JSON.stringify({
    currentData: { record: { status: 6, problem: { pid: 'P1001' } } }
  });
  const html = '<script>let x = JSON.parse(decodeURIComponent("' +
    encodeURIComponent(payload) + '"))</script>';
  const data = L.extractRecordData(html);
  assert.equal(data.accepted, false);
  assert.equal(data.pid, 'P1001');
});

test('evaluateRecordData verifies AC + matching pid, rejects otherwise', () => {
  assert.equal(
    L.evaluateRecordData({ accepted: true, knownStatus: true, pid: 'P1046' }, 'P1046').verdict,
    'verified'
  );
  assert.equal(
    L.evaluateRecordData({ accepted: true, knownStatus: true, pid: 'P1001' }, 'P1046').verdict,
    'mismatch'
  );
  assert.equal(
    L.evaluateRecordData({ accepted: false, knownStatus: true, statusRaw: 6, pid: 'P1046' }, 'P1046').verdict,
    'not-accepted'
  );
  assert.equal(L.evaluateRecordData(null, 'P1046').verdict, 'unknown');
});

test('assignProblems returns distinct pool items using the injected RNG', () => {
  // Deterministic RNG: always pick slot 0.
  const picked = L.assignProblems(POOL, 3, () => 0);
  assert.equal(picked.length, 3);
  assert.equal(new Set(picked.map((p) => p.pid)).size, 3);
  picked.forEach((p) => assert.ok(POOL.includes(p)));
});

test('assignProblems rejects out-of-range counts', () => {
  assert.throws(() => L.assignProblems(POOL, POOL.length + 1));
  assert.throws(() => L.assignProblems(POOL, 0));
});

test('defaultRandInt stays in range (crypto-backed when available)', () => {
  for (let i = 0; i < 200; i++) {
    const v = L.defaultRandInt(7);
    assert.ok(Number.isInteger(v) && v >= 0 && v < 7);
  }
  assert.match(L.makeNonce(), /^[0-9a-f]{12}$/);
});

test('problem pool has unique pids and official links', () => {
  assert.ok(POOL.length >= 12);
  assert.equal(new Set(POOL.map((p) => p.pid)).size, POOL.length);
  POOL.forEach((p) => {
    assert.equal(p.url, 'https://www.luogu.com.cn/problem/' + p.pid);
    assert.ok(p.title.length > 0);
  });
});

test('stories are well-formed: every next/choice target exists, endings reachable', () => {
  STORIES.forEach((story) => {
    assert.ok(story.nodes[story.start], `${story.id} start node`);
    let endings = 0;
    Object.values(story.nodes).forEach((node) => {
      if (node.type === 'choice') {
        assert.ok(node.choices.length >= 2);
        node.choices.forEach((c) => assert.ok(story.nodes[c.next], `${story.id} -> ${c.next}`));
      } else if (node.type === 'ending') {
        endings += 1;
        assert.ok(node.endingTitle);
      } else {
        assert.ok(story.nodes[node.next], `${story.id} -> ${node.next}`);
      }
    });
    assert.equal(endings, story.endingsTotal, `${story.id} ending count`);
  });
});

test('external catalog only links out to official store pages', () => {
  assert.ok(EXTERNAL_CATALOG.length >= 3);
  EXTERNAL_CATALOG.forEach((work) => {
    assert.match(work.url, /^https:\/\/store\.steampowered\.com\/app\/\d+\//);
    assert.ok(work.title && work.desc && work.developer);
  });
});
