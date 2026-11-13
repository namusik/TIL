# Parquet (Apache Parquet)

> 최종 업데이트: 2026-11-06 | parquet-format 2.14.0 · parquet-java 1.18.x 기준

## 개념

Parquet은 **데이터를 행(row)이 아니라 열(column) 단위로 묶어 저장하는 바이너리 파일 포맷**이다. 분석 쿼리는 "전체 컬럼 중 몇 개만 골라 집계"하는 패턴이 대부분인데, 열 단위로 모아두면 **필요한 컬럼만 디스크에서 읽고**, 같은 열에 모인 비슷한 값들을 **훨씬 세게 압축**할 수 있다. 확장자는 `.parquet`.

> 비유: CSV는 사람마다 한 장씩 적은 **신상카드 묶음**이다. "평균 나이"를 구하려면 카드를 전부 넘겨야 한다. Parquet은 "이름 목록", "나이 목록", "도시 목록"을 각각 따로 적어둔 **장부**다. 나이 장부 한 권만 펴면 끝난다.

핵심 특성 네 가지다.

| 특성 | 내용 |
|------|------|
| 열 지향(Columnar) | 컬럼별로 데이터를 모아 저장 → 필요한 컬럼만 읽음 |
| 자기 기술(Self-describing) | 스키마·타입·통계가 파일 안에 포함 → 별도 메타 저장소 불필요 |
| 중첩 구조 지원 | 배열·맵·구조체를 평탄화 없이 그대로 표현 |
| 불변(Immutable) | 한 번 쓰고 여러 번 읽는 용도. 행 단위 수정·삭제 불가 |

## 배경/역사

**Twitter**와 **Cloudera**가 공동 개발했다. Twitter의 **Julien Le Dem**과 Cloudera의 **Nong Li**가 2013년 1월부터 `parquet-format` 저장소에 최초 커밋을 올렸고, 2013년 3월 13일 공식 발표, 7월에 1.0이 릴리즈됐다.

출발점은 Google이 2010년에 발표한 **Dremel 논문**이다. 이 논문의 **record shredding and assembly 알고리즘**(중첩된 레코드를 열 단위로 분해하고 다시 조립하는 방법)을 그대로 구현한 것이 Parquet의 중첩 데이터 처리 방식이다. 또한 Hadoop 창시자 **Doug Cutting**이 만든 열 지향 포맷 **Trevni**를 개선하는 것을 목표로 삼았다.

이름 `parquet`은 **쪽모이 세공 바닥재**(프랑스어로 "작은 칸")를 뜻한다. 작은 나무 조각을 규칙적으로 끼워 맞춘 바닥처럼, 데이터를 작은 칸으로 나눠 배치한 "데이터베이스의 가장 아래 층"이라는 의미를 담았다.

| 시기 | 내용 |
|------|------|
| 2010 | Google Dremel 논문 발표 — 열 지향 + 중첩 데이터 알고리즘 |
| 2013-01 | Twitter·Cloudera 공동 개발 시작 (최초 커밋) |
| 2013-07 | Parquet 1.0 릴리즈 |
| 2014-05 | Apache 인큐베이터 입성 |
| 2015-04-27 | **Apache 최상위 프로젝트(TLP)** 승격 |
| 2024 | Java 구현체 `parquet-mr` → **`parquet-java`** 로 이름 변경 |
| 2026-02 | **Geospatial 타입**(GEOMETRY/GEOGRAPHY), **VARIANT 타입** 발표 |
| 2026-09 | parquet-format 2.14.0 — FILE 논리 타입, ALP 부동소수점 인코딩 |

## 행 기반 저장 vs 열 기반 저장

아래 테이블을 디스크에 어떻게 늘어놓느냐가 둘의 유일한 차이다.

| id | name | age | city |
|----|------|-----|------|
| 1 | 김 | 30 | 서울 |
| 2 | 이 | 25 | 부산 |
| 3 | 박 | 41 | 서울 |

| 방식 | 디스크 배치 순서 | 대표 |
|------|------------------|------|
| 행 기반 | `1,김,30,서울` → `2,이,25,부산` → `3,박,41,서울` | CSV, JSON, Avro, MySQL |
| **열 기반** | `1,2,3` → `김,이,박` → `30,25,41` → `서울,부산,서울` | **Parquet**, ORC, ClickHouse |

`SELECT avg(age) FROM users` 를 실행할 때 차이가 드러난다.

