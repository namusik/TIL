---
name: til-concept-anim
description: TIL의 IT 개념 문서를 단일 HTML 애니메이션으로 설명한다. 시나리오 버튼·일시정지·단계 이전/다음·속도 조절·개념↔비유 대응표가 붙는다. "/til-concept-anim <개념>" 요청 시.
---

# Skill: til-concept-anim (IT 개념 → 비유 이야기 애니메이션)

TIL의 데이터베이스, 네트워크, 아키텍처 같은 **IT 개념을 시각적 이야기로 설명**하는 애니메이션. story-anim과 유사하게 재생/일시정지/단계/속도를 제어할 수 있고, 개념문서 옆에 HTML로 배치된다.

## 특징

- **코드 분석 아님** — 소스코드가 아닌 순수 개념 설명
- **비유 기반** — 청취자/방송국, 행/열 같은 직관적 비유
- **학습 흐름** — 정상 시나리오 → 경계 사례 → 실전 고려사항
- **엔진 재사용** — story-anim의 구조를 차용하되 장면만 개념용으로 변경

## Trigger

- `/til-concept-anim <개념>` — 클래스·개념·흐름 이름 ("SSE", "Columnar Database", "OLTP" 등)
- 산출물은 단일 HTML(외부 의존 없음). 저장 위치는 개념문서 옆 (예: `Parquet.md` → `Parquet-애니메이션.html`)

## 원칙

1. **TIL 개념문서를 먼저 읽는다.** 표현·용어·단계는 개념문서와 일치해야 한다.
2. **비유 ↔ 개념 대응표(`map.html`)가 필수다.** 화면의 모든 요소가 개념의 무엇인지 적는다.
3. **시나리오 = 학습 흐름.** 기본 동작 + 경계 케이스 + 운영 고려사항. "있으면 좋은" 부분이 아니라 설명에 필요한 것만.
4. **속도는 교육적 연출이다.** 실제 시간이 아님을 적는다.
5. **기준 문서를 밝힌다.** TIL의 개념문서 경로와 마지막 업데이트 날짜.
6. 읽기 전용. 개념문서는 고치지 않는다.

## Workflow

### Step 1. 대상 선택
- TIL의 개념문서 하나 (예: `CS-이론/데이터-포맷/Parquet.md`)
- 개념을 이해하기 쉽게 하는 학습 흐름을 설계

### Step 2. 비유 매핑
| 개념 | 비유(예) |
|------|---------|
| 클라이언트 | 청취자 / 손님 |
| 서버 | 방송국 / 점원 |
| 연결 | 신호 / 통로 |
| 데이터 | 상자 / 메시지 |
| 타임아웃 | 신호 끊김 / 대기 만료 |
| 캐시 | 보관함 / 임시 저장소 |

### Step 3. 장면 폴더 작성
`examples/sse/` 를 복사해 시작한다.

| 파일 | 내용 |
|------|------|
| `meta.json` | `title`, `lead`(HTML 가능), `tilDoc`(TIL 경로), `viewBox` |
| `map.html` | "비유 ↔ 개념" 표의 행들 |
| `scene.js` | 장면 정의 (시나리오, 그리기, 비유 동작) |

### Step 4. scene.js 작성

```javascript
const SC = {
  scenario1: {
    name: "기본 동작",
    desc: "정상 케이스에서의 흐름",
    init: { /* 상태 */ },
    async play() {
      say("등장인물", "설명", "개념상 의미");
      await sleep(1000);
      // 비유적 동작 (위치 이동, 상태 변화 등)
    }
  }
};

function initState(init) { /* ... */ }
function build() { /* SVG 그리기 */ }
```

#### 애니메이션 패턴

**요소 이동 (객체 전달 효과)**
```javascript
// ❌ 틀림: tween() 안 에 더미 객체 전달
await tween({_p: from, setAttribute()=>{}}, from, to, 1000);

// ✅ 맞음: 실제 SVG 그룹 생성 → place() 로 초기 위치 설정 → tween()
const obj = el("g", {});
el("text", {...}, obj, "📰");
place(obj, POS.start);
await tween(obj, POS.start, POS.end, 1000);
```

**상태 변화 (색/선 표현)**
```javascript
// 연결 상태: 점선(끊어짐) → 실선(이어짐)
S.line.setAttribute('stroke-dasharray', '5,5');  // 초기: 점선
S.line.setAttribute('opacity', '0.3');           // 초기: 희미

// 연결 성공 시
S.line.setAttribute('stroke', '#4CAF50');        // 초록
S.line.setAttribute('stroke-dasharray', '0');    // 실선
S.line.setAttribute('opacity', '1');             // 밝음
```

**상태 플래시 (심박/경고)**
```javascript
// 하트비트 효과
S.line.setAttribute('opacity', '0.5');
await sleep(200);
S.line.setAttribute('opacity', '1');
```

### Step 5. 빌드·검증

```bash
python3 scripts/build.py examples/sse SSE-애니메이션.html
```

### Step 6. TIL에 배치
```
TIL/CS-이론/데이터-포맷/
  ├── Parquet.md
  └── Parquet-애니메이션.html  ← 여기
```

## 엔진 계약

엔진이 주는 것: 
- `el(tag, attrs, parent, text)` — SVG 요소 생성
- `place(element, {x, y})` — 요소를 좌표로 배치 (transform 사용)
- `tween(element, from, to, ms)` — 부드러운 이동 (requestAnimationFrame 기반)
- `sleep(ms)` — 대기
- `say(who, txt, concept)` — 나레이션 + 단계 증가
- `S` — 시나리오 상태 (초기값은 `initState()`에서)
- `stage` — SVG 루트
- `vnow`, `speed`, `runId` — 엔진 시간·속도·실행 ID

| 규칙 | 어기면 |
|------|--------|
| 모든 대기는 `sleep`/`tween` 으로 | 일시정지·속도·되감기가 안 먹음 |
| 요소 이동: 그룹 생성 → `place()` 초기화 → `tween()` | 애니메이션이 보이지 않음 |
| 상태 변화: `setAttribute('stroke'/'opacity'/...)` | 시각 변화 없음 |
| 결정적 실행 (순서 일관성) | 단계 되감기가 틀어짐 |
| `say()` 한 번 = 한 단계 | 이전/다음이 이상한 곳에서 멈춤 |

## 한계

- **프로그래밍 필수** — 각 장면은 200~300줄 JavaScript 코드. 데이터 파일만 수정으로는 부족
- **레이아웃 수동** — SVG 좌표는 작성자가 `POS` 객체로 정함. 계산 자동화 없음
- **시나리오당 구현** — 재사용 가능한 컴포넌트 없음. 각 개념 장면마다 처음부터 `build()`, 상태 초기화, 애니메이션 로직 작성
- **비유 유지 필수** — 개념과 비유가 섞이지 않아야 교육 효과가 있음. 매핑 오류는 학습을 방해

## 파일

- `templates/concept.html` — 엔진 (재생·일시정지·이전/다음·속도·테마)
- `scripts/build.py` — 검증 + 조립
- `examples/sse/` — SSE 예제 (기준 시나리오)
