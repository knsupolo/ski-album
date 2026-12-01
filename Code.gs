/**
 * 스키 가족 앨범 — 서버 (Google Apps Script, Code.gs)  3단계: 시트·드라이브 연결
 *
 * ▶ 설치 순서 (자세한 건 스키앨범_설치안내.md)
 *   1) 구글 시트를 새로 만들고(이름 예: 스키앨범 DB) [확장 프로그램 → Apps Script]를 연다.
 *   2) 이 코드를 Code.gs에 통째로 붙여 넣고 저장한다.
 *   3) 함수 선택에서 setup 을 고르고 [실행] → 권한 허용.
 *      - 시트 Kids, Days, Media가 만들어진다. Kids에는 '첫째·둘째·셋째'가 들어가니 시트에서 이름을 고친다.
 *      - 드라이브에 '스키앨범' 폴더가 없으면 만든다. (이미 있으면 그 폴더를 씀)
 *   4) [배포 → 새 배포 → 웹 앱], 실행: 나, 액세스: 모든 사용자 → 배포.
 *   5) 나온 웹앱 주소를 app.js의 CONFIG.GAS_URL에 넣는다.
 *   6) 앨범을 열어 바로 관리자 비밀번호를 만든다. (처음 한 번만 열려 있으므로 배포 직후에!)
 *   7) 앨범 설정 화면에서 가족 비밀번호를 정해 가족에게 알려 준다.
 *
 * ▶ 스크립트 속성 (setup과 앱이 자동으로 채움. 직접 넣을 필요 없음)
 *   SHEET_ID, ROOT_FOLDER_ID           : 이 시트, 드라이브 '스키앨범' 폴더
 *   ADMIN_HASH/SALT, FAMILY_HASH/SALT  : 비밀번호를 알아볼 수 없게 바꾼 값 (원래 비밀번호는 저장 안 함)
 *   SESSIONS                           : 로그인한 기기 목록(입장권 암호화 값 + 역할 + 만료 시각)
 *   FAIL_COUNT, LOCK_UNTIL             : 연속으로 틀린 횟수, 잠김 해제 시각
 *
 * ▶ 비밀번호를 잊었을 때: 함수 선택에서 resetPassword 실행 → 앨범에서 새로 만들기
 * ▶ 코드를 고친 뒤에는 [배포 관리 → 연필(수정) → 버전: 새 버전 → 배포]를 해야 주소가 그대로 유지된다.
 */

/** ===== CONFIG ===== */
// 시트와 헤더 — 스키앨범_SCHEMA.md v3과 같아야 함
const SCHEMA = {
  Kids:  ['id', 'name', 'color', 'sortOrder', 'createdAt', 'updatedAt'],
  Days:  ['id', 'date', 'folderId', 'title', 'coverMediaId', 'status', 'createdAt', 'updatedAt'],
  Media: ['id', 'driveFileId', 'dayId', 'type', 'fileName', 'mimeType', 'kidIds', 'isBest', 'caption', 'status', 'createdAt', 'updatedAt'],
};
const ROOT_FOLDER_NAME = '스키앨범';
const TITLE_MAX = 40, CAPTION_MAX = 60;

const MIN_PASSWORD = 6;
const MAX_FAILS = 5;                 // 연속 5번 틀리면
const LOCK_MINUTES = 10;             // 10분 동안 막음
const SESSION_DAYS = 30;             // 로그인 유지 기간
const MAX_SESSIONS = 30;             // 기억하는 기기 최대 개수 (가족 기기 포함)
const HASH_ROUNDS = 1000;

const SYNC_TIME_LIMIT_MS = 4.5 * 60 * 1000;   // 6분 한도 전에 멈추고 이어하기
const THUMB_MAX_IDS = 20;                      // 썸네일 한 번에 최대 20장
const THUMB_SIZES = [400, 1600];               // 목록용 / 크게 보기용

// 비밀번호 없이 부를 수 있는 요청
const PUBLIC_ROUTES = ['authStatus', 'setupPassword', 'login'];
// 관리자만 부를 수 있는 요청 (가족 비밀번호로는 보기만)
const ADMIN_ROUTES = ['upsertDay', 'updateMedia', 'deleteMedia', 'syncFolder', 'changePassword', 'setFamilyPassword'];

