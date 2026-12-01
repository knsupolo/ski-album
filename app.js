/**
 * 스키 가족 앨범 (app.js) — 2단계: 프론트 로직 (아직 가짜 데이터) + 뒤로가기 + 삭제·되살리기
 * - 실제 사진·아이 정보는 여기 없음. 그림은 코드가 그린 가짜 썸네일.
 * - 섹션 구조: CONFIG / STATE / DUMMY / API / STORE / RENDER / EVENTS
 * - 서버 통신은 api() 함수 하나로만 한다. 화면은 store(데이터 창구)만 부른다.
 *   → 3단계에서는 CONFIG.USE_DUMMY만 false로 바꾸면 진짜 서버로 연결된다.
 */
{
/** ===== CONFIG ===== */
const CONFIG = {
  GAS_URL_KEY: 'skialbum_gas_url',   // 서버 주소 (기기에만 저장)
  TOKEN_KEY: 'skialbum_token',       // 입력한 비밀번호 (기기에만 저장)
  TIMEOUT: 30000,
  USE_DUMMY: true,                   // 2단계까지 가짜 데이터. 3단계에서 false로 바꿈
  // 스키 정복 앱 주소 (스키 일기로 돌아가는 버튼용, 확인 필요)
  SEASON_APP_URL: 'https://knsupolo.github.io/ski-season-2627/',
  TITLE_MAX: 40,                     // 스키 데이 제목 최대 글자
  CAPTION_MAX: 60,                   // 사진 한 줄 설명 최대 글자
};
const WEEK = ['일', '월', '화', '수', '목', '금', '토'];

/** ===== STATE: 화면이 기억하는 값 ===== */
const state = {
  role: null,          // 'admin'(관리자) 또는 'family'(가족 보기)
  route: 'home',       // 현재 화면
  dayId: null,         // 열어 본 스키 데이
  kidId: 'kid1',       // 아이별 탭에서 고른 아이
  dayFilter: 'all',    // 스키 데이 상세: all(전체) / photo(사진) / video(영상)
  kids: [], days: [], media: [],
  loading: false,      // 처음 불러오는 중
  loadError: '',       // 불러오기 실패 메시지
  editingTitle: false, // 스키 데이 제목 고치는 중
  editingCaption: false, // 크게 보기에서 설명 고치는 중
  pending: new Set(),  // 저장 중인 항목 id (중복 클릭 방지)
  viewerList: [],      // 크게 보기에서 넘길 목록
  viewerIndex: 0,
  confirmDelete: false,    // 크게 보기에서 '삭제' 확인 창 열림
  confirmDayDelete: false, // 스키 데이 '지우기' 확인 창 열림
  simulateFail: false, // 가짜 모드 전용: 저장 실패 시험
};

/** ===== 설정 저장 (실패해도 앱은 안 멈춤) ===== */
function getSetting(key) { try { return localStorage.getItem(key) || ''; } catch (e) { return ''; } }
function setSetting(key, value) { try { localStorage.setItem(key, value); return true; } catch (e) { return false; } }

/** ===== DUMMY: 가짜 데이터 (공개 저장소라 실명 금지. 진짜 이름은 3단계에서 시트 Kids에만) ===== */
// 같은 숫자를 넣으면 늘 같은 결과가 나오는 난수 (화면이 매번 바뀌지 않게)
function seeded(seed) { let s = seed % 2147483647 || 1; return () => (s = s * 16807 % 2147483647) / 2147483647; }

// 설원 + 스키 타는 사람을 그린 가짜 썸네일(SVG)
function dummyThumb(seed, color) {
  const r = seeded(seed * 97 + 13);
  const skyTop = ['#6fb4ff', '#9fd0ff', '#ffb07a', '#8aa6ff'][Math.floor(r() * 4)];
  const ridge = Array.from({ length: 6 }, (_, i) => `${i * 40},${60 + r() * 40}`).join(' ');
  const x = 50 + r() * 100, y = 120 + r() * 40;
  const flakes = Array.from({ length: 14 }, () => `<circle cx="${(r() * 200).toFixed(0)}" cy="${(r() * 200).toFixed(0)}" r="${(1 + r() * 2).toFixed(1)}" fill="#fff" opacity=".8"/>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">
    <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${skyTop}"/><stop offset="1" stop-color="#eaf4ff"/></linearGradient></defs>
    <rect width="200" height="200" fill="url(#g)"/>
    <polygon points="0,200 ${ridge} 200,90 200,200" fill="#7f97b8" opacity=".7"/>
    <path d="M0 200 L0 ${110 + r() * 30} Q100 ${90 + r() * 20} 200 ${140 + r() * 20} L200 200Z" fill="#fff"/>
    <g transform="translate(${x} ${y}) rotate(${-20 + r() * 20})">
      <rect x="-22" y="22" width="44" height="4" rx="2" fill="#333"/>
      <rect x="-8" y="-6" width="16" height="26" rx="6" fill="${color}"/>
      <circle cx="0" cy="-13" r="8" fill="${color}"/><rect x="-7" y="-16" width="14" height="5" rx="2" fill="#222" opacity=".8"/>
    </g>${flakes}</svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

function buildDummy() {
  const kids = [
    { id: 'kid1', name: '첫째', color: '#2f7bff', sortOrder: 1 },
    { id: 'kid2', name: '둘째', color: '#ff8a00', sortOrder: 2 },
    { id: 'kid3', name: '셋째', color: '#ff4f9a', sortOrder: 3 },
  ];
  const days = [
    { id: 'd1', date: '2026-11-27', title: '개장 첫날! 다 같이 초급 코스', status: 'ok' },
    { id: 'd2', date: '2026-11-28', title: '셋째 처음으로 리프트 탄 날', status: 'ok' },
    { id: 'd3', date: '2026-11-29', title: '눈 펑펑, 오후엔 썰매', status: 'ok' },
  ];
  const media = [];
  days.forEach((d, di) => {
    const r = seeded(di * 31 + 7);
    const count = 8 + Math.floor(r() * 6);
    for (let i = 0; i < count; i++) {
      const kidIds = kids.filter(() => r() > 0.55).map(k => k.id);
      const main = kids.find(k => k.id === kidIds[0]) || { color: '#555' };
      media.push({
        id: `${d.id}-m${i}`, dayId: d.id, driveFileId: 'sample',
        type: r() > 0.8 ? 'video' : 'photo',
        fileName: `IMG_${1000 + di * 100 + i}`,
        kidIds, isBest: r() > 0.78, caption: '', status: 'ok',
        thumb: dummyThumb(di * 100 + i, main.color),
      });
    }
    d.coverMediaId = media.find(m => m.dayId === d.id).id;
  });
  return { kids, days, media };
}

// 가짜 서버: 진짜처럼 잠깐 기다렸다가 답함 (시험 모드면 일부러 실패)
function fakeServer(result, ms = 400) {
  return new Promise((resolve, reject) => setTimeout(() => {
    if (state.simulateFail) reject(new Error('서버에 연결할 수 없습니다. (오류 시험 모드)'));
    else resolve(result);
  }, ms));
}

/** ===== API: 모든 서버 요청은 이 함수 하나로만 (3단계에서 사용) ===== */
async function api(action, payload = {}, timeout = CONFIG.TIMEOUT) {
  const url = getSetting(CONFIG.GAS_URL_KEY);
  const token = getSetting(CONFIG.TOKEN_KEY);
  if (!url || !token) throw new Error('설정에서 서버 주소와 비밀번호를 먼저 입력해 주세요.');
  if (!navigator.onLine) throw new Error('인터넷 연결이 끊겨 있습니다.');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // CORS 오류 방지
      body: JSON.stringify({ action, token, payload }),
      signal: ctrl.signal,
    });
    const text = await res.text();
    let json;
    try { json = JSON.parse(text); } catch (e) { throw new Error('서버 응답을 해석할 수 없습니다. 배포 설정과 주소를 확인해 주세요.'); }
    if (!json.ok) throw new Error(json.error || '알 수 없는 오류가 발생했습니다.');
    return json.data;
  } catch (err) {
    if (err.name === 'AbortError') throw new Error('응답 시간이 초과되었습니다. 다시 시도해 주세요.');
    if (err instanceof TypeError) throw new Error('서버에 연결할 수 없습니다. 주소와 네트워크를 확인해 주세요.');
    throw err;
  } finally { clearTimeout(timer); }
}

/** ===== STORE: 화면이 쓰는 데이터 창구 (가짜/진짜 서버를 여기서만 구분) ===== */
const store = {
  // 비밀번호 확인 → 역할(admin/family) 받기
  async login() {
    if (CONFIG.USE_DUMMY) return fakeServer({ role: getSetting(CONFIG.TOKEN_KEY) === 'family' ? 'family' : 'admin' }, 200);
    return api('ping');
  },
  // 아이·스키 데이·사진 목록 한꺼번에
  async loadAll() {
    if (CONFIG.USE_DUMMY) return fakeServer(buildDummy(), 500);
    const [kids, days, media] = await Promise.all([api('listKids'), api('listDays'), api('listMedia', {})]);
    return { kids, days, media };
  },
  // 스키 데이 고치기 (제목, 대표 사진)
  async saveDay(id, patch) {
    if (CONFIG.USE_DUMMY) return fakeServer({ id });
    return api('upsertDay', { row: Object.assign({ id }, patch) });
  },
  // 사진 고치기 (아이 태그, 별표, 설명)
  async saveMedia(id, patch) {
    if (CONFIG.USE_DUMMY) return fakeServer({ id });
    return api('updateMedia', Object.assign({ id }, patch));
  },
  // 사진을 드라이브 휴지통으로 보내기 (드라이브에서 30일 안에 되살릴 수 있음)
  async trashMedia(id) {
    if (CONFIG.USE_DUMMY) return fakeServer({ id });
    return api('deleteMedia', { id });
  },
  // 드라이브 새 사진 불러오기 (많으면 여러 번 이어서)
  async sync() {
    if (CONFIG.USE_DUMMY) return fakeServer({ added: 0, skipped: 0, nextCursor: null }, 900);
    let added = 0, cursor = null, rounds = 0;
    do {
      const r = await api('syncFolder', { cursor }, 360000); // 서버 6분 한도에 맞춤
      added += r.added || 0; cursor = r.nextCursor; rounds++;
    } while (cursor && rounds < 10);
    return { added, nextCursor: cursor };
  },
};

/** ===== 공통 도구 ===== */
function escapeHtml(str) {
  return String(str == null ? '' : str).replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function showToast(message, type = 'info') {
  const el = document.createElement('div');
  el.className = 'fixed left-1/2 -translate-x-1/2 z-[60] px-4 py-3 rounded-xl text-white shadow-lg ' + (type === 'error' ? 'bg-red-600' : 'bg-slate-800');
  el.style.bottom = 'calc(90px + env(safe-area-inset-bottom,0px))';
  el.style.maxWidth = 'calc(100vw - 32px)';
  el.textContent = message;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 3000);
}
// 버튼 중복 클릭 방지 + 로딩 표시
async function withLoading(btn, task) {
  if (!btn || btn.disabled) return;
  const original = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = '처리 중...';
  try { return await task(); }
  catch (err) { showToast(err.message, 'error'); }
  finally { btn.disabled = false; btn.innerHTML = original; icons(); }
}
function icons() { try { window.lucide && lucide.createIcons(); } catch (e) { /* 아이콘 실패해도 앱은 동작 */ } }
function fmtDate(iso) {
  const d = new Date(iso + 'T00:00:00');
  return { md: `${d.getMonth() + 1}.${String(d.getDate()).padStart(2, '0')}`, wd: WEEK[d.getDay()] };
}
const kidById = id => state.kids.find(k => k.id === id);
const dayById = id => state.days.find(d => d.id === id);
const mediaById = id => state.media.find(m => m.id === id);
// 숨김(hidden)·휴지통(trashed) 사진과 숨긴 스키 데이는 화면에서 뺌
const isShown = m => m.status !== 'hidden' && m.status !== 'trashed' && (dayById(m.dayId) || {}).status !== 'hidden';
const shownMedia = () => state.media.filter(isShown);
const shownDays = () => state.days.filter(d => d.status !== 'hidden');
const mediaOfDay = id => state.media.filter(m => m.dayId === id && isShown(m));
const isAdmin = () => state.role === 'admin';
// 스키 데이 대표 사진 (지정 없으면 첫 사진)
const coverOf = d => mediaById(d.coverMediaId) || mediaOfDay(d.id)[0];

/** ===== 저장 동작: 먼저 화면을 바꾸고(빠르게), 실패하면 되돌림 ===== */
async function updateMedia(m, patch, okMsg) {
  if (state.pending.has(m.id)) return;          // 저장 중이면 무시 (중복 클릭)
  const backup = { kidIds: [...m.kidIds], isBest: m.isBest, caption: m.caption };
  Object.assign(m, patch);
  state.pending.add(m.id);
  renderViewer();
  try {
    await store.saveMedia(m.id, patch);
    if (okMsg) showToast(okMsg);
  } catch (err) {
    Object.assign(m, backup);                    // 실패 → 원래대로
    showToast('저장 못 했어요: ' + err.message, 'error');
  } finally {
    state.pending.delete(m.id);
    renderViewer();
  }
}

async function updateDay(d, patch, okMsg) {
  if (state.pending.has(d.id)) return;
  const backup = { title: d.title, coverMediaId: d.coverMediaId };
  Object.assign(d, patch);
  state.pending.add(d.id);
  try {
    await store.saveDay(d.id, patch);
    if (okMsg) showToast(okMsg);
  } catch (err) {
    Object.assign(d, backup);
    showToast('저장 못 했어요: ' + err.message, 'error');
  } finally {
    state.pending.delete(d.id);
    renderHero();
    if (document.getElementById('viewer').hidden) render(); else renderViewer();
  }
}

/** ===== 삭제·되살리기 (서버가 성공한 뒤에 화면을 바꿈) ===== */
// mode: 'hide' = 앨범에서만 빼기(드라이브 파일 그대로) / 'trash' = 드라이브 휴지통으로
async function removeMedia(m, mode) {
  if (mode === 'trash') await store.trashMedia(m.id);
  else await store.saveMedia(m.id, { status: 'hidden' });
  m.status = mode === 'trash' ? 'trashed' : 'hidden';
  const day = dayById(m.dayId);
  if (day && day.coverMediaId === m.id) day.coverMediaId = '';   // 대표 사진이었으면 해제
  state.confirmDelete = false;
  state.viewerList = state.viewerList.filter(x => x.id !== m.id);
  if (state.viewerIndex >= state.viewerList.length) state.viewerIndex = state.viewerList.length - 1;
  showToast(mode === 'trash' ? '드라이브 휴지통으로 보냈어요.' : '앨범에서 뺐어요. 설정에서 되살릴 수 있어요.');
  renderHero();
  if (state.viewerList.length) renderViewer(); else requestCloseViewer();
}

async function hideDay(d) {
  await store.saveDay(d.id, { status: 'hidden' });
  d.status = 'hidden';
  state.confirmDayDelete = false;
  showToast('이 스키 데이를 앨범에서 뺐어요. 설정에서 되살릴 수 있어요.');
  renderHero();
  goBack();
}

async function restoreItem(kind, id) {
  if (kind === 'day') { await store.saveDay(id, { status: 'ok' }); dayById(id).status = 'ok'; }
  else { await store.saveMedia(id, { status: 'ok' }); mediaById(id).status = 'ok'; }
  showToast('되살렸어요.');
  renderHero();
  render();
}

/** ===== RENDER: 화면 그리기 ===== */
function kidChips(ids) {
  return ids.map(id => { const k = kidById(id); return k ? `<span class="chip" style="background:${escapeHtml(k.color)}">${escapeHtml(k.name)}</span>` : ''; }).join(' ');
}

// 사진·영상 격자
function mediaGrid(list, emptyText = '아직 사진이 없어요.') {
  if (!list.length) return `<div class="card p-8 text-center sub">${emptyText}</div>`;
  return `<div class="grid-media">${list.map((m, i) => `
    <button class="tile" data-action="open" data-index="${i}" aria-label="${m.type === 'video' ? '영상' : '사진'} ${escapeHtml(m.fileName)}">
      <img src="${escapeHtml(m.thumb || '')}" alt="" loading="lazy">
      ${m.type === 'video' ? `<span class="badge" style="left:50%;top:50%;width:40px;height:40px;margin:-20px 0 0 -20px"><i data-lucide="play" class="w-5 h-5"></i></span>` : ''}
      ${m.isBest ? `<span class="badge" style="right:6px;top:6px;width:26px;height:26px;background:var(--ticket)"><i data-lucide="star" class="w-4 h-4"></i></span>` : ''}
      ${m.status === 'missing' ? `<span class="badge" style="left:6px;bottom:6px;padding:2px 8px;font-size:12px">드라이브에 없음</span>` : ''}
    </button>`).join('')}</div>`;
}

function renderHero() {
  const all = shownMedia();
  const picks = all.filter(m => m.isBest).concat(all).slice(0, 8);
  document.getElementById('hero').innerHTML = picks.map(m => `<img src="${escapeHtml(m.thumb || '')}" alt="">`).join('');
  const photos = all.filter(m => m.type === 'photo').length;
  const videos = all.length - photos;
  document.getElementById('seasonSummary').textContent = `스키 데이 ${shownDays().length}일 · 사진 ${photos}장 · 영상 ${videos}개`;
  const chip = document.getElementById('roleChip');
  chip.textContent = isAdmin() ? '관리자' : '가족 보기';
  chip.style.background = isAdmin() ? 'var(--slope)' : '#6b7a90';
  document.getElementById('syncBtn').hidden = !isAdmin();
}

// 처음 불러오는 중 / 실패 화면
function renderLoading() {
  return `<div class="grid gap-3" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr))">
    ${[1, 2].map(() => `<div class="card" style="height:170px;opacity:.6"></div>`).join('')}</div>
    <p class="sub text-center mt-4">앨범을 불러오는 중이에요…</p>`;
}
function renderError() {
  return `<div class="card p-6 text-center">
    <p class="display text-2xl mb-2">앨범을 못 불러왔어요</p>
    <p class="sub mb-4">${escapeHtml(state.loadError)}</p>
    <button class="btn btn-main" data-action="retry"><i data-lucide="rotate-cw" class="w-4 h-4"></i>다시 시도</button></div>`;
}

// 스키 데이 목록 (리프트권 카드)
function renderHome() {
  const days = shownDays().sort((a, b) => b.date.localeCompare(a.date));
  if (!days.length) return `<div class="card p-8 text-center"><p class="display text-2xl mb-2">첫 스키 데이를 기다리는 중</p><p class="sub">드라이브 앱으로 "스키앨범/날짜" 폴더에 사진을 올린 뒤 "새 사진 불러오기"를 눌러 주세요.</p></div>`;
  return `<h2 class="display text-2xl mb-3">스키 데이</h2>
  <div class="grid gap-3" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr))">
  ${days.map((d, idx) => {
    const list = mediaOfDay(d.id);
    const f = fmtDate(d.date);
    const kidSet = [...new Set(list.flatMap(m => m.kidIds))];
    const videos = list.filter(m => m.type === 'video').length;
    // 대표 사진을 맨 앞에
    const cover = coverOf(d);
    const thumbs = cover ? [cover, ...list.filter(m => m.id !== cover.id)].slice(0, 3) : [];
    return `<button class="card ticket" data-action="day" data-id="${escapeHtml(d.id)}">
      <div class="stub"><span class="text-xs font-bold opacity-90">#${days.length - idx}</span><span class="display text-3xl">${f.md}</span><span class="font-bold">${f.wd}요일</span></div>
      <div class="p-3 pl-5">
        <p class="font-extrabold mb-2 truncate">${escapeHtml(d.title || '제목 없음')}</p>
        <div class="thumbs mb-2">${thumbs.map(m => `<img src="${escapeHtml(m.thumb || '')}" alt="">`).join('')}</div>
        <div class="flex flex-wrap items-center gap-2 text-sm"><span class="sub">사진 ${list.length - videos} · 영상 ${videos}</span>${kidChips(kidSet)}</div>
      </div></button>`;
  }).join('')}</div>`;
}

// 스키 데이 상세
function renderDay() {
  const d = dayById(state.dayId);
  if (!d || d.status === 'hidden') return `<div class="card p-6">스키 데이를 찾을 수 없어요. <button class="btn btn-ghost mt-3" data-route="home">목록으로</button></div>`;
  const f = fmtDate(d.date);
  const all = mediaOfDay(d.id);
  state.viewerList = state.dayFilter === 'all' ? all : all.filter(m => m.type === state.dayFilter);
  const busy = state.pending.has(d.id);
  const titleBlock = state.editingTitle && isAdmin()
    ? `<form id="titleForm" class="flex flex-wrap gap-2 items-center" style="flex:1;min-width:240px">
        <label for="titleInput" class="sr-only">스키 데이 제목</label>
        <input id="titleInput" type="text" maxlength="${CONFIG.TITLE_MAX}" value="${escapeHtml(d.title || '')}" placeholder="예: 셋째 처음 리프트 탄 날" style="flex:1;min-width:180px">
        <button type="submit" class="btn btn-main" ${busy ? 'disabled' : ''}>저장</button>
        <button type="button" class="btn btn-ghost" data-action="cancelTitle">취소</button>
      </form>`
    : `<h2 class="display text-3xl">${escapeHtml(d.title || '제목 없음')}</h2>`;
  const filters = [['all', '전체', all.length], ['photo', '사진', all.filter(m => m.type === 'photo').length], ['video', '영상', all.filter(m => m.type === 'video').length]];
  return `<button class="btn btn-ghost mb-3" data-action="back"><i data-lucide="chevron-left" class="w-4 h-4"></i>목록</button>
  <p class="font-bold" style="color:var(--ticket)">${escapeHtml(d.date.replace(/-/g, '.'))} ${f.wd}요일</p>
  <div class="flex flex-wrap items-end justify-between gap-3 mb-3">
    ${titleBlock}
    ${isAdmin() && !state.editingTitle ? `<button class="btn btn-ghost" data-action="editTitle"><i data-lucide="pencil" class="w-4 h-4"></i>제목 바꾸기</button>` : ''}
  </div>
  <div class="card p-3 mb-4 flex flex-wrap items-center justify-between gap-2">
    <p class="sub text-sm">날씨·슬로프·가족 일기는 스키 정복 앱에 적어요.</p>
    ${CONFIG.SEASON_APP_URL ? `<a class="btn btn-ghost" href="${escapeHtml(CONFIG.SEASON_APP_URL)}" target="_blank" rel="noopener"><i data-lucide="book-open" class="w-4 h-4"></i>이날 스키 일기 보기</a>` : ''}
  </div>
  <div class="flex flex-wrap gap-2 mb-3" role="tablist">${filters.map(([key, label, n]) => `
    <button class="btn ${state.dayFilter === key ? 'btn-main' : 'btn-ghost'}" role="tab" aria-selected="${state.dayFilter === key}" data-action="dayFilter" data-id="${key}">${label} <span class="opacity-80 text-sm">${n}</span></button>`).join('')}</div>
  ${mediaGrid(state.viewerList, state.dayFilter === 'video' ? '이날은 영상이 없어요.' : '아직 사진이 없어요.')}
  ${isAdmin() ? (state.confirmDayDelete
    ? `<div class="card p-4 mt-6" style="border-color:#e11d48">
        <p class="font-bold mb-1">이 스키 데이를 앨범에서 뺄까요?</p>
        <p class="sub text-sm mb-3">드라이브의 날짜 폴더와 사진은 그대로 남아요. 설정에서 언제든 되살릴 수 있어요.</p>
        <div class="flex flex-wrap gap-2"><button class="btn" style="background:#e11d48;color:#fff" data-action="hideDay">앨범에서 빼기</button>
        <button class="btn btn-ghost" data-action="cancelDayDelete">취소</button></div></div>`
    : `<div class="mt-6 text-right"><button class="btn btn-ghost" style="color:#e11d48" data-action="askDayDelete"><i data-lucide="trash-2" class="w-4 h-4"></i>이 스키 데이 지우기</button></div>`) : ''}`;
}

// 아이별 앨범
function renderKids() {
  if (!state.kids.length) return `<div class="card p-8 text-center sub">아이 목록이 비어 있어요.</div>`;
  const kid = kidById(state.kidId) || state.kids[0];
  state.viewerList = shownMedia().filter(m => m.kidIds.includes(kid.id));
  return `<h2 class="display text-2xl mb-3">아이별 앨범</h2>
  <div class="flex flex-wrap gap-2 mb-4" role="tablist">${state.kids.map(k => `
    <button class="btn" role="tab" aria-selected="${k.id === kid.id}" data-action="kid" data-id="${escapeHtml(k.id)}"
      style="${k.id === kid.id ? `background:${escapeHtml(k.color)};color:#fff` : `border:2px solid ${escapeHtml(k.color)};color:${escapeHtml(k.color)}`}">
      ${escapeHtml(k.name)} <span class="opacity-80 text-sm">${shownMedia().filter(m => m.kidIds.includes(k.id)).length}</span></button>`).join('')}</div>
  ${mediaGrid(state.viewerList, '아직 이 아이가 태그된 사진이 없어요. 사진을 크게 보고 이름을 눌러 태그해 주세요.')}`;
}

// 베스트 컷
function renderBest() {
  state.viewerList = shownMedia().filter(m => m.isBest);
  return `<h2 class="display text-2xl mb-1">베스트 컷</h2><p class="sub mb-4">별표 누른 사진·영상만 모았어요.</p>
  ${mediaGrid(state.viewerList, '아직 베스트가 없어요. 사진을 크게 보고 "베스트로"를 눌러 주세요.')}`;
}

// 설정: 앨범에서 뺀 것 되살리기
function renderHiddenList() {
  const days = state.days.filter(d => d.status === 'hidden');
  const media = state.media.filter(m => m.status === 'hidden');
  const trashed = state.media.filter(m => m.status === 'trashed').length;
  return `<div><p class="font-bold text-sm mb-2">앨범에서 뺀 것</p>
    ${!days.length && !media.length ? '<p class="sub text-sm">없어요.</p>' : ''}
    ${days.map(d => `<div class="flex items-center justify-between gap-2 py-1"><span>📅 ${escapeHtml(d.date)} ${escapeHtml(d.title || '')}</span>
      <button class="btn btn-ghost" data-action="restore" data-kind="day" data-id="${escapeHtml(d.id)}">되살리기</button></div>`).join('')}
    ${media.length ? `<div class="grid-media mt-2">${media.map(m => `<div class="tile" style="cursor:default"><img src="${escapeHtml(m.thumb || '')}" alt="">
      <button class="btn" style="position:absolute;left:4px;right:4px;bottom:4px;min-height:36px;background:rgba(0,0,0,.65);color:#fff;font-size:13px" data-action="restore" data-kind="media" data-id="${escapeHtml(m.id)}">되살리기</button></div>`).join('')}</div>` : ''}
    ${trashed ? `<p class="sub text-sm mt-2">드라이브 휴지통으로 보낸 것 ${trashed}개는 구글 드라이브 → 휴지통에서 30일 안에 복원할 수 있어요.</p>` : ''}
  </div>`;
}

// 설정
function renderSettings() {
  return `<h2 class="display text-2xl mb-3">설정</h2>
  <div class="card p-5 grid gap-4" style="max-width:560px">
    <div><label for="gasUrl" class="font-bold text-sm">서버 주소 (GAS 웹앱 URL)</label>
      <input id="gasUrl" type="url" placeholder="https://script.google.com/macros/s/.../exec" value="${escapeHtml(getSetting(CONFIG.GAS_URL_KEY))}" class="mt-1">
      <p class="sub text-sm mt-1">3단계에서 서버를 만든 뒤 넣어요.</p></div>
    <div class="flex flex-wrap gap-2">
      <button class="btn btn-main" data-action="saveSettings">저장</button>
      <button class="btn btn-ghost" data-action="logout"><i data-lucide="log-out" class="w-4 h-4"></i>잠그기</button>
    </div>
    ${isAdmin() ? renderHiddenList() : ''}
    ${CONFIG.USE_DUMMY ? `<label class="flex items-center gap-2 text-sm" style="min-height:44px">
      <input id="failToggle" type="checkbox" data-action="toggleFail" ${state.simulateFail ? 'checked' : ''} style="width:20px;height:20px">
      오류 시험 모드 (가짜 모드 전용: 저장이 일부러 실패해요)</label>` : ''}
  </div>`;
}

function render() {
  const view = document.getElementById('view');
  const pages = { home: renderHome, day: renderDay, kids: renderKids, best: renderBest, settings: renderSettings };
  try {
    if (state.loading) view.innerHTML = renderLoading();
    else if (state.loadError && state.route !== 'settings') view.innerHTML = renderError();
    else view.innerHTML = (pages[state.route] || renderHome)();
  } catch (e) {
    view.innerHTML = `<div class="card p-6">화면을 그리다 문제가 생겼어요. <button class="btn btn-ghost" data-route="home">처음으로</button></div>`;
  }
  document.querySelectorAll('.tab').forEach(t => t.setAttribute('aria-current', t.dataset.route === (state.route === 'day' ? 'home' : state.route) ? 'page' : 'false'));
  icons();
  const ti = document.getElementById('titleInput');
  if (ti) { ti.focus(); ti.select(); }
}

// 크게 보기
function renderViewer() {
  const box = document.getElementById('viewer');
  if (box.hidden && !state.viewerOpen) return;
  const m = state.viewerList[state.viewerIndex];
  if (!m) { closeViewer(); return; }
  const day = dayById(m.dayId);
  const busy = state.pending.has(m.id);
  const lock = (isAdmin() && !busy) ? '' : 'disabled';
  const isCover = day && coverOf(day) && coverOf(day).id === m.id;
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
        <img src="${escapeHtml(m.thumb || '')}" alt="">
        ${m.type === 'video' ? `<a class="btn btn-main" href="#" data-action="playVideo"><i data-lucide="play" class="w-4 h-4"></i>드라이브에서 재생</a>` : ''}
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
      ${isAdmin() && m.type === 'photo' ? `<button class="btn" ${lock || (isCover ? 'disabled' : '')} data-action="setCover" style="border:2px solid #fff;color:#fff">
        <i data-lucide="image" class="w-4 h-4"></i>${isCover ? '대표 사진' : '대표 사진으로'}</button>` : ''}
      ${isAdmin() ? `<button class="btn" ${lock} data-action="askDelete" style="border:2px solid #fb7185;color:#fecdd3"><i data-lucide="trash-2" class="w-4 h-4"></i>삭제</button>` : ''}
    </div>
    ${state.confirmDelete && isAdmin() ? `<div class="p-4 mx-3 mb-3 rounded-2xl" style="background:#1f2937;color:#fff">
      <p class="font-bold mb-1">이 ${m.type === 'video' ? '영상' : '사진'}을 어떻게 지울까요?</p>
      <p class="text-sm mb-3" style="color:#cbd5e1">앨범에서만 빼면 드라이브 원본은 남아요. 휴지통으로 보내면 드라이브에서도 지워지고, 30일 안에는 드라이브 휴지통에서 되살릴 수 있어요.</p>
      <div class="flex flex-wrap gap-2">
        <button class="btn btn-main" data-action="deleteMedia" data-id="hide">앨범에서만 빼기</button>
        <button class="btn" style="background:#e11d48;color:#fff" data-action="deleteMedia" data-id="trash">드라이브 휴지통으로</button>
        <button class="btn" style="color:#fff;border:1px solid #64748b" data-action="cancelDelete">취소</button>
      </div></div>` : ''}`;
  box.hidden = false;
  icons();
  const ci = document.getElementById('captionInput');
  if (ci) ci.focus();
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
  document.getElementById('viewer').hidden = true;
  render();
}

/** ===== EVENTS: 버튼 동작 ===== */
// 화면 이동: 주소 기록을 한 칸 쌓아서 브라우저·아이패드 '뒤로가기'로 돌아올 수 있게 함
let viewerInHistory = false;   // 크게 보기를 열 때 '뒤로' 기록을 쌓았는지
function go(route, extra = {}) {
  Object.assign(state, extra, { route, editingTitle: false, confirmDayDelete: false });
  // 스키 데이는 날짜로 주소를 만듦 (예: #date-2026-11-27) → 스키 정복 앱이 이 주소로 바로 연결
  const day = dayById(state.dayId);
  const hash = '#' + (route === 'day' && day ? 'date-' + day.date : route);
  try { if (location.hash !== hash) history.pushState({ inApp: true }, '', hash); } catch (e) { /* 미리보기 환경에서 주소 변경이 막혀도 계속 */ }
  render();
  window.scrollTo(0, 0);
}

// 앱 안의 '목록' 버튼: 앱 안에서 왔으면 진짜 뒤로가기, 바로 들어왔으면 목록으로
function goBack() {
  if (history.state && history.state.inApp) history.back();
  else go('home');
}

// 크게 보기 열기: '뒤로' 기록을 하나 쌓아서 뒤로가기 = 사진 닫기
function openViewer(index) {
  state.viewerIndex = index; state.viewerOpen = true; state.editingCaption = false;
  try { history.pushState({ inApp: true, viewer: true }, '', location.hash || '#home'); viewerInHistory = true; }
  catch (e) { viewerInHistory = false; }
  renderViewer();
}

// 브라우저 뒤로가기·앞으로가기 (아이패드 화면 왼쪽 끝에서 밀기 포함)
window.addEventListener('popstate', () => {
  if (!document.getElementById('viewer').hidden) { closeViewer(); return; }   // 사진 보던 중이면 사진만 닫기
  if (document.getElementById('app').hidden) return;
  state.editingTitle = false;
  routeFromHash();
  render();
  window.scrollTo(0, 0);
});

// 주소(#...)를 읽어 처음 보여줄 화면 정하기
function routeFromHash() {
  const h = (location.hash || '').slice(1);
  if (h.startsWith('date-')) {
    const day = shownDays().find(d => d.date === h.slice(5));
    if (day) { state.dayId = day.id; state.route = 'day'; }
    else { state.route = 'home'; showToast(h.slice(5) + ' 날짜의 사진이 아직 없어요.'); }
  } else if (['home', 'kids', 'best', 'settings'].includes(h)) state.route = h;
  else state.route = 'home';
}

// 앨범 데이터 불러오기 (실패하면 다시 시도 화면)
async function loadData() {
  state.loading = true; state.loadError = '';
  render();
  try {
    const data = await store.loadAll();
    state.kids = data.kids || []; state.days = data.days || []; state.media = data.media || [];
    if (!kidById(state.kidId) && state.kids[0]) state.kidId = state.kids[0].id;
  } catch (e) {
    state.loadError = e.message;
  } finally {
    state.loading = false;
  }
  routeFromHash();
  renderHero();
  render();
}

async function enterApp(role) {
  state.role = role;
  document.getElementById('lockScreen').hidden = true;
  document.getElementById('app').hidden = false;
  document.getElementById('tabbar').hidden = false;
  renderHero();
  await loadData();
}

function showLock(message) {
  document.getElementById('app').hidden = true;
  document.getElementById('tabbar').hidden = true;
  document.getElementById('lockScreen').hidden = false;
  if (message) showToast(message, 'error');
  try { document.getElementById('lockInput').focus(); } catch (e) { /* 무시 */ }
}

async function start() {
  // 이 기기에 비밀번호가 기억돼 있으면 확인 후 바로 입장
  if (!getSetting(CONFIG.TOKEN_KEY)) { showLock(); icons(); return; }
  try {
    const r = await store.login();
    await enterApp(r.role);
  } catch (e) {
    setSetting(CONFIG.TOKEN_KEY, '');
    showLock(e.message);
  }
  icons();
}

// 잠금 화면 제출
document.getElementById('lockForm').addEventListener('submit', e => {
  e.preventDefault();
  const btn = document.getElementById('lockBtn');
  const pw = document.getElementById('lockInput').value.trim();
  if (!pw) return showToast('비밀번호를 입력해 주세요.', 'error');
  withLoading(btn, async () => {
    setSetting(CONFIG.TOKEN_KEY, pw);   // 기기에만 저장
    try {
      const r = await store.login();
      document.getElementById('lockInput').value = '';
      await enterApp(r.role);
    } catch (err) {
      setSetting(CONFIG.TOKEN_KEY, '');
      throw err;
    }
  });
});

// 제목·설명 입력 폼 (엔터로 저장)
document.addEventListener('submit', e => {
  if (e.target.id === 'titleForm') {
    e.preventDefault();
    const d = dayById(state.dayId);
    const v = document.getElementById('titleInput').value.trim();
    if (!v) return showToast('제목을 한 글자 이상 적어 주세요.', 'error');
    state.editingTitle = false;
    if (v === (d.title || '')) return render();
    updateDay(d, { title: v }, '제목을 바꿨어요.');
  }
  if (e.target.id === 'captionForm') {
    e.preventDefault();
    const m = state.viewerList[state.viewerIndex];
    const v = document.getElementById('captionInput').value.trim();   // 빈 값 = 설명 지우기
    state.editingCaption = false;
    if (v === (m.caption || '')) return renderViewer();
    updateMedia(m, { caption: v }, v ? '설명을 저장했어요.' : '설명을 지웠어요.');
  }
});

// 화면 전체의 버튼 클릭을 한 곳에서 처리
document.addEventListener('click', e => {
  const routeBtn = e.target.closest('[data-route]');
  if (routeBtn) return go(routeBtn.dataset.route);
  const btn = e.target.closest('[data-action]');
  if (!btn || btn.disabled) return;
  const { action, id, index } = btn.dataset;
  const cur = state.viewerList[state.viewerIndex];
  const n = state.viewerList.length;
  switch (action) {
    case 'day': return go('day', { dayId: id, dayFilter: 'all' });
    case 'kid': state.kidId = id; return render();
    case 'dayFilter': state.dayFilter = id; return render();
    case 'retry': return loadData();
    case 'open': return openViewer(Number(index));
    case 'close': return requestCloseViewer();
    case 'back': return goBack();
    case 'prev': state.editingCaption = false; state.confirmDelete = false; state.viewerIndex = (state.viewerIndex - 1 + n) % n; return renderViewer();
    case 'next': state.editingCaption = false; state.confirmDelete = false; state.viewerIndex = (state.viewerIndex + 1) % n; return renderViewer();
    case 'toggleKid': {
      const kidIds = cur.kidIds.includes(id) ? cur.kidIds.filter(k => k !== id) : [...cur.kidIds, id];
      return updateMedia(cur, { kidIds });
    }
    case 'toggleBest': return updateMedia(cur, { isBest: !cur.isBest }, cur.isBest ? '베스트에서 뺐어요.' : '베스트에 넣었어요.');
    case 'setCover': return updateDay(dayById(cur.dayId), { coverMediaId: cur.id }, '대표 사진으로 정했어요.');
    case 'askDelete': state.confirmDelete = true; return renderViewer();
    case 'cancelDelete': state.confirmDelete = false; return renderViewer();
    case 'deleteMedia': return withLoading(btn, () => removeMedia(cur, id));
    case 'askDayDelete': state.confirmDayDelete = true; return render();
    case 'cancelDayDelete': state.confirmDayDelete = false; return render();
    case 'hideDay': return withLoading(btn, () => hideDay(dayById(state.dayId)));
    case 'restore': return withLoading(btn, () => restoreItem(btn.dataset.kind, id));
    case 'editCaption': state.editingCaption = true; return renderViewer();
    case 'cancelCaption': state.editingCaption = false; return renderViewer();
    case 'editTitle': state.editingTitle = true; return render();
    case 'cancelTitle': state.editingTitle = false; return render();
    case 'playVideo':
      e.preventDefault();
      // 3단계: 진짜 파일이면 드라이브 재생 화면을 새 탭으로
      if (!CONFIG.USE_DUMMY && cur.driveFileId) return window.open('https://drive.google.com/file/d/' + encodeURIComponent(cur.driveFileId) + '/view', '_blank', 'noopener');
      return showToast('실제 앱에서는 구글 드라이브 재생 화면이 새 탭으로 열려요.');
    case 'sync':
      return withLoading(btn, async () => {
        const r = await store.sync();
        showToast(r.added ? `새 사진·영상 ${r.added}개를 불러왔어요.` : '새로 올라온 사진이 없어요.');
        if (r.nextCursor) showToast('사진이 많아 일부만 불러왔어요. 한 번 더 눌러 주세요.');
        if (r.added) await loadData();
      });
    case 'saveSettings': {
      const url = document.getElementById('gasUrl').value.trim();
      if (url && !/^https:\/\/script\.google\.com\/macros\/s\/.+\/exec$/.test(url)) return showToast('주소는 https://script.google.com/macros/s/…/exec 모양이어야 해요.', 'error');
      return showToast(setSetting(CONFIG.GAS_URL_KEY, url) ? '이 기기에 저장했어요.' : '이 기기에 저장할 수 없어요. (개인정보 보호 모드 확인)', setSetting(CONFIG.GAS_URL_KEY, url) ? 'info' : 'error');
    }
    case 'toggleFail': state.simulateFail = btn.checked; return showToast(btn.checked ? '오류 시험 모드 켜짐' : '오류 시험 모드 꺼짐');
    case 'logout':
      setSetting(CONFIG.TOKEN_KEY, '');
      try { history.replaceState(null, '', location.pathname); } catch (err) { /* 무시 */ }
      return location.reload();
  }
});

// 키보드: 크게 보기에서 ← → Esc (입력 중에는 무시)
document.addEventListener('keydown', e => {
  if (document.getElementById('viewer').hidden) return;
  if (e.target.tagName === 'INPUT') { if (e.key === 'Escape') { state.editingCaption = false; renderViewer(); } return; }
  if (e.key === 'ArrowLeft') document.querySelector('[data-action=prev]')?.click();
  if (e.key === 'ArrowRight') document.querySelector('[data-action=next]')?.click();
  if (e.key === 'Escape') requestCloseViewer();
});

// 손가락으로 옆으로 밀어 넘기기 (아이패드·아이폰)
let touchX = null;
document.getElementById('viewer').addEventListener('touchstart', e => { touchX = e.touches[0].clientX; }, { passive: true });
document.getElementById('viewer').addEventListener('touchend', e => {
  if (touchX === null || state.editingCaption) return;
  const dx = e.changedTouches[0].clientX - touchX;
  touchX = null;
  if (Math.abs(dx) < 50) return;
  document.querySelector(dx > 0 ? '[data-action=prev]' : '[data-action=next]')?.click();
});

start();
}
