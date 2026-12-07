/**
 * 스키 가족 앨범 (app.js) — v1.1: 설정·데이터 부분
 * - 파일 순서: dummy.js → app.js(설정·데이터) → render.js(화면 그리기) → events.js(버튼 동작)
 * - CONFIG.GAS_URL이 비어 있으면 체험 모드(dummy.js의 가짜 데이터), 채우면 진짜 서버
 * - 섹션 구조: CONFIG / 테마 / STATE / 보기 설정 / API / STORE / 사진 그림 / 저장 동작
 * - 서버 통신은 api() 함수 하나로만 한다. 화면은 store(데이터 창구)만 부른다.
 * - 기기에 저장하는 것은 '입장권'(로그인 표시)뿐. 비밀번호 자체는 저장하지 않는다.
 */
/** ===== CONFIG ===== */
const CONFIG = {
  // ▶ 3단계 설치 때 GAS 웹앱 주소를 여기에 넣는다 (https://script.google.com/macros/s/…/exec)
  GAS_URL: 'https://script.google.com/macros/s/AKfycbxJo5mPf8SkgJGaGVTM3WZFB2sJMT2NiQMOfn_ltd3shERjjzh2VMt8ersMFVLO_pXp/exec',
  TOKEN_KEY: 'skialbum_token',       // 입장권 (기기에만 저장)
  PREF_KEY: 'skialbum_prefs',        // 이 기기의 보기 설정 (테마, 사진 크기 등)
  TIMEOUT: 30000,
  // 스키 정복 앱 주소 (스키 일기로 돌아가는 버튼용, 확인 필요)
  SEASON_APP_URL: 'https://knsupolo.github.io/ski-season-2627/',
  TITLE_MAX: 40,                     // 앨범(날짜 폴더) 제목 최대 글자
  NAME_KEY: 'skialbum_name',         // 앨범 이름 (잠금 화면에 바로 보이게 기기에 기억)
  DEFAULT_NAME: '우리 가족 앨범',
  NAME_MAX: 20,
  SKI_CATEGORY: '스키',              // 이 카테고리에서만 '스키 일기 보기' 버튼
  SYNC_KEY: 'skialbum_lastsync',     // 마지막 자동 맞추기 시각
  AUTO_SYNC_MIN: 10,                 // 관리자가 앱을 열면 10분마다 한 번 드라이브와 자동으로 맞춤
  CAPTION_MAX: 60,                   // 사진 한 줄 설명 최대 글자
  MIN_PASSWORD: 6,
  THUMB_BATCH: 20,                   // 썸네일 한 번에 받을 개수 (서버와 같게)
};
CONFIG.USE_DUMMY = !CONFIG.GAS_URL;  // 서버 주소가 없으면 체험 모드
const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
// 썸네일을 받기 전 잠깐 보이는 회색 그림
const PLACEHOLDER = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#cbd5e1"/></svg>');

/** ===== 색 테마 10가지 (bg 바탕 / card 카드 / ink 글자 / sub 보조 글자 / line 선 / slope 주 색 / ticket 포인트 색) ===== */
const THEMES = [
  { id: 'snow',     name: '눈밭 (기본)',     bg: '#f7fafc', card: '#ffffff', ink: '#0b1b33', sub: '#4a5b75', line: '#dbe3ee', slope: '#0b4fd6', ticket: '#ff6a1a' },
  { id: 'night',    name: '야간 스키',       bg: '#0b1424', card: '#13203a', ink: '#e8eef8', sub: '#a8b6cc', line: '#24365a', slope: '#4f7ff0', ticket: '#f2600c', dark: true },
  { id: 'sunrise',  name: '해돋이 슬로프',   bg: '#fff7f0', card: '#ffffff', ink: '#3b1d0f', sub: '#7a5444', line: '#f3dccb', slope: '#c2410c', ticket: '#b45309' },
  { id: 'pine',     name: '소나무 숲',       bg: '#f2f7f3', card: '#ffffff', ink: '#10261b', sub: '#4b6457', line: '#d3e3d8', slope: '#1f7a4d', ticket: '#c2571a' },
  { id: 'glacier',  name: '빙하 민트',       bg: '#effafa', card: '#ffffff', ink: '#0c2b2e', sub: '#4a6a6d', line: '#cdeaea', slope: '#0e7c80', ticket: '#e5484d' },
  { id: 'berry',    name: '베리 스웨터',     bg: '#fbf3f7', card: '#ffffff', ink: '#2e1022', sub: '#6e4a5d', line: '#f0d5e2', slope: '#a8285f', ticket: '#c2410c' },
  { id: 'lavender', name: '라벤더 노을',     bg: '#f6f4fd', card: '#ffffff', ink: '#1f1840', sub: '#5d5683', line: '#e0dbf5', slope: '#6247d0', ticket: '#d6336c' },
  { id: 'cocoa',    name: '핫초코 산장',     bg: '#f7f1ea', card: '#fffaf4', ink: '#2b1d14', sub: '#6d5a4b', line: '#e8dccd', slope: '#7c3f1d', ticket: '#a16207' },
  { id: 'aurora',   name: '오로라 밤',       bg: '#0c1220', card: '#151f33', ink: '#e6f2ef', sub: '#9fb4b0', line: '#26364d', slope: '#0f9f86', ticket: '#9d5cf0', dark: true },
  { id: 'retro',    name: '레트로 리프트권', bg: '#fffbea', card: '#ffffff', ink: '#1c1a10', sub: '#5f5a40', line: '#eee5bf', slope: '#1d3557', ticket: '#d62839' },
];
// 스키 데이(폴더)별로 고를 수 있는 색
const DAY_COLORS = ['#ff6a1a', '#e5484d', '#d6336c', '#9d5cf0', '#4f46e5', '#0b4fd6', '#0e7c80', '#1f7a4d', '#a16207', '#475569'];

