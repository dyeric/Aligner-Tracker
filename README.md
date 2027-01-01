# Aligner Tracker

Unofficial wear-time tracker for Invisalign and other clear aligners.

Invisalign 등 투명 교정 장치의 착용 시간과 장치 번호를 기록하는 아이폰용 웹앱입니다. 기록은 폰 안에 저장하고, 로그인하면 Supabase 서버에도 복사합니다. 로그인하지 않아도 쓸 수 있습니다.

- 이어서 개발할 때: [HANDOFF.md](HANDOFF.md)
- 빌드: `python3 build.py`
- 시험: `node tests/app.test.js`, `node tests/import.test.js`, `node tests/sync.test.js`, `node tests/invite.test.js`, `node tests/backup.test.js`, `node tests/push.test.js`, `node tests/watch.test.js` (Playwright와 Chromium 필요, 저장소 맨 위 폴더에서 실행)

`docs/`가 웹에 올라가는 폴더입니다. 직접 고치지 말고 `src/page.html`을 고친 뒤 빌드하세요.

## 아이폰에 설치하기
1. 아이폰 사파리에서 https://dyeric.github.io/Aligner-Tracker/ 를 엽니다.
2. 공유 > 홈 화면에 추가를 누릅니다.
3. 홈 화면 아이콘으로 연 다음 장치 번호를 입력합니다. 사파리와 홈 화면 앱은 기록이 따로 저장됩니다.

## 상표 안내
Invisalign은 Align Technology, Inc.의 상표입니다. 이 프로젝트는 개인이 만든 비공식 앱이며 Align Technology와 관련이 없습니다.

## 라이선스
[MIT](LICENSE)
