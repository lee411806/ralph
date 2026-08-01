# ERD — MorningFit

> [prd.md](./prd.md) 기반 데이터 모델(mermaid). 로컬 SQLite + Prisma 전제(확장 시 PostgreSQL 스왑).

## 1. 엔티티 관계도

```mermaid
erDiagram
    RESUME ||--o{ MATCH_RESULT : "평가 대상"
    SAVED_SEARCH ||--o{ RUN : "실행 소스"
    RUN ||--o{ JOB_POSTING : "최초 수집"
    RUN ||--o{ MATCH_RESULT : "산출"
    JOB_POSTING ||--o{ MATCH_RESULT : "채점"
    JOB_POSTING ||--o| APPLICATION_STATUS : "지원상태"

    RESUME {
        int id PK
        string name
        string email
        string phone
        string position
        int experience_years
        string summary
        json skills          "실무/사이드 스택"
        json domains         "AI, SRE 등 강점 도메인"
        string raw_text      "원문 이력서+경력기술서"
        string source_url    "노션 URL (임포트 시)"
        datetime created_at
        datetime updated_at
    }

    SAVED_SEARCH {
        int id PK
        string name
        string source_url    "원티드 리스트 URL"
        json filters         "경력·직무 등"
        string schedule_cron  "오버나잇 스케줄"
        bool active
        datetime created_at
    }

    RUN {
        int id PK
        int saved_search_id FK
        string source_url
        string status        "running|done|failed|safestop"
        datetime started_at
        datetime finished_at
        int total_scraped
        int total_new
        int total_matched
        string error_msg
    }

    JOB_POSTING {
        int id PK
        string source         "wanted"
        string source_job_id UK "중복제거 키"
        string url
        string title
        string company
        string position
        string employment_type
        int experience_min
        int experience_max
        string location
        json stack            "요구 기술"
        string requirements_text "자격요건"
        string preferred_text    "우대사항"
        string raw_jd
        int first_seen_run_id FK
        datetime scraped_at
    }

    MATCH_RESULT {
        int id PK
        int run_id FK
        int job_posting_id FK
        int resume_id FK
        int total_score       "0-100"
        int domain_score      "0-30 (소프트)"
        int stack_score       "0-30"
        int level_score       "0-20"
        int keyword_score     "0-20"
        json reasons          "근거[]"
        json gaps             "부족점[]"
        string verdict        "strong|good|maybe|skip"
        datetime matched_at
    }

    APPLICATION_STATUS {
        int id PK
        int job_posting_id FK UK "공고당 1개"
        string status         "new|interested|hold|applied|excluded"
        string note
        datetime updated_at
    }

    SETTING {
        int id PK
        string key UK
        json value            "루브릭 가중치·레이트리밋 등"
    }
```

## 2. 설계 노트

- **중복제거**: `JOB_POSTING.source_job_id` 유니크. 여러 Run에 걸쳐 같은 공고가 나와도 1행 유지, 신규 여부는 `first_seen_run_id`로 판별.
- **매칭 이력화**: `MATCH_RESULT`는 `(run_id, job_posting_id)` 유니크. 루브릭 가중치 변경/재실행 시 Run별로 점수 이력이 남아 비교 가능.
- **점수 분해 저장**: 총점 + 축별 점수(domain/stack/level/keyword)를 각각 컬럼화 → 대시보드 시각화·재정렬·가중치 재계산 용이.
- **지원상태 분리**: 사용자 행동(`APPLICATION_STATUS`)을 매칭 데이터와 분리. 공고당 최신 1개. **"applied"는 사람이 원티드에서 직접 지원 후 수동 표시**(자동 지원 아님).
- **설정 키-값**: 루브릭 가중치(기본 30/30/20/20), 요청 간격·동시성 등 운영 파라미터는 `SETTING`에 저장해 코드 변경 없이 조정.
- **개인정보**: `RESUME.raw_text`는 로컬 저장, 외부 전송 금지(참고: [권한정책](./권한정책.md)).
