// SmartFarm Lab 3.1 - Web App
// Must match the TOPIC_ROOT in the ESP32 sketch.
const MQTT_URL = "ws://broker.hivemq.com:8000/mqtt";
const TOPIC_ROOT = "smartfarm/kma3f92d71";
const TOPIC_STATUS = `${TOPIC_ROOT}/status`;
const TOPIC_CMD = `${TOPIC_ROOT}/cmd`;
const TOPIC_ONLINE = `${TOPIC_ROOT}/online`;
const TOPIC_EVENT = `${TOPIC_ROOT}/event`;

const $ = (id) => document.getElementById(id);
let client = null;
let connected = false;
let latestStatus = {};
let toastTimer = null;
const defaults = {soilLow:35, soilHigh:60, tempHigh:32, humLow:45, luxLow:200, luxHigh:20000, tankMin:20};

function toast(message) {
  const el = $("toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
}
function addEvent(message, time = new Date()) {
  const list = $("eventList");
  const empty = list.querySelector(".empty");
  if (empty) empty.remove();
  const row = document.createElement("div");
  row.className = "event-row";
  const msg = document.createElement("span");
  msg.textContent = message;
  const stamp = document.createElement("time");
  stamp.textContent = time.toLocaleTimeString("vi-VN");
  row.append(msg, stamp);
  list.prepend(row);
  while (list.children.length > 60) list.lastElementChild.remove();
}
function setConnection(isOnline, label) {
  connected = isOnline;
  $("connectionText").textContent = label;
  $("sideConnection").textContent = label;
  $("connectionPill").querySelector(".dot").classList.toggle("online", isOnline);
  $("sideDot").classList.toggle("online", isOnline);
}
function publishCommand(payload) {
  if (!client || !client.connected) {
    toast("Chưa kết nối MQTT. Không thể gửi lệnh.");
    return false;
  }
  client.publish(TOPIC_CMD, JSON.stringify(payload), {qos:0, retain:false}, (err) => {
    if (err) toast("Gửi lệnh thất bại: " + err.message);
  });
  return true;
}
function updateMetric(id, value, barId, percent, hintId, hint) {
  $(id).textContent = value;
  if (barId) $(barId).style.width = `${Math.max(0, Math.min(100, percent))}%`;
  if (hintId) $(hintId).textContent = hint;
}
function renderStatus(s) {
  latestStatus = s;
  if (s.temp !== undefined) updateMetric("temp", Number(s.temp).toFixed(1), "tempBar", Number(s.temp)/50*100, "tempHint", Number(s.temp)>=40 ? "Nhiệt độ nguy hiểm" : Number(s.temp)>32 ? "Nhiệt độ cao" : "Nhiệt độ ổn định");
  if (s.hum !== undefined) updateMetric("hum", Number(s.hum).toFixed(0), "humBar", s.hum, "humHint", Number(s.hum)<45 ? "Không khí khô" : "Độ ẩm phù hợp");
  if (s.soil !== undefined) updateMetric("soil", Number(s.soil).toFixed(1), "soilBar", s.soil, "soilHint", Number(s.soil)<(s.cfg?.soilLow ?? 35) ? "Đất đang khô" : "Độ ẩm đất tốt");
  if (s.lux !== undefined) updateMetric("lux", Math.round(s.lux).toLocaleString("vi-VN"), "luxBar", Math.min(100, Math.log10(Math.max(1,s.lux))/5*100), "luxHint", s.lux<200 ? "Ánh sáng yếu" : s.lux>20000 ? "Ánh sáng mạnh" : "Ánh sáng môi trường");
  if (s.tank !== undefined) updateMetric("tank", Number(s.tank).toFixed(1), "tankBar", s.tank, "tankHint", Number(s.tank)<(s.cfg?.tankMin ?? 20) ? "Mực nước thấp - bảo vệ bơm" : "Mực nước an toàn");
  if (s.dist !== undefined) updateMetric("dist", Number(s.dist).toFixed(1), "distBar", Math.max(0,100-s.dist/200*100));
  ["pump","fan","lamp","mist"].forEach(key => {
    if (s[key] === undefined) return;
    $(key).checked = !!s[key];
    const state = $(key+"State");
    state.textContent = s[key] ? "Đang hoạt động" : "Đang tắt";
    state.classList.toggle("on", !!s[key]);
  });
  if (s.mode) {
    $("autoMode").classList.toggle("selected", s.mode === "AUTO");
    $("manualMode").classList.toggle("selected", s.mode === "MANUAL");
  }
  if (s.roof !== undefined) {
    $("roofRange").value = s.roof;
    $("roofValue").textContent = `${s.roof}°`;
    $("roofVisual").style.width = `${Number(s.roof)/90*100}%`;
  }
  if (s.waterLeft !== undefined) $("wateringStatus").textContent = Number(s.waterLeft)>0 ? `Máy bơm đang tưới · Còn ${s.waterLeft} giây` : "Chưa có lịch tưới đang chạy";
  if (s.cfg) Object.keys(defaults).forEach(k => { if (s.cfg[k] !== undefined && document.activeElement !== $(k)) $(k).value = s.cfg[k]; });
  renderAlarms(Number(s.alarm || 0), !!s.muted);
}
function renderAlarms(flags, muted) {
  const messages = [];
  if (flags & 1) messages.push("Mực nước bể chứa thấp. Máy bơm đã bị khóa để tránh chạy khô.");
  if (flags & 2) messages.push("Nhiệt độ môi trường đang ở mức nguy hiểm.");
  if (flags & 4) messages.push("Không đọc được dữ liệu cảm biến DHT22.");
  $("alertBanner").classList.toggle("hidden", messages.length === 0);
  $("alertText").textContent = messages.join(" ");
  $("muteBtn").textContent = muted ? "Bật lại còi" : "Tắt còi";
}
function connectMqtt() {
  if (typeof mqtt === "undefined") {
    setConnection(false, "Không tải được MQTT.js");
    toast("Không tải được thư viện MQTT.js. Kiểm tra Internet.");
    return;
  }
  const clientId = "smartfarm-web-" + Math.random().toString(16).slice(2,10);
  client = mqtt.connect(MQTT_URL, {clientId, clean:true, connectTimeout:10000, reconnectPeriod:3000, keepalive:30});
  client.on("connect", () => {
    setConnection(true, "Đã kết nối MQTT");
    client.subscribe([TOPIC_STATUS, TOPIC_ONLINE, TOPIC_EVENT], {qos:0}, (err) => {
      if (err) toast("Không đăng ký được topic.");
      else {
        toast("Đã kết nối MQTT HiveMQ.");
        addEvent("Web App đã kết nối MQTT Broker");
        publishCommand({get:1});
      }
    });
  });
  client.on("reconnect", () => setConnection(false, "Đang kết nối lại..."));
  client.on("offline", () => setConnection(false, "Mất kết nối"));
  client.on("close", () => setConnection(false, "Đã ngắt kết nối"));
  client.on("error", (err) => { console.error("MQTT:", err); setConnection(false, "Lỗi kết nối MQTT"); });
  client.on("message", (topic, payload) => {
    const message = payload.toString();
    if (topic === TOPIC_STATUS) {
      try { renderStatus(JSON.parse(message)); } catch (e) { console.error("Status JSON lỗi:", e); }
    } else if (topic === TOPIC_ONLINE) {
      const online = message.trim() === "online";
      addEvent("ESP32 " + (online ? "đã trực tuyến" : "đã ngoại tuyến"));
    } else if (topic === TOPIC_EVENT) {
      addEvent(message);
    }
  });
}

["pump","fan","lamp","mist"].forEach(key => {
  $(key).addEventListener("change", e => {
    if (!connected) { e.target.checked = !e.target.checked; toast("Chưa kết nối MQTT."); return; }
    publishCommand({[key]:e.target.checked});
    toast(`Đã gửi lệnh ${key}: ${e.target.checked ? "ON" : "OFF"}`);
  });
});
$("autoMode").addEventListener("click", () => { if (publishCommand({mode:"auto"})) toast("Đã gửi yêu cầu chuyển sang AUTO."); });
$("manualMode").addEventListener("click", () => { if (publishCommand({mode:"manual"})) toast("Đã gửi yêu cầu chuyển sang MANUAL."); });
$("roofRange").addEventListener("input", e => {
  $("roofValue").textContent = `${e.target.value}°`;
  $("roofVisual").style.width = `${Number(e.target.value)/90*100}%`;
});
$("roofApply").addEventListener("click", () => {
  if (publishCommand({roof:Number($("roofRange").value)})) toast("Đã gửi lệnh điều khiển rèm.");
});
document.querySelectorAll("[data-sec]").forEach(btn => btn.addEventListener("click", () => $("waterSeconds").value = btn.dataset.sec));
$("startWater").addEventListener("click", () => {
  const seconds = Math.round(Number($("waterSeconds").value));
  if (!Number.isFinite(seconds) || seconds < 1 || seconds > 3600) return toast("Thời gian tưới phải từ 1 đến 3600 giây.");
  if (publishCommand({water:seconds})) toast(`Đã yêu cầu tưới trong ${seconds} giây.`);
});
$("cancelWater").addEventListener("click", () => {
  if (publishCommand({water:0})) toast("Đã gửi lệnh hủy tưới.");
});
$("muteBtn").addEventListener("click", () => {
  const next = !Boolean(latestStatus.muted);
  if (publishCommand({mute:next})) { latestStatus.muted = next; renderAlarms(Number(latestStatus.alarm||0), next); }
});
$("saveConfig").addEventListener("click", () => {
  const cfg = {};
  for (const key of Object.keys(defaults)) {
    const value = Number($(key).value);
    if (!Number.isFinite(value) || value < 0) return toast("Vui lòng nhập ngưỡng hợp lệ.");
    cfg[key] = value;
  }
  if (cfg.soilLow > 95 || cfg.soilHigh > 100 || cfg.tankMin > 90 || cfg.humLow > 100 || cfg.tempHigh > 80 || cfg.soilHigh <= cfg.soilLow) {
    return toast("Ngưỡng không hợp lệ. Độ ẩm đất tắt bơm phải lớn hơn ngưỡng bật bơm.");
  }
  if (publishCommand({cfg})) toast("Đã gửi cấu hình mới đến ESP32.");
});
$("resetConfig").addEventListener("click", () => {
  Object.entries(defaults).forEach(([k,v]) => $(k).value = v);
  toast("Đã đưa biểu mẫu về ngưỡng mặc định. Nhấn Lưu cấu hình để gửi ESP32.");
});
$("clearEvents").addEventListener("click", () => {
  $("eventList").innerHTML = '<div class="empty">Nhật ký đã được xóa.</div>';
});
function updateClock() {
  const now = new Date();
  $("clock").textContent = now.toLocaleTimeString("vi-VN");
  $("date").textContent = now.toLocaleDateString("vi-VN", {weekday:"short", day:"2-digit", month:"2-digit", year:"numeric"});
}
updateClock();
setInterval(updateClock, 1000);
connectMqtt();
