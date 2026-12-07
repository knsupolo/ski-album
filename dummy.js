/**
 * 가족 앨범 — 가짜 데이터 (dummy.js)
 * - app.js의 CONFIG.GAS_URL이 비어 있을 때만 쓰는 체험용 데이터
 * - 공개 저장소라 실명 금지. 그림은 코드가 그린 가짜 썸네일
 */
window.SkiDummy = (function () {
  // 같은 숫자를 넣으면 늘 같은 결과가 나오는 난수 (화면이 매번 바뀌지 않게)
  function seeded(seed) { let s = seed % 2147483647 || 1; return () => (s = s * 16807 % 2147483647) / 2147483647; }

  // 설원 + 스키 타는 사람을 그린 가짜 썸네일(SVG)
  function thumb(seed, color) {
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

  function build() {
    const kids = [
      { id: 'kid1', name: '첫째', color: '#2f7bff', sortOrder: 1 },
      { id: 'kid2', name: '둘째', color: '#ff8a00', sortOrder: 2 },
      { id: 'kid3', name: '셋째', color: '#ff4f9a', sortOrder: 3 },
      { id: 'dad', name: '아빠', color: '#0f766e', sortOrder: 4 },
      { id: 'mom', name: '엄마', color: '#a855f7', sortOrder: 5 },
    ];
    const days = [  // category가 비어 있으면 '스키' (예전 폴더)
      { id: 'd1', date: '2026-11-27', title: '개장 첫날! 다 같이 초급 코스', status: 'ok', color: '' },
      { id: 'd2', date: '2026-11-28', title: '셋째 처음으로 리프트 탄 날', status: 'ok', color: '#0b4fd6' },
      { id: 'd3', date: '2026-11-29', title: '눈 펑펑, 오후엔 썰매', status: 'ok', color: '#9d5cf0' },
      { id: 'd4', date: '2026-12-05', title: '아빠랑 중급 코스 도전', status: 'ok', color: '' },
      { id: 'd5', date: '2027-01-02', title: '새해 첫 스키', status: 'ok', color: '#1f7a4d' },
      // 스키 말고 다른 카테고리 (드라이브: 앨범 폴더/여행/2026-08-01~08-04 제주 여행)
      { id: 't1', date: '2026-08-01', endDate: '2026-08-04', category: '여행', folderTitle: '제주 여행', title: '', status: 'ok', color: '#0e7c80' },
      { id: 't2', date: '2026-10-03', category: '가족 행사', folderTitle: '추석 할머니댁', title: '', status: 'ok', color: '#a16207' },
    ];
    const media = [];
    days.forEach((d, di) => {
      const r = seeded(di * 31 + 7);
      const count = 8 + Math.floor(r() * 6);
      for (let i = 0; i < count; i++) {
        const kidIds = kids.filter(k => r() > (k.id === 'mom' ? 0.9 : 0.6)).map(k => k.id);
        const main = kids.find(k => k.id === kidIds[0]) || { color: '#555' };
        media.push({
          id: `${d.id}-m${i}`, dayId: d.id, driveFileId: 'sample',
          type: r() > 0.8 ? 'video' : 'photo',
          fileName: `IMG_${1000 + di * 100 + i}`,
          kidIds, isBest: r() > 0.78, caption: '', status: 'ok',
          thumb: thumb(di * 100 + i, main.color),
        });
      }
      d.coverMediaId = media.find(m => m.dayId === d.id).id;
    });
    return { kids, days, media };
  }

  return { build };
})();
