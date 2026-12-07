/**
 * 스키 가족 앨범 — 버튼 동작 (events.js)
 * - 맨 마지막에 불러온다. 화면 이동, 잠금 화면, 버튼·키보드·손가락 밀기 처리.
 */
// 화면 이동: 주소 기록을 한 칸 쌓아서 브라우저·아이패드 '뒤로가기'로 돌아올 수 있게 함
let viewerInHistory = false;   // 크게 보기를 열 때 '뒤로' 기록을 쌓았는지
function go(route, extra = {}) {
  Object.assign(state, extra, { route, editingTitle: false, confirmDayDelete: false, colorEdit: null });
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
  state.viewerIndex = index; state.viewerOpen = true; state.editingCaption = false; state.pickPoster = false; state.playing = false;
  try { history.pushState({ inApp: true, viewer: true }, '', location.hash || '#home'); viewerInHistory = true; }
  catch (e) { viewerInHistory = false; }
  lockScroll();
  renderViewer();
}

// 사진 크게 보기 동안 뒤 화면 고정 (아이패드에서 뒤 목록·아래 메뉴가 같이 밀리는 문제)
let savedScrollY = 0;
function lockScroll() {
  if (document.body.classList.contains('scroll-lock')) return;
  savedScrollY = window.scrollY;
  document.body.style.top = -savedScrollY + 'px';
  document.body.classList.add('scroll-lock');
}
function unlockScroll() {
  if (!document.body.classList.contains('scroll-lock')) return;
  document.body.classList.remove('scroll-lock');
  document.body.style.top = '';
  window.scrollTo(0, savedScrollY);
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
    // 스키 정복 앱에서 온 링크: 같은 날짜면 '스키' 앨범을 먼저
    const same = shownDays().filter(d => d.date === h.slice(5));
    const day = same.find(d => dayCategory(d) === CONFIG.SKI_CATEGORY) || same[0];
    if (day) { state.dayId = day.id; state.route = 'day'; }
    else { state.route = 'home'; showToast(h.slice(5) + ' 날짜의 사진이 아직 없어요.'); }
  } else if (['home', 'kids', 'best', 'settings'].includes(h)) state.route = h;
  else state.route = 'home';
}

// 앨범 데이터 불러오기 (실패하면 다시 시도 화면)
async function loadData(quiet) {
  if (!quiet) { state.loading = true; state.loadError = ''; render(); }
  try {
    const data = await store.loadAll();
    state.kids = data.kids || []; state.days = data.days || []; state.media = data.media || [];
    if (!kidById(state.kidId) && state.kids[0]) state.kidId = state.kids[0].id;
  } catch (e) {
    state.loadError = e.message;
  } finally {
    state.loading = false;
  }
  if (!quiet) routeFromHash();
  renderHero();
  if (!quiet || document.getElementById('viewer').hidden) render();
}

// 드라이브와 맞춘 결과를 한 줄로
function syncMessage(r) {
  const parts = [];
  if (r.added) parts.push(`새 사진·영상 ${r.added}개`);
  if (r.renamed) parts.push(`이름 바뀐 폴더 ${r.renamed}개`);
  if (r.moved) parts.push(`옮긴 사진 ${r.moved}개`);
  if (r.removed) parts.push(`드라이브에서 사라진 폴더 ${r.removed}개`);
  return parts.length ? parts.join(', ') + '를 반영했어요.' : '';
}

// 드라이브와 맞추기 (버튼 / 관리자가 앱을 열 때 자동). auto면 바뀐 게 있을 때만 알림
async function runSync(auto) {
  if (state.syncing || !isAdmin()) return;
  state.syncing = true; renderHero();
  try {
    const r = await store.sync();
    const msg = syncMessage(r);
    if (msg || !auto) showToast(msg || '드라이브와 똑같아요. 바뀐 게 없어요.');
    if (r.nextCursor !== null && r.nextCursor !== undefined) showToast('사진이 많아 일부만 맞췄어요. 한 번 더 눌러 주세요.');
    if (r.wrongNames && r.wrongNames.length && !auto) showToast('날짜로 시작하지 않는 폴더는 건너뛰었어요: ' + r.wrongNames.slice(0, 3).join(', ') + ' (예: 2026-12-05 비발디)', 'error');
    state.syncing = false;
    if (msg) await loadData(true);
  } catch (e) {
    if (!auto) showToast('드라이브와 맞추지 못했어요: ' + e.message, 'error');
  } finally {
    state.syncing = false; renderHero();
  }
}

