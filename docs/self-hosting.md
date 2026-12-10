# 자신의 환경으로 연결하기

기본 데모에는 이 과정이 필요 없습니다. 서버 저장과 실제 AI 채팅을 시험할 때만 진행하세요. Node.js 22.18 이상, Docker(로컬 Supabase 실행 시), 자신의 OpenAI API 키가 필요합니다.

## 1. 로컬 Supabase

저장소 루트에서:

```sh
npm install
npm run local:start --prefix backend
npm run local:status --prefix backend
cp frontend/.env.example frontend/.env.local
cp backend/.env.example backend/.env.local
```

`frontend/.env.local`에 **본인 로컬 인스턴스**의 값을 입력합니다:

```dotenv
VITE_APP_MODE=remote
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_PUBLISHABLE_KEY=여기에_로컬_publishable_또는_anon_키
VITE_ENABLE_VISIT_COUNTER=false
```

`backend/.env.local`에 로컬 서버용 값을 입력합니다. 실제 키를 커밋하지 마세요.

```dotenv
SUPABASE_URL=http://127.0.0.1:54321
SUPABASE_SERVICE_ROLE_KEY=여기에_로컬_service_role_키
OPERATOR_USERNAME=admin
OPERATOR_PASSWORD=직접_정한_새_비밀번호
OPERATOR_ROLE=admin
APP_ORIGIN=http://127.0.0.1:5173
OPENAI_API_KEY=본인의_OpenAI_키
OPENAI_CHAT_MODEL=본인_프로젝트에서_사용가능한_모델_ID
OPENAI_SHARE_GUILD_EVIDENCE=true
```

`OPENAI_SHARE_GUILD_EVIDENCE=true`는 챗봇에 필요한 조회 자료를 OpenAI로 보내는 선택입니다. 먼저 합성 데이터로 시험하세요. 서버 키에 `VITE_` 접두사를 붙이지 않습니다.

## 2. 자신의 관리자와 샘플 생성

```sh
cd backend
node --env-file=.env.local scripts/create-operator.mjs
node --experimental-strip-types scripts/seed-sample.mjs
cd ..
npm run dev
```

샘플 삽입은 `127.0.0.1:54322`만 허용하고 기존 길드원 명부가 있으면 중단합니다. 명부를 덮어쓰거나 원격 DB에 넣지 않습니다. 첫 로그인 후 앱의 비밀번호 변경 절차를 따르세요. 샘플 UI와 달리 이 모드는 실제 Supabase Auth와 RPC를 사용합니다.

## 3. 자신의 원격 Supabase

자신의 별도 프로젝트에 `backend/supabase/migrations/`의 SQL을 순서대로 적용합니다. CLI 사용 시 `backend` 폴더에서 로그인하고 **자신의 프로젝트 ref**로 연결한 뒤 migration diff/dry-run을 검토하고 반영하세요. 기존 DB를 초기화하는 reset을 운영 갱신에 사용하지 마세요.

이후 프론트의 URL과 publishable key, 백엔드의 서버용 URL/key를 본인 프로젝트 값으로 바꿉니다. 계정 생성 스크립트는 설정한 대상에 계정을 만들므로 실행 전에 URL을 확인하세요.

실제 채팅의 Edge Function은 `backend/supabase/functions/guild-chat/index.ts`이며 다음 Secrets를 자신의 프로젝트에 등록합니다:

| 이름 | 값 |
|---|---|
| `GUILD_CHAT_OPENAI_API_KEY` | 본인 OpenAI 키 |
| `GUILD_CHAT_MODEL` | 본인 계정에서 사용 가능한 모델 ID |
| `APP_ORIGIN` | 본인 프론트 사이트의 정확한 origin |

Supabase가 제공하는 URL/anon/service-role 환경값도 서버 함수에서 사용합니다. 함수 코드와 `backend/chat/answers.mjs`의 공유 모듈을 함께 배포해야 합니다. 클라이언트에서 OpenAI를 직접 호출하지 않습니다.

실제 입력 자료는 본인이 준비해야 합니다. `backend/scripts/import-weekly-local.mjs`는 검수된 JSONL·원본 해시·주차별 coverage를 검증하는 **로컬 전용** 입력 도구입니다. 원본 캡처 및 과거 운영 자료는 제공하지 않습니다.

## 4. 프론트 배포

```sh
npm run build
```

`frontend/dist`를 자신의 정적 호스팅에 배포하면 `/` 운영실과 `/island-site/index.html` 마을을 제공합니다. 기본 모드로 빌드하면 공개 데모, `VITE_APP_MODE=remote`로 빌드하면 자신의 Supabase 연결 버전입니다.

Cloudflare Pages에서 마을 이미지 프록시까지 사용하는 별도 마을 배포는 `npm run build:islands` 후 `frontend/dist-islands`를 사용합니다. `_worker.js`는 mkk.gg 이미지 중계를 위한 코드이며, 실제 게임 이미지의 사용 권한을 자동 부여하지 않습니다. 기본 통합 데모는 이 프록시 없이 작동합니다.

## 검증 범위

- 자동 테스트는 계산·권한·RPC를 PGlite에서도 검사합니다. PGlite는 Supabase Auth/REST 전체를 실행하는 도구가 아닙니다.
- 새로운 본인 프로젝트의 Auth·Secrets·모델 권한·배포 origin은 연결 후 별도 확인해야 합니다.
- 모델의 관련성 판단과 도구 선택은 틀릴 수 있습니다. 무관 질문 거절 기능을 완벽한 보안 경계로 취급하지 않습니다.
- 기본 데모의 로그인 없는 화면은 데이터가 모두 합성이기 때문에 허용됩니다. 실제 연결 모드의 서버 권한은 그대로 유지합니다.
