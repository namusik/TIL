const POS = {
  listener: {x: 150, y: 250},
  broadcaster: {x: 1050, y: 250},
  event1: {x: 600, y: 150},
  event2: {x: 600, y: 250},
  event3: {x: 600, y: 350}
};

const SC = {
  normal: {
    name: "정상 흐름",
    desc: "클라이언트가 연결을 열고 서버가 3개 이벤트를 보낸다",
    init: {},
    async play() {
      // 요청 (GET 요청)
      say("청취자", "라디오 채널 신청", "GET /events");
      const req = el("g", {});
      el("text", {x: 0, y: 0, "font-size": "16px", "text-anchor": "middle"}, req, "📤");
      place(req, POS.listener);
      await tween(req, POS.listener, POS.broadcaster, 900);

      // 응답 헤더 (200 OK) - 한 번만
      say("방송국", "수락 (200 OK + text/event-stream)", "연결 수립");
      const res = el("g", {});
      el("text", {x: 0, y: 0, "font-size": "16px", "text-anchor": "middle"}, res, "✅");
      place(res, POS.broadcaster);
      await tween(res, POS.broadcaster, POS.listener, 900);

      // 신호선 초록색 (연결) - 점선 → 실선
      S.signalLine.setAttribute('stroke', '#4CAF50');
      S.signalLine.setAttribute('stroke-dasharray', '0');
      S.signalLine.setAttribute('opacity', '1');
      say("청취자", "연결 열음 (수신 대기)", "더 이상 요청 없음");
      await sleep(600);

      // 이벤트 1: 방송국 → 청취자
      say("방송국", "뉴스 1번 전송", "id: 1");
      const evt1 = el("g", {});
      el("text", {x: 0, y: 0, "font-size": "20px", fill: "#FF9800", "text-anchor": "middle"}, evt1, "📰");
      place(evt1, POS.broadcaster);
      await tween(evt1, POS.broadcaster, POS.listener, 1000);

      say("청취자", "뉴스 1번 받음 (id: 1)", "onmessage");
      await sleep(800);

      // 이벤트 2
      say("방송국", "뉴스 2번 전송", "id: 2");
      const evt2 = el("g", {});
      el("text", {x: 0, y: 0, "font-size": "20px", fill: "#FF9800", "text-anchor": "middle"}, evt2, "📰");
      place(evt2, POS.broadcaster);
      await tween(evt2, POS.broadcaster, POS.listener, 1000);

      say("청취자", "뉴스 2번 받음 (id: 2)", "onmessage");
      await sleep(800);

      // 이벤트 3
      say("방송국", "뉴스 3번 전송", "id: 3");
      const evt3 = el("g", {});
      el("text", {x: 0, y: 0, "font-size": "20px", fill: "#FF9800", "text-anchor": "middle"}, evt3, "📰");
      place(evt3, POS.broadcaster);
      await tween(evt3, POS.broadcaster, POS.listener, 1000);

      say("청취자", "뉴스 3번 받음 (id: 3)", "onmessage");
      await sleep(600);

      say("끝", "모든 뉴스 수신 완료", "연결 유지");
    }
  },

  disconnect: {
    name: "끊김 → 재연결",
    desc: "신호가 끊겼다가 자동 재연결",
    init: {},
    async play() {
      // 초기 연결
      say("청취자", "채널 신청", "GET /events");
      const req = el("g", {});
      el("text", {x: 0, y: 0, "font-size": "16px", "text-anchor": "middle"}, req, "📤");
      place(req, POS.listener);
      await tween(req, POS.listener, POS.broadcaster, 700);

      S.signalLine.setAttribute('stroke', '#4CAF50');
      S.signalLine.setAttribute('stroke-dasharray', '0');
      S.signalLine.setAttribute('opacity', '1');
      say("방송국", "수락 (200 OK)", "단방향 스트림 시작");
      await sleep(600);

      // 이벤트 1, 2 받기
      say("방송국", "뉴스 1번 전송", "id: 1");
      const evt1 = el("g", {});
      el("text", {x: 0, y: 0, "font-size": "20px", fill: "#FF9800", "text-anchor": "middle"}, evt1, "📰");
      place(evt1, POS.broadcaster);
      await tween(evt1, POS.broadcaster, POS.listener, 800);
      say("청취자", "받음", "onmessage");
      await sleep(600);

      say("방송국", "뉴스 2번 전송", "id: 2");
      const evt2 = el("g", {});
      el("text", {x: 0, y: 0, "font-size": "20px", fill: "#FF9800", "text-anchor": "middle"}, evt2, "📰");
      place(evt2, POS.broadcaster);
      await tween(evt2, POS.broadcaster, POS.listener, 800);
      say("청취자", "받음", "onmessage");
      await sleep(600);

      // 신호 끊김 (빨강)
      say("신호", "⚠️ 연결 끊김!", "HTTP 타임아웃");
      S.signalLine.setAttribute('stroke', '#E53935');
      S.signalLine.setAttribute('opacity', '0.3');
      await sleep(1000);

      // 재연결 시도
      say("청취자", "자동 재연결 시도", "3초 대기 후 GET /events");
      await sleep(1200);

      // 재연결 요청 보냄
      say("청취자", "재연결 요청 발송", "Last-Event-ID: 2 헤더 포함");
      const req2 = el("g", {});
      el("text", {x: 0, y: 0, "font-size": "16px", "text-anchor": "middle"}, req2, "📤");
      place(req2, POS.listener);
      await tween(req2, POS.listener, POS.broadcaster, 700);

      // 재연결 성공
      S.signalLine.setAttribute('stroke', '#4CAF50');
      S.signalLine.setAttribute('opacity', '1');
      say("방송국", "재연결 수락", "id: 3부터 전송 시작");
      await sleep(600);

      // 뉴스 3번 (id:2 다음)
      say("방송국", "뉴스 3번 전송", "id: 3");
      const evt3 = el("g", {});
      el("text", {x: 0, y: 0, "font-size": "20px", fill: "#FF9800", "text-anchor": "middle"}, evt3, "📰");
      place(evt3, POS.broadcaster);
      await tween(evt3, POS.broadcaster, POS.listener, 800);

      say("청취자", "뉴스 3번 받음", "누락 없음");
      await sleep(600);

      say("끝", "재연결로 데이터 보호됨", "Last-Event-ID 덕분");
    }
  },

  heartbeat: {
    name: "하트비트",
    desc: "타임아웃 방지 하트비트 전송",
    init: {},
    async play() {
      // 초기 연결
      say("청취자", "채널 신청", "GET /events");
      const req = el("g", {});
      el("text", {x: 0, y: 0, "font-size": "16px", "text-anchor": "middle"}, req, "📤");
      place(req, POS.listener);
      await tween(req, POS.listener, POS.broadcaster, 700);

      S.signalLine.setAttribute('stroke', '#4CAF50');
      S.signalLine.setAttribute('stroke-dasharray', '0');
      S.signalLine.setAttribute('opacity', '1');
      say("방송국", "수락 (200 OK)", "단방향 연결 수립");
      await sleep(600);

      say("방송국", "뉴스 1번 전송", "id: 1");
      const evt1 = el("g", {});
      el("text", {x: 0, y: 0, "font-size": "20px", fill: "#FF9800", "text-anchor": "middle"}, evt1, "📰");
      place(evt1, POS.broadcaster);
      await tween(evt1, POS.broadcaster, POS.listener, 800);
      say("청취자", "받음", "onmessage");
      await sleep(800);

      // 하트비트 1 (신호 깜빡임)
      say("방송국", "하트비트 전송", ": (comment line)");
      for(let i=0; i<3; i++){
        S.signalLine.setAttribute('opacity', '0.2');
        await sleep(100);
        S.signalLine.setAttribute('opacity', '1');
        await sleep(100);
      }

      say("청취자", "하트비트 감지 (무시)", "연결 유지됨");
      await sleep(800);

      // 하트비트 2
      say("방송국", "10초 뒤 하트비트 재전송", "타임아웃 방지");
      for(let i=0; i<2; i++){
        S.signalLine.setAttribute('opacity', '0.2');
        await sleep(100);
        S.signalLine.setAttribute('opacity', '1');
        await sleep(100);
      }

      say("청취자", "연결 살아있음", "하트비트 덕분");
      await sleep(800);

      // 뉴스 2번 (오래 후에)
      say("방송국", "뉴스 2번 전송", "id: 2");
      const evt2 = el("g", {});
      el("text", {x: 0, y: 0, "font-size": "20px", fill: "#FF9800", "text-anchor": "middle"}, evt2, "📰");
      place(evt2, POS.broadcaster);
      await tween(evt2, POS.broadcaster, POS.listener, 800);

      say("청취자", "뉴스 2번 받음", "계속 연결 대기 중");
      await sleep(600);

      say("끝", "하트비트로 연결 유지됨", "오래 기다려도 안 끊김");
    }
  }
};

