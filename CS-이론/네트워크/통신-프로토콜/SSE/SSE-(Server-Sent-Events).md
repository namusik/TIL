# SSE (Server-Sent Events)

> 최종 업데이트: 2026-04-22 | 기준: HTML Living Standard (WHATWG), `text/event-stream`

## 개념

**SSE(Server-Sent Events)** 는 HTTP 위에서 **서버가 클라이언트에게 일방적으로 이벤트 스트림을 밀어내는(push)** 프로토콜이다. 하나의 HTTP 요청으로 연결을 맺고, 서버가 그 연결을 **열어둔 채로 계속 메시지를 흘려보낸다**.

> 비유하자면 **라디오 방송**. 청취자(클라이언트)는 채널을 맞춰놓기만 하면 되고, 방송국(서버)이 일방적으로 계속 소리를 흘려보낸다. 청취자는 말을 걸지 않는다 — 그게 SSE의 본질.

## 배경/역사

- **2004** — Ian Hickson(WebSocket 제안자와 동일 인물)이 Opera 브라우저 팀에서 최초 구현
- **2009~2011** — HTML5 표준(`<eventsource>` → `EventSource` API)에 포함
- 현재는 **WHATWG HTML Living Standard**에서 관리 (`EventSource` 인터페이스)
- HTTP 기반으로 설계되어 **기존 웹 인프라와 자연스럽게 호환**
- 최근 **AI 응답 스트리밍**(ChatGPT, Claude 등)의 기본 프로토콜로 재부각됨

## 특징

### 1. 단방향 (서버 → 클라이언트)

- 서버가 일방적으로 이벤트를 밀어냄
- 클라이언트는 메시지를 보내려면 **별도의 HTTP 요청**을 해야 함 (SSE 연결로는 불가)

### 2. HTTP 기반

- 일반 HTTP GET 요청으로 시작 — 방화벽·프록시·인증·쿠키 모두 HTTP와 동일하게 동작
- `Content-Type: text/event-stream` 으로 식별

### 3. 텍스트만 (UTF-8)

- 바이너리 전송 불가 — 이미지·오디오는 base64로 인코딩하거나 다른 방식 필요
- 이벤트 단위는 사람이 읽을 수 있는 텍스트 형식

### 4. 자동 재연결

- 연결이 끊기면 **브라우저가 알아서 재접속**
- `retry:` 필드로 재연결 간격 지정 가능
- `Last-Event-ID` 헤더로 **끊긴 지점부터 이어받기** 지원

### 5. 표준 브라우저 API

- JavaScript `EventSource` 가 내장 — 별도 라이브러리 불필요

## 동작 흐름

```
[Client]                                    [Server]
   │                                           │
   │  GET /events HTTP/1.1                     │
   │  Accept: text/event-stream               │
   │ ────────────────────────────────────────► │
   │                                           │
   │  HTTP/1.1 200 OK                          │
   │  Content-Type: text/event-stream          │
   │ ◄──────────────────────────────────────── │
   │                                           │
   │  data: first message\n\n                  │
   │ ◄──────────────────────────────────────── │ (연결 유지한 채)
   │                                           │
   │  data: second message\n\n                 │
   │ ◄──────────────────────────────────────── │
   │                                           │
   │  (끊김)                                    │
   │ ◄────────────────X────────────────────── │
   │                                           │
   │  (자동 재연결, Last-Event-ID 포함)         │
   │ ────────────────────────────────────────► │
```

## 메시지 포맷

이벤트는 텍스트 라인의 조합. 빈 줄(`\n\n`)이 **하나의 이벤트 경계**.

```
data: hello

data: multi-line
data: message

event: update
id: 42
retry: 3000
data: {"user":"wsnam","msg":"hi"}

```

### 필드

| 필드 | 역할 |
|------|------|
| `data:` | 실제 메시지 내용 (여러 줄 가능) |
| `event:` | 이벤트 타입 (기본 `message`) |
| `id:` | 이벤트 ID — 끊김 시 재전송 기준점 (`Last-Event-ID`) |
| `retry:` | 재연결 간격 (ms) |
| `:` (주석) | 콜론으로 시작, 무시됨. 하트비트 용도로 사용 |

## 브라우저 클라이언트

JavaScript `EventSource` 는 별도 라이브러리 없이 표준 API로 사용 가능. 일반 HTTP 요청처럼 쿠키·JWT를 그대로 포함해 전송되고, 끊기면 자동 재연결한다(3초 뒤, `retry:` 로 조정 가능). 브라우저당 HTTP/1.1에서는 도메인당 **동시 6개 연결 제한**이 있지만, HTTP/2에서는 거의 해소된다.

### 클라이언트 구현 예제

