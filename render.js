/**
 * 스키 가족 앨범 — 화면 그리기 (render.js)
 * - app.js(설정·데이터) 다음, events.js(버튼 동작) 앞에 불러온다.
 * - 여기 함수들은 화면(HTML)만 만든다. 서버 통신은 하지 않는다.
 */

/** ===== 작은 부품 ===== */
function kidChips(ids) {
  return ids.map(id => { const k = kidById(id); return k ? `<span class="chip" style="background:${escapeHtml(k.color)}">${escapeHtml(k.name)}</span>` : ''; }).join(' ');
}

// 보기 도구 막대: 모아보기(홈에서만) + 크기 + 간단히/자세히
function viewToolbar(withGroup) {
  const p = state.prefs;
  const seg = (action, items, cur) => `<div class="seg" role="group">${items.map(([v, label]) =>
    `<button class="seg-btn" data-action="${action}" data-id="${v}" aria-pressed="${cur === v}">${label}</button>`).join('')}</div>`;
  return `<div class="toolbar">
    ${withGroup ? seg('groupBy', [['day', '앨범별'], ['week', '주'], ['month', '월'], ['year', '연'], ['all', '전체']], p.groupBy) : ''}
    ${seg('size', [['S', '작게'], ['M', '중간'], ['L', '크게']], p.size)}
    ${seg('info', [['simple', '간단히'], ['detail', '자세히']], p.info)}
  </div>`;
}

// 사진 한 칸 (index = 크게 보기 목록에서의 번호)
function mediaTile(m, index) {
  const detail = state.prefs.info === 'detail';
  const day = dayById(m.dayId);
  const tile = `<button class="tile" data-action="open" data-index="${index}" aria-label="${m.type === 'video' ? '영상' : '사진'} ${escapeHtml(m.fileName)}">
      <img src="${escapeHtml(thumbOf(m))}" data-tid="${escapeHtml(tidOf(m))}" alt="" loading="lazy">
      ${m.type === 'video' ? `<span class="badge play"><i data-lucide="play" class="w-5 h-5"></i></span>` : ''}
      ${m.isBest ? `<span class="badge star"><i data-lucide="star" class="w-4 h-4"></i></span>` : ''}
      ${m.status === 'missing' ? `<span class="badge" style="left:6px;bottom:6px;padding:2px 8px;font-size:12px">드라이브에 없음</span>` : ''}
    </button>`;
  if (!detail) return tile;
  return `<div class="mcard">${tile}
    <div class="meta"><span class="sub">${escapeHtml(day ? day.date.replace(/-/g, '.') : '')}</span>
      ${m.kidIds.length ? `<div class="flex flex-wrap gap-1 mt-1">${kidChips(m.kidIds)}</div>` : ''}
      ${m.caption ? `<p class="mt-1">${escapeHtml(m.caption)}</p>` : ''}</div></div>`;
}

// 사진 격자: list를 그리고, 크게 보기 목록(viewerList)에 같은 순서로 넣음
function mediaGrid(list, emptyText = '아직 사진이 없어요.', startIndex = 0) {
  if (!list.length) return `<div class="card p-8 text-center sub">${emptyText}</div>`;
  return `<div class="grid-media size-${state.prefs.size} ${state.prefs.info === 'detail' ? 'is-detail' : ''}">${list.map((m, i) => mediaTile(m, startIndex + i)).join('')}</div>`;
}

/** ===== 상단 배경 사진 (잘리지 않게 + 흐림·흑백·컬러 배경 + 주기적으로 교체) ===== */
const HERO_FX = ['blur', 'mono', 'color'];
let heroTimer = null;

// 배경에 쓸 사진 후보 (설정: 전체 랜덤 / 베스트만 / 내가 고른 사진)
function heroPool() {
  const photos = shownMedia().filter(m => m.type === 'photo');
  const src = state.prefs.heroSource;
  let pool = photos;
  if (src === 'best') pool = photos.filter(m => m.isBest);
  if (src === 'pins') pool = photos.filter(m => state.prefs.heroPins.includes(m.id));
  return pool.length ? pool : photos;   // 후보가 없으면 전체에서
}

function shuffle(arr) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// 칸마다 효과: '섞기'면 흐림·흑백·컬러를 돌아가며
function slotFx(i) { return state.prefs.heroEffect === 'mix' ? HERO_FX[i % HERO_FX.length] : state.prefs.heroEffect; }

function heroSlot(m, i) {
  const src = escapeHtml(thumbOf(m)), id = escapeHtml(m.id);
  return `<div class="hslot fx-${slotFx(i)}" data-slot="${i}">
    <img class="hbg" src="${src}" data-tid="${id}" alt=""><img class="hfg" src="${src}" data-tid="${id}" alt=""></div>`;
}

function renderHero() {
  const hero = document.getElementById('hero');
  const picks = shuffle(heroPool()).slice(0, 5);
  hero.innerHTML = picks.map(heroSlot).join('');
  hero.hidden = !picks.length;
  fitHeroColumns();
  const all = shownMedia();
  const photos = all.filter(m => m.type === 'photo').length;
  document.getElementById('seasonSummary').textContent = `앨범 ${shownDays().length}개 · 사진 ${photos}장 · 영상 ${all.length - photos}개`;
  const sb = document.getElementById('syncBtn');
  sb.innerHTML = state.syncing ? '<i data-lucide="loader" class="w-4 h-4 spin"></i>맞추는 중…' : '<i data-lucide="refresh-cw" class="w-4 h-4"></i>드라이브와 맞추기';
  sb.disabled = state.syncing;
  const chip = document.getElementById('roleChip');
  chip.textContent = isAdmin() ? '관리자' : '가족 보기';
  chip.style.background = isAdmin() ? 'var(--slope)' : '#6b7a90';
  document.getElementById('syncBtn').hidden = !isAdmin();
  loadVisibleThumbs();
  startHeroTimer();
}