function initState(init) {
  return { ...init };
}

function build() {
  stage.innerHTML = '';

  // 배경
  el("rect", {x: 50, y: 50, width: 250, height: 400, fill: "none", stroke: "#ddd", "stroke-width": 2, rx: 8}, stage);
  el("text", {x: 60, y: 70, "font-size": "12px", fill: "#999"}, stage, "클라이언트");

  el("rect", {x: 900, y: 50, width: 250, height: 400, fill: "none", stroke: "#ddd", "stroke-width": 2, rx: 8}, stage);
  el("text", {x: 910, y: 70, "font-size": "12px", fill: "#999"}, stage, "서버");

  // 청취자
  el("circle", {cx: POS.listener.x, cy: POS.listener.y, r: 35, fill: "#2196F3", opacity: 0.8}, stage);
  el("text", {x: POS.listener.x, y: POS.listener.y + 8, "text-anchor": "middle", "font-size": "26px"}, stage, "📻");

  // 방송국
  el("circle", {cx: POS.broadcaster.x, cy: POS.broadcaster.y, r: 35, fill: "#FF9800", opacity: 0.8}, stage);
  el("text", {x: POS.broadcaster.x, y: POS.broadcaster.y + 8, "text-anchor": "middle", "font-size": "26px"}, stage, "📡");

  // 신호선
  S.signalLine = el("line", {
    x1: POS.listener.x + 40, y1: POS.listener.y,
    x2: POS.broadcaster.x - 40, y2: POS.broadcaster.y,
    stroke: "#999", "stroke-width": 3, "stroke-dasharray": "5,5", opacity: "0.3"
  }, stage);

  el("text", {x: 600, y: 30, "text-anchor": "middle", "font-size": "11px", fill: "#999"}, stage, "HTTP keep-alive");
}