| | 행 기반 | 열 기반 |
|---|---------|---------|
| 읽는 데이터 | 전체 레코드 (컬럼 100개면 100개 다) | `age` 컬럼만 |
| 압축률 | 타입이 섞여 있어 낮음 | 동일 타입·유사 값이 모여 높음 |
| 행 하나 조회 | 한 번에 읽힘 (빠름) | 컬럼마다 흩어져 있어 불리 |

그래서 **열 기반은 OLAP(분석), 행 기반은 OLTP(트랜잭션)** 에 맞는다. Parquet으로 `SELECT * WHERE id = 1` 같은 단건 조회를 하면 오히려 느리다.

## 파일 내부 구조

Parquet 파일은 **Row Group → Column Chunk → Page** 3단 계층으로 되어 있고, 메타데이터는 **파일 끝(Footer)** 에 붙는다.

```mermaid
graph TD
    F["Parquet 파일<br/>PAR1 ... PAR1"] --> RG1["Row Group 1<br/>(행 약 128MB 분량)"]
    F --> RG2["Row Group 2"]
    F --> FT["Footer<br/>스키마 + Row Group 메타 + 컬럼 통계"]
    RG1 --> CC1["Column Chunk: age"]
    RG1 --> CC2["Column Chunk: city"]
    CC1 --> DP["Dictionary Page<br/>(선택)"]
    CC1 --> P1["Data Page 1<br/>(약 1MB)"]
    CC1 --> P2["Data Page 2"]
```

| 구성 요소 | 역할 | 기본 크기 |
|-----------|------|-----------|
| Magic Number | 파일 시작·끝의 `PAR1` 4바이트 — Parquet 파일임을 식별 | 4B |
| **Row Group** | 행을 수평으로 자른 블록. 병렬 처리와 건너뛰기의 단위 | 128MB (`parquet.block.size`) |
| **Column Chunk** | 한 Row Group 안에서 한 컬럼의 데이터 전체 | — |
| **Page** | 실제 인코딩·압축이 적용되는 최소 단위 | 1MB (`parquet.page.size`) |
| **Footer** | 스키마, 각 Column Chunk의 위치·인코딩·min/max 통계 | — |

> 비유: 창고(파일)를 여러 **구역**(Row Group)으로 나누고, 각 구역 안에 품목별 **선반**(Column Chunk)을 두고, 선반을 **상자**(Page) 단위로 채운다. 창고 입구의 재고 대장(Footer)만 보면 어느 구역 어느 선반에 갈지 바로 안다.

메타데이터가 뒤에 있는 이유는 **스트리밍 쓰기** 때문이다. 데이터를 흘려 쓰면서 통계를 계산하고, 다 쓴 뒤 마지막에 모아 기록해야 한 번에 끝난다. 읽는 쪽은 **파일 끝 8바이트**(Footer 길이 4B + `PAR1` 4B)를 먼저 읽어 Footer 위치를 알아낸 다음 Footer만 파싱한다. 그래서 S3 같은 오브젝트 스토리지에서도 **파일 전체를 내려받지 않고** 필요한 바이트 범위만 요청(Range GET)해서 읽을 수 있다.

## 인코딩

Parquet은 압축 전에 **컬럼의 데이터 특성에 맞는 인코딩**을 먼저 적용한다. 이게 용량 절감의 대부분을 담당한다.

| 인코딩 | 방식 | 유리한 데이터 |
|--------|------|---------------|
| PLAIN | 값을 그대로 저장 (기본 폴백) | 중복 없는 값 |
| **RLE_DICTIONARY** | 값 사전을 만들고 본문엔 사전 번호만 저장 | 카디널리티 낮은 문자열 (`서울`, `부산`…) |
| **RLE** (Run-Length) | 반복 값을 `값 × 횟수`로 압축 | 같은 값이 연속 (정렬된 컬럼, null 비트) |
| Bit-packing | 작은 정수를 비트 단위로 빽빽히 채움 | 값 범위가 좁은 정수 |
| DELTA_BINARY_PACKED | 이전 값과의 차이만 저장 | 증가하는 ID, 타임스탬프 |
| DELTA_BYTE_ARRAY | 앞 문자열과 공통 접두사를 생략 | URL, 경로처럼 접두사가 겹치는 문자열 |
| BYTE_STREAM_SPLIT | 부동소수를 바이트 자리별로 재배열 | float/double 센서 값 |
| **ALP** (2.14.0) | 부동소수를 정수로 무손실 변환해 저장 | 소수점 자리가 일정한 double |