/** ===== STATE: 화면이 기억하는 값 ===== */
const state = {
  role: null,          // 'admin'(관리자) 또는 'family'(가족 보기)
  hasFamily: false,    // 가족 비밀번호를 정했는지
  route: 'home',       // 현재 화면
  dayId: null,         // 열어 본 스키 데이
  kidId: 'kid1',       // 가족별 탭에서 고른 사람
  category: 'all',     // 앨범 목록에서 고른 카테고리 (all = 전체)
  albumName: '',       // 앨범 이름 (서버에 저장, 모두 같은 이름)
  syncing: false,      // 드라이브와 맞추는 중
  dayFilter: 'all',    // 스키 데이 상세: all(전체) / photo(사진) / video(영상)
  kids: [], days: [], media: [],
  thumbs: {},          // 받은 작은 썸네일 { mediaId: 그림 }
  bigs: {},            // 받은 큰 그림 (크게 보기용)
  loading: false,      // 처음 불러오는 중
  loadError: '',       // 불러오기 실패 메시지
  editingTitle: false, // 스키 데이 제목 고치는 중
  editingCaption: false, // 크게 보기에서 설명 고치는 중
  pending: new Set(),  // 저장 중인 항목 id (중복 클릭 방지)
  viewerList: [],      // 크게 보기에서 넘길 목록
  viewerIndex: 0,
  confirmDelete: false,    // 크게 보기에서 '삭제' 확인 창 열림
  colorEdit: null,         // 목록에서 폴더 색 고르는 중 {id, color}
  pickPoster: false,       // 크게 보기에서 영상 '표지 고르기' 열림
  playing: false,          // 크게 보기에서 영상 재생 버튼을 눌렀는지
  confirmDayDelete: false, // 스키 데이 '지우기' 확인 창 열림
  lockMode: 'login',   // 잠금 화면: 'login'(비밀번호) / 'create'(처음 만들기) / 'code'(Gmail 확인 코드)
  codeTicket: '',      // 확인 코드 단계에서 서버가 준 번호표 (비밀번호 다음 단계용)
  viewerOpen: false,
  prefs: {},           // 이 기기의 보기 설정 (아래 loadPrefs)
  simulateFail: false, // 체험 모드 전용: 저장 실패 시험
};

/** ===== 설정 저장 (실패해도 앱은 안 멈춤) ===== */
function getSetting(key) { try { return localStorage.getItem(key) || ''; } catch (e) { return ''; } }
function setSetting(key, value) { try { localStorage.setItem(key, value); return true; } catch (e) { return false; } }

