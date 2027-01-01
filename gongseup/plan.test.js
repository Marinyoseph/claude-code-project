const assert = require('assert'), P = require('./plan.js');
const m = { id: 'a', name: 'x', level: 'some', books: [{ id: 'b', type: 'basic', title: 'B', unit: '쪽', total: 300, pace: 3 }, { id: 'q', type: 'quiz', title: 'Q', unit: '문제', total: 200, pace: 2.5 }], stages: ['skim', 'read', 'recall', 'solve', 'wrong'], start: '2027-01-04', made: '2027-01-04', end: '2027-02-28', days: [0, 1, 1, 1, 1, 1, 0].map(Boolean), min: 60, rev: [1, 3, 7], miss: 'spread', over: {} };
const T = '2027-01-04';
let s = P.sim(m, [], T);
for (const g of s.segs) assert.equal(P.r1(P.sum(s.days.flatMap(d => d.tasks).filter(t => t.seg === g.id), t => t.n)), g.total, g.id); // 모든 분량이 정확히 배정
assert(s.finish && !s.over); assert(s.days.every(d => m.days[P.dow(d.d)]));
const tight = { ...m, end: '2027-01-15' }; assert(P.sim(tight, [], T).over); const f = P.fixes(tight, [], T); assert(f.some(x => x.ok));
for (const x of f.filter(x => x.ok)) assert(!P.sim({ ...tight, ...x.patch, miss: 'push' }, [], T).over, x.label);
const logs = [{ id: 'l1', m: 'a', seg: 'read|b', n: 20, min: 60, u: 1, d: '2027-01-04' }];
assert.equal(P.reviews(m, logs, '2027-01-05').length, 1); assert.equal(P.reviews(m, [...logs, { id: 'l2', m: 'a', ref: 'l1:1', d: '2027-01-05', min: 10 }], '2027-01-05').length, 0);
const off = { ...m, over: { '2027-01-04': 0 } }; assert.notEqual(P.sim(off, [], T).days[0].d, T);
assert(P.advise(m, [], '2027-01-08').some(a => a.key === 'miss'));
const lec = { ...m, books: [{ id: 'v', type: 'lecture', title: 'V', unit: '강', total: 10, pace: 45 }], min: 30 }; s = P.sim(lec, [], T); assert.equal(P.sum(s.days.flatMap(d => d.tasks).filter(t => t.seg === 'read|v'), t => t.n), 10);
assert.equal(P.sim(m, [], T).days[0].tasks[0].st, 'skim'); assert(P.sim({ ...m, days: Array(7).fill(false) }, [], T).over);
console.log('ok', P.ends(P.sim(m, [], T)), f.map(x => x.label + ' ' + x.effect), P.need(tight, [], T));