Dictionary 인코딩이 가장 효과가 크다. `city` 컬럼에 `서울`이 100만 번 나와도 사전에 한 번만 저장하고 본문은 번호 `0`의 반복이 되며, 그 반복이 다시 RLE로 줄어든다. 단, **사전이 커지면 의미가 없어지므로** Dictionary Page 크기 한계(기본 1MB, `parquet.dictionary.page.size`)를 넘으면 해당 Column Chunk는 자동으로 PLAIN으로 되돌아간다. 그래서 UUID처럼 전부 다른 값인 컬럼에는 사전 인코딩이 걸리지 않는다.

## 압축 코덱

인코딩이 끝난 Page에 **범용 압축**을 한 번 더 적용한다. 컬럼마다 다른 코덱을 쓸 수도 있다.

| 코덱 | 특징 | 용도 |
|------|------|------|
| **SNAPPY** | 압축률은 보통, 속도가 매우 빠름 | 오랫동안 사실상 기본값 |
| **ZSTD** | Snappy보다 20~40% 작고 속도도 충분 | **현재 권장 기본값** |
| GZIP | 압축률 높지만 CPU 소모 큼 | 거의 안 읽는 콜드 데이터 |
| LZ4_RAW | 매우 빠름 | 지연에 민감한 경로 |
| BROTLI | 압축률 최상급, 느림 | 아카이브 |
| UNCOMPRESSED | 압축 없음 | 이미 압축된 바이너리 컬럼 |

> 주의: 구 `LZ4` 코덱은 구현체마다 해석이 달라 호환 문제가 있었고 **`LZ4_RAW`로 대체**됐다. 신규 데이터에는 `LZ4_RAW` 또는 `ZSTD`를 쓴다. `LZO`는 라이선스 문제로 지원이 빠진 엔진이 많다.

## 중첩 데이터 표현 — Definition / Repetition Level

열 지향 저장의 난제는 중첩 구조다. `user.addresses[].city` 처럼 배열 안의 필드를 열로 뽑아버리면 "이 값이 몇 번째 레코드의 몇 번째 배열 원소였는지"가 사라진다. Dremel 논문의 해법은 값마다 **숫자 두 개**를 함께 저장하는 것이다.

| 레벨 | 뜻 | 쓰임 |
|------|-----|------|
| **Definition Level** | 경로상의 optional 필드 중 **몇 단계까지 값이 존재**하는지 | null인지, 중간 객체가 없는지 구분 |
| **Repetition Level** | 경로상의 repeated 필드 중 **어느 단계에서 반복이 시작**됐는지 | 배열 경계 복원 |

이 두 레벨은 값 범위가 매우 좁아서 RLE + Bit-packing으로 거의 공짜에 가깝게 저장된다. 덕분에 Parquet은 **JSON 같은 중첩 구조를 평탄화하지 않고도** 열 지향의 이점을 유지한다.

## 읽기 최적화 — Pushdown과 통계

Parquet의 체감 성능은 "**얼마나 안 읽고 넘어가는가**"에서 나온다. 쿼리 엔진은 Footer의 메타데이터를 보고 읽을 범위를 좁힌다.

```mermaid
flowchart TD
    A["쿼리: SELECT city, age<br/>WHERE age > 50"] --> B["파일 끝 8바이트 → Footer 읽기"]
    B --> C["Projection Pushdown<br/>city, age 컬럼만 선택"]
    C --> D["Predicate Pushdown<br/>Row Group 통계 확인"]
    D -->|"max(age)=45 → 조건 불가"| E["Row Group 전체 스킵"]
    D -->|"조건 가능"| F["Column/Offset Index로<br/>Page 단위 스킵"]
    F --> G["남은 Page만 Range GET → 디코딩"]
```

| 기법 | 근거 데이터 | 효과 |
|------|-------------|------|
| **Projection Pushdown** | Footer의 컬럼 위치 정보 | 안 쓰는 컬럼은 디스크에서 아예 안 읽음 |
| **Predicate Pushdown** | Row Group별 min/max/null 개수 통계 | 조건에 안 맞는 Row Group 통째로 스킵 |
| **Column Index / Offset Index** | Page 단위 min/max 통계 | Row Group 안에서도 Page 단위로 스킵 |
| **Bloom Filter** | 컬럼별 Split Block Bloom Filter | min/max가 안 듣는 **고카디널리티 동등 조건**(`WHERE uuid = ?`)에서 스킵 |