const ROUTES = {
  authStatus:        ()     => ({ hasPassword: !!getProp_('ADMIN_HASH'), hasFamily: !!getProp_('FAMILY_HASH') }),
  setupPassword:     (p)    => withLock_(() => setupPassword_(p.newPassword)),
  login:             (p)    => login_(p.password),
  ping:              (p, s) => ({ time: nowIso_(), role: s.role, hasFamily: !!getProp_('FAMILY_HASH') }),
  logout:            (p, s) => withLock_(() => { removeSession_(s.token); return { ok: true }; }),
  changePassword:    (p)    => withLock_(() => changePassword_(p.newPassword)),
  setFamilyPassword: (p)    => withLock_(() => setFamilyPassword_(p.newPassword)),
  listKids:          ()     => listRows_('Kids').sort((a, b) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0)),
  listDays:          ()     => listRows_('Days'),
  listMedia:         ()     => listMedia_(),
  getThumbs:         (p)    => getThumbs_(p.ids, p.size),
  upsertDay:         (p)    => withLock_(() => updateDay_(p.row)),
  updateMedia:       (p)    => withLock_(() => updateMedia_(p)),
  deleteMedia:       (p)    => withLock_(() => trashMedia_(p.id)),
  syncFolder:        (p)    => syncFolder_(p.cursor),
};

/** ===== 라우터 ===== */
function doGet() {
  return json_({ ok: true, data: { status: 'alive' } });
}