// 사진이 5장보다 적을 때 빈 칸 없이 꽉 차게 (화면 폭: 넓으면 5칸, 태블릿 3칸, 폰 2칸)
function fitHeroColumns() {
  const hero = document.getElementById('hero');
  const max = innerWidth <= 520 ? 2 : innerWidth <= 900 ? 3 : 5;
  const n = Math.max(1, Math.min(hero.children.length, max));
  hero.style.gridTemplateColumns = `repeat(${n},minmax(0,1fr))`;
}
window.addEventListener('resize', fitHeroColumns);

// 몇 초마다 칸 하나를 다른 사진으로 (부드럽게 사라졌다 나타남)
function startHeroTimer() {
  clearInterval(heroTimer);
  const sec = Number(state.prefs.heroInterval);
  if (!sec) return;
  heroTimer = setInterval(() => {
    const slots = [...document.querySelectorAll('#hero .hslot')];
    if (!slots.length || document.hidden) return;
    const showing = new Set(slots.map(s => s.querySelector('.hfg').dataset.tid));
    const next = shuffle(heroPool()).find(m => !showing.has(m.id));
    if (!next) return;
    const slot = slots[Math.floor(Math.random() * slots.length)];
    slot.classList.add('fading');
    setTimeout(() => {
      slot.querySelectorAll('img').forEach(img => { img.dataset.tid = next.id; img.src = thumbOf(next); });
      slot.classList.remove('fading');
      loadVisibleThumbs();
    }, 450);
  }, sec * 1000);
}

