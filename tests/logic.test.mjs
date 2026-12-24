import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const L = require('../js/luogu.js');
const POOL = require('../js/problems.js');
const { STORIES, EXTERNAL_CATALOG } = require('../js/stories.js');
const IMP = require('../js/importers.js');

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

  // A mixed filter (status=12,6) also lists non-Accepted records: reject it.
  const mixed = L.parseLuoguLink('https://www.luogu.com.cn/record/list?pid=P1046&status=12,6', 'P1046');
  assert.equal(mixed.ok, false);
});

test('hasCryptoRng reports availability', () => {
  assert.equal(typeof L.hasCryptoRng(), 'boolean');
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

/* ---------------- Importers ---------------- */

function assertGraphSound(story) {
  assert.ok(story.nodes[story.start], 'start node exists');
  Object.entries(story.nodes).forEach(([id, node]) => {
    if (node.type === 'choice') {
      assert.ok(node.choices.length >= 1, `${id} has choices`);
      node.choices.forEach((c) => assert.ok(story.nodes[c.next], `${id} choice -> ${c.next}`));
    } else if (node.type !== 'ending') {
      assert.ok(story.nodes[node.next], `${id} -> ${node.next}`);
    }
    assert.equal(typeof node.text, 'string');
    assert.ok(!/<script/i.test(node.text), `${id} text is sanitized`);
  });
}

test('detectFormat sniffs content when the extension is absent', () => {
  assert.equal(IMP.detectFormat('x.twee', ''), 'twee');
  assert.equal(IMP.detectFormat('x.rpy', ''), 'renpy');
  assert.equal(IMP.detectFormat('x.ink', ''), 'ink');
  assert.equal(IMP.detectFormat('x.json', ''), 'json');
  assert.equal(IMP.detectFormat('noext', ':: Start\nhello'), 'twee');
  assert.equal(IMP.detectFormat('noext', 'label start:\n    "hi"'), 'renpy');
  assert.equal(IMP.detectFormat('noext', '=== start ===\nhi'), 'ink');
  assert.equal(IMP.detectFormat('x.ks', ''), 'tyrano');
  assert.equal(IMP.detectFormat('noext', '*start\n[jump target=*a]'), 'tyrano');
  assert.equal(IMP.detectFormat('noext', '{"nodes":{}}'), 'json');
  assert.equal(IMP.detectFormat('noext', '@label a\n旁白：hi'), 'text');
});

test('bundled samples parse, resolve and expose locked choice nodes', () => {
  for (const file of ['example.twee', 'example.rpy', 'example.ink', 'example.txt', 'example.ks']) {
    const text = readFileSync(new URL(`../samples/${file}`, import.meta.url), 'utf8');
    const result = IMP.parseImport('auto', text, file);
    assert.ok(result.stats.choiceNodes >= 1, `${file} has choice nodes`);
    assert.ok(result.stats.endings >= 1, `${file} has endings`);
    assertGraphSound(result.story);
    assert.equal(result.story.imported, true);
    assert.ok(result.story.badges.includes('选项已自动加洛谷锁'));
  }
});

test('Twee: links become choices, terminal passages become endings, macros stripped', () => {
  const twee = [
    ':: StoryTitle', 'Demo', '',
    ':: Start', '你好。 [[去左边|left]] [[去右边|right]]', '',
    ':: left', '左边 <<set $x to 1>> 的剧情。', '',
    ':: right', '右边剧情。[[继续|left]]'
  ].join('\n');
  const r = IMP.parseImport('auto', twee, 'demo.twee');
  assert.equal(r.format, 'twee');
  assertGraphSound(r.story);
  const startNode = r.story.nodes['passage:Start'];
  assert.ok(startNode.text.includes('你好'));
  const choiceNode = r.story.nodes[startNode.next];
  assert.equal(choiceNode.type, 'choice');
  assert.deepEqual(choiceNode.choices.map((c) => c.label), ['去左边', '去右边']);
  assert.ok(r.warnings.some((w) => w.includes('宏')));
});

test('RenPy: menu/jump/return map onto the graph, scene statements stripped', () => {
  const rpy = [
    'define lin = Character("林澈")',
    'label start:',
    '    scene bg room',
    '    lin "你好。"',
    '    menu:',
    '        "过去":',
    '            jump a',
    '        "留下":',
    '            jump b',
    'label a:',
    '    lin "甲的结局。"',
    '    return',
    'label b:',
    '    lin "乙的结局。"',
    '    return'
  ].join('\n');
  const r = IMP.parseImport('auto', rpy, 'demo.rpy');
  assertGraphSound(r.story);
  const startChoice = Object.values(r.story.nodes).find((n) => n.type === 'choice');
  assert.deepEqual(startChoice.choices.map((c) => c.label), ['过去', '留下']);
  assert.equal(r.stats.endings, 2);
  assert.ok(r.warnings.some((w) => w.includes('Ren\'Py 子集')));
});

test('Ink: sibling choices stay in one group even when a body diverts', () => {
  const ink = [
    '=== start ===',
    '提示文字。',
    '+ [甲]',
    '    甲的正文。',
    '    -> a',
    '+ [乙]',
    '    乙的正文。',
    '    -> b',
    '=== a ===',
    '甲继续。',
    '-> END',
    '=== b ===',
    '乙继续。',
    '-> END'
  ].join('\n');
  const r = IMP.parseImport('auto', ink, 'demo.ink');
  assertGraphSound(r.story);
  const start = r.story.nodes['knot:start'];
  assert.equal(start.type, 'choice');
  assert.deepEqual(start.choices.map((c) => c.label), ['甲', '乙']);
  assert.equal(r.stats.choiceNodes, 1);
  assert.equal(r.stats.endings, 2);
});

test('plain TXT: @label sections, speaker split, choice entries with targets', () => {
  const txt = [
    '@title 测试', '',
    '@label start',
    '旁白：第一句。',
    '小明：你好。',
    '选择：',
    '- 走左边 -> left',
    '- 走右边 -> right',
    '',
    '@label left',
    '小明：左边。',
    '',
    '@label right',
    '小明：右边。'
  ].join('\n');
  const r = IMP.parseImport('auto', txt, 'demo.txt');
  assertGraphSound(r.story);
  assert.equal(r.story.title, '测试');
  const start = r.story.nodes['label:start'];
  assert.equal(start.text, '第一句。');
  const choice = r.story.nodes[start.next].next
    ? r.story.nodes[r.story.nodes[start.next].next]
    : null;
  const choiceNode = Object.values(r.story.nodes).find((n) => n.type === 'choice');
  assert.deepEqual(choiceNode.choices.map((c) => c.label), ['走左边', '走右边']);
  void choice;
  assert.equal(r.stats.endings, 1);
});

test('JSON import sanitizes HTML/scripts and neutralizes __proto__ ids', () => {
  const payload = JSON.stringify({
    title: '测试 <b>标题</b>',
    start: '__proto__',
    nodes: {
      '__proto__': {
        speaker: '旁白',
        text: '你好 <script>alert(1)</script> 世界',
        choices: [
          { label: '去甲', next: 'a' },
          { label: '去乙', next: '__proto__' }
        ]
      },
      a: { speaker: '旁白', text: '甲的结局。', type: 'ending', endingTitle: '甲结局' }
    }
  });
  const r = IMP.parseImport('json', payload, 'demo.json');
  assertGraphSound(r.story);
  assert.equal({}.polluted, undefined);
  assert.ok(!r.story.title.includes('<'));
  const allText = Object.values(r.story.nodes).map((n) => n.text).join(' ');
  assert.ok(!allText.includes('<script'));
  assert.ok(!allText.includes('alert'));
  // One real ending (node a); the __proto__ node is a self-looping choice.
  assert.equal(r.stats.endings, 1);
});

test('missing targets become placeholder endings with a warning, not crashes', () => {
  const r = IMP.parseImport('auto', ':: Start\n[[去不存在的地方|nowhere]]', 'demo.twee');
  assertGraphSound(r.story);
  assert.ok(r.warnings.some((w) => w.includes('不存在')));
  assert.ok(r.stats.endings >= 1);
});

test('import rejects empty and oversized input', () => {
  assert.throws(() => IMP.parseImport('auto', '   ', 'x.txt'), /空/);
  assert.throws(() => IMP.parseImport('json', '{invalid', 'x.json'), /JSON/);
  assert.throws(() => IMP.parseImport('auto', 'x'.repeat(IMP.MAX_CHARS + 1), 'x.txt'), /过大/);
});

test('round-2: absurdly long Luogu record ids are rejected', () => {
  const r = L.parseLuoguLink('https://www.luogu.com.cn/record/' + '1'.repeat(20), 'P1001');
  assert.equal(r.ok, false);
});

test('round-2: RenPy speaker with expression tokens still parses as dialogue', () => {
  const rpy = [
    'define lin = Character("林澈")',
    'label start:',
    '    lin happy "你好呀。"',
    '    jump e',
    'label e:',
    '    lin "再见。"',
    '    return'
  ].join('\n');
  const r = IMP.parseImport('auto', rpy, 'demo.rpy');
  assertGraphSound(r.story);
  const texts = Object.values(r.story.nodes).map((n) => n.text);
  assert.ok(texts.includes('你好呀。'));
  const helloNode = Object.values(r.story.nodes).find((n) => n.text === '你好呀。');
  assert.equal(helloNode.speaker, '林澈');
});

test('round-2: Ink INCLUDE/VAR declaration lines are stripped, not narrative', () => {
  const ink = [
    'INCLUDE secret.ink',
    'VAR mood = "sunny"',
    '=== start ===',
    '正常的第一行。',
    '-> END'
  ].join('\n');
  const r = IMP.parseImport('auto', ink, 'demo.ink');
  assertGraphSound(r.story);
  const allText = Object.values(r.story.nodes).map((n) => n.text).join('\n');
  assert.ok(!allText.includes('INCLUDE'));
  assert.ok(!allText.includes('secret.ink'));
  assert.ok(!allText.includes('mood'));
  assert.ok(allText.includes('正常的第一行。'));
});

test('round-2: finalize warns when text or choices are truncated', () => {
  const nodes = {
    start: {
      speaker: '旁白',
      text: '字'.repeat(6000),
      choices: Array.from({ length: 15 }, (_, i) => ({ label: '选项' + i, next: 'end' }))
    },
    end: { type: 'ending', endingTitle: '结局', speaker: '旁白', text: '完。' }
  };
  const r = IMP.parseImport('json', JSON.stringify({ title: '截断测试', start: 'start', nodes }), 'demo.json');
  assertGraphSound(r.story);
  const start = r.story.nodes[r.story.start];
  assert.equal(start.choices.length, 12);
  assert.equal(start.text.length, 5000);
  assert.ok(r.warnings.some((w) => w.includes('截断')));
});

test('round-3: RenPy label args, Character(_("name")), menu prompt/conditions, if-flatten', () => {
  const rpy = [
    'define lin = Character(_("林澈"))',
    'label start(force=False):',
    '    lin "你好。"',
    '    if force:',
    '        "条件里的话。"',
    '    else:',
    '        "另一句。"',
    '    menu:',
    '        "想说什么？"',
    '        "过去" if not done:',
    '            jump a',
    '        "留下":',
    '            jump b',
    'label a:',
    '    lin "甲的结局。"',
    '    return',
    'label b:',
    '    lin "乙的结局。"',
    '    return'
  ].join('\n');
  const r = IMP.parseImport('auto', rpy, 'demo3.rpy');
  assertGraphSound(r.story);
  const texts = Object.values(r.story.nodes).map((n) => n.text || '').join('\n');
  assert.ok(texts.includes('你好'));
  assert.ok(texts.includes('条件里的话'));
  assert.ok(texts.includes('另一句'));
  assert.ok(texts.includes('想说什么'));
  assert.ok(Object.values(r.story.nodes).some((n) => n.speaker === '林澈'));
  const choice = Object.values(r.story.nodes).find((n) => n.type === 'choice');
  assert.deepEqual(choice.choices.map((c) => c.label), ['过去', '留下']);
  assert.ok(r.warnings.some((w) => w.includes('if 条件')));
  assert.ok(r.warnings.some((w) => w.includes('平铺')));
});

test('round-3: TyranoScript .ks labels/links/jumps parse and resolve', () => {
  const ks = [
    '*start',
    '车站的雨棚下，他正收起湿伞。[p]',
    '她站在柱子边，朝他挥了挥手。',
    '[link target=*left]「一起等雨停。」[/link]',
    '[link target="*right"]「先去买两杯热的。」[/link]',
    '[s]',
    '*left',
    '两个人并肩站在雨棚边。',
    '[jump target=*ending1]',
    '*right',
    '他跑进雨里买回两杯热茶。',
    '[jump target=*ending2]',
    '*ending1',
    '雨停时，她说：「下次下雨，我陪你一起等这场雨。」',
    '[s]',
    '*ending2',
    '茶还热着，雨声却小了。',
    '[s]'
  ].join('\n');
  const r = IMP.parseImport('auto', ks, 'demo.ks');
  assert.equal(r.format, 'tyrano');
  assertGraphSound(r.story);
  const choice = Object.values(r.story.nodes).find((n) => n.type === 'choice');
  assert.deepEqual(choice.choices.map((c) => c.label), ['「一起等雨停。」', '「先去买两杯热的。」']);
  assert.equal(r.stats.choiceNodes, 1);
  assert.ok(r.stats.endings >= 2);
});

test('round-3: compiled .rpyc / binary input is rejected with unrpa guidance', () => {
  assert.throws(() => IMP.parseImport('auto', 'not really text', 'script.rpyc'), /unrpa/);
  assert.throws(() => IMP.parseImport('auto', 'abc\u0000def', 'script.rpy'), /unrpa/);
});