async function enterApp(role) {
  state.role = role;
  document.getElementById('lockScreen').hidden = true;
  document.getElementById('app').hidden = false;
  document.getElementById('tabbar').hidden = false;
  renderHero();
  await loadData();
  // 관리자: 마지막으로 맞춘 지 10분이 지났으면 드라이브와 자동으로 맞춤 (화면은 그대로 쓰면서 뒤에서)
  const last = Number(getSetting(CONFIG.SYNC_KEY) || 0);
  if (isAdmin() && !CONFIG.USE_DUMMY && Date.now() - last > CONFIG.AUTO_SYNC_MIN * 60000) runSync(true);
}

// 잠금 화면 모양: login(입력) / create(처음 관리자 비밀번호 만들기) / code(Gmail 확인 코드)
function setLockMode(mode, email) {
  state.lockMode = mode;
  const create = mode === 'create', code = mode === 'code';
  const input = document.getElementById('lockInput');
  document.getElementById('lockDesc').textContent = create
    ? '처음이에요! 관리자 비밀번호를 만들어 주세요. (' + CONFIG.MIN_PASSWORD + '자 이상, 나만 아는 것으로)'
    : code ? '내 Gmail(' + (email || '') + ')로 보낸 6자리 확인 코드를 입력해 주세요. 10분 안에 넣어야 해요.'
    : '비밀번호를 입력해 주세요.';
  document.getElementById('lockLabel').textContent = create ? '새 관리자 비밀번호' : code ? '확인 코드 6자리' : '비밀번호';
  // 코드는 숫자 자판 + 아이폰 '메일에서 코드 자동 채우기'
  input.type = code ? 'text' : 'password';
  input.inputMode = code ? 'numeric' : '';
  input.maxLength = code ? 6 : 200;
  input.autocomplete = create ? 'new-password' : code ? 'one-time-code' : 'current-password';
  input.value = '';
  document.getElementById('lockConfirmWrap').hidden = !create;
  document.getElementById('lockBtn').textContent = create ? '비밀번호 만들고 들어가기' : code ? '확인하고 들어가기' : '들어가기';
  document.getElementById('lockRestart').hidden = !code;
  document.getElementById('lockHint').hidden = !CONFIG.USE_DUMMY || code;
  document.getElementById('lockCodeHint').hidden = !CONFIG.USE_DUMMY || !code;
  try { input.focus(); } catch (e) { /* 무시 */ }
}

async function showLock(message) {
  unlockScroll();
  document.getElementById('app').hidden = true;
  document.getElementById('tabbar').hidden = true;
  document.getElementById('viewer').hidden = true;
  document.getElementById('lockScreen').hidden = false;
  setLockMode('login');
  if (message) showToast(message, 'error');
  try { document.getElementById('lockInput').focus(); } catch (e) { /* 무시 */ }
  // 아직 관리자 비밀번호가 없으면 '만들기' 화면
  try { const st = await store.authStatus(); applyAlbumName(st.albumName); if (!st.hasPassword) setLockMode('create'); }
  catch (e) { showToast(e.message, 'error'); }
}

async function start() {
  // 이 기기에 입장권이 있으면 확인 후 바로 입장
  if (!getSetting(CONFIG.TOKEN_KEY)) { await showLock(); icons(); return; }
  try {
    const r = await store.ping();
    state.hasFamily = !!r.hasFamily;
    applyAlbumName(r.albumName);
    await enterApp(r.role);
  } catch (e) {
    if (!document.getElementById('lockScreen').hidden) return;   // 이미 잠금 화면(입장권 만료)
    setSetting(CONFIG.TOKEN_KEY, '');
    await showLock(e.message);
  }
  icons();
}

