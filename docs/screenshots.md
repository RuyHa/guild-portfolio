# 화면 가이드

2026-12-11 KST에 로컬 공개 데모를 Chrome에서 직접 촬영했습니다. 운영 사이트나 실제 계정의 화면을 캡처하지 않았습니다.

## 촬영 조건

- 웹: 1600 × 1000 CSS px, 라이트 테마.
- 모바일: 390 × 844 CSS px의 Chrome 반응형 뷰포트. 실제 iPhone 촬영이나 키보드 검증을 의미하지 않습니다.
- 모든 숫자·닉네임·관리자 접속 기록은 합성 데이터입니다.
- 길드섬은 웹 화면만 제공합니다. 장면과 캐릭터는 실제 Three.js 렌더러로 그려집니다.
- 샘플 데이터의 기간은 실행 날짜에 따라 달라지므로 이후 실행 시 날짜가 캡처와 다를 수 있습니다.

## 재현

1. 저장소 루트에서 `npm ci`, `npm run dev`를 실행합니다.
2. `/`에서 길드원 평가를 엽니다. 기본 최근 2주 평균을 웹 화면으로 캡처합니다.
3. 모바일 폭에서는 순위 영역까지 스크롤하면 정렬·목록·하단 탭을 함께 볼 수 있습니다.
4. 길드 챗봇에서 `전투력이 가장 높은 사람은?`을 전송합니다. 응답에 샘플 계산임이 표시됩니다.
5. 길드원 관리 → 블랙리스트 → 등록에서 가상 이름과 설명을 입력합니다. 실제 사용자의 이름·사유를 입력하지 마세요.
6. 설정 → 접속 기록 보기에서 합성 접속 기록을 확인합니다. 비밀번호 변경은 데모에서 비활성화됩니다.
7. `/island-site/index.html`에서 3D 광장을 웹 크기로 캡처합니다.

## 파일

| 파일 | 화면 |
|---|---|
| `screenshots/operations-web.jpg` | 관리자 웹 평가 |
| `screenshots/operations-mobile.jpg` | 관리자 모바일 순위 |
| `screenshots/chat-mobile.jpg` | 공통 채팅 UI의 샘플 응답 |
| `screenshots/admin-members-web.jpg` | 블랙리스트 등록 |
| `screenshots/admin-calendar-web.jpg` | 콘텐츠 일정 관리 |
| `screenshots/admin-settings-web.jpg` | 계정·테마·접속 기록 |
| `screenshots/island-web.jpg` | 길드섬 웹 광장 |

관리자 UI는 `App.tsx`, `components/GuildChat.tsx`, `components/Settings.tsx` 등을 연결 모드와 공유합니다. 샘플 데이터·저장·응답은 `demo/runtime.ts`에서 교체합니다.