/** ===== 보기 설정 (이 기기에만 저장. 서버·다른 가족 화면에는 영향 없음) ===== */
const DEFAULT_PREFS = {
  theme: 'snow',        // 색 테마
  heroSource: 'all',    // 상단 배경 사진: all 전체 / best 베스트만 / pins 내가 고른 사진
  heroEffect: 'mix',    // 배경 효과: mix 섞기 / blur 흐리게 / mono 흑백 / color 컬러
  heroInterval: 8,      // 몇 초마다 바꿀지 (0 = 안 바꿈)
  heroPins: [],         // '배경에 넣기'로 고른 사진 id
  size: 'M',            // 사진 크기 S/M/L
  info: 'simple',       // simple 간단히 / detail 자세히
  groupBy: 'day',       // day 스키 데이 / week 주 / month 월 / year 연 / all 전체
  cardShuffle: 10,      // 날짜 카드 사진: 'off' 고정 / 'enter' 들어올 때마다 / 숫자 = 몇 초마다 하나씩
  videoInline: true,    // 영상을 앨범 안에서 바로 재생
};
function loadPrefs() {
  let saved = {};
  try { saved = JSON.parse(getSetting(CONFIG.PREF_KEY) || '{}') || {}; } catch (e) { saved = {}; }
  state.prefs = Object.assign({}, DEFAULT_PREFS, saved);
  if (!Array.isArray(state.prefs.heroPins)) state.prefs.heroPins = [];
  if (!THEMES.some(t => t.id === state.prefs.theme)) state.prefs.theme = 'snow';
}
function savePrefs(patch) {
  Object.assign(state.prefs, patch);
  setSetting(CONFIG.PREF_KEY, JSON.stringify(state.prefs));
}
// 테마 색을 화면 전체(:root)의 색 변수에 넣기
function applyTheme() {
  const t = THEMES.find(x => x.id === state.prefs.theme) || THEMES[0];
  const root = document.documentElement;
  ['bg', 'card', 'ink', 'sub', 'line', 'slope', 'ticket'].forEach(k => root.style.setProperty('--' + k, t[k]));
  root.dataset.theme = t.dark ? 'dark' : 'light';
  const meta = document.querySelector('meta[name=theme-color]');
  if (meta) meta.content = t.bg;
}
loadPrefs();
applyTheme();

// 앨범 이름을 화면 곳곳(잠금 화면, 맨 위 제목, 브라우저 탭)에 넣기
function applyAlbumName(name) {
  if (name) { state.albumName = name; setSetting(CONFIG.NAME_KEY, name); }
  const n = state.albumName || CONFIG.DEFAULT_NAME;
  document.title = n;
  ['lockTitle', 'albumTitle'].forEach(id => { const el = document.getElementById(id); if (el) el.textContent = n; });
}
state.albumName = getSetting(CONFIG.NAME_KEY) || CONFIG.DEFAULT_NAME;
applyAlbumName();

// 체험 모드 가짜 서버: 진짜처럼 잠깐 기다렸다가 답함 (시험 모드면 일부러 실패)
function fakeServer(result, ms = 400) {
  return new Promise((resolve, reject) => setTimeout(() => {
    if (state.simulateFail) reject(new Error('서버에 연결할 수 없습니다. (오류 시험 모드)'));
    else resolve(result);
  }, ms));
}

/** ===== API: 모든 서버 요청은 이 함수 하나로만 ===== */
async function api(action, payload = {}, timeout = CONFIG.TIMEOUT) {
  if (!CONFIG.GAS_URL) throw new Error('서버 주소가 없습니다. app.js의 CONFIG.GAS_URL을 확인해 주세요.');
  if (!navigator.onLine) throw new Error('인터넷 연결이 끊겨 있습니다.');
  const token = getSetting(CONFIG.TOKEN_KEY);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(CONFIG.GAS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // CORS 오류 방지
      body: JSON.stringify({ action, token, payload }),
      signal: ctrl.signal,
    });
    const text = await res.text();
    let json;
    try { json = JSON.parse(text); } catch (e) { throw new Error('서버 응답을 해석할 수 없습니다. 배포(웹 앱, 액세스: 모든 사용자)와 주소를 확인해 주세요.'); }
    if (!json.ok) {
      // 입장권이 끝났으면 잠금 화면으로
      if (json.code === 'AUTH') { setSetting(CONFIG.TOKEN_KEY, ''); setTimeout(() => showLock(json.error), 0); }
      throw new Error(json.error || '알 수 없는 오류가 발생했습니다.');
    }
    return json.data;
  } catch (err) {
    if (err.name === 'AbortError') throw new Error('응답 시간이 초과되었습니다. 다시 시도해 주세요.');
    if (err instanceof TypeError) throw new Error('서버에 연결할 수 없습니다. 네트워크를 확인해 주세요.');
    throw err;
  } finally { clearTimeout(timer); }
}