여기서 중요한 실전 포인트는 **정렬**이다. min/max 통계는 값이 흩어져 있으면 모든 Row Group의 범위가 겹쳐 아무것도 스킵하지 못한다. 자주 필터링하는 컬럼 기준으로 **정렬해서 쓰면** Row Group마다 값 범위가 좁아져 스킵이 극적으로 늘어난다. 파티셔닝(`dt=2026-11-06/` 디렉터리 분리)은 이 효과를 디렉터리 수준에서 먼저 내는 방법이다.

## 타입 시스템

Parquet은 **물리 타입을 8개로 최소화**하고, 그 위에 **논리 타입(Logical Type)** 을 어노테이션으로 얹는 구조다. 엔진 구현 부담을 줄이면서 표현력을 확장하는 설계다.

| 물리 타입 | 설명 |
|-----------|------|
| BOOLEAN | 1비트 |
| INT32 / INT64 | 32/64비트 정수 |
| INT96 | 구 Hive 타임스탬프용 — **폐기(deprecated)** |
| FLOAT / DOUBLE | IEEE 754 |
| BYTE_ARRAY | 가변 길이 바이트 |
| FIXED_LEN_BYTE_ARRAY | 고정 길이 바이트 |

논리 타입이 이 위에서 실제 의미를 부여한다.

| 논리 타입 | 기반 물리 타입 | 비고 |
|-----------|----------------|------|
| STRING | BYTE_ARRAY | UTF-8 |
| DECIMAL | INT32/64, FIXED_LEN_BYTE_ARRAY | precision·scale 명시 |
| DATE / TIME / TIMESTAMP | INT32 / INT64 | `isAdjustedToUTC` 플래그로 시간대 의미 구분 |
| INTEGER | INT32 / INT64 | 비트 폭 + signed/unsigned |
| LIST / MAP | 중첩 group | 배열·맵 |
| UUID / FLOAT16 | FIXED_LEN_BYTE_ARRAY | |
| **VARIANT** (2026) | 중첩 group | 스키마 없는 반정형 데이터를 열 지향으로 저장 |
| **GEOMETRY / GEOGRAPHY** (2026) | BYTE_ARRAY (WKB) | 공간 데이터 + 좌표계(CRS) |
| FILE (2.14.0) | BYTE_ARRAY | 파일 참조 |

`TIMESTAMP`의 `isAdjustedToUTC`는 실무에서 자주 사고가 나는 부분이다. `true`면 그 값은 UTC 기준 순간(Instant)이고, `false`면 시간대 정보 없는 벽시계 시각(LocalDateTime)이다. 엔진이 이 플래그를 다르게 해석해 9시간씩 밀리는 일이 생긴다.

## 다른 데이터 포맷과 비교

| | CSV | JSON | Avro | ORC | **Parquet** |
|---|-----|------|------|-----|-------------|
| 저장 방향 | 행 | 행 | 행 | 열 | **열** |
| 형태 | 텍스트 | 텍스트 | 바이너리 | 바이너리 | 바이너리 |
| 스키마 포함 | X | X | O (JSON 스키마) | O | **O** |
| 중첩 구조 | X | O | O | O | **O** |
| 압축 효율 | 낮음 | 낮음 | 중간 | 높음 | **높음** |
| 컬럼 단위 읽기 | X | X | X | O | **O** |
| 스키마 진화 | — | — | **강함** | 보통 | 컬럼 추가·삭제 수준 |
| 주 용도 | 교환·사람 확인 | API 응답 | **쓰기/스트리밍** (Kafka) | Hive 분석 | **범용 분석** |

**Avro vs Parquet**이 가장 자주 나오는 비교다. Avro는 행 기반이라 **레코드 단위 쓰기와 스키마 진화**에 강해 Kafka 메시지 직렬화에 쓰고, Parquet은 **읽기 분석**에 강하다. 그래서 "Kafka로는 Avro, S3에 적재할 때는 Parquet으로 변환" 조합이 흔하다.

**ORC vs Parquet**은 성능이 비슷하다. ORC는 Hortonworks·Hive 생태계에서 나와 Hive ACID 연동이 강하고, Parquet은 Spark·Arrow·Python·Iceberg·Delta Lake 등 **지원 범위가 압도적으로 넓어** 사실상 표준이 됐다.

## 어디에 쓰이는가