```javascript
// 기본 사용법
const eventSource = new EventSource('/api/events');

// 모든 이벤트 수신
eventSource.onmessage = (event) => {
  console.log('메시지:', event.data);
};

// 특정 이벤트 타입 수신
eventSource.addEventListener('update', (event) => {
  const data = JSON.parse(event.data);
  console.log('업데이트:', data);
});

eventSource.addEventListener('error', (event) => {
  if (eventSource.readyState === EventSource.CLOSED) {
    console.log('연결 종료');
  } else {
    console.log('연결 오류, 재시도 중...');
  }
});

// 수동 종료
eventSource.close();
```

### Last-Event-ID 활용 (재연결 시 누락 방지)

```javascript
// 클라이언트: 자동으로 마지막 이벤트 ID를 Last-Event-ID 헤더에 포함해 전송
// → 브라우저/EventSource API가 자동으로 관리

// 서버: id: 필드를 지정하면 클라이언트가 자동 저장
// (응답)
// id: 42
// data: message
// 
// (연결 끊김 후 재연결)
// 요청 헤더: Last-Event-ID: 42
```

## 서버 구현

Spring Framework 및 대부분의 웹 프레임워크가 SSE를 기본 지원한다. 성능·확장성에 따라 구현 방식이 달라진다.

### Spring MVC (스레드 기반)

```java
@GetMapping("/events")
public SseEmitter subscribe() {
  SseEmitter emitter = new SseEmitter(60000L); // 60초 타임아웃
  
  // 별도 스레드에서 비동기 처리
  new Thread(() -> {
    try {
      emitter.send("data: 첫 메시지\n\n");
      Thread.sleep(2000);
      emitter.send("data: 두 번째 메시지\n\n");
      emitter.complete();
    } catch (IOException e) {
      emitter.completeWithError(e);
    }
  }).start();
  
  return emitter;
}
```

**한계**: 각 클라이언트당 스레드 1개 점유 → 수백 개 동시 연결이 한계

### Spring WebFlux (이벤트 루프 기반, 권장)

```java
@GetMapping("/events")
public Flux<ServerSentEvent<String>> subscribe() {
  return Flux.interval(Duration.ofSeconds(2))
    .map(seq -> ServerSentEvent.<String>builder()
      .id(String.valueOf(seq))
      .event("message")
      .data("메시지 #" + seq)
      .build())
    .doOnCancel(() -> System.out.println("클라이언트 연결 종료"));
}
```

**장점**: 스레드 풀 몇 개로 수천 개 동시 연결 처리 가능

### Last-Event-ID 처리 (재연결 시)

```java
@GetMapping("/events")
public Flux<ServerSentEvent<String>> subscribeWithRetry(
    @RequestHeader(value = "Last-Event-ID", required = false) String lastId) {
  
  long startId = lastId != null ? Long.parseLong(lastId) + 1 : 0;
  
  return Flux.range((int)startId, 100)
    .delayElement(Duration.ofSeconds(1))
    .map(i -> ServerSentEvent.<String>builder()
      .id(String.valueOf(i))
      .data("이벤트 #" + i)
      .build());
}
```

## 대표 사용처

- **AI 응답 스트리밍** — ChatGPT, Claude의 "글자 단위로 나오는" 응답은 모두 SSE (OpenAI/Anthropic API의 `stream: true`)
- **실시간 알림** — 새 메시지, 주문 상태 변경
- **피드/주식 시세** (단순 조회형)
- **배치 작업 진행률** 표시
- **대시보드·차트** 실시간 업데이트

## 성능 및 확장성 고려사항

### 연결 수와 스택 선택

SSE는 **장기 연결**이므로 서버의 리소스 정책이 중요하다.

| 스택 | 동시 연결 수 | 원인 |
|------|-----------|------|
| Spring MVC + SseEmitter | ~100~500 | 스레드 기반 (스레드 풀 고갈) |
| Spring WebFlux | ~10,000~100,000 | 이벤트 루프 (Netty) |
| Node.js | ~100,000+ | 단일 스레드 + 비동기 |
| Go goroutine | ~1,000,000+ | 경량 스레드 |

**결론**: 수천 개 이상의 SSE 연결이 필요하면 **비동기 스택(WebFlux, Node.js, Go) 필수**.

### 메모리 관리

```
연결당 메모리:
- EventSource 객체: ~10KB
- 버퍼: ~64KB (기본)
- 1만 연결 = 750MB~1GB

해결책:
- 버퍼 크기 조정
- 유휴 연결 정리
- 이벤트 큐 관리 (메모리 누수 방지)
```

### 하트비트 전송 간격 튜닝

로드밸런서·프록시의 유휴 연결 타임아웃을 고려해 설정:

```
보통 60초 타임아웃 → 30초마다 하트비트 전송
: heartbeat\n\n  (콜론으로 시작하는 주석 라인)
```

## HTTP/2·HTTP/3 시대의 SSE

과거 SSE의 약점은 "HTTP/1.1에서 도메인당 동시 연결 6개 제한" 이었다. HTTP/2 멀티플렉싱 도입으로 거의 해소되면서 **SSE 재평가** 추세.