/** ===== STORE: 화면이 쓰는 데이터 창구 (체험/진짜 서버를 여기서만 구분) ===== */
const store = {
  // 처음 비밀번호를 만들었는지
  async authStatus() {
    if (CONFIG.USE_DUMMY) return { hasPassword: true, hasFamily: true, albumName: state.albumName };
    return api('authStatus');
  },
  // 비밀번호 확인 → (관리자는 Gmail 확인 코드 단계) → 입장권 저장 → 역할
  async login(password) {
    if (CONFIG.USE_DUMMY) {
      if (password === 'family') { setSetting(CONFIG.TOKEN_KEY, 'demo-family'); return fakeServer({ role: 'family' }, 200); }
      return fakeServer({ needCode: true, ticket: 'demo-ticket', email: 'my***@gmail.com' }, 200);
    }
    const r = await api('login', { password });
    if (r.token) setSetting(CONFIG.TOKEN_KEY, r.token);
    return r;
  },
  // 관리자 2단계: Gmail로 받은 6자리 코드 확인
  async verifyCode(ticket, code) {
    if (CONFIG.USE_DUMMY) {
      if (code !== '123456') return fakeServer(null, 200).then(() => { throw new Error('확인 코드가 맞지 않아요. (체험 모드 코드: 123456)'); });
      setSetting(CONFIG.TOKEN_KEY, 'demo-admin');
      return fakeServer({ role: 'admin' }, 200);
    }
    const r = await api('verifyCode', { ticket, code });
    setSetting(CONFIG.TOKEN_KEY, r.token);
    return r;
  },
  // 모든 기기 로그아웃 (이 기기는 새 입장권으로 계속 사용)
  async logoutAll() {
    if (CONFIG.USE_DUMMY) return fakeServer({ role: 'admin' });
    const r = await api('logoutAll');
    setSetting(CONFIG.TOKEN_KEY, r.token);
    return r;
  },
  // 처음 한 번: 관리자 비밀번호 만들기
  async setupPassword(newPassword) {
    const r = await api('setupPassword', { newPassword });
    setSetting(CONFIG.TOKEN_KEY, r.token);
    return r;
  },
  // 기억된 입장권이 아직 유효한지 → 역할
  async ping() {
    if (CONFIG.USE_DUMMY) return fakeServer({ role: getSetting(CONFIG.TOKEN_KEY) === 'demo-family' ? 'family' : 'admin', hasFamily: true, albumName: state.albumName }, 200);
    return api('ping');
  },
  async logout() {
    if (!CONFIG.USE_DUMMY) { try { await api('logout'); } catch (e) { /* 서버가 안 돼도 기기에서는 지움 */ } }
    setSetting(CONFIG.TOKEN_KEY, '');
  },
  async changePassword(newPassword) {
    if (CONFIG.USE_DUMMY) return fakeServer({ ok: true });
    const r = await api('changePassword', { newPassword });
    setSetting(CONFIG.TOKEN_KEY, r.token);
    return r;
  },
  async setFamilyPassword(newPassword) {
    if (CONFIG.USE_DUMMY) return fakeServer({ ok: true });
    return api('setFamilyPassword', { newPassword });
  },
  // 아이·스키 데이·사진 목록 한꺼번에
  async loadAll() {
    if (CONFIG.USE_DUMMY) return fakeServer(window.SkiDummy.build(), 500);
    const [kids, days, media] = await Promise.all([api('listKids'), api('listDays'), api('listMedia')]);
    return { kids, days, media };
  },
  // 썸네일 받기 { mediaId: 그림 }
  async getThumbs(ids, size) {
    if (CONFIG.USE_DUMMY) return {};
    return api('getThumbs', { ids, size }, 60000);
  },
  // 스키 데이 고치기 (제목, 대표 사진, 폴더 색, 숨김)
  async saveDay(id, patch) {
    if (CONFIG.USE_DUMMY) return fakeServer({ id });
    return api('upsertDay', { row: Object.assign({ id }, patch) });
  },
  // 사진 고치기 (아이 태그, 별표, 설명, 숨김)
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
  // 드라이브와 맞추기: 새 사진 추가 + 폴더 이름 바꿈·옮김·지움 반영 (많으면 여러 번 이어서)
  async sync() {
    if (CONFIG.USE_DUMMY) return fakeServer({ added: 0, moved: 0, renamed: 0, removed: 0, wrongNames: [], nextCursor: null }, 900);
    const sum = { added: 0, moved: 0, renamed: 0, removed: 0, wrongNames: [], nextCursor: null };
    let cursor = null, rounds = 0;
    do {
      const r = await api('syncFolder', { cursor }, 360000); // 서버 6분 한도에 맞춤
      ['added', 'moved', 'renamed', 'removed'].forEach(k => { sum[k] += r[k] || 0; });
      cursor = r.nextCursor; sum.wrongNames = r.wrongNames || []; rounds++;
    } while (cursor !== null && cursor !== undefined && rounds < 10);
    sum.nextCursor = cursor;
    setSetting(CONFIG.SYNC_KEY, String(Date.now()));
    return sum;
  },
  async setAlbumName(name) {
    if (CONFIG.USE_DUMMY) return fakeServer({ albumName: name });
    return api('setAlbumName', { name });
  },
};