// 잠금 화면 제출 (비밀번호 입력 / 처음 만들기 / 확인 코드)
document.getElementById('lockForm').addEventListener('submit', e => {
  e.preventDefault();
  const btn = document.getElementById('lockBtn');
  const pw = document.getElementById('lockInput').value;
  if (state.lockMode === 'code') {
    const code = pw.replace(/\D/g, '');
    if (code.length !== 6) return showToast('메일로 받은 숫자 6자리를 넣어 주세요.', 'error');
    return withLoading(btn, async () => {
      const r = await store.verifyCode(state.codeTicket, code);
      state.codeTicket = '';
      document.getElementById('lockInput').value = '';
      try { state.hasFamily = !!(await store.ping()).hasFamily; } catch (err) { /* 무시 */ }
      setLockMode('login');
      await enterApp(r.role);
    });
  }
  if (!pw.trim()) return showToast('비밀번호를 입력해 주세요.', 'error');
  if (state.lockMode === 'create') {
    if (pw.length < CONFIG.MIN_PASSWORD) return showToast('비밀번호는 ' + CONFIG.MIN_PASSWORD + '자 이상이어야 해요.', 'error');
    if (pw !== document.getElementById('lockInput2').value) return showToast('두 비밀번호가 달라요. 다시 입력해 주세요.', 'error');
  }
  withLoading(btn, async () => {
    const r = state.lockMode === 'create' ? await store.setupPassword(pw) : await store.login(pw);
    document.getElementById('lockInput').value = '';
    document.getElementById('lockInput2').value = '';
    // 관리자: 비밀번호가 맞으면 Gmail 확인 코드 단계로
    if (r.needCode) { state.codeTicket = r.ticket; setLockMode('code', r.email); showToast('확인 코드를 메일로 보냈어요.'); return; }
    if (r.role === 'admin') { try { state.hasFamily = !!(await store.ping()).hasFamily; } catch (err) { /* 무시 */ } }
    await enterApp(r.role);
    if (state.lockMode === 'create') showToast('관리자 비밀번호를 만들었어요. 설정에서 가족 비밀번호도 정해 주세요.');
  });
});

// 설정: 앨범 이름
document.addEventListener('submit', e => {
  if (!e.target.dataset || e.target.dataset.form !== 'albumName') return;
  e.preventDefault();
  const v = document.getElementById('albumNameInput').value.trim();
  if (!v) return showToast('앨범 이름을 한 글자 이상 적어 주세요.', 'error');
  withLoading(e.target.querySelector('button'), async () => {
    const r = await store.setAlbumName(v);
    applyAlbumName(r.albumName || v);
    showToast('앨범 이름을 바꿨어요.');
  });
});

// 설정: 가족 비밀번호 / 관리자 비밀번호
document.addEventListener('submit', e => {
  const kind = e.target.dataset && e.target.dataset.form;
  if (kind !== 'familyPw' && kind !== 'adminPw') return;
  e.preventDefault();
  const input = e.target.querySelector('input');
  const pw = input.value;
  if (pw.length < CONFIG.MIN_PASSWORD) return showToast('비밀번호는 ' + CONFIG.MIN_PASSWORD + '자 이상이어야 해요.', 'error');
  withLoading(e.target.querySelector('button'), async () => {
    if (kind === 'familyPw') { await store.setFamilyPassword(pw); state.hasFamily = true; showToast('가족 비밀번호를 저장했어요. 가족에게 알려 주세요.'); }
    else { await store.changePassword(pw); showToast('관리자 비밀번호를 바꿨어요.'); }
    input.value = '';
    render();
  });
});

// 확인 코드 화면에서 '비밀번호부터 다시'
document.getElementById('lockRestart').addEventListener('click', () => { state.codeTicket = ''; setLockMode('login'); });

