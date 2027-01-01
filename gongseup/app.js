{
  const VER = new URL(document.currentScript.src, location.href).searchParams.get('v'); // 배포할 때 붙는 버전
  const $ = s => document.querySelector(s), P = Plan, T = () => P.iso(new Date());
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const uid = k => k + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const LS = { get(k) { try { return JSON.parse(localStorage.getItem('gs.' + k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem('gs.' + k, JSON.stringify(v)); } catch {} } };
  const S = { items: {}, pend: LS.get('pend') || {}, view: 'today', ready: false, col: null, note: '', draft: null, step: 0, sel: null, month: null, timer: LS.get('timer'), wk: {}, opened: false };

  /* ---------- 저장 ---------- */
  const over = () => { for (const k in S.pend) S.pend[k] ? S.items[k] = S.pend[k] : delete S.items[k]; };
  function put(id, o) { o ? S.items[id] = o : delete S.items[id]; S.pend[id] = o; LS.set('pend', S.pend); LS.set('items', S.items); flush(); }
  let busy = false;
  async function flush() {
    if (busy || !S.col || !S.live) return; busy = true;
    for (let id; (id = Object.keys(S.pend)[0]);) {
      const v = S.pend[id];
      try { v ? await S.col.doc(id).set(JSON.parse(JSON.stringify(v))) : await S.col.doc(id).delete(); if (S.pend[id] === v) { delete S.pend[id]; LS.set('pend', S.pend); } S.note = ''; }
      catch (e) { S.note = '저장이 늦어지고 있습니다. 기록은 이 기기에 남아 있고 다시 연결되면 올라갑니다.'; if (e && e.code !== 'invalid_argument') setTimeout(flush, 15000); break; }
    }
    busy = false;
  }
  async function connect() {
    const local = () => { if (S.ready) return; S.items = LS.get('items') || {}; over(); S.ready = true; render(); };
    if (!window.claude?.use) { S.note = '지금은 이 브라우저에만 저장됩니다.'; return local(); }
    const tm = setTimeout(() => { S.note = '저장소 연결을 기다리는 중입니다. 기록은 우선 이 기기에 남습니다.'; local(); }, 10000);
    const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]), id = user && await user.id();
    if (!db || !id) { clearTimeout(tm); S.note = '지금은 이 브라우저에만 저장됩니다.'; local(); return render(); }
    S.col = db.collection('data/users/' + id);
    S.col.onSnapshot(q => {
      if (q.metadata.fromCache) return; clearTimeout(tm); S.live = true; S.note = '';
      S.items = Object.fromEntries(q.docs.map(d => [d.id, d.data()])); over(); LS.set('items', S.items); S.ready = true; soft(); flush();
    }, () => { clearTimeout(tm); S.live = false; S.note = '저장소 연결이 끊겼습니다. 새로 연 뒤 이어서 저장됩니다.'; local(); render(); });
  }
  const typing = () => { const a = document.activeElement; return a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && $('#main').contains(a); };
  const soft = () => { if (!typing() && !S.draft) render(); };
  const of = k => Object.entries(S.items).filter(([, v]) => v && v.kind === k).map(([id, v]) => ({ ...v, id }));
  const ops = () => of('m').filter(m => !m.closed).sort((a, b) => a.made < b.made ? -1 : 1), logs = () => of('l');
  const pref = () => S.items.profile || { kind: 'p' }, setPref = o => put('profile', { ...pref(), ...o });
  const patch = (id, o) => { const m = { ...S.items[id], ...o }; delete m.id; put(id, m); };
  let tt; function toast(msg, undo) { const e = $('#toast'); e.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button>되돌리기</button>' : ''}`; e.classList.add('on'); if (undo) e.querySelector('button').onclick = () => { undo(); e.classList.remove('on'); render(); }; clearTimeout(tt); tt = setTimeout(() => e.classList.remove('on'), undo ? 8000 : 3500); }

  // 배포된 사이트에서만: 새 버전이 올라오면 알린다 (짜던 작전과 타이머는 새로고침해도 남는다)
  let told = false;
  async function checkUpdate() {
    if (!VER || told || !S.opened) return;
    try { const v = (await (await fetch('version.json', { cache: 'no-store' })).json()).version; if (!v || v === VER || told) return; } catch { return; }
    told = true; const e = document.createElement('div'); e.id = 'upd'; e.setAttribute('role', 'status'); e.innerHTML = '<span>새 버전이 나왔습니다. 기록은 그대로 남습니다.</span><button class="go">새로고침</button><button class="later">나중에</button>';
    e.querySelector('.go').onclick = () => location.reload(); e.querySelector('.later').onclick = () => e.remove(); $('#app').prepend(e);
  }
  setInterval(checkUpdate, 30 * 6e4);

  /* ---------- 그림: 나태함과 내 기체 ---------- */
  const rnd = i => { const x = Math.sin(i * 91.7) * 4375.5; return x - Math.floor(x); };
  function ship(pct, scars) {
    const n = Math.min(9, Math.ceil(pct * 9)), xs = [560, 700, 450, 800, 630, 390, 850, 505, 750], sc = Math.min(6, scars), gap = Math.max(0, pct - .55) * 70;
    const blaze = (a, b) => xs.slice(0, n).map((x, i) => x < a || x >= b ? '' : `<g transform="translate(${x} ${176 + i % 3 * 9}) scale(${(.55 + pct * .35 + i % 3 * .16).toFixed(2)})"><circle r="34" fill="#b3340f" opacity=".45"/><path d="M-30 6C-42-14-26-20-24-34C-10-32-8-44 6-40C12-30 30-32 30-14C42-2 28 14 16 14C4 26-22 22-30 6Z" fill="#f0641e"/><path d="M-17 4C-24-10-10-14-8-24C4-24 16-20 17-8C24 4 8 12 0 11C-8 14-15 11-17 4Z" fill="#ffc04a"/><circle r="6" cy="-4" fill="#fff3cf"/>${[0, 1, 2, 3, 4].map(k => `<path d="M${(rnd(i * 7 + k) - .5) * 110} ${-20 - rnd(i * 5 + k + 40) * 60}l5-3 3 5-5 3z" fill="#8a7a70"/>`).join('')}</g>`).join('');
    const gr = (a, b, s) => Array.from({ length: 26 }, (_, i) => { const x = a + rnd(i + s) * (b - a - 14), h = 3 + rnd(i * 3 + s) * 13; return `<rect x="${x.toFixed(0)}" y="${(178 - h).toFixed(0)}" width="${(5 + rnd(i * 5 + s) * 13).toFixed(0)}" height="${h.toFixed(0)}" fill="${i % 3 ? '#6b6766' : '#4d4a4c'}"/>`; }).join('') + Array.from({ length: 17 }, (_, i) => `<rect x="${(a + 10 + rnd(i * 2 + s) * (b - a - 26)).toFixed(0)}" y="${(186 + rnd(i * 9 + s) * 30).toFixed(0)}" width="${i % 3 ? 4 : 9}" height="2.5" fill="#ffc98a"/>`).join('');
    const pl = `<g transform="translate(150 ${142 + sc * 5}) rotate(${sc * 2 - 6})">${sc > 2 ? '<path d="M-60 0C-100-14-130 6-190-16C-140-34-100-24-56-12Z" fill="#c8512a" opacity=".55"/>' : '<path d="M-58-4L-150 0L-58 6Z" fill="#5fdcf2" opacity=".6"/>'}<path d="M-56-8L-20-12C20-14 52-6 82 2C50 10 10 12-20 11L-56 8Z" fill="#c4cace"/><path d="M-56 8L-20 11C10 12 50 10 82 2L-56 1Z" fill="#7f8a94"/><path d="M-54-7L-76-32L-60-32L-30-11Z" fill="#d23a1e"/><path d="M14-10C22-19 40-15 48-6Z" fill="#5fd0e0"/><path d="M-34 5L10 6L${sc > 3 ? '18 17L4 14L-6 20' : '46 34L34 37'}Z" fill="#9aa5ad"/><path d="M-62-7H-54V8H-62Z" fill="#25282d"/>${Array.from({ length: sc }, (_, i) => `<circle cx="${-40 + i * 15}" cy="${i % 2 * 6 - 4}" r="2.8" fill="#120806"/>`).join('')}</g>`;
    return `<svg viewBox="0 0 1000 340" preserveAspectRatio="xMidYMax slice" role="img" aria-label="나태함 피해 ${Math.round(pct * 100)}퍼센트">${Array.from({ length: 60 }, (_, i) => `<circle cx="${(rnd(i) * 1000).toFixed(0)}" cy="${(rnd(i + 200) * 250).toFixed(0)}" r="${(.5 + rnd(i + 70) * 1.1).toFixed(1)}" fill="#dfeaff" opacity=".7"/>`).join('')}
      <ellipse cx="560" cy="1012" rx="1500" ry="756" fill="#2f7fd6" opacity=".35"/><ellipse cx="560" cy="1012" rx="1480" ry="742" fill="#a9dcff"/><ellipse cx="560" cy="1016" rx="1480" ry="740" fill="#1d5fb4"/><path d="M90 316Q220 296 380 304T640 300Q520 318 400 318T90 316ZM620 330Q760 306 930 318Q820 336 620 330Z" fill="#dcefff" opacity=".65"/>
      <g transform="translate(${(-gap).toFixed(0)} ${(gap * .5).toFixed(0)}) rotate(${(-gap * .22).toFixed(1)} 480 200)"><path d="M610 178H372L318 190L300 200H350L330 212L352 224H598L612 208L600 194Z" fill="#7c7470"/><path d="M350 200H606V224H352L330 212Z" fill="#544e4d"/>${gr(372, 600, 3)}${blaze(0, 605)}</g>
      <g transform="translate(${gap.toFixed(0)} 0) rotate(${(gap * .16).toFixed(1)} 760 200)"><path d="M604 178H884L902 190V216L884 228H596L608 208L596 194Z" fill="#7c7470"/><path d="M604 202H902V216L884 228H596Z" fill="#544e4d"/>${gr(616, 880, 9)}<path d="M756 178V146H770V126H800V146H812V178Z" fill="#6b6766"/><path d="M770 126H800V132H770Z" fill="#a8321e"/><path d="M784 126V98" stroke="#6b6766" stroke-width="3"/><path d="M902 192L960 203L902 214Z" fill="#ff9a4a" opacity=".85"/><text x="640" y="220" font-size="18" fill="#f3dfcd" font-family="Black Han Sans,sans-serif">나태함</text>${blaze(605, 1000)}</g>${pl}</svg>`;
  }

  /* ---------- 오늘 ---------- */
  const missed = (m, L, n = 14) => { let c = 0; for (let i = 1; i <= n; i++) { const d = P.add(T(), -i); if (d >= m.made && P.base(m, d) && !L.some(l => l.m === m.id && l.d === d)) c++; } return c; };
  const amt = l => l.ref ? '복습' : `${P.r1(l.n)}${l.unit || ''}`;
  const hm = m => m >= 60 ? `${Math.floor(m / 60)}시간${m % 60 ? ` ${Math.round(m % 60)}분` : ''}` : `${Math.round(m)}분`;
  function vToday() {
    const L = logs(), M = ops(), t = T();
    if (!M.length) return `<div class="hero">${ship(0, 0)}<div class="txt"><h2>나태함, 아직 멀쩡함</h2><p>첫 작전을 짜야 공격할 수 있습니다.</p></div></div><section class="band"><div class="in stack"><h2>공부할 책부터 고릅시다</h2><p>목표, 책, 과정, 일정, 점검을 하나씩 고르면 오늘 할 분량이 나옵니다. 단계마다 제안이 있고, 결정은 직접 합니다.</p><div><button class="go" data-a="new">작전 짜기</button></div>${notice()}</div></section>`;
    const A = M.map(m => ({ m, s: P.sim(m, L, t) })), tot = P.sum(A, a => a.s.total), pct = tot ? P.sum(A, a => a.s.done) / tot : 0, sc = P.sum(A, a => missed(a.m, L));
    const did = P.sum(L.filter(l => l.d === t), l => l.min);
    let left = 0; const tasks = [];
    for (const { m, s } of A) {
      const d = s.days.find(x => x.d === t);
      for (const k of d ? d.tasks : []) { const g = P.sum(L.filter(l => l.m === m.id && l.d === t && l.seg === k.seg), l => l.n), q = Math.min(1, g / k.n); if (q < 1) left += k.min * (1 - q); tasks.push(`<div class="task ${q >= 1 ? 'done' : ''}"><div><b>${esc(k.b.title)} ${P.range(k)}</b><span class="s">${P.STAGES[k.st].n}, 약 ${hm(k.min)}${M.length > 1 ? `, ${esc(m.name)}` : ''}${m.slot ? `, ${esc(m.slot)}` : ''}</span></div><div class="row">${q >= 1 ? '<span>끝냄</span>' : `<button data-a="log" data-m="${m.id}" data-seg="${k.seg}" data-n="${P.r1(k.n - g)}" data-min="${Math.round(k.min * (1 - q))}">기록만</button><button class="go" data-a="focus" data-m="${m.id}" data-seg="${k.seg}" data-n="${P.r1(k.n - g)}" data-min="${Math.round(k.min * (1 - q))}">시작</button>`}</div>${q > 0 && q < 1 ? `<div class="bar"><i style="width:${q * 100}%"></i></div>` : ''}</div>`); }
    }
    const rv = M.flatMap(m => P.reviews(m, L, t).map(r => ({ ...r, m }))), show = rv.slice(0, 5); left += P.sum(show, r => r.min);
    const HOW = { explain: '책을 덮고 세 문장으로 설명해 보기', solve: '관련 문제 세 개 풀어 보기', blank: '백지에 기억나는 것 전부 쓰기' };
    const revs = show.map(r => `<div class="task"><div><b>${esc(r.b.title)} ${r.log.from !== undefined ? P.range({ b: r.b, from: r.log.from, n: r.log.n }) : amt(r.log)}</b><span class="s">${r.log.u === 1 ? '모르겠다고 한 곳. ' : ''}${P.say(r.log.d)}에 공부함. ${HOW[r.m.check] || HOW.explain}</span></div><div class="row"><button data-a="log" data-m="${r.m.id}" data-ref="${r.ref}" data-min="${r.min}">기록만</button><button class="go" data-a="focus" data-m="${r.m.id}" data-ref="${r.ref}" data-min="${r.min}">복습 시작</button></div></div>`).join('');
    const hide = pref().hide || {}, adv = A.flatMap(({ m }) => P.advise(m, L, t).filter(x => hide[m.id + x.key] !== t).map(x => ({ x, m }))).slice(0, 2);
    const rest = !tasks.length && !rv.length, all = A.every(a => a.s.pct >= 1), next = A.map(a => a.s.days.find(x => x.d > t)?.d).filter(Boolean).sort()[0];
    return `<div class="hero">${ship(pct, sc)}<div class="txt"><h2>${all ? '나태함, 격침' : left > 1 ? `오늘 ${hm(left)} 남았습니다` : rest ? '오늘은 정비하는 날' : '오늘 공습 완료'}</h2><p>나태함 피해 ${Math.round(pct * 100)}%${did ? `. 오늘 ${hm(did)} 공부함` : ''}${sc ? `. 2주 동안 놓친 날 ${sc}일, 내 기체도 그만큼 상했습니다` : ''}</p></div></div>
    <section class="band"><div class="in two"><div class="stack"><div><h3 style="margin-bottom:12px">오늘 할 공부</h3>${tasks.join('') || `<p class="s">${all ? '모든 분량을 끝냈습니다. 새 작전을 짤 수 있습니다.' : next ? `다음 공부는 ${P.say(next)}입니다.` : '배정된 분량이 없습니다. 작전에서 요일을 확인해 보세요.'}</p>${!all && next ? `<div class="row" style="margin-top:12px"><button class="go" data-a="early" data-m="${A.find(a => a.s.pct < 1).m.id}">오늘 30분 먼저 하기</button></div>` : ''}`}</div>${revs ? `<div><h3 style="margin-bottom:12px">다시 볼 것</h3>${revs}${rv.length > 5 ? `<p class="s" style="margin-top:8px">${rv.length - 5}개가 더 있습니다. 끝내면 이어서 나옵니다.</p>` : ''}</div>` : ''}<div class="row"><button data-a="log">다른 공부 기록하기</button>${all ? '<button class="go" data-a="new">새 작전 짜기</button>' : ''}</div>${notice()}</div>
    <div>${adv.map(({ x, m }) => advCard(x, m)).join('') || `<h3>작전 진행</h3><div class="stack" style="margin-top:12px">${A.map(({ m, s }) => `<div><div class="row sp"><b>${esc(m.name)}</b><span>${Math.round(s.pct * 100)}%</span></div><div class="bar"><i style="width:${s.pct * 100}%"></i></div><span class="s">${s.pct >= 1 ? '완료' : `${P.ends(s)}. 마감 ${P.say(m.end)}`}</span></div>`).join('')}</div>`}</div></div></section>`;
  }
  const notice = () => S.note ? `<p class="s">${esc(S.note)}</p>` : '';
  const book = {}; // 제안 버튼 → 적용할 변경
  function advCard(x, m) { return `<div class="adv"><span class="s">참모 제안${ops().length > 1 ? `, ${esc(m.name)}` : ''}</span><h3>${esc(x.title)}</h3><p class="s">${esc(x.why)}</p><div class="opts">${x.opts.map((o, i) => { const k = m.id + x.key + i; book[k] = { m: m.id, o }; return `<button class="${i ? '' : 'go2'}" data-a="apply" data-k="${k}"><b>${esc(o.label)}</b><span class="s">${esc(o.effect)}</span></button>`; }).join('')}<button data-a="hide" data-k="${m.id + x.key}">그대로 갑니다</button></div></div>`; }

  /* ---------- 일정 ---------- */
  function vPlan() {
    const M = ops(), L = logs(), t = T(); if (!M.length) return empty('일정은 작전을 짜면 채워집니다');
    S.month ||= t.slice(0, 7); S.sel ||= t; const [y, mo] = S.month.split('-').map(Number), first = P.iso(new Date(y, mo - 1, 1)), n = new Date(y, mo, 0).getDate();
    const sims = M.map(m => ({ m, s: P.sim(m, L, t) })), plan = {}; for (const { m, s } of sims) for (const d of s.days) (plan[d.d] ||= []).push({ m, d });
    const cells = Array.from({ length: n }, (_, i) => {
      const d = P.add(first, i), done = P.sum(L.filter(l => l.d === d), l => l.min), pl = P.sum(plan[d] || [], x => x.d.min), was = d < t && M.some(m => d >= m.made && P.base(m, d));
      const tx = d < t ? (done ? hm(done) : was ? '놓침' : '') : done && d === t ? hm(done) : pl ? hm(pl) : '';
      return `<button data-a="day" data-d="${d}" class="${d === t ? 'now ' : ''}${done ? 'fin ' : was ? 'missed ' : ''}${d === S.sel ? 'sel ' : ''}${M.some(m => m.end === d) ? 'end' : ''}" aria-label="${P.say(d)} ${tx}"><b>${i + 1}</b><em>${tx.replace('시간', '시간 ')}</em></button>`;
    }).join('');
    const d = S.sel, dl = L.filter(l => l.d === d);
    return `<section class="band"><div class="in two"><div class="stack"><div class="row sp"><h2>${y}년 ${mo}월</h2><div class="row"><button data-a="mon" data-n="-1" aria-label="이전 달">이전</button><button data-a="mon" data-n="0">오늘</button><button data-a="mon" data-n="1" aria-label="다음 달">다음</button></div></div>
    <div class="cal">${P.WD.map(w => `<span>${w}</span>`).join('')}${'<i></i>'.repeat(P.dow(first))}${cells}</div><p class="s">짙은 칸은 공부한 날, 아래 붉은 띠는 마감일입니다. 앞으로의 분량은 기록에 맞춰 날마다 다시 나뉩니다.</p></div>
    <div class="stack"><h3>${P.say(d)} ${P.WD[P.dow(d)]}요일</h3>${dl.map(logRow).join('')}${d >= t ? (plan[d] || []).flatMap(x => x.d.tasks.map(k => `<p><b>${esc(k.b.title)} ${P.range(k)}</b><br><span class="s">${P.STAGES[k.st].n}, 약 ${hm(k.min)}</span></p>`)).join('') || '<p class="s">배정된 공부가 없습니다.</p>' : dl.length ? '' : '<p class="s">기록이 없습니다.</p>'}
    ${d >= t ? M.map(m => { const c = P.base(m, d), o = m.over?.[d]; return `<fieldset><legend style="font-size:18px">${M.length > 1 ? esc(m.name) + ', ' : ''}이날은 어떻게 할까요</legend><div class="row">${[[0, '쉬기'], [15, '15분'], [30, '30분'], [60, '1시간'], [120, '2시간'], [180, '3시간']].map(([v, l]) => `<button data-a="over" data-m="${m.id}" data-n="${v}" aria-pressed="${c === v}">${l}</button>`).join('')}${o !== undefined ? `<button class="bare" data-a="over" data-m="${m.id}" data-n="x">원래대로</button>` : ''}</div></fieldset>`; }).join('') : `<button data-a="log" data-d="${d}">이날 공부 기록하기</button>`}</div></div></section>`;
  }
  const empty = h => `<section class="band"><div class="in stack"><h2>${h}</h2><p>목표와 책을 고르는 것부터 시작합니다.</p><div><button class="go" data-a="new">작전 짜기</button></div></div></section>`;
  function logRow(l) { const m = S.items[l.m], b = m?.books?.find(b => b.id === (l.seg || '').split('|')[1]); return `<div class="log"><div><b>${esc(b?.title || l.what || '자유 공부')}</b> ${l.seg || l.ref ? amt(l) : ''}<br><span class="s">${P.say(l.d)}, ${hm(l.min)}, ${['', '모르겠다', '애매하다', '알겠다'][l.u] || ''}${l.note ? `. ${esc(l.note)}` : ''}</span></div><button class="bare" data-a="edit" data-id="${l.id}">고치기</button></div>`; }

  /* ---------- 점검 ---------- */
  function vCheck() {
    const M = ops(), L = logs(), t = T(); if (!M.length && !L.length) return empty('점검할 기록이 아직 없습니다');
    const D = Array.from({ length: 14 }, (_, i) => P.add(t, i - 13)).map(d => ({ d, p: P.sum(M.filter(m => d >= m.made), m => P.base(m, d)), r: P.sum(L.filter(l => l.d === d), l => l.min) })), mx = Math.max(30, ...D.flatMap(x => [x.p, x.r]));
    const W = D.slice(7), w = P.sum(W, x => x.r), pw = P.sum(D.slice(0, 7), x => x.r), due = D.filter(x => x.p && (x.d < t || x.r)), kept = due.filter(x => x.r).length;
    let run = 0; for (let i = 0; i < 400; i++) { const d = P.add(t, -i); if (L.some(l => l.d === d)) run++; else if (i && M.some(m => d >= m.made && P.base(m, d))) break; else if (i && !M.some(m => d >= m.made)) break; }
    const weak = L.filter(l => l.u === 1 && l.seg && !l.ref).filter(l => !L.some(x => x.ref?.startsWith(l.id + ':') && x.u === 3)).sort((a, b) => b.t - a.t).slice(0, 6), q = S.wk;
    const Q = (k, h, o) => `<fieldset><legend>${h}</legend><div class="row">${o.map(([v, l]) => `<button data-a="wk" data-k="${k}" data-v="${v}" aria-pressed="${q[k] === v}">${l}</button>`).join('')}</div></fieldset>`;
    const m = M.find(m => m.id === q.m) || M[0]; let ans = '';
    if (m && q.load && q.when && q.how) {
      const o = [], eff = p => P.ends(P.sim({ ...m, ...p }, L, t)), r5 = x => Math.max(10, Math.round(x / 5) * 5);
      const add = (label, p, e) => o.push({ label, patch: p, effect: e || eff(p) });
      if (q.load === 'hard') { add(`하루 ${r5(m.min * .75)}분으로 줄이기`, { min: r5(m.min * .75) }); add('한 번에 앉는 시간을 25분으로', { block: 25 }, '쉬는 횟수가 늘어남'); }
      if (q.load === 'easy') add(`하루 ${r5(m.min * 1.25)}분으로 늘리기`, { min: r5(m.min * 1.25) });
      if (q.when === 'no') for (const s of ['새벽', '점심', '저녁', '밤'].filter(s => s !== m.slot).slice(0, 2)) add(`시간대를 ${s}으로 옮기기`, { slot: s }, '오늘 화면에 표시됨');
      if (q.how === 'forget') { if (!m.stages.includes('recall') && m.books.some(b => P.STAGES.recall.on.includes(b.type))) add("'백지 인출' 단계 넣기", { stages: [...m.stages, 'recall'] }); if (!m.rev.includes(3)) add('3일 뒤 복습 켜기', { rev: [...m.rev, 3].sort((a, b) => a - b) }, '배운 것이 3일 뒤 다시 나옴'); if (m.check !== 'blank') add('복습을 백지 쓰기로 바꾸기', { check: 'blank' }, '복습 안내가 바뀜'); }
      ans = o.length ? advCard({ key: 'wk', title: '이번 주 답에 맞춘 선택지', why: '하나만 고르고 일주일 써 보는 편이 효과를 보기 쉽습니다.', opts: o.slice(0, 5) }, m) : '<div class="why"><b>지금 방식을 유지하세요</b><p>분량, 시간대, 방법이 모두 맞는다고 답했습니다.</p></div>';
      if (q.how === 'other') ans += `<button data-a="editop" data-id="${m.id}" data-s="2">과정 직접 바꾸기</button>`;
    }
    return `<section class="band alt"><div class="in stack"><h2>${kept && kept === due.length ? '계획한 날을 모두 지켰습니다' : due.length ? `계획한 ${due.length}일 중 ${kept}일을 지켰습니다` : '첫 기록을 기다리고 있습니다'}</h2>
    <div class="days">${D.map(x => `<div title="${P.say(x.d)} 계획 ${x.p}분, 실제 ${x.r}분"><span class="slot"><i class="p" style="height:${x.p / mx * 100}%"></i><i class="r" style="height:${x.r / mx * 100}%"></i></span>${+x.d.slice(8)}</div>`).join('')}</div><p class="s">최근 14일. 점선은 계획, 붉은 막대는 실제 공부한 시간이며 가장 높은 칸이 ${hm(mx)}입니다.</p>
    <div class="nums"><div><b>${P.r1(w / 60)}시간</b>최근 7일${pw ? `, 그 전 ${P.r1(pw / 60)}시간` : ''}</div><div><b>${run}일</b>이어서 공부함</div><div><b>${P.r1(P.sum(L, l => l.min) / 60)}시간</b>지금까지</div></div></div></section>
    <section class="band"><div class="in two"><div class="stack"><h2>이번 주는 어땠나요</h2>${m ? `${M.length > 1 ? Q('m', '어떤 작전인가요', M.map(x => [x.id, esc(x.name)])) : ''}${Q('load', '하루 분량', [['hard', '버거웠다'], ['fit', '맞았다'], ['easy', '남았다']])}${Q('when', '공부한 시간대', [['yes', '잘 맞았다'], ['no', '자주 끊겼다']])}${Q('how', '공부 방법', [['ok', '잘 남는다'], ['forget', '금방 잊는다'], ['other', '바꾸고 싶다']])}${ans || '<p class="s">세 가지에 답하면 바꿀 수 있는 선택지가 나옵니다.</p>'}` : '<p class="s">진행 중인 작전이 없습니다.</p>'}</div>
    <div class="stack"><h3>아직 모르는 곳</h3>${weak.map(l => { const b = S.items[l.m]?.books?.find(b => b.id === l.seg.split('|')[1]); return b ? `<div class="log"><div><b>${esc(b.title)} ${l.from !== undefined ? P.range({ b, from: l.from, n: l.n }) : amt(l)}</b><br><span class="s">${P.say(l.d)}${l.note ? `. ${esc(l.note)}` : ''}</span></div><button data-a="again" data-id="${l.id}">오늘 다시 보기</button></div>` : ''; }).join('') || "<p class=\"s\">기록할 때 '모르겠다'를 고르면 여기에 모입니다.</p>"}
    <h3 style="margin-top:14px">기록</h3>${[...L].sort((a, b) => b.d < a.d ? -1 : b.d > a.d ? 1 : b.t - a.t).slice(0, S.more ? 200 : 8).map(logRow).join('') || '<p class="s">아직 없습니다.</p>'}${L.length > 8 && !S.more ? '<button data-a="more">기록 더 보기</button>' : ''}</div></div></section>`;
  }

  /* ---------- 작전 목록 ---------- */
  function vOps() {
    const L = logs(), t = T(), M = ops(), old = of('m').filter(m => m.closed);
    return `<section class="band"><div class="in stack"><div class="row sp"><h2>내 작전</h2><button class="go" data-a="new">새 작전 짜기</button></div>${M.length ? '' : '<p>아직 작전이 없습니다.</p>'}</div></section>
    ${M.map((m, i) => { const s = P.sim(m, L, t); return `<section class="band ${i % 2 ? '' : 'alt'}"><div class="in stack"><div class="row sp"><h3 style="font-size:28px">${esc(m.name)}</h3><div class="row"><button data-a="editop" data-id="${m.id}">고치기</button><button data-a="close" data-id="${m.id}">마치기</button><button class="bare" data-a="delop" data-id="${m.id}">지우기</button></div></div>${m.why ? `<p>${esc(m.why)}</p>` : ''}<p class="${s.over ? 'bad' : ''}">${s.pct >= 1 ? '모든 분량을 끝냈습니다.' : `${P.ends(s)}. 마감 ${P.say(m.end)}, 하루 ${m.min}분, ${m.days.map((x, i) => x ? P.WD[i] : '').join('')}`}</p><div class="stack">${s.segs.map(g => `<div><div class="row sp"><span>${P.STAGES[g.st].n}, ${esc(g.b.title)}</span><span class="s">${P.r1(g.did)} / ${g.total}${esc(g.b.unit)}</span></div><div class="bar"><i style="width:${g.did / g.total * 100}%"></i></div></div>`).join('')}</div></div></section>`; }).join('')}
    <section class="band"><div class="in stack">${old.length ? `<h3>마친 작전</h3>${old.map(m => `<div class="log"><span>${esc(m.name)}</span><button data-a="reopen" data-id="${m.id}">다시 열기</button></div>`).join('')}` : ''}<h3>앱을 열 때</h3><div class="row"><button data-a="intro" data-v="full" aria-pressed="${LS.get('intro') !== 'short'}">전투 장면 전체</button><button data-a="intro" data-v="short" aria-pressed="${LS.get('intro') === 'short'}">마지막 장면만</button><button class="bare" data-a="replay">지금 다시 보기</button></div>${notice()}</div></section>`;
  }

  /* ---------- 작전 짜기 ---------- */
  const GOALS = {
    exam: { n: '시험·자격증', d: '날짜가 정해진 시험에 합격한다', b: ['basic', 'past'], p: 'under', why: '시험은 나온 문제의 모양을 아는 것이 중요해서 기본서와 기출을 함께 잡습니다.' },
    school: { n: '학교 공부', d: '내신이나 수능 과목 점수를 올린다', b: ['basic', 'quiz'], p: 'under', why: '교과서나 기본서로 이해하고 문제집으로 확인하는 조합입니다.' },
    lang: { n: '외국어', d: '읽고 듣고 말할 수 있게 된다', b: ['note', 'lecture'], p: 'loop', why: '외국어는 자주 반복해 만나는 양이 중요해서 회독형과 짧은 복습 간격을 권합니다.' },
    work: { n: '일에 쓸 기술', d: '배워서 바로 업무에 쓴다', b: ['lecture', 'basic'], p: 'under', why: '강의로 큰 흐름을 잡고 책은 필요한 곳을 깊게 보는 조합입니다.' },
    read: { n: '교양·독서', d: '끝까지 읽고 내 말로 남긴다', b: ['basic'], p: 'loop', why: '한 권을 끝까지 보는 것이 먼저라 책은 하나만 권합니다.' }
  };
  const PRE = { under: { n: '이해 먼저', s: ['skim', 'read', 'recall', 'solve', 'wrong'], d: '읽고, 떠올리고, 문제로 확인' }, quiz: { n: '문제 먼저', s: ['solve', 'wrong', 'read', 'mock'], d: '문제로 약한 곳을 찾고 책으로 메움' }, loop: { n: '반복 회독', s: ['skim', 'read', 'second', 'sum', 'solve'], d: '여러 번 돌리며 한 장으로 줄임' }, real: { n: '실전 대비', s: ['read', 'solve', 'wrong', 'mock'], d: '문제 풀이와 모의시험에 집중' } };
  const CHOOSE = { basic: ['목차만 보고 배울 순서가 그려지는가', '아무 데나 두 쪽을 읽어 절반 넘게 이해되는가', '시험이라면 최신 개정판인가'], lecture: ['첫 강의를 들어 보고 속도가 맞는가', '전체 강의 수를 기한 안에 들을 수 있는가', '교재 없이도 따라갈 수 있는가'], quiz: ['열 문제를 풀어 다섯에서 일곱 개쯤 맞는가', '해설이 틀린 이유까지 알려 주는가', '기한 안에 두 번 풀 수 있는 양인가'], past: ['최근 3~5년치가 들어 있는가', '회차별로 묶여 시간을 잴 수 있는가', '바뀐 규정이나 범위가 반영됐는가'], note: ['하루 분량이 나뉘어 있는가', '예문이나 근거가 함께 있는가', '들고 다닐 수 있는 크기인가'] };
  const STEP = ['목표', '책', '과정', '일정', '점검', '확인'];
  const newB = ty => ({ id: uid('b'), type: ty, title: '', unit: P.TYPES[ty].unit, total: '', at: '' });
  const fresh = () => ({ kind: 'm', area: 'study', purpose: '', name: '', why: '', level: 'some', books: [], stages: [], start: T(), end: P.add(T(), 60), days: [false, true, true, true, true, true, false], min: 60, block: 25, slot: '저녁', rev: [1, 3, 7], check: 'explain', miss: 'spread', over: {} });
  const press = (k, v, l, d, tag) => `<button data-a="set" data-k="${k}" data-v="${v}" aria-pressed="${String(S.draft[k]) === String(v)}">${tag ? `<span class="tag">${tag}</span>` : ''}<b>${l}</b>${d ? `<span class="s">${d}</span>` : ''}</button>`;
  const clean = d => ({ ...d, id: d.id || 'draft', name: d.name || '작전', books: d.books.filter(b => +b.total > 0).map(b => ({ ...b, total: +b.total, at: +b.at || 0, title: b.title || P.TYPES[b.type].n })) });
  const recPre = d => { const g = GOALS[d.purpose], q = d.books.some(b => ['quiz', 'past'].includes(b.type)), left = P.gap(T(), d.end); return d.level === 'again' && q ? ['quiz', '이미 한 번 본 내용이라 문제로 약한 곳부터 찾는 편이 빠릅니다.'] : g?.p === 'loop' || !q ? ['loop', q ? '반복해서 만나는 양이 중요한 공부입니다.' : '문제집이 없으니 다시 읽고 줄이는 방식으로 확인합니다.'] : left < 30 ? ['real', '마감이 한 달 안이라 문제 풀이 비중을 높입니다.'] : ['under', '이해한 뒤 문제로 확인하는 기본 순서입니다.']; };
  function fit() {
    const d = clean(S.draft); if (!d.stages.length) d.stages = PRE[recPre(d)[0]].s; if (!P.segs(d).length) return { h: '책의 분량을 적으면 끝나는 날이 나옵니다.' };
    const s = P.sim({ ...d, miss: 'push' }, d.id === 'draft' ? [] : logs(), T()); return { s, d, h: `<span class="fit ${s.over ? 'bad' : ''}">${P.ends(s)}</span>. 마감 ${P.say(d.end)}${s.finish ? (s.over ? `보다 ${P.gap(d.end, s.finish)}일 늦음` : `까지 ${P.gap(s.finish, d.end)}일 여유`) : ''}` };
  }
  function vWiz() {
    const d = S.draft, g = GOALS[d.purpose], f = fit(); let h = '';
    if (S.step === 0) h = `<fieldset><legend><h2>무엇을 위해 공부하나요</h2></legend><div class="pick">${Object.entries(GOALS).map(([k, v]) => press('purpose', k, v.n, v.d)).join('')}${press('purpose', 'own', '직접 정하기', '목표를 내 말로 적는다')}</div></fieldset>
      <div class="flds"><label>작전 이름<input id="w-name" data-f="name" value="${esc(d.name)}" placeholder="예: 정보처리기사 필기" maxlength="60"></label><label>이 공부를 끝내야 하는 이유<input id="w-why" data-f="why" value="${esc(d.why)}" placeholder="힘들 때 다시 볼 한 줄" maxlength="120"></label></div>
      <fieldset><legend>지금 어느 정도 아나요</legend><div class="pick">${press('level', 'new', '처음이다', '1.3배 느리게 계산')}${press('level', 'some', '조금 안다', '보통 속도로 계산')}${press('level', 'again', '한 번 해 봤다', '0.7배 시간으로 계산')}</div></fieldset>`;
    if (S.step === 1) { const rec = (g?.b || ['basic']), miss = rec.filter(t => !d.books.some(b => b.type === t)); h = `<h2>공부할 책을 정하세요</h2><div class="why"><b>제안: ${rec.map(t => P.TYPES[t].n).join('과 ').replace('기본서과', '기본서와').replace('강의과', '강의와')}</b><p>${g?.why || '먼저 한 권으로 시작하고, 필요할 때 늘리는 편이 끝내기 쉽습니다.'}</p>${miss.length ? `<button class="go" style="margin-top:10px" data-a="addrec">제안대로 넣기</button>` : ''}</div>
      <div>${d.books.map((b, i) => `<div class="book"><label class="ttl">${P.TYPES[b.type].n} 이름<input id="b-${b.id}-t" data-b="${i}" data-f="title" value="${esc(b.title)}" placeholder="책이나 강의 제목" maxlength="80"></label><label>남은 분량<input id="b-${b.id}-n" type="number" inputmode="numeric" min="1" max="20000" data-b="${i}" data-f="total" value="${esc(b.total)}"></label><label>단위<select id="b-${b.id}-u" data-b="${i}" data-f="unit">${Object.keys(P.UNITS).map(u => `<option ${u === b.unit ? 'selected' : ''}>${u}</option>`).join('')}</select></label><button class="bare" data-a="delbook" data-i="${i}">빼기</button>
      <details class="full"><summary class="s">이미 본 곳이 있거나, 고르는 중이라면</summary><div class="flds" style="margin:10px 0"><label>이미 끝낸 분량<input id="b-${b.id}-a" type="number" inputmode="numeric" min="0" data-b="${i}" data-f="at" value="${esc(b.at)}" placeholder="0"></label><label>1${esc(b.unit)}에 걸리는 분<input id="b-${b.id}-p" type="number" inputmode="decimal" min="0.2" step="0.1" data-b="${i}" data-f="pace" value="${esc(b.pace ?? '')}" placeholder="${P.UNITS[b.unit]}"></label></div><p class="s">고를 때 확인할 것</p><ul style="margin:4px 0;padding-left:20px">${CHOOSE[b.type].map(x => `<li>${x}</li>`).join('')}</ul></details></div>`).join('')}</div>
      <fieldset><legend>더 넣기</legend><div class="row">${Object.entries(P.TYPES).map(([k, v]) => `<button data-a="addbook" data-t="${k}">${v.n}</button>`).join('')}</div></fieldset>`; }
    if (S.step === 2) { const [rp, rw] = recPre(d), used = new Set(P.segs(clean(d)).map(s => s.st)), same = Object.keys(PRE).find(k => PRE[k].s.join() === d.stages.join()); h = `<h2>어떤 순서로 공부할까요</h2><div class="pick">${Object.entries(PRE).map(([k, v]) => `<button data-a="pre" data-k="${k}" aria-pressed="${same === k}">${k === rp ? '<span class="tag">제안</span>' : ''}<b>${v.n}</b><span class="s">${v.d}${k === rp ? `. ${rw}` : ''}</span></button>`).join('')}</div>
      <div><h3>내 과정${same ? '' : ', 직접 조합'}</h3><p class="s" style="margin-bottom:10px">순서를 바꾸거나 빼고 더할 수 있습니다.</p>${d.stages.map((s, i) => `<div class="stage"><div><b>${i + 1}. ${P.STAGES[s].n}</b><br><span class="s">${P.STAGES[s].d}${used.has(s) ? '' : '. 여기에 맞는 책이 없어 일정에는 들어가지 않습니다'}</span></div><div class="row"><button data-a="mv" data-i="${i}" data-n="-1" ${i ? '' : 'disabled'} aria-label="${P.STAGES[s].n} 위로">위로</button><button data-a="mv" data-i="${i}" data-n="1" ${i < d.stages.length - 1 ? '' : 'disabled'} aria-label="${P.STAGES[s].n} 아래로">아래로</button><button class="bare" data-a="rmst" data-i="${i}">빼기</button></div></div>`).join('')}</div>
      <fieldset><legend>단계 더하기</legend><div class="row">${Object.keys(P.STAGES).filter(s => !d.stages.includes(s)).map(s => `<button data-a="addst" data-s="${s}" title="${P.STAGES[s].d}">${P.STAGES[s].n}</button>`).join('') || '<span class="s">모든 단계를 쓰고 있습니다.</span>'}</div></fieldset>`; }
    if (S.step === 3) { const dk = d.days.map(Number).join(''), n = P.need(clean({ ...d, miss: 'push' }), d.id ? logs() : [], T()); h = `<h2>언제 공부할까요</h2><div class="flds"><label>시작하는 날<input id="w-start" type="date" data-f="start" value="${d.start}"></label><label>끝내는 날<input id="w-end" type="date" data-f="end" value="${d.end}"></label></div>
      <div class="row">${[[14, '2주'], [30, '30일'], [60, '60일'], [100, '100일'], [180, '6개월']].map(([v, l]) => `<button data-a="len" data-n="${v}" aria-pressed="${P.gap(d.start, d.end) === v}">${l}</button>`).join('')}</div>
      <fieldset><legend>공부하는 요일</legend><div class="row">${[1, 2, 3, 4, 5, 6, 0].map(i => `<button data-a="wd" data-i="${i}" aria-pressed="${d.days[i]}">${P.WD[i]}</button>`).join('')}</div><div class="row">${[['0111110', '평일'], ['1000001', '주말'], ['0101010', '월수금'], ['0111111', '일요일만 쉬기'], ['1111111', '매일']].map(([v, l]) => `<button class="bare" data-a="wds" data-v="${v}" ${dk === v ? 'disabled' : ''}>${l}</button>`).join('')}</div></fieldset>
      <fieldset><legend>하루에 몇 분</legend>${n ? `<p class="s">제안: 이 요일로 마감을 맞추려면 하루 ${n <= d.min ? `${d.min}분이면 충분합니다` : `${n}분이 필요합니다`}.</p>` : ''}<div class="row">${[...new Set([15, 30, 60, 90, 120, 180, ...(n && n > d.min ? [n] : [])])].sort((a, b) => a - b).map(v => `<button data-a="set" data-k="min" data-v="${v}" aria-pressed="${+d.min === v}">${v}분${v === n && n > d.min ? ' (제안)' : ''}</button>`).join('')}<label style="grid-auto-flow:column;align-items:center;width:150px">직접<input id="w-min" type="number" inputmode="numeric" min="5" max="720" data-f="min" value="${d.min}"></label></div></fieldset>
      <fieldset><legend>한 번에 앉는 시간</legend><div class="pick">${press('block', 25, '25분', '집중이 자주 끊길 때')}${press('block', 50, '50분', '수업 한 시간 길이')}${press('block', 90, '90분', '시험처럼 길게')}</div></fieldset>
      <fieldset><legend>시간대</legend><div class="row">${['새벽', '오전', '점심', '오후', '저녁', '밤'].map(v => `<button data-a="set" data-k="slot" data-v="${v}" aria-pressed="${d.slot === v}">${v}</button>`).join('')}</div></fieldset>`; }
    if (S.step === 4) h = `<h2>어떻게 점검할까요</h2><fieldset><legend>며칠 뒤에 다시 볼까요</legend><div class="why"><b>제안: ${d.purpose === 'lang' ? '1, 3, 7, 14일' : '1, 3, 7일'}</b><p>간격을 벌려 가며 다시 떠올리면 한 번에 몰아 보는 것보다 오래 남습니다. '모르겠다'로 기록한 곳은 1, 2일 뒤에도 자동으로 나옵니다.</p></div><div class="row">${[1, 2, 3, 7, 14, 30].map(v => `<button data-a="rev" data-n="${v}" aria-pressed="${d.rev.includes(v)}">${v}일 뒤</button>`).join('')}</div>${d.rev.length ? '' : '<p class="s">고르지 않으면 정기 복습은 없습니다.</p>'}</fieldset>
      <fieldset><legend>무엇으로 확인할까요</legend><div class="pick">${press('check', 'explain', '설명하기', '책을 덮고 세 문장으로 말한다')}${press('check', 'solve', '문제 풀기', '관련 문제 세 개를 푼다')}${press('check', 'blank', '백지 쓰기', '기억나는 것을 전부 쓴다')}</div></fieldset>
      <fieldset><legend>계획한 날을 놓치면</legend><div class="pick">${press('miss', 'spread', '남은 날에 고르게', '마감을 지킨다. 하루 최대 1.5배까지만 늘어난다', '제안')}${press('miss', 'next', '다음 공부 날에 보충', '놓친 만큼 바로 다음에 더 한다')}${press('miss', 'push', '끝나는 날을 미루기', '하루 분량은 그대로 둔다')}</div></fieldset>`;
    if (S.step === 5) { const c = f.s, fx = c?.over ? P.fixes(f.d, d.id ? logs() : [], T()) : []; h = `<h2>${!c ? '아직 분량이 없습니다' : c.over ? '이대로는 마감에 늦습니다' : '이 작전으로 출격할까요'}</h2>${!c ? '<p>책 단계에서 분량을 적거나, 과정에 맞는 책을 넣어 주세요.</p>' : ''}
      ${fx.length ? `<div class="adv"><h3>어떻게 맞출까요</h3><p class="s">하나를 고르면 바로 다시 계산합니다. 늦는 채로 시작해도 됩니다.</p><div class="opts">${fx.map((o, i) => { book['fx' + i] = { o }; return `<button data-a="fix" data-k="fx${i}" class="${o.ok && !fx.slice(0, i).some(x => x.ok) ? 'go2' : ''}"><b>${o.label}</b><span class="s">${o.effect}</span></button>`; }).join('')}</div></div>` : ''}
      ${c ? `<div class="nums"><div><b>${Math.round(c.total / 60)}시간</b>전체 공부</div><div><b>${c.days.length}일</b>공부하는 날</div><div><b>${c.finish ? c.finish.slice(5).replace('-', '.').replace(/^0/, '') : '없음'}</b>끝나는 날</div></div><div><h3 style="margin-bottom:10px">첫 다섯 번</h3>${c.days.slice(0, 5).map(x => `<div class="stage"><div><b>${P.say(x.d)} ${P.WD[P.dow(x.d)]}</b><br>${x.tasks.map(k => `${P.STAGES[k.st].n}: ${esc(k.b.title)} ${P.range(k)}`).join('<br>')}</div><span class="s">약 ${hm(x.min)}</span></div>`).join('')}</div>` : ''}`; }
    return `<section class="band"><div class="in stack" style="max-width:920px;gap:26px"><div class="row sp" style="flex-wrap:nowrap"><div class="steps" style="flex:1">${STEP.map((s, i) => `<button data-a="step" data-n="${i}" class="${i === S.step ? 'on' : i < S.step ? 'ok' : ''}" ${i === S.step ? 'aria-current="step"' : ''}>${s}</button>`).join('')}</div></div>${h}</div></section>
    <div class="foot"><div class="in row sp" style="max-width:920px"><p id="fit" class="s">${f.h}</p><div class="row"><button class="bare" data-a="quit">나가기</button>${S.step ? '<button data-a="step" data-n="' + (S.step - 1) + '">이전</button>' : ''}${S.step < 5 ? `<button class="go" data-a="step" data-n="${S.step + 1}">다음</button>` : `<button class="go" data-a="save" ${f.s ? '' : 'disabled'}>${d.id ? '바꾼 작전 저장' : '이 작전으로 시작'}</button>`}</div></div></div>`;
  }

  /* ---------- 집중 타이머 ---------- */
  let ti;
  const el = () => { const t = S.timer; return t.acc + (t.on ? Date.now() - t.on : 0); };
  const keep = () => LS.set('timer', S.timer);
  function focus() {
    const t = S.timer, f = $('#focus'); clearInterval(ti); f.hidden = !t; if (!t) return;
    f.innerHTML = `<h2>${esc(t.label)}</h2><div class="t" id="ft" role="timer"></div><div class="bar"><i id="fb"></i></div><p id="fs">닥치고 공부.</p><div class="row" style="justify-content:center"><button data-a="pause">${t.on ? '잠시 멈춤' : '이어서'}</button><button class="go" data-a="finish">끝내고 기록</button><button class="bare" style="color:#fff" data-a="cancel">그만두기</button></div>`;
    const tick = () => { if (!S.timer) return; const e = el() / 1000, r = t.len * 60 - e, a = Math.abs(r), up = r <= 0; $('#ft').textContent = `${up ? '+' : ''}${String(Math.floor(a / 60)).padStart(2, '0')}:${String(Math.floor(a % 60)).padStart(2, '0')}`; $('#fb').style.width = Math.min(100, e / t.len / .6) + '%'; if (up && !t.rang) { t.rang = 1; keep(); $('#fs').textContent = '정한 시간을 채웠습니다. 기록하거나 더 할 수 있습니다.'; bell(); } };
    tick(); ti = setInterval(tick, 500);
  }
  let bc; const bell = () => { try { [0, .35, .7].forEach(d => { const o = bc.createOscillator(), g = bc.createGain(), n = bc.currentTime + d; o.frequency.value = 660; g.gain.setValueAtTime(.25, n); g.gain.exponentialRampToValueAtTime(.001, n + .3); o.connect(g); g.connect(bc.destination); o.start(n); o.stop(n + .3); }); } catch {} };

  /* ---------- 기록 창 ---------- */
  function logDlg(o, after) {
    const M = ops(), m = S.items[o.m] ? { ...S.items[o.m], id: o.m } : null, segs = M.flatMap(x => P.segs(x).map(s => ({ v: x.id + '~' + s.id, l: `${P.STAGES[s.st].n}, ${s.b.title} (${s.b.unit})` })));
    const d = $('#dlg'), cur = o.seg ? o.m + '~' + o.seg : ''; let u = o.u || 0; if (cur && !segs.some(s => s.v === cur)) segs.unshift({ v: cur, l: '지금은 작전에 없는 단계' });
    d.innerHTML = `<form method="dialog" class="stack"><h3>${o.id ? '기록 고치기' : o.ref ? '복습 기록' : '공부 기록'}</h3>${o.ref ? '' : `<label>무엇을<select id="l-seg"><option value="">작전에 없는 공부</option>${segs.map(s => `<option value="${esc(s.v)}" ${s.v === cur ? 'selected' : ''}>${esc(s.l)}</option>`).join('')}</select></label><label id="l-whatw">내용<input id="l-what" value="${esc(o.what || '')}" maxlength="80"></label>`}<div class="flds">${o.ref ? '' : `<label id="l-nw">한 분량<input id="l-n" type="number" inputmode="decimal" min="0" step="any" value="${o.n ?? ''}"></label>`}<label>걸린 시간(분)<input id="l-min" type="number" inputmode="numeric" min="1" max="1440" required value="${o.min || ''}"></label>${o.pick ? `<label>날짜<input id="l-d" type="date" max="${T()}" value="${o.d || T()}"></label>` : ''}</div>
      <fieldset><legend style="font-size:18px">책을 덮고 설명할 수 있나요</legend><div class="row" id="l-u">${[[3, '알겠다'], [2, '애매하다'], [1, '모르겠다']].map(([v, l]) => `<button type="button" data-u="${v}" aria-pressed="${u === v}">${l}</button>`).join('')}</div></fieldset><label>남길 말<textarea id="l-note" maxlength="400" placeholder="막힌 곳이나 다음에 볼 것">${esc(o.note || '')}</textarea></label><p id="l-err" class="bad" role="alert"></p>
      <div class="row sp">${o.id ? '<button type="button" class="bare" id="l-del">지우기</button>' : '<span></span>'}<div class="row"><button type="button" id="l-no">취소</button><button class="go">저장</button></div></div></form>`;
    const seg = d.querySelector('#l-seg'), sync = () => { if (!seg) return; d.querySelector('#l-whatw').hidden = !!seg.value; d.querySelector('#l-nw').hidden = !seg.value; }; if (seg) seg.onchange = sync; sync();
    d.querySelector('#l-u').onclick = e => { const b = e.target.closest('button'); if (!b) return; u = +b.dataset.u; d.querySelectorAll('#l-u button').forEach(x => x.setAttribute('aria-pressed', x === b)); };
    d.querySelector('#l-no').onclick = () => d.close();
    if (o.id) d.querySelector('#l-del').onclick = () => { const old = S.items[o.id]; put(o.id, null); d.close(); render(); toast('기록을 지웠습니다', () => put(o.id, old)); };
    d.querySelector('form').onsubmit = e => {
      e.preventDefault(); const err = d.querySelector('#l-err'); if (!u) return err.textContent = '이해한 정도를 골라 주세요. 다음 복습이 여기에 맞춰집니다.';
      let mid = o.m || null, sg = o.seg || null, n = o.n || 0; if (seg) { [mid, sg] = seg.value ? seg.value.split('~') : [null, null]; n = +d.querySelector('#l-n').value || 0; }
      if (sg && n <= 0) return err.textContent = '한 분량을 적어 주세요.';
      const L = logs(), dt = d.querySelector('#l-d')?.value || o.d || T(), mm = mid && S.items[mid], b = mm && sg && mm.books.find(b => b.id === sg.split('|')[1]);
      const rec = { kind: 'l', m: mid, seg: sg, n: o.ref ? 0 : n, unit: b?.unit || o.unit || '', min: Math.max(1, +d.querySelector('#l-min').value || 1), u, note: d.querySelector('#l-note').value.trim(), d: dt, t: o.t || Date.now() };
      if (o.ref) rec.ref = o.ref; if (o.again) rec.again = o.again; if (!sg && !o.ref) rec.what = d.querySelector('#l-what').value.trim();
      if (sg && !o.ref) rec.from = o.id && o.seg === sg && o.from !== undefined ? o.from : P.r1(P.sum(L.filter(l => l.m === mid && l.seg === sg && l.id !== o.id), l => l.n));
      const id = o.id || uid('l'); put(id, rec); d.close(); after?.(); render();
      const hit = mm && P.sim({ ...mm, id: mid }, logs(), T()); toast(o.id ? '기록을 고쳤습니다' : hit ? `명중. 나태함 피해 ${Math.round(hit.pct * 100)}%` : '기록했습니다', o.id ? null : () => put(id, null));
    };
    d.showModal();
  }

  /* ---------- 동작 ---------- */
  function render() {
    if (!S.opened) return; const v = S.draft ? vWiz : { today: vToday, plan: vPlan, check: vCheck, ops: vOps }[S.view];
    const a = document.activeElement, key = a?.dataset?.a && $('#main').contains(a) ? JSON.stringify({ ...a.dataset }) : null, op = [...document.querySelectorAll('.book details')].map(x => x.open);
    $('#main').innerHTML = S.ready ? v() : '<section class="band"><div class="in"><p>기록을 불러오는 중입니다.</p></div></section>';
    document.querySelectorAll('.book details').forEach((x, i) => x.open = !!op[i]);
    if (key) [...$('#main').querySelectorAll('[data-a]')].find(b => JSON.stringify({ ...b.dataset }) === key)?.focus({ preventScroll: true });
    document.querySelectorAll('#nav button').forEach(b => !S.draft && b.dataset.v === S.view ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
    LS.set('draft', S.draft && { d: S.draft, s: S.step });
  }
  const top = () => scrollTo(0, 0);
  const setD = (k, v) => { S.draft[k] = ['min', 'block'].includes(k) ? +v : v; };
  const A = {
    launch() { Film.stop(); $('#film').hidden = true; $('#app').hidden = false; S.opened = true; if (S.ready && !S.draft && !ops().length && !logs().length) { S.draft = fresh(); S.step = 0; } render(); focus(); top(); checkUpdate(); },
    skip() { if (!$('#gate').hidden) { $('#gate').hidden = true; roll(); } showTitle(); Film.warp(); },
    sound(b) { sndUI(Film.Snd.toggle()); },
    play() { $('#gate').hidden = true; sndUI(Film.Snd.set(true)); roll(); }, mute() { $('#gate').hidden = true; sndUI(Film.Snd.set(false)); roll(); },
    replay() { $('#app').hidden = true; $('#film').hidden = false; $('#title').hidden = true; $('#skip').hidden = false; still = false; $('#gate').hidden = true; sndUI(Film.Snd.set(true)); roll(); },
    tab(b) { const go = () => { S.draft = null; S.view = b.dataset.v; S.wk = S.view === 'check' ? S.wk : {}; render(); top(); }; if (S.draft) { const k = S.draft, s = S.step; go(); if (k.books.length || k.name) toast('짜던 작전을 닫았습니다', () => { S.draft = k; S.step = s; }); } else go(); },
    new() { S.draft = fresh(); S.step = 0; render(); top(); }, quit() { A.tab({ dataset: { v: S.view } }); },
    step(b) { S.step = +b.dataset.n; const d = S.draft; if (S.step === 2 && !d.stages.length) d.stages = PRE[recPre(d)[0]].s.slice(); render(); top(); },
    set(b) { const { k, v } = b.dataset; setD(k, v); if (k === 'purpose') { if (v === 'lang' && !S.draft.id) S.draft.rev = [1, 3, 7, 14]; } render(); },
    addrec() { for (const t of GOALS[S.draft.purpose]?.b || ['basic']) if (!S.draft.books.some(b => b.type === t)) S.draft.books.push(newB(t)); render(); $('.book input')?.focus(); },
    addbook(b) { const n = newB(b.dataset.t); S.draft.books.push(n); render(); $(`#b-${n.id}-t`).focus(); },
    delbook(b) { const i = +b.dataset.i, x = S.draft.books.splice(i, 1)[0], d = S.draft; render(); toast('책을 뺐습니다', () => d.books.splice(i, 0, x)); },
    pre(b) { S.draft.stages = PRE[b.dataset.k].s.slice(); render(); },
    mv(b) { const a = S.draft.stages, i = +b.dataset.i, j = i + +b.dataset.n; [a[i], a[j]] = [a[j], a[i]]; render(); }, rmst(b) { S.draft.stages.splice(+b.dataset.i, 1); render(); }, addst(b) { S.draft.stages.push(b.dataset.s); render(); },
    len(b) { S.draft.end = P.add(S.draft.start, +b.dataset.n); render(); }, wd(b) { S.draft.days[+b.dataset.i] = !S.draft.days[+b.dataset.i]; render(); }, wds(b) { S.draft.days = [...b.dataset.v].map(x => x === '1'); render(); },
    rev(b) { const n = +b.dataset.n, r = S.draft.rev; S.draft.rev = r.includes(n) ? r.filter(x => x !== n) : [...r, n].sort((a, b) => a - b); render(); },
    fix(b) { Object.assign(S.draft, book[b.dataset.k].o.patch); render(); toast('바꿨습니다: ' + book[b.dataset.k]?.o.label, null); },
    save() { const d = clean(S.draft), old = d.id !== 'draft', id = old ? d.id : uid('m'); d.name = S.draft.name.trim() || d.books[0].title; delete d.id; d.made ||= T(); d.books.forEach(b => { if (!b.pace) delete b.pace; else { b.pace = +b.pace; b.own = true; } }); S.draft = null; S.view = 'today'; put(id, d); render(); top(); toast(old ? '작전을 바꿨습니다' : '작전을 시작했습니다'); },
    apply(b) { const { m, o } = book[b.dataset.k], old = S.items[m]; patch(m, o.patch); S.wk = {}; render(); toast(`${o.label}: 적용했습니다`, () => put(m, old)); },
    hide(b) { if (b.dataset.k.endsWith('wk')) { S.wk = {}; return render(); } const h = Object.fromEntries(Object.entries(pref().hide || {}).filter(([, d]) => d === T())); setPref({ hide: { ...h, [b.dataset.k]: T() } }); render(); },
    wk(b) { S.wk[b.dataset.k] = b.dataset.v; render(); }, more() { S.more = true; render(); },
    mon(b) { const n = +b.dataset.n; if (!n) { S.month = S.sel = null; } else { const [y, m] = S.month.split('-').map(Number); S.month = P.iso(new Date(y, m - 1 + n, 1)).slice(0, 7); } render(); }, day(b) { S.sel = b.dataset.d; render(); },
    over(b) { const m = S.items[b.dataset.m], o = { ...m.over }; b.dataset.n === 'x' ? delete o[S.sel] : o[S.sel] = +b.dataset.n; put(b.dataset.m, { ...m, over: o }); render(); },
    early(b) { const m = S.items[b.dataset.m]; put(b.dataset.m, { ...m, start: m.start > T() ? T() : m.start, over: { ...m.over, [T()]: 30 } }); render(); toast('오늘 30분을 넣었습니다', () => put(b.dataset.m, m)); },
    log(b) { const x = b.dataset; logDlg({ m: x.m, seg: x.seg, ref: x.ref, n: x.n ? +x.n : undefined, min: +x.min || '', d: x.d, pick: !x.ref }); },
    edit(b) { const l = S.items[b.dataset.id]; logDlg({ ...l, id: b.dataset.id, pick: true }); },
    again(b) { const l = S.items[b.dataset.id], g = P.gap(l.d, T()); put(b.dataset.id, { ...l, again: [...new Set([...(l.again || []), g])] }); S.view = 'today'; render(); top(); toast("오늘 '다시 볼 것'에 넣었습니다", () => put(b.dataset.id, l)); },
    editop(b) { S.draft = JSON.parse(JSON.stringify({ ...S.items[b.dataset.id], id: b.dataset.id })); S.step = +b.dataset.s || 0; render(); top(); },
    close(b) { patch(b.dataset.id, { closed: T() }); render(); toast('작전을 마쳤습니다', () => patch(b.dataset.id, { closed: null })); }, reopen(b) { patch(b.dataset.id, { closed: null }); render(); },
    delop(b) { const id = b.dataset.id, old = S.items[id]; put(id, null); render(); toast('작전을 지웠습니다. 공부 기록은 남아 있습니다', () => put(id, old)); },
    intro(b) { LS.set('intro', b.dataset.v); render(); },
    focus(b) { const x = b.dataset, m = S.items[x.m]; try { bc ||= new (window.AudioContext || window.webkitAudioContext)(); bc.resume(); } catch {} const sid = x.seg ? x.seg.split('|') : null, l = x.ref && S.items[x.ref.split(':')[0]], bk = m.books.find(k => k.id === (sid || l.seg.split('|'))[1]); S.timer = { m: x.m, seg: x.seg || null, ref: x.ref || null, n: x.n ? +x.n : null, plan: +x.min, len: Math.max(5, Math.min(m.block, +x.min)), label: `${bk.title}${x.ref ? ' 복습' : `, ${P.STAGES[sid[0]].n}`}`, on: Date.now(), acc: 0 }; keep(); focus(); },
    pause() { const t = S.timer; if (t.on) { t.acc = el(); t.on = null; } else t.on = Date.now(); keep(); focus(); },
    finish() { const t = S.timer, min = Math.max(1, Math.round(el() / 6e4)); if (t.on) { t.acc = el(); t.on = null; keep(); focus(); } const r = Math.min(1, min / (t.plan || min)), st = t.n && t.n % 1 ? .5 : 1; logDlg({ m: t.m, seg: t.seg, ref: t.ref, min, n: t.n ? Math.max(st, Math.round(t.n * r / st) * st) : undefined }, () => { S.timer = null; keep(); focus(); }); },
    cancel() { const t = S.timer; S.timer = null; keep(); focus(); toast('기록 없이 멈췄습니다', () => { S.timer = t; keep(); focus(); }); }
  };
  document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) A[b.dataset.a]?.(b); });
  document.addEventListener('input', e => { const x = e.target, f = x.dataset?.f; if (!f || !S.draft) return; if (x.dataset.b !== undefined) S.draft.books[+x.dataset.b][f] = x.value; else if (x.type === 'date') { if (!x.value) return; S.draft[f] = x.value; } else if (f === 'min') S.draft.min = Math.min(720, Math.max(5, +x.value || 5)); else S.draft[f] = x.value; $('#fit').innerHTML = fit().h; LS.set('draft', { d: S.draft, s: S.step }); });
  document.addEventListener('change', e => { if (S.draft && (e.target.type === 'date' || e.target.id === 'w-min')) { if (S.draft.end <= S.draft.start) S.draft.end = P.add(S.draft.start, 14); setTimeout(render); } });
  document.addEventListener('keydown', e => { if (!$('#film').hidden && e.key === 'Escape') $('#title').hidden ? A.skip() : A.launch(); });
  let seen = T(); document.addEventListener('visibilitychange', () => { if (!document.hidden) checkUpdate(); if (!document.hidden && seen !== T()) { seen = T(); S.sel = S.month = null; soft(); } }); addEventListener('online', flush);

  /* ---------- 오프닝 ---------- */
  let still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  $('#crack').innerHTML = [[690, 210], [240, 430]].map(([x, y]) => Array.from({ length: 13 }, (_, i) => { const a = i / 13 * 6.28 + Math.random() * .4, r = 90 + Math.random() * 330, k = 30 + Math.random() * 60; return `<path d="M${x} ${y}L${x + Math.cos(a) * k} ${y + Math.sin(a) * k}L${x + Math.cos(a + .14) * r} ${y + Math.sin(a + .14) * r}" opacity="${.35 + Math.random() * .6}"/><path d="M${x + Math.cos(a) * k} ${y + Math.sin(a) * k}L${x + Math.cos(a + .5) * k * .9} ${y + Math.sin(a + .5) * k * .9}"/>`; }).join('') + `<circle cx="${x}" cy="${y}" r="9" fill="#1a0906"/>`).join('');
  const blink = (e, a, ms) => still || e.animate([{ opacity: a }, { opacity: 0 }], { duration: ms, easing: 'ease-out' });
  function showTitle() { $('#title').hidden = false; $('#skip').hidden = true; $('#cap').textContent = ''; }
  const sndUI = on => { const b = $('#snd'); b.textContent = on ? '소리 끄기' : '소리 켜기'; b.setAttribute('aria-pressed', on); };
  const buzz = p => { try { navigator.vibrate?.(p); } catch {} };
  const cue = { onText: s => $('#cap').textContent = s, onCue: c => { if (c === 'title') showTitle(); if (c === 'flash') { blink($('#flash'), .8, 800); buzz(400); } if (c === 'hit') { blink($('#flash'), .22, 260); buzz(120); } if (c === 'crack') { blink($('#crack'), 1, 3200); buzz([80, 40, 160]); } } };
  const fail = () => { $('#cv').hidden = true; $('#gate').hidden = true; showTitle(); };
  function roll(end) { if (!Film.play($('#cv'), cue, still)) return fail(); if (still) showTitle(); else if (end) { showTitle(); Film.warp(); } }
  // 브라우저는 누르기 전에는 소리를 막으므로, 막혀 있으면 첫 장면에서 멈추고 시작 단추를 보여 준다
  async function opening() {
    if (still) return roll(); if (!Film.play($('#cv'), cue, false, true)) return fail();
    if (await Film.Snd.ready()) { if (S.opened) return; sndUI(Film.Snd.set(true)); return roll(); } if (!S.opened && $('#title').hidden) $('#gate').hidden = false;
  }
  function start(h = {}) {
    const d = h.draft || LS.get('draft'); if (d) { S.draft = d.d; S.step = d.s; } if (h.view) S.view = h.view;
    connect(); if (h.opened) return A.launch();
    if (LS.get('intro') === 'short') roll(true); else opening();
  }
  const hot = window.claude?.hot; hot?.snapshot?.(() => ({ opened: S.opened, view: S.view, draft: S.draft && { d: S.draft, s: S.step } }));
  hot?.ready ? hot.ready(start) : start(hot?.data ?? {});
}