function doPost(e) {
  try {
    let req;
    try { req = JSON.parse((e && e.postData && e.postData.contents) || '{}'); }
    catch (err) { return json_({ ok: false, error: '요청 형식이 올바르지 않습니다.' }); }

    const action = String(req.action || '');
    const handler = ROUTES[action];
    if (!handler) return json_({ ok: false, error: '알 수 없는 요청입니다: ' + action });

    // 공개 요청이 아니면 입장권 확인
    let session = { token: '', role: '' };
    if (PUBLIC_ROUTES.indexOf(action) === -1) {
      const token = String(req.token || '');
      const role = getSessionRole_(token);
      if (!role) return json_({ ok: false, code: 'AUTH', error: '로그인이 필요합니다. 비밀번호를 다시 입력해 주세요.' });
      if (ADMIN_ROUTES.indexOf(action) !== -1 && role !== 'admin') {
        return json_({ ok: false, error: '가족 보기에서는 바꿀 수 없어요. 관리자 비밀번호로 들어와 주세요.' });
      }
      session = { token: token, role: role };
    }
    return json_({ ok: true, data: handler(req.payload || {}, session) });
  } catch (err) {
    console.error(err && err.stack ? err.stack : err);   // [실행] 기록에서 확인
    return json_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

/** ===== 최초 1회 실행: 시트·헤더·드라이브 폴더 만들기 ===== */
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('구글 시트의 [확장 프로그램 → Apps Script]에서 연 스크립트에서 실행해 주세요.');
  setProp_('SHEET_ID', ss.getId());

  Object.keys(SCHEMA).forEach(function (name) {
    const sh = ss.getSheetByName(name) || ss.insertSheet(name);
    const headers = SCHEMA[name];
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sh.setFrozenRows(1);
  });

  // 아이 3명 (비어 있을 때만). 실명은 시트에서 직접 고치기 — 코드·GitHub에는 실명을 두지 않음
  const kids = ss.getSheetByName('Kids');
  if (kids.getLastRow() < 2) {
    const now = nowIso_();
    const seed = [['kid1', '첫째', '#2f7bff', 1], ['kid2', '둘째', '#ff8a00', 2], ['kid3', '셋째', '#ff4f9a', 3]];
    kids.getRange(2, 1, seed.length, 6).setValues(seed.map(function (r) { return r.concat([now, now]); }));
  }

  // 드라이브 '스키앨범' 폴더
  let folderId = getProp_('ROOT_FOLDER_ID');
  if (!folderId) {
    const it = DriveApp.getFoldersByName(ROOT_FOLDER_NAME);
    const folder = it.hasNext() ? it.next() : DriveApp.createFolder(ROOT_FOLDER_NAME);
    if (it.hasNext()) console.warn("'" + ROOT_FOLDER_NAME + "' 폴더가 여러 개입니다. 첫 번째 폴더를 씁니다: " + folder.getUrl());
    folderId = folder.getId();
    setProp_('ROOT_FOLDER_ID', folderId);
  }
  console.log('준비 끝! 시트 3개와 드라이브 폴더가 준비됐습니다: ' + DriveApp.getFolderById(folderId).getUrl());
  console.log('Kids 시트에서 아이 이름을 고친 뒤, [배포 → 새 배포 → 웹 앱]을 진행하세요.');
}

/** 비밀번호를 잊었을 때 편집기에서 직접 실행: 비밀번호·로그인 기기 모두 지움 */
function resetPassword() {
  const props = PropertiesService.getScriptProperties();
  ['ADMIN_HASH', 'ADMIN_SALT', 'FAMILY_HASH', 'FAMILY_SALT', 'SESSIONS', 'FAIL_COUNT', 'LOCK_UNTIL']
    .forEach(function (k) { props.deleteProperty(k); });
  console.log('비밀번호를 모두 지웠습니다. 앨범을 열어 바로 새 관리자 비밀번호를 만드세요.');
}

/** ===== 비밀번호·입장권 ===== */
function setupPassword_(pw) {
  if (getProp_('ADMIN_HASH')) throw new Error('비밀번호가 이미 만들어져 있습니다. 비밀번호를 입력해 주세요.');
  checkPasswordRule_(pw);
  savePassword_('ADMIN', pw);
  return { token: createSession_('admin'), role: 'admin' };
}

function login_(pw) {
  if (!getProp_('ADMIN_HASH')) throw new Error('아직 비밀번호가 없습니다. 먼저 관리자 비밀번호를 만들어 주세요.');
  const lockUntil = Number(getProp_('LOCK_UNTIL') || 0);
  if (lockUntil > Date.now()) {
    throw new Error('비밀번호를 여러 번 틀려 잠겼습니다. ' + Math.ceil((lockUntil - Date.now()) / 60000) + '분 뒤에 다시 시도해 주세요.');
  }
  let role = '';
  if (typeof pw === 'string' && pw.length > 0) {
    if (checkHash_('ADMIN', pw)) role = 'admin';
    else if (getProp_('FAMILY_HASH') && checkHash_('FAMILY', pw)) role = 'family';
  }
  return withLock_(function () {
    if (!role) {
      const fails = Number(getProp_('FAIL_COUNT') || 0) + 1;
      if (fails >= MAX_FAILS) {
        setProp_('LOCK_UNTIL', String(Date.now() + LOCK_MINUTES * 60000));
        setProp_('FAIL_COUNT', '0');
        throw new Error('비밀번호를 ' + MAX_FAILS + '번 틀려 ' + LOCK_MINUTES + '분 동안 잠겼습니다.');
      }
      setProp_('FAIL_COUNT', String(fails));
      throw new Error('비밀번호가 맞지 않습니다. (' + fails + '/' + MAX_FAILS + ')');
    }
    setProp_('FAIL_COUNT', '0');
    return { token: createSession_(role), role: role };
  });
}

// 관리자 비밀번호 바꾸기: 다른 관리자 기기는 로그아웃 (가족 기기는 그대로)
function changePassword_(pw) {
  checkPasswordRule_(pw);
  if (getProp_('FAMILY_HASH') && checkHash_('FAMILY', pw)) throw new Error('가족 비밀번호와 다르게 정해 주세요.');
  savePassword_('ADMIN', pw);
  removeSessionsByRole_('admin');
  return { token: createSession_('admin'), role: 'admin' };
}

// 가족 비밀번호 정하기·바꾸기: 예전 가족 비밀번호로 들어온 기기는 로그아웃
function setFamilyPassword_(pw) {
  checkPasswordRule_(pw);
  if (checkHash_('ADMIN', pw)) throw new Error('관리자 비밀번호와 다르게 정해 주세요.');
  savePassword_('FAMILY', pw);
  removeSessionsByRole_('family');
  return { ok: true };
}

function checkPasswordRule_(pw) {
  if (typeof pw !== 'string' || pw.length < MIN_PASSWORD) throw new Error('비밀번호는 ' + MIN_PASSWORD + '자 이상이어야 합니다.');
  if (pw.length > 100) throw new Error('비밀번호가 너무 깁니다.');
}

function savePassword_(kind, pw) {
  const salt = Utilities.getUuid();
  setProp_(kind + '_SALT', salt);
  setProp_(kind + '_HASH', hashPassword_(pw, salt));
  setProp_('FAIL_COUNT', '0');
  PropertiesService.getScriptProperties().deleteProperty('LOCK_UNTIL');
}

function checkHash_(kind, pw) {
  const salt = getProp_(kind + '_SALT');
  return !!salt && safeEqual_(hashPassword_(pw, salt), getProp_(kind + '_HASH'));
}

// 비밀번호 + 무작위 글자를 SHA-256으로 여러 번 섞어 알아볼 수 없게 만듦
function hashPassword_(pw, salt) {
  let h = salt + ':' + pw;
  for (let i = 0; i < HASH_ROUNDS; i++) h = sha256Hex_(h + salt);
  return h;
}

function sha256Hex_(text) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8);
  return bytes.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}