// 설정: 상단 배경 사진 고르기 (어떤 사진 / 효과 / 간격)
document.addEventListener('change', e => {
  const sel = e.target.closest && e.target.closest('select[data-pref]');
  if (!sel) return;
  const key = sel.dataset.pref;
  const v = sel.value;
  savePrefs({ [key]: key === 'heroInterval' || (key === 'cardShuffle' && /^\d+$/.test(v)) ? Number(v) : v });
  if (key === 'heroSource' && sel.value === 'pins' && !state.prefs.heroPins.length) showToast('사진을 크게 보고 "배경에 넣기"를 눌러 골라 주세요. 그 전까지는 전체에서 골라요.');
  if (key === 'cardShuffle') return showToast(v === 'off' ? '날짜 카드 사진을 고정했어요.' : v === 'enter' ? '목록에 들어올 때마다 사진이 바뀌어요.' : v + '초마다 사진이 하나씩 바뀌어요.');
  renderHero();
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
    case 'prev': state.editingCaption = false; state.confirmDelete = false; state.pickPoster = false; state.playing = false; state.viewerIndex = (state.viewerIndex - 1 + n) % n; return renderViewer();
    case 'next': state.editingCaption = false; state.confirmDelete = false; state.pickPoster = false; state.playing = false; state.viewerIndex = (state.viewerIndex + 1) % n; return renderViewer();
    case 'toggleKid': {
      const kidIds = cur.kidIds.includes(id) ? cur.kidIds.filter(k => k !== id) : [...cur.kidIds, id];
      return updateMedia(cur, { kidIds });
    }
    case 'toggleBest': return updateMedia(cur, { isBest: !cur.isBest }, cur.isBest ? '베스트에서 뺐어요.' : '베스트에 넣었어요.');
    case 'setCover': return updateDay(dayById(cur.dayId), { coverMediaId: cur.id }, '대표 사진으로 정했어요.');
    case 'playInline':
      if (CONFIG.USE_DUMMY) return showToast('체험 모드라 영상은 재생되지 않아요. 실제 앱에서는 여기서 바로 재생돼요.');
      state.playing = true; return renderViewer();
    case 'togglePosterPick': state.pickPoster = !state.pickPoster; return renderViewer();
    case 'setPoster':
      if ((cur.posterId || '') === id) return;
      state.pickPoster = false;
      return updateMedia(cur, { posterId: id }, id ? '표지를 바꿨어요.' : '자동 표지로 되돌렸어요.');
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
    case 'sync': return runSync(false);
    case 'category': state.category = id; return render();
    // 보기 설정 (이 기기에 저장)
    case 'groupBy': savePrefs({ groupBy: id }); return render();
    case 'size': savePrefs({ size: id }); return render();
    case 'info': savePrefs({ info: id }); return render();
    case 'setTheme': savePrefs({ theme: id }); applyTheme(); render(); return showToast('테마를 바꿨어요.');
    case 'toggleVideoInline': savePrefs({ videoInline: btn.checked }); return showToast(btn.checked ? '영상을 앨범 안에서 재생해요.' : '영상은 멈춘 그림으로 보여요.');
    // 폴더 색: 목록 카드에서 고르기 (미리 보기 → 저장)
    case 'editColor': { const d = dayById(id); state.colorEdit = { id, color: d.color || '' }; return render(); }
    case 'draftColor': {
      if (!state.colorEdit) return;
      state.colorEdit.color = id;
      // 화면 전체를 다시 그리지 않고 그 카드 색만 바꿈 (사진이 섞이지 않게)
      const wrap = btn.closest('.ticket-wrap');
      wrap.querySelector('.stub').style.background = id || 'var(--ticket)';
      wrap.querySelectorAll('[data-action=draftColor]').forEach(s => s.setAttribute('aria-pressed', String(s.dataset.id === id)));
      return;
    }
    case 'cancelColor': state.colorEdit = null; return render();
    case 'saveColor': {
      const ed = state.colorEdit; state.colorEdit = null;
      const d = ed && dayById(ed.id);
      if (!d || (d.color || '') === ed.color) return render();
      return updateDay(d, { color: ed.color }, ed.color ? '폴더 색을 저장했어요.' : '기본색으로 되돌렸어요.');
    }
    case 'pinHero': {
      const pins = state.prefs.heroPins.includes(cur.id) ? state.prefs.heroPins.filter(x => x !== cur.id) : [...state.prefs.heroPins, cur.id];
      savePrefs({ heroPins: pins });
      showToast(pins.includes(cur.id) ? '배경 사진에 넣었어요. (설정 → 어떤 사진: 내가 고른 사진)' : '배경 사진에서 뺐어요.');
      renderHero();
      return renderViewer();
    }
    case 'askLogoutAll': state.confirmLogoutAll = true; return render();
    case 'cancelLogoutAll': state.confirmLogoutAll = false; return render();
    case 'logoutAll':
      return withLoading(btn, async () => {
        await store.logoutAll();
        state.confirmLogoutAll = false;
        showToast('다른 모든 기기를 로그아웃했어요. 가족 기기도 비밀번호를 다시 넣어야 해요.');
        render();
      });
    case 'toggleFail': state.simulateFail = btn.checked; return showToast(btn.checked ? '오류 시험 모드 켜짐' : '오류 시험 모드 꺼짐');
    case 'logout':
      return withLoading(btn, async () => {
        await store.logout();
        try { history.replaceState(null, '', location.pathname); } catch (err) { /* 무시 */ }
        location.reload();
      });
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

// 사진 크게 보기: 두 손가락으로 확대, 확대한 채 한 손가락으로 이동, 두 번 톡 = 2.5배/원래대로
// 확대하지 않았을 때 옆으로 밀면 이전·다음 사진
const zoom = { s: 1, x: 0, y: 0, d0: 0, s0: 1, px: 0, py: 0, x0: 0, y0: 0, lastTap: 0, multi: false };
const zoomImg = () => document.querySelector('#viewerStage img[data-big]');
function applyZoom() {
  const img = zoomImg(); if (!img) return;
  if (zoom.s <= 1.01) { zoom.s = 1; zoom.x = 0; zoom.y = 0; }
  // 너무 멀리 끌고 가지 않게
  const maxX = img.clientWidth * (zoom.s - 1) / 2, maxY = img.clientHeight * (zoom.s - 1) / 2;
  zoom.x = Math.max(-maxX, Math.min(maxX, zoom.x)); zoom.y = Math.max(-maxY, Math.min(maxY, zoom.y));
  img.style.transform = zoom.s === 1 ? '' : `translate(${zoom.x}px,${zoom.y}px) scale(${zoom.s})`;
}
function resetZoom() { zoom.s = 1; zoom.x = 0; zoom.y = 0; }
const dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
let touchX = null;
const viewerBox = document.getElementById('viewer');
viewerBox.addEventListener('touchstart', e => {
  const onStage = e.target.closest && e.target.closest('#viewerStage');
  if (e.touches.length === 2 && onStage && zoomImg()) {
    zoom.multi = true; zoom.d0 = dist(e.touches); zoom.s0 = zoom.s; touchX = null;
  } else if (e.touches.length === 1) {
    zoom.multi = false;
    touchX = e.touches[0].clientX;
    zoom.px = e.touches[0].clientX; zoom.py = e.touches[0].clientY; zoom.x0 = zoom.x; zoom.y0 = zoom.y;
  }
}, { passive: true });
viewerBox.addEventListener('touchmove', e => {
  if (!zoomImg()) return;
  if (e.touches.length === 2 && zoom.multi) {
    zoom.s = Math.max(1, Math.min(4, zoom.s0 * dist(e.touches) / (zoom.d0 || 1)));
    applyZoom();
  } else if (e.touches.length === 1 && zoom.s > 1) {
    zoom.x = zoom.x0 + e.touches[0].clientX - zoom.px; zoom.y = zoom.y0 + e.touches[0].clientY - zoom.py;
    applyZoom();
  }
}, { passive: true });
viewerBox.addEventListener('touchend', e => {
  if (e.touches.length) return;            // 아직 손가락이 남아 있음
  if (zoom.multi) { zoom.multi = false; touchX = null; return; }
  const t = e.changedTouches[0];
  // 두 번 톡: 확대/원래대로
  if (e.target.closest && e.target.closest('#viewerStage img[data-big]')) {
    const now = Date.now();
    if (now - zoom.lastTap < 300 && touchX !== null && Math.abs(t.clientX - touchX) < 10) {
      zoom.lastTap = 0;
      if (zoom.s > 1) resetZoom(); else { zoom.s = 2.5; const r = zoomImg().getBoundingClientRect(); zoom.x = (r.left + r.width / 2 - t.clientX) * 1.5; zoom.y = (r.top + r.height / 2 - t.clientY) * 1.5; }
      applyZoom(); touchX = null; return;
    }
    zoom.lastTap = now;
  }
  if (touchX === null || state.editingCaption || zoom.s > 1) { touchX = null; return; }
  const dx = t.clientX - touchX;
  touchX = null;
  if (Math.abs(dx) < 50) return;
  document.querySelector(dx > 0 ? '[data-action=prev]' : '[data-action=next]')?.click();
});

start();
