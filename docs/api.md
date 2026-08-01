# API 명세서 — MorningFit

> [prd.md](./prd.md)·[erd.md](./erd.md) 기반. Next.js API Route(REST) + 주요 플로우 시퀀스(mermaid).
> 공통 응답 표준: `{ "ok": boolean, "data"?: any, "error"?: { "code": string, "message": string } }`

## 1. 엔드포인트 요약

| 메서드 | 경로 | 설명 | 관련 기능 |
|---|---|---|---|
| POST | `/api/resume/import` | 노션 URL로 이력서 임포트·파싱 | F1 |
| POST | `/api/resume` | 이력서 수기 생성/수정 | F1 |
| GET | `/api/resume` | 현재 프로필 조회 | F1 |
| POST | `/api/runs` | Run 시작(수집→파싱→매칭 오케스트레이션) | F2·F8 |
| GET | `/api/runs` | Run 이력 목록 | F8 |
| GET | `/api/runs/:id` | Run 상세 | F8 |
| GET | `/api/runs/:id/progress` | 진행상황(SSE/폴링) | F8 |
| POST | `/api/runs/:id/resume` | 안전정지 후 재개(로그인·CAPTCHA 처리 후) | F2 |
| GET | `/api/jobs` | 공고 목록(필터·정렬·페이지) | F5 |
| GET | `/api/jobs/:id` | 공고 상세 + 매칭 | F6 |
| POST | `/api/matches/rescore` | 가중치 변경 후 재채점 | F4·F10 |
| PUT | `/api/jobs/:id/status` | 지원상태 변경 | F7 |
| GET | `/api/settings` · PUT | 루브릭 가중치·행동강령·스케줄 | F10·F9 |
| GET | `/api/searches` · POST · PUT | 저장검색(타깃 URL·스케줄) | F10 |

### 주요 쿼리 파라미터
- `GET /api/jobs?sort=score|recent&verdict=strong,good&domain=ai,sre&status=new&onlyNew=true&page=1`

## 2. 시퀀스 — 이력서 임포트 (F1)

```mermaid
sequenceDiagram
    actor U as 사용자
    participant UI as 대시보드(S1)
    participant API as /api/resume/import
    participant N as Notion Connector
    participant LLM as Claude API
    participant DB as DB

    U->>UI: 노션 이력서 URL 입력
    UI->>API: POST {notionUrl}
    API->>N: 페이지 fetch(이력서+경력기술서)
    N-->>API: 원문 텍스트
    API->>LLM: 구조화 추출(스킬·도메인·경력연차)
    LLM-->>API: {name, skills, domains, ...}
    API->>DB: RESUME upsert
    DB-->>API: resume
    API-->>UI: {ok:true, data:resume}
    UI-->>U: 프로필 확인·수정 화면(S1c)
```

## 3. 시퀀스 — 오버나잇 Run: 수집→파싱→매칭 (F2·F3·F4)

```mermaid
sequenceDiagram
    participant SCH as 스케줄러/수동
    participant ORC as Run Orchestrator
    participant SC as Scraper(Playwright)
    participant PS as JD Parser
    participant MT as Matcher(LLM)
    participant DB as DB

    SCH->>ORC: POST /api/runs {searchId}
    ORC->>DB: RUN(status=running) 생성
    loop 무한스크롤 끝까지
        ORC->>SC: 리스트 스크롤·카드 수집
        SC-->>ORC: 공고 URL 배치
        alt 세션만료/CAPTCHA
            SC-->>ORC: 차단 신호
            ORC->>DB: RUN(status=safestop)
            Note over ORC: 사람 조치 대기(S5a) → /runs/:id/resume
        end
    end
    loop 각 공고
        ORC->>PS: JD 파싱·정규화
        PS->>DB: JOB_POSTING upsert(dedup by source_job_id)
    end
    ORC->>MT: (프로필+신규공고) 매칭
    Note over MT: 1차 룰스코어 → 상위군 LLM 정밀판정
    MT->>DB: MATCH_RESULT 저장(점수·근거·부족점·verdict)
    ORC->>DB: RUN(status=done, 카운트 업데이트)
    ORC-->>SCH: 완료(아침 요약)
```

## 4. 시퀀스 — 대시보드 조회 & 지원 (F5·F6·F7)

```mermaid
sequenceDiagram
    actor U as 사용자
    participant UI as 대시보드(S2)
    participant API as /api/jobs · /api/jobs/:id/status
    participant DB as DB
    participant W as 원티드(외부)

    U->>UI: 대시보드 진입(아침)
    UI->>API: GET /api/jobs?sort=score&onlyNew=true
    API->>DB: 매칭 조인 조회(점수순)
    DB-->>API: 랭킹 리스트
    API-->>UI: {ok, data:[...]}
    U->>UI: 공고 클릭 → 상세(S3)
    UI->>API: GET /api/jobs/:id
    API-->>UI: JD+점수분해+근거/부족점
    U->>W: "원티드에서 열기"(새 탭) — 직접 지원
    U->>UI: 상태 "지원함" 표시
    UI->>API: PUT /api/jobs/:id/status {status:"applied"}
    API->>DB: APPLICATION_STATUS upsert
    API-->>UI: {ok:true}
```

## 5. 에러 코드(예)
`E_NOTION_FETCH` 노션 조회 실패 · `E_SESSION_EXPIRED` 원티드 세션 만료 · `E_CAPTCHA` 캡차 감지(사람 필요) · `E_LLM` 매칭 LLM 실패 · `E_VALIDATION` 입력 검증 실패.
