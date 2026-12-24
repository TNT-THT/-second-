/*
 * Random-assignment pool: beginner-friendly Luogu problems.
 * Only ids / titles / official links are listed — no problem statements
 * are copied. Difficulty labels are approximate teaching grades;
 * the official problem page always wins.
 */
(function (global) {
  'use strict';

  var POOL = [
    { pid: 'B2001', title: '入门测试题目', level: '入门' },
    { pid: 'B2002', title: 'Hello, World!', level: '入门' },
    { pid: 'B2005', title: '字符三角形', level: '入门' },
    { pid: 'B2007', title: 'A + B 问题', level: '入门' },
    { pid: 'B2008', title: '计算 (a+b)×c 的值', level: '入门' },
    { pid: 'B2016', title: '浮点数向零舍入', level: '入门' },
    { pid: 'B2017', title: '打印 ASCII 码', level: '入门' },
    { pid: 'B2025', title: '输出字符菱形', level: '入门' },
    { pid: 'B2033', title: 'A*B 问题', level: '入门' },
    { pid: 'P1001', title: 'A+B Problem', level: '入门' },
    { pid: 'P1008', title: '[NOIP1998 普及组] 三连击', level: '普及-' },
    { pid: 'P1009', title: '[NOIP1998 普及组] 阶乘之和', level: '普及-' },
    { pid: 'P1010', title: '[NOIP1998 普及组] 幂次方', level: '普及-' },
    { pid: 'P1046', title: '[NOIP2005 普及组] 陶陶摘苹果', level: '普及-' },
    { pid: 'P1047', title: '[NOIP2005 普及组] 校门外的树', level: '普及-' },
    { pid: 'P1048', title: '[NOIP2005 普及组] 采药', level: '普及-' },
    { pid: 'P1089', title: '[NOIP2004 普及组] 津津的储蓄计划', level: '普及-' },
    { pid: 'P3954', title: '[NOIP2017 普及组] 成绩', level: '普及-' },
    { pid: 'P5703', title: '【深基2.例5】苹果采购', level: '入门' }
  ];

  POOL.forEach(function (p) {
    p.url = 'https://www.luogu.com.cn/problem/' + p.pid;
  });

  global.LUOGU_POOL = POOL;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = POOL;
  }
})(typeof window !== 'undefined' ? window : globalThis);