/** ===== 기간으로 묶기 (주·월·연) ===== */
function weekStart(iso) {   // 그 주의 월요일
  const d = new Date(iso + 'T00:00:00');
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function periodOf(iso, by) {
  if (by === 'year') return { key: iso.slice(0, 4), label: iso.slice(0, 4) + '년' };
  if (by === 'month') return { key: iso.slice(0, 7), label: `${iso.slice(0, 4)}년 ${Number(iso.slice(5, 7))}월` };
  const s = weekStart(iso), e = new Date(s); e.setDate(s.getDate() + 6);
  return { key: ymd(s), label: `${s.getMonth() + 1}.${String(s.getDate()).padStart(2, '0')}(월) ~ ${e.getMonth() + 1}.${String(e.getDate()).padStart(2, '0')}(일)` };
}

// 사진을 최신 날짜부터 정렬
function sortedMedia(list) {
  return list.slice().sort((a, b) => {
    const da = (dayById(a.dayId) || {}).date || '', db = (dayById(b.dayId) || {}).date || '';
    return db.localeCompare(da) || String(a.fileName).localeCompare(String(b.fileName));
  });
}

function renderPeriods(by) {
  const list = sortedMedia(shownMedia().filter(m => inCategory(dayById(m.dayId))));
  state.viewerList = list;
  if (by === 'all') return `<p class="sub mb-2">전체 ${list.length}개</p>${mediaGrid(list)}`;
  const groups = [];
  list.forEach((m, i) => {
    const day = dayById(m.dayId); if (!day) return;
    const p = periodOf(day.date, by);
    let g = groups[groups.length - 1];
    if (!g || g.key !== p.key) { g = { key: p.key, label: p.label, items: [], start: i }; groups.push(g); }
    g.items.push(m);
  });
  if (!groups.length) return mediaGrid([]);
  return groups.map(g => {
    const days = new Set(g.items.map(m => m.dayId)).size;
    return `<section class="mb-6"><h3 class="period"><span>${escapeHtml(g.label)}</span><span class="sub text-sm">앨범 ${days}개 · ${g.items.length}개</span></h3>
      ${mediaGrid(g.items, '', g.start)}</section>`;
  }).join('');
}

/** ===== 화면들 ===== */
function renderLoading() {
  return `<div class="grid gap-3" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,380px),1fr))">
    ${[1, 2].map(() => `<div class="card" style="height:170px;opacity:.6"></div>`).join('')}</div>
    <p class="sub text-center mt-4">앨범을 불러오는 중이에요…</p>`;
}
function renderError() {
  return `<div class="card p-6 text-center">
    <p class="display text-2xl mb-2">앨범을 못 불러왔어요</p>
    <p class="sub mb-4">${escapeHtml(state.loadError)}</p>
    <button class="btn btn-main" data-action="retry"><i data-lucide="rotate-cw" class="w-4 h-4"></i>다시 시도</button></div>`;
}

// 카테고리 고르기 (스키·여행·…). 카테고리가 하나뿐이면 안 보임
function categoryBar() {
  const cats = categories();
  if (cats.length < 2) return '';
  const all = shownDays();
  const chip = (id, label, n) => `<button class="cat-chip" data-action="category" data-id="${escapeHtml(id)}" aria-pressed="${state.category === id}">${escapeHtml(label)} <span class="opacity-70">${n}</span></button>`;
  return `<div class="cat-bar" role="group" aria-label="카테고리">${chip('all', '전체', all.length)}${cats.map(c => chip(c, c, all.filter(d => dayCategory(d) === c).length)).join('')}</div>`;
}

// 홈: 앨범 카드 또는 주·월·연·전체 모아보기
function renderHome() {
  const by = state.prefs.groupBy;
  if (state.category !== 'all' && !categories().includes(state.category)) state.category = 'all';
  const head = `<div class="flex flex-wrap items-end justify-between gap-2 mb-3"><h2 class="display text-2xl">${by === 'day' ? (state.category === 'all' ? '앨범' : escapeHtml(state.category)) : '모아보기'}</h2></div>${categoryBar()}${viewToolbar(true)}`;
  const days = shownDays().filter(inCategory).sort((a, b) => b.date.localeCompare(a.date));
  if (!days.length) return head + `<div class="card p-8 text-center"><p class="display text-2xl mb-2">첫 앨범을 기다리는 중</p><p class="sub">구글 드라이브 앱에서 앨범 폴더 → <b>카테고리 폴더(예: 스키, 여행)</b> → <b>날짜 폴더(예: 2026-12-05 비발디)</b>를 만들고 사진을 올린 뒤 "드라이브와 맞추기"를 눌러 주세요.</p></div>`;
  const showCat = state.category === 'all' && categories().length > 1;
  if (by !== 'day') return head + renderPeriods(by);

  const p = state.prefs, simple = p.info === 'simple';
  const nThumb = p.size === 'L' ? 4 : 3;
  return head + `<div class="day-grid size-${p.size}">
  ${days.map((d, idx) => {
    const list = mediaOfDay(d.id);
    const f = fmtDate(d.date);
    const kidSet = [...new Set(list.flatMap(m => m.kidIds))];
    const videos = list.filter(m => m.type === 'video').length;
    const thumbs = cardThumbs(d, list, nThumb);
    const editing = state.colorEdit && state.colorEdit.id === d.id;
    const shownColor = editing ? state.colorEdit.color : d.color;
    return `<div class="ticket-wrap" data-day="${escapeHtml(d.id)}"><button class="card ticket" data-action="day" data-id="${escapeHtml(d.id)}">
      <div class="stub" style="background:${escapeHtml(shownColor || 'var(--ticket)')}"><span class="text-xs font-bold opacity-90">${showCat ? escapeHtml(dayCategory(d)) : '#' + (days.length - idx)}</span><span class="display stub-date">${f.md}</span><span class="font-bold">${d.endDate ? '~' + escapeHtml(dayRange(d).split('~')[1]) : f.wd + '요일'}</span></div>
      <div class="p-3 pl-5">
        <p class="font-extrabold mb-2 truncate" style="${isAdmin() ? 'padding-right:40px' : ''}">${escapeHtml(dayTitle(d) || '제목 없음')}</p>
        <div class="thumbs mb-2" style="grid-template-columns:repeat(${nThumb},minmax(0,1fr))">${thumbs.map((m, i) => `<img src="${escapeHtml(thumbOf(m))}" data-tid="${escapeHtml(tidOf(m))}" data-mid="${escapeHtml(m.id)}" data-slot="${i}" alt="">`).join('')}</div>
        ${simple ? `<span class="sub text-sm">사진 ${list.length - videos} · 영상 ${videos}</span>`
          : `<div class="flex flex-wrap items-center gap-2 text-sm"><span class="sub">사진 ${list.length - videos} · 영상 ${videos}</span>${kidChips(kidSet)}</div>`}
      </div></button>
      ${isAdmin() && !editing ? `<button class="color-btn" data-action="editColor" data-id="${escapeHtml(d.id)}" aria-label="폴더 색 바꾸기" title="폴더 색 바꾸기"><i data-lucide="palette" class="w-4 h-4"></i></button>` : ''}
      ${editing ? colorPanel(d) : ''}</div>`;
  }).join('')}</div>`;
}

/** ===== 날짜 카드 사진: 들어올 때마다 / 시간 지나면 무작위로 바뀜 ===== */
let cardTimer = null;
// 카드에 보일 사진 고르기: 대표 사진을 정했으면 첫 칸 고정, 나머지는 무작위
function cardThumbs(d, list, n) {
  if (!list.length) return [];
  const pinned = d.coverMediaId && mediaById(d.coverMediaId) && list.find(m => m.id === d.coverMediaId);
  if (state.prefs.cardShuffle === 'off') {
    const cover = coverOf(d);
    return cover ? [cover, ...list.filter(m => m.id !== cover.id)].slice(0, n) : list.slice(0, n);
  }
  const rest = shuffle(list.filter(m => !pinned || m.id !== pinned.id));
  return (pinned ? [pinned, ...rest] : rest).slice(0, n);
}
// 몇 초마다 화면에 보이는 카드 하나의 사진 한 칸을 같은 날 다른 사진으로
function startCardTimer() {
  clearInterval(cardTimer);
  const sec = Number(state.prefs.cardShuffle);
  if (!sec || !document.querySelector('#view .ticket')) return;
  cardTimer = setInterval(() => {
    if (document.hidden || !document.getElementById('viewer').hidden) return;
    const cards = [...document.querySelectorAll('#view .ticket')].filter(c => { const r = c.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; });
    if (!cards.length) return;
    const card = cards[Math.floor(Math.random() * cards.length)];
    const d = dayById(card.dataset.id); if (!d) return;
    const imgs = [...card.querySelectorAll('.thumbs img')].filter(img => !(d.coverMediaId && img.dataset.mid === d.coverMediaId));
    if (!imgs.length) return;
    const showing = new Set([...card.querySelectorAll('.thumbs img')].map(img => img.dataset.mid));
    const next = shuffle(mediaOfDay(d.id)).find(m => !showing.has(m.id));
    if (!next) return;   // 사진이 칸 수보다 적으면 바꿀 게 없음
    const img = imgs[Math.floor(Math.random() * imgs.length)];
    img.classList.add('fading');
    setTimeout(() => {
      img.dataset.mid = next.id; img.dataset.tid = tidOf(next); img.src = thumbOf(next);
      img.classList.remove('fading');
      loadVisibleThumbs();
    }, 400);
  }, sec * 1000);
}

// 폴더 색 고르기 판: 색을 누르면 바로 위 카드에 미리 보이고, '저장'을 눌러야 저장됨
function colorPanel(d) {
  const cur = state.colorEdit.color || '';
  const busy = state.pending.has(d.id) ? 'disabled' : '';
  return `<div class="color-panel card p-3">
    <p class="text-sm font-bold mb-2">폴더 색 <span class="sub font-normal">눌러서 미리 보고, 마음에 들면 저장</span></p>
    <div class="flex flex-wrap gap-2 mb-3">
      <button class="swatch swatch-default" data-action="draftColor" data-id="" aria-pressed="${cur === ''}" aria-label="기본색" title="기본색 (테마 색)"></button>
      ${DAY_COLORS.map(c => `<button class="swatch" data-action="draftColor" data-id="${c}" aria-pressed="${cur === c}" aria-label="색 ${c}" style="background:${c}"></button>`).join('')}
    </div>
    <div class="flex gap-2"><button class="btn btn-main" data-action="saveColor" ${busy}>저장</button><button class="btn btn-ghost" data-action="cancelColor">취소</button></div></div>`;
}

// 앨범(날짜 폴더) 상세
function renderDay() {
  const d = dayById(state.dayId);
  if (!dayVisible(d)) return `<div class="card p-6">앨범을 찾을 수 없어요. 드라이브에서 폴더를 지웠거나 이름을 바꿨을 수 있어요. <button class="btn btn-ghost mt-3" data-route="home">목록으로</button></div>`;
  const isSki = dayCategory(d) === CONFIG.SKI_CATEGORY;
  const f = fmtDate(d.date);
  const all = mediaOfDay(d.id);
  state.viewerList = state.dayFilter === 'all' ? all : all.filter(m => m.type === state.dayFilter);
  const busy = state.pending.has(d.id);
  const titleBlock = state.editingTitle && isAdmin()
    ? `<form id="titleForm" class="flex flex-wrap gap-2 items-center" style="flex:1;min-width:240px">
        <label for="titleInput" class="sr-only">앨범 제목</label>
        <input id="titleInput" type="text" maxlength="${CONFIG.TITLE_MAX}" value="${escapeHtml(d.title || '')}" placeholder="${escapeHtml(d.folderTitle || (isSki ? '예: 셋째 처음 리프트 탄 날' : '예: 제주 바다에서 첫 수영'))}" style="flex:1;min-width:180px">
        <button type="submit" class="btn btn-main" ${busy ? 'disabled' : ''}>저장</button>
        <button type="button" class="btn btn-ghost" data-action="cancelTitle">취소</button>
      </form>`
    : `<h2 class="display text-3xl">${escapeHtml(dayTitle(d) || '제목 없음')}</h2>`;
  const filters = [['all', '전체', all.length], ['photo', '사진', all.filter(m => m.type === 'photo').length], ['video', '영상', all.filter(m => m.type === 'video').length]];
  return `<button class="btn btn-ghost mb-3" data-action="back"><i data-lucide="chevron-left" class="w-4 h-4"></i>목록</button>
  <p class="font-bold" style="color:${escapeHtml(d.color || 'var(--ticket)')}"><span class="cat-badge">${escapeHtml(dayCategory(d))}</span> ${escapeHtml(d.date.slice(0, 4))}.${escapeHtml(dayRange(d))} ${d.endDate ? '' : f.wd + '요일'}</p>
  <div class="flex flex-wrap items-end justify-between gap-3 mb-3">
    ${titleBlock}
    ${isAdmin() && !state.editingTitle ? `<button class="btn btn-ghost" data-action="editTitle"><i data-lucide="pencil" class="w-4 h-4"></i>제목 바꾸기</button>` : ''}
  </div>
  ${isSki && CONFIG.SEASON_APP_URL ? `<div class="card p-3 mb-4 flex flex-wrap items-center justify-between gap-2">
    <p class="sub text-sm">날씨·슬로프·가족 일기는 스키 정복 앱에 적어요.</p>
    <a class="btn btn-ghost" href="${escapeHtml(CONFIG.SEASON_APP_URL)}" target="_blank" rel="noopener"><i data-lucide="book-open" class="w-4 h-4"></i>이날 스키 일기 보기</a>
  </div>` : ''}
  <div class="flex flex-wrap gap-2 mb-3" role="tablist">${filters.map(([key, label, n]) => `
    <button class="btn ${state.dayFilter === key ? 'btn-main' : 'btn-ghost'}" role="tab" aria-selected="${state.dayFilter === key}" data-action="dayFilter" data-id="${key}">${label} <span class="opacity-80 text-sm">${n}</span></button>`).join('')}</div>
  ${viewToolbar(false)}
  ${mediaGrid(state.viewerList, state.dayFilter === 'video' ? '이날은 영상이 없어요.' : '아직 사진이 없어요.')}
  ${isAdmin() ? (state.confirmDayDelete
    ? `<div class="card p-4 mt-6" style="border-color:#e11d48">
        <p class="font-bold mb-1">이 앨범을 목록에서 뺄까요?</p>
        <p class="sub text-sm mb-3">드라이브의 날짜 폴더와 사진은 그대로 남아요. 설정에서 언제든 되살릴 수 있어요.</p>
        <div class="flex flex-wrap gap-2"><button class="btn" style="background:#e11d48;color:#fff" data-action="hideDay">앨범에서 빼기</button>
        <button class="btn btn-ghost" data-action="cancelDayDelete">취소</button></div></div>`
    : `<div class="mt-6 text-right"><button class="btn btn-ghost" style="color:#e11d48" data-action="askDayDelete"><i data-lucide="trash-2" class="w-4 h-4"></i>이 앨범 목록에서 빼기</button></div>`) : ''}`;
}

// 가족별 앨범 (아이들 + 아빠·엄마)
function renderKids() {
  if (!state.kids.length) return `<div class="card p-8 text-center sub">가족 목록이 비어 있어요.</div>`;
  const kid = kidById(state.kidId) || state.kids[0];
  state.viewerList = sortedMedia(shownMedia().filter(m => m.kidIds.includes(kid.id)));
  return `<h2 class="display text-2xl mb-3">가족별 앨범</h2>
  <div class="flex flex-wrap gap-2 mb-4" role="tablist">${state.kids.map(k => `
    <button class="btn" role="tab" aria-selected="${k.id === kid.id}" data-action="kid" data-id="${escapeHtml(k.id)}"
      style="${k.id === kid.id ? `background:${escapeHtml(k.color)};color:#fff` : `border:2px solid ${escapeHtml(k.color)};color:${escapeHtml(k.color)}`}">
      ${escapeHtml(k.name)} <span class="opacity-80 text-sm">${shownMedia().filter(m => m.kidIds.includes(k.id)).length}</span></button>`).join('')}</div>
  ${viewToolbar(false)}
  ${mediaGrid(state.viewerList, '아직 태그된 사진이 없어요. 사진을 크게 보고 이름을 눌러 태그해 주세요.')}`;
}

// 베스트 컷
function renderBest() {
  state.viewerList = sortedMedia(shownMedia().filter(m => m.isBest));
  return `<h2 class="display text-2xl mb-1">베스트 컷</h2><p class="sub mb-3">별표 누른 사진·영상만 모았어요.</p>
  ${viewToolbar(false)}
  ${mediaGrid(state.viewerList, '아직 베스트가 없어요. 사진을 크게 보고 "베스트로"를 눌러 주세요.')}`;
}

// 설정: 앨범에서 뺀 것 되살리기
function renderHiddenList() {
  const days = state.days.filter(d => d.status === 'hidden');
  const media = state.media.filter(m => m.status === 'hidden');
  const trashed = state.media.filter(m => m.status === 'trashed').length;
  return `<div><p class="font-bold text-sm mb-2">앨범에서 뺀 것</p>
    ${!days.length && !media.length ? '<p class="sub text-sm">없어요.</p>' : ''}
    ${days.map(d => `<div class="flex items-center justify-between gap-2 py-1"><span>📅 ${escapeHtml(dayCategory(d))} · ${escapeHtml(d.date)} ${escapeHtml(dayTitle(d))}</span>
      <button class="btn btn-ghost" data-action="restore" data-kind="day" data-id="${escapeHtml(d.id)}">되살리기</button></div>`).join('')}
    ${media.length ? `<div class="grid-media size-M mt-2">${media.map(m => `<div class="tile" style="cursor:default"><img src="${escapeHtml(thumbOf(m))}" data-tid="${escapeHtml(tidOf(m))}" alt="">
      <button class="btn" style="position:absolute;left:4px;right:4px;bottom:4px;min-height:36px;background:rgba(0,0,0,.65);color:#fff;font-size:13px" data-action="restore" data-kind="media" data-id="${escapeHtml(m.id)}">되살리기</button></div>`).join('')}</div>` : ''}
    ${trashed ? `<p class="sub text-sm mt-2">드라이브 휴지통으로 보낸 것 ${trashed}개는 구글 드라이브 → 휴지통에서 30일 안에 복원할 수 있어요.</p>` : ''}
  </div>`;
}

// 설정
function renderSettings() {
  const p = state.prefs;
  const pwBox = (id, label, help, action, btnText) => `<form class="grid gap-1" data-form="${action}">
      <label for="${id}" class="font-bold text-sm">${label}</label>
      <div class="flex flex-wrap gap-2"><input id="${id}" type="password" autocomplete="new-password" placeholder="${CONFIG.MIN_PASSWORD}자 이상" style="flex:1;min-width:180px">
      <button type="submit" class="btn btn-main">${btnText}</button></div>
      <p class="sub text-sm">${help}</p></form>`;
  const select = (id, label, pref, options) => `<label class="grid gap-1 text-sm font-bold" for="${id}">${label}
      <select id="${id}" data-pref="${pref}">${options.map(([v, t]) => `<option value="${v}" ${String(p[pref]) === String(v) ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;
  return `<h2 class="display text-2xl mb-3">설정</h2>
  <div class="grid gap-4" style="max-width:680px">
  <section class="card p-5">
    <p class="font-bold mb-1">색 테마</p><p class="sub text-sm mb-3">이 기기에만 적용돼요. 가족은 각자 좋아하는 색으로 볼 수 있어요.</p>
    <div class="theme-grid">${THEMES.map(t => `<button class="theme-card" data-action="setTheme" data-id="${t.id}" aria-pressed="${p.theme === t.id}" style="background:${t.bg};color:${t.ink};border-color:${p.theme === t.id ? t.slope : t.line}">
      <span class="flex gap-1">${[t.slope, t.ticket, t.card].map(c => `<i class="dot" style="background:${c}"></i>`).join('')}</span>
      <span class="font-bold text-sm">${escapeHtml(t.name)}</span></button>`).join('')}</div>
  </section>
  <section class="card p-5 grid gap-3">
    <p class="font-bold">상단 배경 사진</p>
    <div class="grid gap-3" style="grid-template-columns:repeat(auto-fit,minmax(180px,1fr))">
      ${select('heroSource', '어떤 사진', 'heroSource', [['all', '전체에서 무작위'], ['best', '베스트만'], ['pins', '내가 고른 사진']])}
      ${select('heroEffect', '배경 효과', 'heroEffect', [['mix', '섞기 (흐림·흑백·컬러)'], ['blur', '흐리게'], ['mono', '흑백'], ['color', '선명한 컬러']])}
      ${select('heroInterval', '바꾸는 간격', 'heroInterval', [[0, '바꾸지 않기'], [5, '5초마다'], [8, '8초마다'], [15, '15초마다'], [30, '30초마다']])}
    </div>
    ${select('cardShuffle', '날짜 카드 사진', 'cardShuffle', [['off', '고정 (대표 사진부터 순서대로)'], ['enter', '들어올 때마다 무작위'], [5, '5초마다 하나씩 바뀜'], [10, '10초마다 하나씩 바뀜'], [20, '20초마다 하나씩 바뀜'], [30, '30초마다 하나씩 바뀜']])}
    <p class="sub text-sm">"대표 사진으로" 정한 사진은 첫 칸에 그대로 있고, 나머지 칸만 바뀌어요.</p>
    <p class="sub text-sm">"내가 고른 사진"은 사진을 크게 볼 때 <b>배경에 넣기</b>를 눌러 고를 수 있어요. 지금 ${p.heroPins.length}장 골랐어요.</p>
  </section>
  <section class="card p-5 grid gap-2">
    <p class="font-bold">영상</p>
    <label class="flex items-center gap-2 text-sm" style="min-height:44px"><input type="checkbox" data-action="toggleVideoInline" ${p.videoInline ? 'checked' : ''} style="width:20px;height:20px">
      영상을 앨범 안에서 바로 재생하기 (끄면 사진처럼 멈춘 그림 + 드라이브에서 재생 버튼)</label>
  </section>
  ${isAdmin() ? `<section class="card p-5">
    <form class="grid gap-1" data-form="albumName">
      <label for="albumNameInput" class="font-bold">앨범 이름</label>
      <div class="flex flex-wrap gap-2"><input id="albumNameInput" type="text" maxlength="${CONFIG.NAME_MAX}" value="${escapeHtml(state.albumName)}" placeholder="${CONFIG.DEFAULT_NAME}" style="flex:1;min-width:180px">
      <button type="submit" class="btn btn-main">저장</button></div>
      <p class="sub text-sm">가족 모두의 화면 맨 위와 잠금 화면에 이 이름이 보여요.</p></form>
  </section>` : ''}
  <section class="card p-5 grid gap-5">
    <p class="text-sm"><b>${isAdmin() ? '관리자' : '가족 보기'}</b>로 들어와 있어요. ${CONFIG.USE_DUMMY ? '(체험 모드: 가짜 데이터)' : ''}</p>
    ${isAdmin() ? pwBox('familyPw', state.hasFamily ? '가족 비밀번호 바꾸기' : '가족 비밀번호 정하기',
        '가족에게 알려 줄 비밀번호예요. 가족은 보기만 할 수 있어요. 바꾸면 예전 비밀번호로 들어온 가족 기기는 다시 입력해야 해요.', 'familyPw', '저장') : ''}
    ${isAdmin() ? pwBox('adminPw', '관리자 비밀번호 바꾸기', '바꾸면 다른 관리자 기기는 다시 입력해야 해요.', 'adminPw', '바꾸기') : ''}
    <div class="flex flex-wrap gap-2"><button class="btn btn-ghost" data-action="logout"><i data-lucide="log-out" class="w-4 h-4"></i>이 기기에서 잠그기</button>
      ${isAdmin() && !state.confirmLogoutAll ? `<button class="btn btn-ghost" style="color:#e11d48" data-action="askLogoutAll"><i data-lucide="shield-alert" class="w-4 h-4"></i>모든 기기 로그아웃</button>` : ''}</div>
    ${isAdmin() && state.confirmLogoutAll ? `<div class="card p-4" style="border-color:#e11d48">
      <p class="font-bold mb-1">다른 기기를 모두 로그아웃할까요?</p>
      <p class="sub text-sm mb-3">휴대폰을 잃어버렸거나 모르는 로그인 알림 메일을 받았을 때 써요. 이 기기만 남고, 가족 기기도 비밀번호를 다시 넣어야 해요. 비밀번호가 새어 나간 것 같으면 비밀번호도 함께 바꿔 주세요.</p>
      <div class="flex flex-wrap gap-2"><button class="btn" style="background:#e11d48;color:#fff" data-action="logoutAll">모두 로그아웃</button>
      <button class="btn btn-ghost" data-action="cancelLogoutAll">취소</button></div></div>` : ''}
    ${isAdmin() ? renderHiddenList() : ''}
    ${CONFIG.USE_DUMMY ? `<label class="flex items-center gap-2 text-sm" style="min-height:44px">
      <input id="failToggle" type="checkbox" data-action="toggleFail" ${state.simulateFail ? 'checked' : ''} style="width:20px;height:20px">
      오류 시험 모드 (체험 모드 전용: 저장이 일부러 실패해요)</label>` : ''}
  </section></div>`;
}

function render() {
  const view = document.getElementById('view');
  const pages = { home: renderHome, day: renderDay, kids: renderKids, best: renderBest, settings: renderSettings };
  try {
    if (state.loading) view.innerHTML = renderLoading();
    else if (state.loadError && state.route !== 'settings') view.innerHTML = renderError();
    else view.innerHTML = (pages[state.route] || renderHome)();
  } catch (e) {
    console.error(e);
    view.innerHTML = `<div class="card p-6">화면을 그리다 문제가 생겼어요. <button class="btn btn-ghost" data-route="home">처음으로</button></div>`;
  }
  document.querySelectorAll('.tab').forEach(t => t.setAttribute('aria-current', t.dataset.route === (state.route === 'day' ? 'home' : state.route) ? 'page' : 'false'));
  icons();
  loadVisibleThumbs();
  startCardTimer();
  const ti = document.getElementById('titleInput');
  if (ti) { ti.focus(); ti.select(); }
}

/** ===== 크게 보기 ===== */
function renderViewer() {
  const box = document.getElementById('viewer');
  if (box.hidden && !state.viewerOpen) return;
  const m = state.viewerList[state.viewerIndex];
  if (!m) { closeViewer(); return; }
  const day = dayById(m.dayId);
  const busy = state.pending.has(m.id);
  const lock = (isAdmin() && !busy) ? '' : 'disabled';
  const isCover = day && coverOf(day) && coverOf(day).id === m.id;
  const pinned = state.prefs.heroPins.includes(m.id);
  const driveUrl = `https://drive.google.com/file/d/${encodeURIComponent(m.driveFileId)}`;
  // 영상: '앨범 안에서 재생'이 켜져 있으면 드라이브 재생기를 바로 넣음
  let stage = `<img src="${escapeHtml(bigOf(m))}" data-big="${escapeHtml(tidOf(m))}" alt="">`;
  if (m.type === 'video') {
    if (state.prefs.videoInline && !CONFIG.USE_DUMMY && state.playing) {
      stage = `<iframe class="vframe" src="${driveUrl}/preview" allow="autoplay; fullscreen" allowfullscreen title="영상"></iframe>`;
    } else if (state.prefs.videoInline) {
      // 바로 재생: 표지 먼저 보여 주고, 누르면 그 자리에서 재생 (드라이브의 검은 첫 화면 대신)
      stage = `<button class="poster-btn" data-action="playInline" aria-label="영상 재생"><img src="${escapeHtml(bigOf(m))}" data-big="${escapeHtml(tidOf(m))}" alt=""><span class="poster-play"><i data-lucide="play" class="w-8 h-8"></i></span></button>`;
    } else {
      stage += CONFIG.USE_DUMMY
        ? `<a class="btn btn-main" href="#" data-action="playVideo"><i data-lucide="play" class="w-4 h-4"></i>드라이브에서 재생</a>`
        : `<a class="btn btn-main" href="${driveUrl}/view" target="_blank" rel="noopener"><i data-lucide="play" class="w-4 h-4"></i>드라이브에서 재생</a>`;
    }
  }
  const captionArea = state.editingCaption && isAdmin()
    ? `<form id="captionForm" class="flex gap-2 w-full" style="max-width:520px">
        <label for="captionInput" class="sr-only">한 줄 설명</label>
        <input id="captionInput" type="text" maxlength="${CONFIG.CAPTION_MAX}" value="${escapeHtml(m.caption || '')}" placeholder="예: 처음으로 혼자 내려온 순간">
        <button type="submit" class="btn btn-main" ${busy ? 'disabled' : ''}>저장</button>
        <button type="button" class="btn" style="color:#fff" data-action="cancelCaption">취소</button></form>`
    : `<p class="text-white text-center" style="min-height:24px">${escapeHtml(m.caption || '')}
        ${isAdmin() ? `<button class="btn" style="color:#cfe0ff;min-height:32px" data-action="editCaption"><i data-lucide="pencil" class="w-4 h-4"></i>${m.caption ? '설명 고치기' : '설명 쓰기'}</button>` : ''}</p>`;
  box.innerHTML = `
    <div class="flex items-center justify-between p-3 text-white">
      <span class="font-bold">${escapeHtml(day ? day.date.replace(/-/g, '.') : '')} · ${state.viewerIndex + 1} / ${state.viewerList.length}${busy ? ' · 저장 중…' : ''}</span>
      <button class="btn" style="color:#fff;border:1px solid rgba(255,255,255,.5)" data-action="close" aria-label="닫고 돌아가기"><i data-lucide="x" class="w-5 h-5"></i>닫기</button>
    </div>
    <div id="viewerStage" class="flex-1 flex items-center gap-2 px-2" style="min-height:0">
      <button class="btn" style="color:#fff" data-action="prev" aria-label="이전"><i data-lucide="chevron-left" class="w-7 h-7"></i></button>
      <div class="flex-1 flex flex-col items-center gap-2" style="min-height:0">
        ${stage}
        ${CONFIG.USE_DUMMY && m.type === 'video' && state.prefs.videoInline && state.playing ? `<p class="text-sm" style="color:#cbd5e1">체험 모드라 영상은 재생되지 않아요. 실제 앱에서는 여기서 바로 재생돼요.</p>` : ''}
        ${captionArea}
      </div>
      <button class="btn" style="color:#fff" data-action="next" aria-label="다음"><i data-lucide="chevron-right" class="w-7 h-7"></i></button>
    </div>
    <div class="p-3 flex flex-wrap items-center justify-center gap-2">
      ${state.kids.map(k => {
        const on = m.kidIds.includes(k.id);
        return `<button class="btn" ${lock} data-action="toggleKid" data-id="${escapeHtml(k.id)}" aria-pressed="${on}"
          style="${on ? `background:${escapeHtml(k.color)};color:#fff` : `border:2px solid ${escapeHtml(k.color)};color:#fff`}">${escapeHtml(k.name)}</button>`;
      }).join('')}
      <button class="btn" ${lock} data-action="toggleBest" aria-pressed="${m.isBest}" style="${m.isBest ? 'background:var(--ticket);color:#fff' : 'border:2px solid var(--ticket);color:#fff'}">
        <i data-lucide="star" class="w-4 h-4"></i>${m.isBest ? '베스트' : '베스트로'}</button>
      ${m.type === 'photo' ? `<button class="btn" data-action="pinHero" aria-pressed="${pinned}" style="border:2px solid #fff;color:#fff;${pinned ? 'background:rgba(255,255,255,.2)' : ''}">
        <i data-lucide="panel-top" class="w-4 h-4"></i>${pinned ? '배경에서 빼기' : '배경에 넣기'}</button>` : ''}
      ${isAdmin() && m.type === 'photo' ? `<button class="btn" ${lock || (isCover ? 'disabled' : '')} data-action="setCover" style="border:2px solid #fff;color:#fff">
        <i data-lucide="image" class="w-4 h-4"></i>${isCover ? '대표 사진' : '대표 사진으로'}</button>` : ''}
      ${isAdmin() && m.type === 'video' ? `<button class="btn" ${lock} data-action="togglePosterPick" aria-pressed="${state.pickPoster}" style="border:2px solid #fff;color:#fff">
        <i data-lucide="image" class="w-4 h-4"></i>표지 고르기</button>` : ''}
      ${isAdmin() ? `<button class="btn" ${lock} data-action="askDelete" style="border:2px solid #fb7185;color:#fecdd3"><i data-lucide="trash-2" class="w-4 h-4"></i>삭제</button>` : ''}
    </div>
    ${state.pickPoster && isAdmin() && m.type === 'video' ? renderPosterPicker(m, lock) : ''}
    ${state.confirmDelete && isAdmin() ? `<div class="p-4 mx-3 mb-3 rounded-2xl" style="background:#1f2937;color:#fff">
      <p class="font-bold mb-1">이 ${m.type === 'video' ? '영상' : '사진'}을 어떻게 지울까요?</p>
      <p class="text-sm mb-3" style="color:#cbd5e1">앨범에서만 빼면 드라이브 원본은 남아요. 휴지통으로 보내면 드라이브에서도 지워지고, 30일 안에는 드라이브 휴지통에서 되살릴 수 있어요.</p>
      <div class="flex flex-wrap gap-2">
        <button class="btn btn-main" data-action="deleteMedia" data-id="hide">앨범에서만 빼기</button>
        <button class="btn" style="background:#e11d48;color:#fff" data-action="deleteMedia" data-id="trash">드라이브 휴지통으로</button>
        <button class="btn" style="color:#fff;border:1px solid #64748b" data-action="cancelDelete">취소</button>
      </div></div>` : ''}`;
  box.hidden = false;
  resetZoom();   // 다른 사진으로 넘어가면 확대 풀기
  icons();
  loadBig(m);   // 사진이거나, 영상에 표지 사진이 있으면 큰 그림 받기
  loadBig(state.viewerList[(state.viewerIndex + 1) % state.viewerList.length]);   // 다음 사진 미리 받기
  const ci = document.getElementById('captionInput');
  if (ci) ci.focus();
}

// 영상 표지 고르기: 같은 날 사진 중에서 (자동 = 드라이브 첫 화면, 검으면 예쁜 기본 표지)
function renderPosterPicker(m, lock) {
  const photos = mediaOfDay(m.dayId).filter(x => x.type === 'photo');
  const cur = m.posterId || '';
  return `<div class="p-3 mx-3 mb-3 rounded-2xl" style="background:#1f2937;color:#fff">
    <p class="font-bold mb-2">이 영상의 표지로 쓸 사진을 골라 주세요 <span class="text-sm" style="color:#cbd5e1">(같은 날 사진 ${photos.length}장)</span></p>
    <div class="poster-strip">
      <button class="poster-pick" ${lock} data-action="setPoster" data-id="" aria-pressed="${cur === ''}"><span class="text-sm font-bold">자동</span></button>
      ${photos.map(p => `<button class="poster-pick" ${lock} data-action="setPoster" data-id="${escapeHtml(p.id)}" aria-pressed="${cur === p.id}"><img src="${escapeHtml(thumbOf(p))}" data-tid="${escapeHtml(p.id)}" alt="사진 ${escapeHtml(p.fileName)}"></button>`).join('')}
    </div>
    ${photos.length ? '' : '<p class="text-sm mt-2" style="color:#cbd5e1">이날 사진이 없어요. 자동 표지를 써요.</p>'}</div>`;
}

// 닫기 버튼·Esc: 열 때 쌓은 '뒤로' 기록이 있으면 그걸로 닫음 (브라우저 뒤로가기와 똑같이 동작)
function requestCloseViewer() {
  if (viewerInHistory) history.back();   // → popstate에서 closeViewer() 실행
  else closeViewer();
}

function closeViewer() {
  viewerInHistory = false;
  state.viewerOpen = false;
  state.confirmDelete = false;
  state.editingCaption = false;
  state.pickPoster = false;
  state.playing = false;
  const box = document.getElementById('viewer');
  box.hidden = true;
  box.innerHTML = '';   // 영상 재생기도 함께 멈춤
  render();
  unlockScroll();   // 화면을 다시 그린 뒤 원래 보던 위치로
}