/** ===== 사진 그림: 체험 모드는 가짜 그림, 진짜는 서버에서 썸네일을 받아 옴 ===== */
// 영상 표지: 관리자가 고른 같은 날 사진(posterId)이 있으면 그 사진을 대신 보여 줌
const posterOf = m => (m && m.type === 'video' && m.posterId && mediaById(m.posterId)) || m;
const tidOf = m => posterOf(m).id;   // 썸네일을 받아 올 id (영상이면 표지 사진 id)
const thumbOf = m => { const s = posterOf(m); return s.thumb || state.thumbs[s.id] || PLACEHOLDER; };
const bigOf = m => {
  const s = posterOf(m);
  if (s.type === 'video') return thumbOf(s);   // 영상 자체 그림은 큰 것도 검을 수 있어 작은 것(자동 표지)으로
  return s.thumb || state.bigs[s.id] || state.thumbs[s.id] || PLACEHOLDER;
};

// 영상 첫 화면이 거의 검정이면 → 스키 데이 색으로 만든 예쁜 표지로 바꿈
function videoPoster(m) {
  const day = dayById(m.dayId) || {};
  const theme = getComputedStyle(document.documentElement).getPropertyValue('--slope').trim();
  const c = [day.color, theme].find(x => /^#[0-9a-fA-F]{6}$/.test(x || '')) || '#0b4fd6';
  const label = day.date ? day.date.slice(5).replace('-', '.') + ' 영상' : '영상';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c}"/><stop offset="1" stop-color="#0b1424"/></linearGradient></defs>
    <rect width="200" height="200" fill="url(#g)"/>
    <path d="M0 150 L45 98 L75 124 L118 72 L200 150 L200 200 L0 200Z" fill="#fff" opacity=".16"/>
    <path d="M0 176 Q100 138 200 168 L200 200 L0 200Z" fill="#fff" opacity=".32"/>
    <g fill="#fff" opacity=".7"><circle cx="30" cy="34" r="2"/><circle cx="160" cy="26" r="2.5"/><circle cx="120" cy="50" r="1.6"/><circle cx="62" cy="62" r="1.8"/><circle cx="178" cy="78" r="1.6"/></g>
    <text x="100" y="190" text-anchor="middle" font-family="sans-serif" font-size="15" font-weight="700" fill="#fff">${label}</text></svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
const darkChecked = new Set();
function fixDarkVideoThumb(id) {
  const m = mediaById(id);
  if (!m || m.type !== 'video' || darkChecked.has(id) || !state.thumbs[id]) return;
  darkChecked.add(id);
  const img = new Image();
  img.onload = () => {
    try {
      const c = document.createElement('canvas'); c.width = c.height = 16;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0, 16, 16);
      const d = g.getImageData(0, 0, 16, 16).data;
      let sum = 0;
      for (let i = 0; i < d.length; i += 4) sum += d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
      if (sum / 256 < 30) {   // 평균 밝기가 아주 어두우면(0~255 중 30 미만)
        state.thumbs[id] = videoPoster(m);
        document.querySelectorAll(`img[data-tid="${CSS.escape(id)}"]`).forEach(el => { el.src = state.thumbs[id]; });
      }
    } catch (e) { /* 검사 실패하면 원래 그림 그대로 */ }
  };
  img.src = state.thumbs[id];
}
const thumbLoading = new Set();   // 지금 받는 중인 id (같은 걸 두 번 안 받게)

