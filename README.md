# Guild Portfolio · 길드 운영실 & 길드섬

실제로 운영한 길드 관리 서비스에서 **애플리케이션 코드와 설계를 분리한 공개 포트폴리오**입니다. 운영 저장소의 Git 이력, 실제 명단·점수·채팅·메모·블랙리스트, 인증 정보는 포함하지 않습니다.

React + TypeScript 운영 대시보드와 Three.js 마을을 하나의 코드베이스에서 실행합니다. **기본 모드는 키·계정·DB 없이 실행되는 합성 데이터 데모**입니다.

## 바로 실행

Node.js **22.18 이상**과 npm이 필요합니다.

```sh
git clone https://github.com/RuyHa/guild-portfolio.git
cd guild-portfolio
npm install
npm run dev
```

터미널에 표시된 주소(기본 `http://127.0.0.1:5173`)를 여세요.

- `/`: 운영실. 순위·필터·기간 비교·이동 이력·가상 블랙리스트·일정.
- `/island-site/index.html`: 길드섬. 3D 마을·캐릭터 활동·검색·기록·음악.
- 데모의 변경 사항은 메모리에만 보관합니다. 새로고침하면 초기화됩니다.
- 닉네임은 `샘플모험가01` 등의 가상 이름이며 18명의 최근 완료 4주 기록을 실행 날짜에 맞춰 생성합니다. 신규·미참여·결측·이동·탈퇴 사례가 포함됩니다.
- 샘플 채팅은 전투력·토벌·대항 최고 기록을 코드로 계산하는 UI 체험입니다. **AI 응답으로 가장하지 않으며 외부 API를 호출하지 않습니다.** 실제 챗봇 소스와 연결 방법은 별도로 포함합니다.
- 샘플 캐릭터는 로컬 생성 이미지입니다. 기존 게임 이미지 연동·프록시 코드는 유지하되 가상 이름을 외부 서비스에 조회하지 않습니다.

## 실행 명령

```sh
npm test           # 계산·권한·채팅 처리·마을 시뮬레이션·샘플 회귀 테스트
npm run lint
npm run build      # 두 화면을 frontend/dist에 함께 빌드
npm run preview    # 빌드 결과 확인
npm run build:islands  # 길드섬 별도 빌드: frontend/dist-islands
npm run check:public   # Git 추적 파일의 비밀키·운영 연결·제외 파일 검사
```

처음 `npm install`하면 frontend/backend 각각의 lockfile을 사용하는 설치가 실행됩니다. 기본 데모의 브라우저 실행에는 외부 API 연결이 없습니다. 3D 화면은 WebGL을 지원하는 브라우저가 필요합니다.

## 구현 내용

| 영역 | 기술과 판단 |
|---|---|
| 주간 평가 | KST 완료 주차, BigInt 기반 큰 수, 결측과 미참여 구분, 동점 순위 |
| 소속 이력 | 현재 명부와 과거 기록의 소속 분리, 신규·이동·탈퇴 처리 |
| 서버 권한 | Supabase Auth, Postgres RLS, 권한을 검사하는 RPC, 트랜잭션 |
| 챗봇 | 사용자별 대화, 서버의 DB 조회 도구, OpenAI 연동, 요청 중복 처리 |
| 길드섬 | Three.js 장면, 보행 경로, 활동 상태, 놀이기구, 캐릭터 선택 |
| 모바일 | 반응형 평가 화면, 입력·키보드·스크롤 동작 |

소스 공개는 보안 인증이나 완벽한 프롬프트 인젝션 방어를 보증하지 않습니다. 모델 판단은 오류가 가능하며 DB 권한은 서버에서 제한합니다. 테스트의 PGlite 검증과 실제 Supabase Auth/REST 검증은 구분합니다.

## 코드 위치

```text
frontend/src/demo/             독립 합성 데이터와 키 없는 체험 화면
frontend/src/components/       실제 운영 화면 컴포넌트
frontend/src/lib/              계산·기간·이력·API
frontend/src/islands/          3D 마을 및 공개 조회 화면
backend/chat/                 채팅 처리와 로컬 서버
backend/supabase/functions/    서버 함수
backend/supabase/migrations/   DB 구조·RPC·RLS
frontend/tests/               자동화 회귀 테스트
docs/                         구조와 자체 환경 연결 방법
```

기본 데모는 실제 화면의 계산·3D 코드를 재사용하지만 인증을 흉내 내어 서버 권한을 우회하지 않습니다. `VITE_APP_MODE=remote`를 명시한 경우에만 실제 연결 화면을 사용합니다.

## 자신의 DB·OpenAI 연결

[연결 가이드](docs/self-hosting.md)를 따르세요. 자신의 Supabase와 OpenAI 계정이 필요하며 비용은 해당 계정에 발생합니다. 이 저장소는 운영 DB나 실제 사용자의 계정에 대한 접근 권한을 제공하지 않습니다.

## 출처와 공개 범위

- 실제 프로젝트에서 분리한 공개 버전으로, 최초 공개 이전 내부 개발 이력은 포함하지 않습니다.
- 수집 자료·캡처 기반 회귀 fixture는 제외하고 독립 합성 데이터 테스트를 추가했습니다.
- 외부 라이브러리와 이미지의 권리는 각 권리자에게 있습니다. [THIRD_PARTY.md](THIRD_PARTY.md)를 확인하세요.
- 별도 오픈소스 라이선스를 부여하지 않았습니다. 공개 열람·GitHub 기능을 통한 포크와 별개로 재배포·상업적 재사용 허용을 의미하지 않습니다.

이 프로젝트는 넥슨의 공식 서비스가 아닌 개인 포트폴리오입니다.