// 비교 시간을 일정하게 (비교 속도로 정답을 추측하는 공격 방지)
function safeEqual_(a, b) {
  a = String(a || ''); b = String(b || '');
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// 입장권: 무작위 문자열. 서버에는 암호화 값 + 역할 + 만료 시각만 저장
function createSession_(role) {
  const token = Utilities.getUuid() + Utilities.getUuid();
  const sessions = getSessions_();
  sessions[sha256Hex_(token)] = { exp: Date.now() + SESSION_DAYS * 86400000, role: role };
  const keys = Object.keys(sessions).sort(function (a, b) { return sessions[b].exp - sessions[a].exp; });
  const kept = {};
  keys.slice(0, MAX_SESSIONS).forEach(function (k) { kept[k] = sessions[k]; });
  setProp_('SESSIONS', JSON.stringify(kept));
  return token;
}

// 입장권이 맞으면 역할('admin'/'family'), 아니면 ''
function getSessionRole_(token) {
  if (!token || token.length < 40) return '';
  const sessions = getSessions_();
  const key = sha256Hex_(token);
  const s = sessions[key];
  if (!s || s.exp <= Date.now()) return '';
  // 자주 쓰는 기기는 로그인 유지: 남은 기간이 7일보다 짧으면 다시 30일로
  if (s.exp - Date.now() < 7 * 86400000) {
    s.exp = Date.now() + SESSION_DAYS * 86400000;
    setProp_('SESSIONS', JSON.stringify(sessions));
  }
  return s.role;
}

function removeSession_(token) {
  const sessions = getSessions_();
  delete sessions[sha256Hex_(token)];
  setProp_('SESSIONS', JSON.stringify(sessions));
}

function removeSessionsByRole_(role) {
  const sessions = getSessions_();
  Object.keys(sessions).forEach(function (k) { if (sessions[k].role === role) delete sessions[k]; });
  setProp_('SESSIONS', JSON.stringify(sessions));
}

function getSessions_() {
  let s = {};
  try { s = JSON.parse(getProp_('SESSIONS') || '{}') || {}; } catch (e) { s = {}; }
  const now = Date.now();
  Object.keys(s).forEach(function (k) { if (!s[k] || !(s[k].exp > now)) delete s[k]; });
  return s;
}

/** ===== 시트 읽기·쓰기 (헤더 이름 기준, 한 번에 읽고 쓰기) ===== */
function getSheet_(name) {
  if (!SCHEMA[name]) throw new Error('정의되지 않은 시트입니다: ' + name);
  const id = getProp_('SHEET_ID');
  if (!id) throw new Error('setup을 먼저 실행해 주세요.');
  const sh = SpreadsheetApp.openById(id).getSheetByName(name);
  if (!sh) throw new Error(name + ' 시트가 없습니다. setup을 다시 실행해 주세요.');
  return sh;
}

// 시트 전체를 [{헤더: 값}] 로 읽기
function readTable_(name) {
  const sh = getSheet_(name);
  const values = sh.getDataRange().getValues();
  const headers = values.shift() || [];
  SCHEMA[name].forEach(function (h) { if (headers.indexOf(h) === -1) throw new Error(name + ' 시트에 ' + h + ' 칸이 없습니다. setup을 다시 실행해 주세요.'); });
  return { sh: sh, headers: headers, values: values };
}

function toObj_(headers, row) {
  const o = {};
  headers.forEach(function (h, i) {
    const v = row[i];
    o[h] = v instanceof Date ? (h === 'date' ? Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd') : v.toISOString()) : v;
  });
  return o;
}

function listRows_(name) {
  const t = readTable_(name);
  return t.values
    .filter(function (r) { return String(r[t.headers.indexOf('id')] || '') !== ''; })
    .map(function (r) { return toObj_(t.headers, r); });
}

// 여러 행을 id로 찾아 고치기. patches = { id: {칸: 값} }. 모두 고친 뒤 한 번에 저장
function patchRows_(name, patches) {
  const t = readTable_(name);
  const idCol = t.headers.indexOf('id');
  const now = nowIso_();
  let changed = 0;
  t.values.forEach(function (r) {
    const p = patches[r[idCol]];
    if (!p) return;
    Object.keys(p).forEach(function (k) {
      const c = t.headers.indexOf(k);
      if (c !== -1 && k !== 'id' && k !== 'createdAt') r[c] = p[k];
    });
    r[t.headers.indexOf('updatedAt')] = now;
    changed++;
  });
  if (changed && t.values.length) t.sh.getRange(2, 1, t.values.length, t.headers.length).setValues(t.values);
  return changed;
}

// 새 행 여러 개를 한 번에 추가
function appendRows_(name, objs) {
  if (!objs.length) return;
  const t = readTable_(name);
  const now = nowIso_();
  const rows = objs.map(function (o) {
    o.id = o.id || Utilities.getUuid();
    o.createdAt = o.createdAt || now;
    o.updatedAt = now;
    return t.headers.map(function (h) { return o[h] === undefined ? '' : o[h]; });
  });
  t.sh.getRange(t.values.length + 2, 1, rows.length, t.headers.length).setValues(rows);
}

/** ===== 앨범 기능 ===== */
function listMedia_() {
  return listRows_('Media')
    .filter(function (m) { return m.status !== 'trashed'; })
    .map(function (m) {
      m.kidIds = String(m.kidIds || '').split(',').map(function (s) { return s.trim(); }).filter(String);
      m.isBest = m.isBest === true || String(m.isBest).toUpperCase() === 'TRUE';
      m.status = m.status || 'ok';
      return m;
    })
    .sort(function (a, b) { return String(a.fileName).localeCompare(String(b.fileName)); });
}

// 스키 데이 고치기 (제목, 대표 사진, 숨김)
function updateDay_(row) {
  if (!row || !row.id) throw new Error('고칠 스키 데이를 찾을 수 없습니다.');
  const p = {};
  if (row.title !== undefined) p.title = String(row.title).trim().slice(0, TITLE_MAX);
  if (row.coverMediaId !== undefined) p.coverMediaId = String(row.coverMediaId);
  if (row.status !== undefined) {
    if (['ok', 'hidden'].indexOf(row.status) === -1) throw new Error('알 수 없는 상태입니다.');
    p.status = row.status;
  }
  if (!patchRows_('Days', { [row.id]: p })) throw new Error('스키 데이를 찾을 수 없습니다. 새로 고침 해 주세요.');
  return { id: row.id };
}

// 사진 고치기 (아이 태그, 별표, 설명, 앨범에서 빼기/되살리기)
function updateMedia_(p) {
  if (!p || !p.id) throw new Error('고칠 사진을 찾을 수 없습니다.');
  const patch = {};
  if (p.kidIds !== undefined) {
    if (!Array.isArray(p.kidIds)) throw new Error('아이 태그 형식이 올바르지 않습니다.');
    patch.kidIds = p.kidIds.map(String).join(',');
  }
  if (p.isBest !== undefined) patch.isBest = !!p.isBest;
  if (p.caption !== undefined) patch.caption = String(p.caption).trim().slice(0, CAPTION_MAX);
  if (p.status !== undefined) {
    if (['ok', 'hidden'].indexOf(p.status) === -1) throw new Error('알 수 없는 상태입니다.');
    patch.status = p.status;
  }
  if (!patchRows_('Media', { [p.id]: patch })) throw new Error('사진을 찾을 수 없습니다. 새로 고침 해 주세요.');
  return { id: p.id };
}

// 드라이브 휴지통으로 보내기 (드라이브에서 30일 안에 복원 가능)
function trashMedia_(id) {
  const m = listRows_('Media').filter(function (x) { return x.id === id; })[0];
  if (!m) throw new Error('사진을 찾을 수 없습니다.');
  try { DriveApp.getFileById(m.driveFileId).setTrashed(true); }
  catch (e) { console.warn('드라이브 파일을 휴지통으로 못 보냄(이미 없음?): ' + e); }
  patchRows_('Media', { [id]: { status: 'trashed' } });
  // 대표 사진이었으면 해제
  const day = listRows_('Days').filter(function (d) { return d.id === m.dayId; })[0];
  if (day && day.coverMediaId === id) patchRows_('Days', { [day.id]: { coverMediaId: '' } });
  return { id: id };
}

/**
 * 드라이브 '스키앨범/YYYY-MM-DD' 폴더를 읽어 새 사진·영상을 시트에 추가
 * - 이미 시트에 있는 파일(앨범에서 뺀 것 포함)은 다시 넣지 않음
 * - 폴더에서 사라진 파일은 missing, 다시 생기면 ok
 * - 4.5분이 지나면 멈추고 nextCursor(다음 폴더 번호)를 돌려줌 → 화면이 이어서 다시 부름
 */
function syncFolder_(cursor) {
  const started = Date.now();
  const rootId = getProp_('ROOT_FOLDER_ID');
  if (!rootId) throw new Error('setup을 먼저 실행해 주세요.');
  const root = DriveApp.getFolderById(rootId);

  const folders = [], wrongNames = [];
  const it = root.getFolders();
  while (it.hasNext()) {
    const f = it.next();
    const name = f.getName().trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(name)) folders.push({ name: name, folder: f });
    else wrongNames.push(name);
  }
  folders.sort(function (a, b) { return a.name.localeCompare(b.name); });

  const days = listRows_('Days');
  const media = listRows_('Media');
  const known = {};                                   // driveFileId → Media 행
  media.forEach(function (m) { known[m.driveFileId] = m; });

  let added = 0, skipped = 0;
  for (let i = Number(cursor || 0); i < folders.length; i++) {
    if (Date.now() - started > SYNC_TIME_LIMIT_MS) {
      return { added: added, skipped: skipped, nextCursor: i, wrongNames: wrongNames };
    }
    const fd = folders[i];

    // 스키 데이 행 (없으면 만들기)
    let day = days.filter(function (d) { return d.date === fd.name; })[0];
    if (!day) {
      day = { id: Utilities.getUuid(), date: fd.name, folderId: fd.folder.getId(), title: '', coverMediaId: '', status: 'ok' };
      withLock_(function () { appendRows_('Days', [day]); });
      days.push(day);
    }

    // 폴더 안 파일 읽기
    const seen = {}, newRows = [];
    const files = fd.folder.getFiles();
    while (files.hasNext()) {
      const file = files.next();
      const mime = file.getMimeType();
      const type = mime.indexOf('image/') === 0 ? 'photo' : mime.indexOf('video/') === 0 ? 'video' : '';
      if (!type) { skipped++; continue; }
      const fid = file.getId();
      seen[fid] = true;
      if (known[fid]) continue;
      // 영상은 드라이브 재생 화면으로 보므로 '링크가 있는 사람 보기'로 (사진은 비공개 그대로)
      if (type === 'video') {
        try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); }
        catch (e) { console.warn('영상 공유 설정 실패: ' + file.getName() + ' ' + e); }
      }
      const row = { driveFileId: fid, dayId: day.id, type: type, fileName: file.getName(), mimeType: mime,
        kidIds: '', isBest: false, caption: '', status: 'ok' };
      newRows.push(row);
      known[fid] = row;
    }

    // 사라진 파일 / 다시 생긴 파일 표시
    const patches = {};
    media.forEach(function (m) {
      if (m.dayId !== day.id) return;
      if (m.status === 'ok' && !seen[m.driveFileId]) patches[m.id] = { status: 'missing' };
      if (m.status === 'missing' && seen[m.driveFileId]) patches[m.id] = { status: 'ok' };
    });

    withLock_(function () {
      appendRows_('Media', newRows);
      if (Object.keys(patches).length) patchRows_('Media', patches);
    });
    added += newRows.length;
  }
  return { added: added, skipped: skipped, nextCursor: null, wrongNames: wrongNames };
}