// 화면에 있는 그림(data-tid) 중 아직 없는 썸네일을 20장씩 받아서 채움
async function loadVisibleThumbs() {
  if (CONFIG.USE_DUMMY) return;
  const ids = [...new Set([...document.querySelectorAll('img[data-tid]')].map(img => img.dataset.tid))]
    .filter(id => !state.thumbs[id] && !thumbLoading.has(id));
  for (let i = 0; i < ids.length; i += CONFIG.THUMB_BATCH) {
    const batch = ids.slice(i, i + CONFIG.THUMB_BATCH);
    batch.forEach(id => thumbLoading.add(id));
    try {
      const got = await store.getThumbs(batch, 400);
      Object.keys(got || {}).forEach(id => { if (got[id]) state.thumbs[id] = got[id]; });
      batch.forEach(id => document.querySelectorAll(`img[data-tid="${CSS.escape(id)}"]`).forEach(img => { if (state.thumbs[id]) img.src = state.thumbs[id]; }));
      batch.forEach(fixDarkVideoThumb);
    } catch (e) {
      console.warn('썸네일을 못 받았어요', e);   // 그림만 회색으로 남고 앱은 계속
    } finally {
      batch.forEach(id => thumbLoading.delete(id));
    }
  }
}

// 크게 보기: 큰 그림 받기 (받는 동안은 작은 썸네일). 영상은 표지 사진이 있을 때만
async function loadBig(m) {
  m = posterOf(m);
  if (CONFIG.USE_DUMMY || !m || m.type !== 'photo' || state.bigs[m.id]) return;
  try {
    const got = await store.getThumbs([m.id], 1600);
    if (got && got[m.id]) {
      state.bigs[m.id] = got[m.id];
      const img = document.querySelector(`#viewer img[data-big="${CSS.escape(m.id)}"]`);
      if (img) img.src = got[m.id];
    }
  } catch (e) { console.warn('큰 그림을 못 받았어요', e); }
}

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
// 앨범 상태: ok(보임) / hidden(앨범에서 뺌) / missing(드라이브에서 폴더가 사라짐) / merged(중복이라 합쳐짐)
const dayVisible = d => !!d && (!d.status || d.status === 'ok');
const isShown = m => m.status !== 'hidden' && m.status !== 'trashed' && m.status !== 'missing' && dayVisible(dayById(m.dayId));
const shownMedia = () => state.media.filter(isShown);
const shownDays = () => state.days.filter(dayVisible);
// 카테고리 (예전 폴더는 카테고리 칸이 비어 있으면 '스키')
const dayCategory = d => (d && d.category) || CONFIG.SKI_CATEGORY;
const inCategory = d => state.category === 'all' || dayCategory(d) === state.category;
const categories = () => [...new Set(shownDays().map(dayCategory))].sort((a, b) => a === CONFIG.SKI_CATEGORY ? -1 : b === CONFIG.SKI_CATEGORY ? 1 : a.localeCompare(b));
// 제목: 앱에서 적은 제목 → 없으면 드라이브 폴더 이름 뒤의 제목
const dayTitle = d => (d && (d.title || d.folderTitle)) || '';
// 날짜 표시 (여러 날이면 12.05~12.08)
function dayRange(d) {
  const a = d.date.slice(5).replace('-', '.');
  if (!d.endDate) return a;
  return a + '~' + (d.endDate.slice(0, 4) !== d.date.slice(0, 4) ? d.endDate.slice(2).replace(/-/g, '.') : d.endDate.slice(5).replace('-', '.'));
}
const mediaOfDay = id => state.media.filter(m => m.dayId === id && isShown(m));
const isAdmin = () => state.role === 'admin';
// 스키 데이 대표 사진 (지정 없으면 첫 사진)
const coverOf = d => mediaById(d.coverMediaId) || mediaOfDay(d.id)[0];

/** ===== 저장 동작: 먼저 화면을 바꾸고(빠르게), 실패하면 되돌림 ===== */
async function updateMedia(m, patch, okMsg) {
  if (state.pending.has(m.id)) return;          // 저장 중이면 무시 (중복 클릭)
  const backup = { kidIds: [...m.kidIds], isBest: m.isBest, caption: m.caption, posterId: m.posterId || '' };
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
  const backup = { title: d.title, coverMediaId: d.coverMediaId, color: d.color || '' };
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
  showToast('이 앨범을 목록에서 뺐어요. 설정에서 되살릴 수 있어요.');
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

