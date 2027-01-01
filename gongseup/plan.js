// 공부 계획 엔진. 화면과 무관한 순수 함수만 둔다.
const Plan = (() => {
  const pad = n => String(n).padStart(2, '0');
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const day = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const add = (s, n) => { const d = day(s); d.setDate(d.getDate() + n); return iso(d); };
  const gap = (a, b) => Math.round((day(b) - day(a)) / 864e5);
  const dow = s => day(s).getDay();

  // 책 종류: 단위와 1단위당 기본 분
  const TYPES = {
    basic: { n: '기본서', unit: '쪽', pace: 3 }, lecture: { n: '강의', unit: '강', pace: 45 },
    quiz: { n: '문제집', unit: '문제', pace: 2.5 }, past: { n: '기출', unit: '문제', pace: 2 }, note: { n: '요약·단어장', unit: '쪽', pace: 4 }
  };
  const UNITS = { '쪽': 3, '강': 45, '문제': 2.5, '단원': 60, '회': 80 };
  const R_ = ['basic', 'lecture', 'note'], Q = ['quiz', 'past'];
  const STAGES = {
    skim: { n: '훑어보기', f: .15, on: ['basic', 'note'], d: '목차와 제목만 빠르게 넘기며 전체 지도를 그린다' },
    read: { n: '정독', f: 1, on: R_, d: '이해하며 읽거나 듣는다. 시간이 가장 많이 든다' },
    solve: { n: '문제 풀이', f: 1, on: Q, d: '풀고, 채점하고, 틀린 번호를 표시한다' },
    wrong: { n: '오답 다시 풀기', f: .35, on: Q, d: '틀린 문제만 해설 없이 다시 푼다' },
    recall: { n: '백지 인출', f: .25, on: R_, d: '책을 덮고 기억나는 것을 전부 쓴 뒤 빈 곳을 채운다' },
    second: { n: '2회독', f: .5, on: R_, d: '표시한 곳 위주로 절반 시간에 다시 읽는다' },
    sum: { n: '한 장 요약', f: .3, on: ['basic', 'lecture'], d: '단원마다 한 장으로 줄인다' },
    mock: { n: '실전 모의', f: .6, on: Q, d: '시간을 재고 시험처럼 푼다' }
  };
  const LEVEL = { new: 1.3, some: 1, again: .7 };
  const r1 = x => Math.round(x * 10) / 10;

  const pace = (m, b, st) => Math.max(.2, (b.pace || UNITS[b.unit] || 3) * STAGES[st].f * (b.own ? 1 : LEVEL[m.level] || 1));
  function segs(m) {
    const o = [];
    for (const st of m.stages) for (const b of m.books) if (STAGES[st].on.includes(b.type) && b.total > 0) o.push({ id: st + '|' + b.id, st, b, total: b.total, p: pace(m, b, st), left: b.total });
    return o;
  }
  const mine = (m, logs) => logs.filter(l => l.m === m.id);
  const sum = (ls, f) => ls.reduce((a, l) => a + (+f(l) || 0), 0);
  function base(m, d) { if (d < m.start) return 0; if (m.over && m.over[d] !== undefined) return m.over[d]; return m.days[dow(d)] ? m.min : 0; }

  function sim(m, logs, today, max = 900) {
    const L = mine(m, logs), S = segs(m), before = L.filter(l => l.d < today), now = L.filter(l => l.d >= today);
    for (const s of S) s.left = Math.max(0, r1(s.total - sum(before.filter(l => l.seg === s.id), l => l.n)));
    const total = sum(S, s => s.total * s.p), doneOf = s => Math.min(s.total, sum(L.filter(l => l.seg === s.id), l => l.n));
    const done = sum(S, s => doneOf(s) * s.p), days = [], from = today > m.start ? today : m.start;
    let cap = m.min, extra = 0;
    const left0 = sum(S, s => s.left * s.p);
    if (m.miss === 'spread') { let n = 0; for (let d = from; d <= m.end; d = add(d, 1)) if (base(m, d)) n++; if (n) cap = Math.min(m.min * 1.5, Math.max(m.min, left0 / n)); }
    if (m.miss === 'next') for (let i = 1; i < 8; i++) { const d = add(today, -i), b = base(m, d); if (d < m.start) break; if (b) { extra = Math.min(m.min, Math.max(0, b - sum(before.filter(l => l.d === d && !l.ref), l => l.min))); break; } }
    let d = from, finish = null, owe = 0;
    for (let i = 0; i < max && S.some(s => s.left > 0); i++, d = add(d, 1)) {
      let c = base(m, d); if (!c) { if (d === today) for (const l of now) { const s = S.find(s => s.id === l.seg); if (s) s.left = Math.max(0, r1(s.left - l.n)); } continue; }
      if (c === m.min) c = cap; c += extra; extra = 0; const goal = c; c = Math.max(c * .4, c - owe); owe = 0;
      const tasks = [];
      for (const s of S) {
        if (c <= .5) break; if (s.left <= 0) continue;
        if (tasks.length && c < s.p * .5) break;
        const st = s.p > 20 ? .5 : 1, n = Math.min(s.left, Math.max(st, Math.round(c / s.p / st) * st));
        tasks.push({ seg: s.id, st: s.st, b: s.b, n: r1(n), from: r1(s.total - s.left), min: Math.max(1, Math.round(n * s.p)) }); c -= n * s.p;
      }
      if (c < 0) owe = -c;
      if (d === today) for (const s of S) { const t = tasks.find(t => t.seg === s.id), did = sum(now.filter(l => l.seg === s.id), l => l.n); s.left = Math.max(0, r1(s.left - Math.max(t ? t.n : 0, did))); }
      else for (const t of tasks) { const s = S.find(s => s.id === t.seg); s.left = Math.max(0, r1(s.left - t.n)); }
      if (tasks.length) { days.push({ d, tasks, min: sum(tasks, t => t.min), goal }); finish = d; }
    }
    const open = S.some(s => s.left > 0);
    return { days, finish: open ? null : finish, total: Math.round(total), done: Math.round(done), pct: total ? Math.min(1, done / total) : 0, cap: Math.round(cap), over: S.length > 0 && (open || (finish && finish > m.end)), segs: S.map(s => ({ ...s, did: doneOf(s) })) };
  }

  // 복습: 배운 기록마다 간격일이 지나면 한 번씩 돌아온다
  function reviews(m, logs, upto) {
    const L = mine(m, logs), hit = new Set(L.filter(l => l.ref).map(l => l.ref)), o = [];
    for (const l of L) {
      if (l.ref || !['read', 'solve', 'second'].includes((l.seg || '').split('|')[0])) continue;
      const iv = [...new Set([...(m.rev || []), ...(l.u === 1 ? [1, 2] : []), ...(l.again || [])])].sort((a, b) => a - b).map(i => ({ i, d: add(l.d, i) })).filter(x => x.d <= upto);
      const top = iv[iv.length - 1]; if (!top || hit.has(l.id + ':' + top.i)) continue;
      const b = m.books.find(b => b.id === l.seg.split('|')[1]); if (!b) continue;
      o.push({ ref: l.id + ':' + top.i, log: l, b, iv: top.i, due: top.d, min: Math.max(5, Math.round(l.min * .2 / 5) * 5) });
    }
    return o.sort((a, b) => (a.log.u || 2) - (b.log.u || 2) || (a.due < b.due ? -1 : 1));
  }

  const need = (m, logs, today) => { // 마감에 맞는 하루 분 (5분 단위)
    for (let x = Math.ceil(m.min / 5) * 5; x <= 480; x += x < 120 ? 5 : 15) if (!sim({ ...m, min: x, miss: 'push' }, logs, today).over) return x; return null;
  };
  const say = d => { const x = day(d); return `${x.getMonth() + 1}월 ${x.getDate()}일`; };
  const ends = s => s.finish ? `${say(s.finish)}에 끝남` : '아직 끝나는 날이 안 나옴';
  const WD = ['일', '월', '화', '수', '목', '금', '토'];

  // 마감을 못 맞출 때 고를 수 있는 길
  function fixes(m, logs, today) {
    const push = { ...m, miss: 'push' }, o = [], opt = (label, patch) => { const s = sim({ ...push, ...patch }, logs, today); o.push({ label, patch, effect: ends(s), ok: !s.over }); };
    const x = need(m, logs, today); if (x && x !== m.min) opt(`하루 ${x}분으로 늘리기`, { min: x });
    const off = [6, 0, 3, 1, 2, 4, 5].filter(i => !m.days[i]); if (off.length) { const k = off.slice(0, 2), dd = m.days.slice(); k.forEach(i => dd[i] = true); opt(`${k.map(i => WD[i]).join('·')}요일도 공부하기`, { days: dd }); }
    const drop = ['mock', 'second', 'sum', 'skim', 'recall', 'wrong'].find(s => m.stages.includes(s) && segs(m).some(g => g.st === s)); if (drop && m.stages.length > 1) opt(`'${STAGES[drop].n}' 단계 빼기`, { stages: m.stages.filter(s => s !== drop) });
    const f = sim(push, logs, today).finish; if (f && f > m.end) o.push({ label: `마감을 ${say(f)}로 옮기기`, patch: { end: f }, effect: '하루 분량은 그대로', ok: true });
    return o;
  }

  function advise(m, logs, today) {
    const L = mine(m, logs), s = sim(m, logs, today), o = []; if (s.pct >= 1) return o;
    const study = L.filter(l => !l.ref && l.seg);
    let miss = 0; for (let i = 1; i < 15; i++) { const d = add(today, -i); if (d < m.start || d < m.made) break; if (!base(m, d)) continue; if (L.some(l => l.d === d)) break; miss++; }
    if (miss >= 2 && !L.some(l => l.d === today)) {
      const n = m.days.filter(Boolean).length, dd = m.days.slice(); if (n > 3) { let k = n - 3; for (const i of [0, 6, 5, 3]) if (k && dd[i]) { dd[i] = false; k--; } }
      o.push({ key: 'miss', title: `공부하기로 한 날을 ${miss}번 연달아 놓쳤습니다`, why: '분량을 줄여서라도 오늘 다시 앉는 쪽이 이어 가기 쉽습니다.', opts: [
        { label: '오늘은 10분만', patch: { over: { ...m.over, [today]: 10 } }, effect: '내일부터 원래 분량' },
        ...(n > 3 ? [{ label: `주 ${dd.filter(Boolean).length}일로 줄이기`, patch: { days: dd }, effect: ends(sim({ ...m, days: dd }, logs, today)) }] : []),
        ...(m.min > 25 ? [{ label: `하루 ${Math.max(15, Math.round(m.min * .6 / 5) * 5)}분으로 줄이기`, patch: { min: Math.max(15, Math.round(m.min * .6 / 5) * 5) }, effect: ends(sim({ ...m, min: Math.max(15, Math.round(m.min * .6 / 5) * 5) }, logs, today)) }] : [])] });
    }
    if (s.over) o.push({ key: 'late', title: s.finish ? `이대로면 마감보다 ${gap(m.end, s.finish)}일 늦습니다` : '이대로면 마감 안에 끝나지 않습니다', why: `마감 ${say(m.end)}, 남은 공부 약 ${Math.ceil((s.total - s.done) / 60)}시간입니다.`, opts: fixes(m, logs, today).slice(0, 4) });
    const low = study.slice(-4).filter(l => l.u === 1);
    if (low.length >= 2) o.push({ key: 'low', title: `최근 기록 ${Math.min(4, study.length)}개 중 ${low.length}개가 '모르겠다'입니다`, why: '진도보다 이해를 먼저 채울 때일 수 있습니다.', opts: [
      ...(!m.stages.includes('recall') && m.books.some(b => R_.includes(b.type)) ? [{ label: "정독 뒤에 '백지 인출' 넣기", patch: { stages: put(m.stages, 'recall', 'read') }, effect: ends(sim({ ...m, stages: put(m.stages, 'recall', 'read') }, logs, today)) }] : []),
      ...(!m.rev.includes(1) ? [{ label: '다음 날 복습 켜기', patch: { rev: [1, ...m.rev] }, effect: '배운 다음 날 한 번 더' }] : []),
      ...(m.level !== 'new' ? [{ label: '진도 속도 늦추기', patch: { level: m.level === 'again' ? 'some' : 'new' }, effect: ends(sim({ ...m, level: m.level === 'again' ? 'some' : 'new' }, logs, today)) }] : [])] });
    for (const b of m.books) {
      const k = study.filter(l => /^(read|solve)\|/.test(l.seg) && l.seg.endsWith('|' + b.id) && l.min && l.n).slice(-6); if (k.length < 3) continue;
      const real = sum(k, l => l.min) / sum(k, l => l.n), plan = pace(m, b, 'read'), q = real / plan;
      if (q > 1.35 || q < .65) { const nb = m.books.map(x => x.id === b.id ? { ...x, pace: r1(real), own: true } : x); o.push({ key: 'pace' + b.id, title: `'${b.title}'은 1${b.unit}에 ${r1(real)}분 걸리고 있습니다`, why: `계획은 ${r1(plan)}분이었습니다.`, opts: [{ label: '실제 속도로 다시 계산', patch: { books: nb }, effect: ends(sim({ ...m, books: nb }, logs, today)) }] }); break; }
    }
    if (!s.over && s.finish && gap(s.finish, m.end) >= 7 && L.length >= 3) {
      const add1 = ['mock', 'second', 'recall', 'wrong'].find(x => !m.stages.includes(x) && m.books.some(b => STAGES[x].on.includes(b.type)));
      const less = Math.round(m.min * .75 / 5) * 5;
      o.push({ key: 'early', title: `마감보다 ${gap(s.finish, m.end)}일 먼저 끝날 속도입니다`, why: '남는 시간을 어디에 쓸지 고를 수 있습니다.', opts: [
        ...(add1 ? [{ label: `'${STAGES[add1].n}' 단계 추가`, patch: { stages: [...m.stages, add1] }, effect: ends(sim({ ...m, stages: [...m.stages, add1] }, logs, today)) }] : []),
        ...(less >= 15 ? [{ label: `하루 ${less}분으로 줄이기`, patch: { min: less }, effect: ends(sim({ ...m, min: less }, logs, today)) }] : []), { label: `마감을 ${say(s.finish)}로 당기기`, patch: { end: s.finish }, effect: '하루 분량은 그대로' }] });
    }
    return o.filter(x => x.opts.length);
  }
  const put = (a, x, after) => { const b = a.filter(y => y !== x), i = b.indexOf(after); b.splice(i < 0 ? b.length : i + 1, 0, x); return b; };
  const range = t => t.b.unit === '강' || t.b.unit === '단원' || t.b.unit === '회' ? `${t.n}${t.b.unit}` : `${Math.floor(t.from + (t.b.at || 0)) + 1}~${Math.floor(t.from + t.n + (t.b.at || 0))}${t.b.unit === '문제' ? '번' : '쪽'}`;
  return { iso, day, add, gap, dow, TYPES, UNITS, STAGES, WD, sim, reviews, advise, fixes, need, say, ends, segs, base, range, sum, r1, pace };
})();
if (typeof module !== 'undefined') module.exports = Plan;