| HTTP 버전 | SSE 동시 연결 수 |
|-----------|-----------------|
| HTTP/1.1 | 브라우저당 도메인별 6개 |
| HTTP/2/3 | 사실상 제한 없음 (멀티플렉싱) |

## 한계와 실전 주의사항

### 프로토콜 한계

- **단방향** — 클라이언트가 보내려면 별도 HTTP 요청 필요
- **텍스트 전용** — 바이너리는 base64
- **일부 레거시 브라우저 미지원** (IE는 폴리필 필요)

### 인프라 구성의 어려움

**프록시 버퍼링** — Nginx, Apache 등 일부 프록시는 응답을 버퍼링해 이벤트가 즉시 클라이언트에 전달되지 않는다. 해결 방법:
- Nginx: `proxy_buffering off;`, `proxy_read_timeout 24h;` 설정
- Apache: `SSLSessionCacheTimeout` 및 버퍼링 비활성화
- 또는 `X-Accel-Buffering: no` 헤더로 프록시에 강제

**타임아웃** — ALB(Application Load Balancer), ELB 같은 로드밸런서는 유휴 연결을 일정 시간 후 끊는다(보통 60초). SSE는 장기 연결이므로 **주기적 하트비트(주석 라인)**를 전송해 연결을 유지해야 한다.

```
: heartbeat\n\n
```

**연결 수 관리** — SSE는 장기 연결을 열어두므로 서버의 스레드 또는 커넥션 풀이 부족해지면 새 연결을 받지 못한다. 전통 스레드 기반(MVC + SseEmitter)은 100~1000 동시 연결 정도가 한계. 수만 개 연결이 필요하면 **비동기 스택(WebFlux, Vert.x, Node.js 등) 필수**.

**재연결과 중복 방지** — 클라이언트가 끊겼을 때 `Last-Event-ID` 헤더로 재연결하면, 서버는 그 ID 이후의 이벤트를 다시 보내야 한다. 하지만 구현이 잘못되면 중복 전송(같은 이벤트 2회) 또는 누락이 생길 수 있다. 특히 여러 서버의 로드밸런싱 환경에서는 **이벤트 ID의 일관성을 보장하는 메커니즘**(예: 중앙 이벤트 로그)이 필요하다.

**인증** — 일반 HTTP와 동일하게 쿠키·JWT 토큰이 작동하지만, SSE는 초기 연결 후 **인증 정보 갱신이 어렵다**. 예를 들어 중간에 JWT 토큰이 만료되어도 서버는 모른다. 해결 방법은 서버가 주기적으로 인증을 검증하거나, 클라이언트가 재연결 시마다 새 인증을 포함시키는 것.

## 폴링·WebSocket과의 비교

| 방식 | 방향 | 지연 | 오버헤드 | 복잡도 |
|------|------|------|---------|--------|
| Polling | 단방향(요청) | 주기만큼 | 높음(매번 요청) | 낮음 |
| Long Polling | 단방향(요청) | 낮음 | 중간 | 중간 |
| **SSE** | **서버→클라 단방향** | **낮음** | **낮음** | **낮음** |
| **WebSocket** | **양방향** | 낮음 | 낮음 | 중간 |

자세한 비교는 [../SSE vs WebSocket 비교.md](../SSE-vs-WebSocket-비교.md) 참고.

## 실전 예제: 채팅방 알림 구현

### 서버 (Spring WebFlux)

```java
@RestController
@RequestMapping("/api/chat")
public class ChatController {
  private final Map<String, Sinks.Many<String>> subscribers = new ConcurrentHashMap<>();
  
  @GetMapping("/subscribe/{userId}")
  public Flux<ServerSentEvent<String>> subscribe(@PathVariable String userId) {
    Sinks.Many<String> sink = Sinks.many().unicast()
      .onBackpressureBuffer();
    subscribers.put(userId, sink);
    
    return sink.asFlux()
      .map(msg -> ServerSentEvent.builder()
        .data(msg)
        .build())
      .doFinally(sig -> subscribers.remove(userId));
  }
  
  @PostMapping("/send/{userId}")
  public Mono<Void> send(@PathVariable String userId, @RequestBody String message) {
    Sinks.Many<String> sink = subscribers.get(userId);
    if (sink != null) {
      sink.tryEmitNext("[" + LocalTime.now() + "] " + message);
    }
    return Mono.empty();
  }
}
```

### 클라이언트 (React)

```jsx
useEffect(() => {
  const eventSource = new EventSource(`/api/chat/subscribe/${userId}`);
  
  eventSource.onmessage = (event) => {
    setMessages(prev => [...prev, event.data]);
  };
  
  return () => eventSource.close();
}, [userId]);
```

## 관련 문서

- [../SSE vs WebSocket 비교.md](../SSE-vs-WebSocket-비교.md)
- [../WebSocket/WebSocket.md](../WebSocket/WebSocket.md)
- [../HTTP/HTTP.md](../HTTP/HTTP.md)