| 영역 | 사용 방식 |
|------|-----------|
| **AWS S3 + Athena** | 로그·이벤트를 Parquet으로 적재. Athena는 **스캔한 바이트 수로 과금**하므로 CSV→Parquet 전환만으로 요금과 응답 시간이 함께 내려간다 |
| **Spark / Trino / Hive** | 기본 저장 포맷. `spark.read.parquet(...)` |
| **테이블 포맷** | Iceberg, Delta Lake, Hudi — 메타데이터 계층은 각자 다르지만 **실제 데이터 파일은 대부분 Parquet** |
| **Python 분석** | pandas, Polars, DuckDB가 네이티브 지원. Arrow 메모리 포맷과 궁합이 좋다 |
| **백엔드 서버** | 대용량 통계·정산 배치 결과를 DB가 아닌 S3 Parquet으로 떨어뜨리고 분석 쿼리는 Athena로 넘기는 구성 |

## 다루는 방법

Python — pandas로 읽고 쓰기. `columns`를 지정하면 Projection Pushdown이 걸린다.

```python
import pandas as pd

df.to_parquet("events.parquet", compression="zstd", index=False)
pd.read_parquet("events.parquet", columns=["user_id", "amount"])
```

PyArrow — 파티션을 나눠 쓰기.

```python
import pyarrow.parquet as pq

pq.write_to_dataset(table, "s3://bucket/events", partition_cols=["dt"])
```

DuckDB — 파일을 테이블처럼 바로 SQL로 조회. 로컬에서 Parquet 들여다볼 때 가장 편하다.

```sql
SELECT city, avg(age) FROM 'events/*.parquet' GROUP BY city;
```

Java — `parquet-java` + Avro 스키마로 쓰기.

```java
try (ParquetWriter<User> writer = AvroParquetWriter.<User>builder(path)
        .withSchema(User.getClassSchema())
        .withCompressionCodec(CompressionCodecName.ZSTD)
        .withRowGroupSize(128L * 1024 * 1024)
        .withPageSize(1024 * 1024)
        .build()) {
    writer.write(user);
}
```

Spark — 파티션 컬럼으로 필터하면 디렉터리 단위로 걸러진다(Partition Pruning).

```scala
spark.read.parquet("s3a://bucket/events").filter($"dt" === "2026-11-06")
```

CLI — 스키마와 Row Group 통계 확인. `parquet-cli`(구 `parquet-tools`)를 쓴다.

```bash
parquet schema events.parquet          # 스키마
parquet meta events.parquet            # Row Group·인코딩·min/max 통계
parquet cat --limit 5 events.parquet    # 내용 일부
```

## 쓰기 전략과 한계

Parquet은 **불변 파일**이다. 한 행만 고치려 해도 그 파일을 다시 써야 한다. "한 번 쓰고 여러 번 읽는" 분석용 포맷이라는 전제에서 나온 설계이고, 여기서 실무 제약 대부분이 파생된다.

| 한계 | 내용 | 대응 |
|------|------|------|
| 사람이 못 읽음 | 바이너리라 `cat`·`grep` 불가 | DuckDB나 `parquet cat`으로 확인 |
| 행 단위 수정·삭제 불가 | UPDATE/DELETE 개념이 없음 | Iceberg·Delta Lake 같은 테이블 포맷이 위에서 처리 |
| 단건 조회에 불리 | 컬럼이 흩어져 있어 레코드 재조립 비용 | OLTP는 RDB에 맡김 |
| **작은 파일 문제** | 수 KB 파일 수천 개면 Footer 읽기와 요청 횟수가 비용을 지배 | 주기적 **compaction**으로 수백 MB 단위로 병합 |
| Row Group 크기 민감 | 너무 작으면 통계 효과와 압축률이 떨어지고, 너무 크면 메모리 압박 | 기본 128MB 유지, HDFS 블록 크기와 맞추기 |

쓸 때 기억할 기본값은 세 가지다. **압축은 ZSTD**, **Row Group 128MB**, **자주 필터링하는 컬럼으로 정렬**. 이 셋만 지켜도 용량과 쿼리 비용이 크게 달라진다.

보안이 필요한 경우 **Parquet Modular Encryption**을 쓸 수 있다. 컬럼별로 다른 키를 적용해 AES-GCM으로 암호화하고, 권한 없는 컬럼은 복호화 자체가 불가능하게 만든다. 민감 컬럼만 암호화하면서 나머지 컬럼의 pushdown 이점은 유지된다.

## 관련 문서

- [JSON](./JSON.md)
- [ClickHouse](../../Database/데이터베이스-종류/ClickHouse.md) — 열 지향 저장을 DB 엔진으로 구현한 OLAP DB
- [OLTP](../../Database/OLTP.md)
- [Athena 기본](../../AWS/Logging/Athena-기본.md) — S3의 Parquet을 SQL로 조회
- [S3 개요](../../AWS/S3/S3-개요.md)