/**
 * 썸네일을 base64 그림으로 보내기 (사진을 공개하지 않고도 앱에서 보이게)
 * - 화면은 Media의 id만 보냄 → 시트에 등록된 파일만 열 수 있음 (드라이브 아무 파일이나 못 읽음)
 * - 드라이브 썸네일 주소를 원하는 크기로 받아 옴 (확인 필요: 드라이브 썸네일 주소 방식은 구글이 바꿀 수 있음)
 */
function getThumbs_(ids, size) {
  if (!Array.isArray(ids) || !ids.length) return {};
  ids = ids.slice(0, THUMB_MAX_IDS).map(String);
  size = THUMB_SIZES.indexOf(Number(size)) !== -1 ? Number(size) : 400;

  const cache = CacheService.getScriptCache();
  const out = {};
  const cached = cache.getAll(ids.map(function (id) { return 't' + size + '_' + id; }));
  const byId = {};
  listRows_('Media').forEach(function (m) { byId[m.id] = m; });
  const todo = [];
  ids.forEach(function (id) {
    const hit = cached['t' + size + '_' + id];
    if (hit) out[id] = hit;
    else if (byId[id] && byId[id].status !== 'trashed') todo.push(byId[id]);
  });
  if (!todo.length) return out;

  const auth = { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() };
  // 1) 썸네일 주소 묻기
  const metas = UrlFetchApp.fetchAll(todo.map(function (m) {
    return { url: 'https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(m.driveFileId) + '?fields=thumbnailLink',
      headers: auth, muteHttpExceptions: true };
  }));
  // 2) 원하는 크기로 그림 받기
  const reqs = [], reqFor = [];
  metas.forEach(function (res, i) {
    let link = '';
    try { link = res.getResponseCode() === 200 ? (JSON.parse(res.getContentText()).thumbnailLink || '') : ''; } catch (e) { link = ''; }
    if (link) {
      reqs.push({ url: /=s\d+$/.test(link) ? link.replace(/=s\d+$/, '=s' + size) : link + '=s' + size, headers: auth, muteHttpExceptions: true });
      reqFor.push(todo[i]);
    } else {
      out[todo[i].id] = fallbackThumb_(todo[i]);   // 업로드 직후라 썸네일이 아직 없을 때
    }
  });
  const toCache = {};
  if (reqs.length) {
    UrlFetchApp.fetchAll(reqs).forEach(function (res, i) {
      const m = reqFor[i];
      if (res.getResponseCode() !== 200) { out[m.id] = fallbackThumb_(m); return; }
      const blob = res.getBlob();
      const dataUrl = 'data:' + (blob.getContentType() || 'image/jpeg') + ';base64,' + Utilities.base64Encode(blob.getBytes());
      out[m.id] = dataUrl;
      if (dataUrl.length < 90000) toCache['t' + size + '_' + m.id] = dataUrl;   // 작은 것만 6시간 기억
    });
  }
  if (Object.keys(toCache).length) cache.putAll(toCache, 21600);
  return out;
}

// 예비 방법: 드라이브 기본 썸네일(작음). 그것도 없으면 null → 화면이 기본 그림 표시
function fallbackThumb_(m) {
  try {
    const blob = DriveApp.getFileById(m.driveFileId).getThumbnail();
    return blob ? 'data:image/png;base64,' + Utilities.base64Encode(blob.getBytes()) : null;
  } catch (e) { return null; }
}

/** ===== 공통 도구 ===== */
function getProp_(key) { return PropertiesService.getScriptProperties().getProperty(key); }
function setProp_(key, value) { PropertiesService.getScriptProperties().setProperty(key, value); }
function nowIso_() { return new Date().toISOString(); }

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// 동시에 저장해도 덮어쓰지 않도록 잠금
function withLock_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('다른 저장 작업이 진행 중입니다. 잠시 후 다시 시도해 주세요.');
  try { return fn(); } finally { lock.releaseLock(); }
}
