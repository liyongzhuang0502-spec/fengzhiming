"use strict";

const templeStops = [
  { name: "祈年殿", center: { latitude: 39.8812370758, longitude: 116.406603984 } },
  { name: "丹陛桥", center: { latitude: 39.878739261, longitude: 116.406758585 } },
  { name: "皇穹宇", center: { latitude: 39.8771362141, longitude: 116.406888352 } },
];
const requestedMode = new URLSearchParams(window.location.search).get("mode");
const southWalk = requestedMode === "south";
const fieldWalk = requestedMode === null || requestedMode === "field";
const southStops = [
  { name: "圜丘 · 天心石", center: { latitude: 39.87559, longitude: 116.40695 }, audio: "south-1.mp3" },
  { name: "皇穹宇", center: { latitude: 39.87667, longitude: 116.40692 }, audio: "south-2.mp3" },
];
const nearbyNames = ["起点", "第二站", "第三站"];
const radii = { nearby: 30, temple: 40 };
const maxAccuracy = 30;
const exitMargin = 12;
const maxPositionAge = 15000;
const ids = [
  "test-kind", "modes", "route-mode", "radius", "stop-name", "nearby-note",
  "temple-label", "temple-note", "start", "anchor", "stop", "status",
  "hint", "distance", "accuracy", "count", "result", "route-stops", "location-updates",
  "route-map", "map-title", "map-progress", "map-next", "map-distance", "map-preview",
  "preview-arrive", "map-caption", "walk-guidance",
  "field-settings", "field-position", "field-readings",
  "narration", "audio-status", "audio-test", "audio-retry", "audio-confirm", "audio-confirmation", "demo-mode",
];
const elements = Object.fromEntries(ids.map((id) => [id, document.getElementById(id)]));

let session;

let fieldPoints = [];
let applyConfirmedPoints;
const fieldStorageKey = "tiantan-field-points-v1";

function fieldStops() {
  return fieldPoints.map(({ stop, latitude, longitude, radius }) => ({
    ...stop,
    center: latitude.value && longitude.value && latitude.validity.valid && longitude.validity.valid
      ? { latitude: latitude.valueAsNumber, longitude: longitude.valueAsNumber } : null,
    radiusMeters: radius.valueAsNumber,
  }));
}

function saveFieldPoints() {
  const settings = Object.fromEntries(fieldPoints.map(({ stop, latitude, longitude, radius }) =>
    [stop.id, { latitude: latitude.value, longitude: longitude.value, radius: radius.value }]));
  try { localStorage.setItem(fieldStorageKey, JSON.stringify(settings)); } catch {}
}

function pointInput(labelText, value, min, max, step) {
  const label = document.createElement("label");
  label.textContent = labelText;
  const input = document.createElement("input");
  input.type = "number";
  input.inputMode = "decimal";
  input.min = min;
  input.max = max;
  input.step = step;
  input.value = value ?? "";
  input.required = true;
  label.append(input);
  return { label, input };
}

async function loadFieldPoints() {
  const response = await fetch("data/field-route.json", { cache: "no-cache" });
  if (!response.ok) throw new Error("无法读取三景点数据");
  const { stops } = await response.json();
  if (!Array.isArray(stops) || stops.length !== 3 ||
      new Set(stops.map((stop) => stop.id)).size !== 3 ||
      !stops.every((stop, index) => stop.id && stop.name && stop.audio && stop.order === index + 1)) {
    throw new Error("三景点数据不完整");
  }

  let saved;
  try { saved = JSON.parse(localStorage.getItem(fieldStorageKey)); } catch {}
  const caption = document.createElement("p");
  caption.className = "help";
  caption.textContent = "填入 WGS‑84 经纬度。可用下方按钮填入本轮提供的三个测试点；你的手动改动保存在本机，下次开始生效。";
  const settings = elements["field-settings"];
  settings.append(caption);
  applyConfirmedPoints = document.createElement("button");
  applyConfirmedPoints.type = "button";
  applyConfirmedPoints.textContent = "填入本轮确认的三点";
  applyConfirmedPoints.addEventListener("click", () => {
    if (session) return;
    fieldPoints.forEach(({ stop, latitude, longitude, radius }) => {
      latitude.value = stop.center?.latitude ?? "";
      longitude.value = stop.center?.longitude ?? "";
      radius.value = stop.radiusMeters;
    });
    saveFieldPoints();
    resetReadings();
    preview();
    showStatus("已填入本轮三个测试点", "核对参数后点「开始导览」。目标圈内会自动播放完整讲解，无需先出圈。");
  });
  settings.append(applyConfirmedPoints);
  fieldPoints = stops.map((stop) => {
    const stored = saved?.[stop.id];
    const fieldset = document.createElement("fieldset");
    const legend = document.createElement("legend");
    legend.textContent = stop.name;
    const inputs = document.createElement("div");
    inputs.className = "point-inputs";
    const latitude = pointInput("纬度", stored?.latitude ?? stop.center?.latitude, -90, 90, "any");
    const longitude = pointInput("经度", stored?.longitude ?? stop.center?.longitude, -180, 180, "any");
    const radius = pointInput("半径（米）", stored?.radius ?? stop.radiusMeters, 1, 120, 1);
    inputs.append(latitude.label, longitude.label, radius.label);
    fieldset.append(legend, inputs);
    settings.append(fieldset);
    return { stop, fieldset, latitude: latitude.input, longitude: longitude.input, radius: radius.input };
  });
  settings.addEventListener("change", () => {
    saveFieldPoints();
    resetReadings();
    preview();
    showStatus("等待开始", "修改后的点位会在下一轮生效。");
  });
}

function mapElement(tag, attributes = {}, text) {
  const element = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  if (text !== undefined) element.textContent = text;
  return element;
}

function renderRouteMap(stops) {
  const demo = Boolean(session?.demo);
  const arrived = stops.filter((stop) => stop.arrived || stop.result).length;
  const next = stops.findIndex((stop) => !stop.arrived && !stop.result);
  const places = fieldWalk ? [[104, 225], [244, 145], [104, 65]] :
    southWalk ? [[174, 225], [174, 80]] :
    stops.length === 1 ? [[174, 151]] : [[91, 71], [257, 157], [111, 255]];
  elements["map-title"].textContent = fieldWalk ? "天坛 · 三点实走" :
    southWalk ? "天坛 · 圜丘到皇穹宇" :
    selected("mode") === "temple" ? "天坛 · 中轴漫游" : "附近 · 我的路线";
  elements["map-progress"].textContent = "已到达 " + arrived + " / " + stops.length;
  elements["map-next"].textContent = next === -1 ? "本轮路线已走完" : "下一站 · " + stops[next].name;
  elements["map-distance"].hidden = demo || next === -1;
  elements["walk-guidance"].hidden = !southWalk || next !== 1;
  elements["map-caption"].textContent = demo ? "流程演示 · 模拟到达，真实播放测试语音；不使用手机定位。" :
    "路线示意 · 展示点位顺序，不代表实际方位、距离或可通行道路。";
  const svg = elements["route-map"];
  const layers = [mapElement("title", {}, "游览路线，已到达" + arrived + "站"),
    mapElement("rect", {width:348, height:320, rx:20, fill:"#edf0e6"}),
    mapElement("path", {d:"M-10 255 Q80 160 12 58 M155 -20 Q120 74 214 95 T360 110 M202 340 Q175 254 363 208", fill:"none", stroke:"#f9f6eb", "stroke-width":28, "stroke-linecap":"round"}),
    mapElement("ellipse", {cx:295,cy:45,rx:63,ry:31,fill:"#e1e8d6"}),
    mapElement("ellipse", {cx:49,cy:182,rx:55,ry:32,fill:"#e1e8d6"})];
  if (stops.length > 1) {
    const line = places.map((point) => point.join(",")).join(" ");
    layers.push(mapElement("polyline", {points:line,fill:"none",stroke:"#c8cdbd","stroke-width":5,"stroke-linecap":"round","stroke-linejoin":"round","stroke-dasharray":"6 9"}));
    if (arrived > 1) layers.push(mapElement("polyline", {points:places.slice(0,arrived).map((point) => point.join(",")).join(" "),fill:"none",stroke:"#a5aba1","stroke-width":5,"stroke-linecap":"round","stroke-linejoin":"round"}));
  }
  stops.forEach((stop, index) => {
    const [x, y] = places[index];
    const done = Boolean(stop.arrived || stop.result);
    const target = index === next;
    const group = mapElement("g", {"data-stop":index,"data-state":done ? "arrived" : target ? "next" : "pending"});
    if (target) group.append(mapElement("circle", {cx:x,cy:y,r:27,fill:"#285b4b",opacity:.1}));
    group.append(mapElement("circle", {cx:x,cy:y,r:18,fill:done ? "#979e94" : target ? "#285b4b" : "#fffcf5",stroke:done ? "#979e94" : target ? "#285b4b" : "#c1c7b7","stroke-width":2}),
      mapElement("text", {x,y:y+6,"text-anchor":"middle",fill:done || target ? "#fff" : "#66705d","font-size":17,"font-weight":700},done ? "✓" : index+1));
    const textY = y + 36;
    const width = Math.max(76, stop.name.length * 15 + 18);
    group.append(mapElement("rect", {x:x-width/2,y:textY-15,width,height:43,rx:9,fill:"#fffcf5",opacity:.96}),
      mapElement("text", {x,y:textY,"text-anchor":"middle",fill:done ? "#626a60" : "#285b4b","font-size":14,"font-weight":650},stop.name),
      mapElement("text", {x,y:textY+17,"text-anchor":"middle",fill:"#6c7167","font-size":11},done ? "已到达" : target ? "下一站" : "待到达"));
    layers.push(group);
  });
  svg.replaceChildren(...layers);
  elements["preview-arrive"].disabled = next === -1;
  elements["preview-arrive"].textContent = next === -1 ? "路线已到达终点" : (demo ? "模拟到达" : "预览到达") + stops[next].name;
}

function selected(name) {
  return document.querySelector('input[name="' + name + '"]:checked').value;
}

function makeStops() {
  if (fieldWalk) return fieldStops();
  if (southWalk) return southStops.map((place) => ({ ...place }));
  const route = selected("kind") === "route";
  const temple = selected("mode") === "temple";
  return templeStops.slice(0, route ? 3 : 1).map((place, index) => ({
    name: temple ? place.name : route ? nearbyNames[index] : "附近测试点",
    center: temple ? place.center : null,
    audio: route ? "route-" + (index + 1) + ".mp3" : "arrival.mp3",
  }));
}

function showStatus(status, hint) {
  elements.status.textContent = status;
  elements.hint.textContent = hint;
}

function metres(value) {
  return Math.round(value) + " 米";
}

function renderStops(stops, active = 0, playing = null) {
  renderRouteMap(stops);
  const list = elements["route-stops"];
  list.hidden = stops.length === 1;
  if (list.hidden) return;
  list.replaceChildren(...stops.map((stop, index) => {
    const item = document.createElement("li");
    if (index === active) item.setAttribute("aria-current", "step");
    const number = document.createElement("span");
    number.className = "number";
    number.textContent = index + 1;
    const text = document.createElement("div");
    const name = document.createElement("strong");
    name.textContent = stop.name;
    const state = document.createElement("small");
    if (fieldWalk) {
      const trigger = stop.arrived ? "已触发" : index === (session?.next ?? active) ? "等待触发" : "待轮到";
      const status = stop.playback || (stop.arrived ? "等待播放" : "待播放");
      const position = session?.position;
      const distance = stop.center && position ? distanceMetres(stop.center, position.coords) : null;
      const usable = session && isAccurate(position, session, Math.min(stop.radiusMeters, maxAccuracy));
      const range = Number.isFinite(stop.radiusMeters) ? metres(stop.radiusMeters) : "未设";
      const inside = distance === null ? (stop.center ? "等待定位" : "坐标待填写") :
        (usable ? "" : "定位精度不足或过期 · ") +
          (distance <= stop.radiusMeters ? "圈内" : "圈外") + " · 距点 " + metres(distance);
      state.textContent = inside + " · 半径 " + range + " · " + trigger + " · " + status;
      if (stop.heard) state.textContent += " · 已确认听到";
      if (stop.result) {
        const record = document.createElement("small");
        record.textContent = stop.result;
        text.append(name, state, record);
        item.append(number, text);
        return item;
      }
    } else if (stop.result) {
      const progress = stop.audioError ? "等待继续播放" : playing === index ? "已请求播放" : stop.finished ? "播放流程结束" : "讲解排队中";
      state.textContent = "已到达 · " + progress + (stop.heard ? " · 已确认听到 · " : " · 未确认听到 · ") + stop.result;
    } else {
      state.textContent = stop.center ? "待到达" : "待设点";
    }
    text.append(name, state);
    item.append(number, text);
    return item;
  }));
}

function showStop(run) {
  const index = run.playing ?? run.queue[0] ?? Math.min(run.next, run.stops.length - 1);
  const stop = run.stops[index];
  elements["stop-name"].textContent = stop ? stop.name : "本轮完成";
  renderStops(run.stops, index, run.playing);
}

function resetReadings() {
  elements.distance.textContent = "—";
  elements.accuracy.textContent = "—";
  elements.count.textContent = "0";
  elements.result.hidden = true;
  elements["map-distance"].textContent = "等待定位";
  elements["location-updates"].textContent = "定位更新：0 次 · 等待定位";
  elements["audio-confirmation"].textContent = "声音尚未由你确认";
  if (fieldWalk) elements["field-position"].textContent = "当前位置尚未获取";
}

function showLocationUpdates(run, stopped = false) {
  if (run.demo) {
    elements["location-updates"].textContent = stopped ? "流程演示已结束" : "流程演示 · 不使用真实定位";
    return;
  }
  const age = run.position ? Math.max(0, Math.floor((Date.now() - run.position.timestamp) / 1000)) : null;
  const detail = stopped ? "已停止定位" : run.locationError ? "定位中断，等待恢复" :
    age === null ? "等待定位" : age > maxPositionAge / 1000 ? age + " 秒未更新，请保持页面在前台" : "最近定位：" + age + " 秒前";
  elements["location-updates"].textContent = "定位更新：" + run.updates + " 次 · " + detail;
  if (fieldWalk) {
    const coords = run.position?.coords;
    elements["field-position"].textContent = coords ? "当前位置 · 纬度 " + coords.latitude.toFixed(6) +
      "，经度 " + coords.longitude.toFixed(6) + " · 定位时间 " +
      new Date(run.position.timestamp).toLocaleTimeString("zh-CN", { hour12: false }) : "当前位置尚未获取";
  }
}

function preview() {
  elements["map-preview"].hidden = true;
  const route = selected("kind") === "route";
  const stops = makeStops();
  elements["nearby-note"].textContent = route ? "依次在三个位置设点，再从第一站圈外出发" : "用你当前的位置设一个测试点";
  elements["temple-label"].textContent = route ? "在天坛试" : "在祈年殿试";
  elements["temple-note"].textContent = southWalk ? "圜丘（含天心石）→ 皇穹宇" :
    route ? "祈年殿 → 丹陛桥 → 皇穹宇，使用暂定点" : "用祈年门附近的暂定点";
  elements["stop-name"].textContent = stops[0].name;
  renderStops(stops);
}

function isAccurate(position, run, accuracyLimit = run.accuracyLimit) {
  return position && Date.now() - position.timestamp <= maxPositionAge &&
    Number.isFinite(position.coords.accuracy) && position.coords.accuracy <= accuracyLimit;
}

function showSetup(run, index, accurate) {
  const stop = run.stops[index];
  elements.anchor.hidden = false;
  elements.anchor.disabled = !accurate;
  elements.anchor.textContent = run.stops.length === 1 ? "把这里设为测试点" : "把这里设为" + stop.name;
  elements["stop-name"].textContent = stop.name;
  if (!accurate) {
    showStatus("正在等更准确的定位", "到开阔处稍等，精度达到 " + metres(run.accuracyLimit) + "以内即可设点。");
    return;
  }
  const hint = run.stops.length === 1
    ? "站在一个方便往返的位置，再点按钮设点。"
    : "走到你想设置的位置，再点按钮。相邻两站建议相隔约 " + metres(2 * run.radius + exitMargin) + "。";
  showStatus("请设置" + stop.name, hint);
}

function finishStop(run, stop) {
  if (session !== run) return;
  stop.finished = true;
  stop.playback = "已播完";
  stop.audioError = undefined;
  run.playing = null;
  showStop(run);
  playNextStop(run);
  evaluatePosition(run);
}

function playNextStop(run) {
  if (session !== run || run.playing !== null || !run.queue.length) return;
  const index = run.queue.shift();
  run.playing = index;
  playStop(run, index);
}

function playStop(run, index) {
  const stop = run.stops[index];
  run.lastAudio = index;
  stop.audioError = undefined;
  stop.playback = "正在加载";
  elements["audio-retry"].hidden = false;
  elements["audio-confirmation"].textContent = stop.heard ? "你已确认听到本站声音" : "本站声音尚未由你确认";
  playClip(stop.audio, {
    started: () => {
      if (session !== run) return;
      stop.audioStarted = true;
      stop.audioError = undefined;
      stop.playback = "播放中";
      showStop(run);
    },
    failed: (reason) => {
      if (session !== run) return;
      stop.audioError = reason;
      stop.playback = "播放失败，待重试";
      showStop(run);
    },
    paused: () => {
      if (session !== run) return;
      stop.playback = "已暂停";
      showStop(run);
    },
    finished: () => {
      if (session !== run) return;
      elements["audio-retry"].hidden = true;
      finishStop(run, stop);
    },
  });
  showStop(run);
}

function startStop(run, stop, distance, accuracy) {
  if (stop.arrived) return;
  stop.arrived = true;
  stop.result = run.demo ? "模拟到达，不含真实距离或定位精度。" :
    "触发时距该点 " + metres(distance) + "，定位精度 " + metres(accuracy) + "。";
  run.queue.push(run.next);
  run.next += 1;
  run.outside = false;
  elements.count.textContent = run.next;
  elements.result.textContent = stop.result;
  elements.result.hidden = run.stops.length > 1;
  showStop(run);
  playNextStop(run);
  showStatus("已到达" + stop.name, run.queue.length ? "上一段讲解结束后，自动播放本站。本轮每站只触发一次。" :
    "已请求播放测试讲解。请以实际听到声音为准；同一轮再次进圈不会重播。");
  if (!run.demo) evaluatePosition(run);
}

function evaluatePosition(run) {
  if (session !== run || document.hidden) return;
  if (run.demo) {
    renderRouteMap(run.stops);
    showStatus(run.next === run.stops.length ? "本轮点位已模拟到达" : "继续体验下一站",
      run.playing !== null || run.queue.length ? "讲解按顺序播放。下一站提前到达会排队，不会同时播放。" :
        run.next === run.stops.length ? "本轮演示完成，可查看灰色点位和听见声音的确认记录。" : "点击地图下方按钮模拟到达，无需手机定位。");
    return;
  }
  const position = run.position;
  const accurate = isAccurate(position, run);
  const unset = run.stops.findIndex((stop) => !stop.center);
  if (unset !== -1) {
    showSetup(run, unset, accurate);
    return;
  }

  // Distance always refers to the next destination, or the final completed stop.
  const displayStop = run.stops[Math.min(run.next, run.stops.length - 1)];
  const displayDistance = position ? distanceMetres(displayStop.center, position.coords) : null;
  elements.distance.textContent = displayDistance === null ? "—" : metres(displayDistance);
  const stop = run.stops[run.next];
  elements["map-distance"].textContent = stop && position ? "距下一站 " + metres(distanceMetres(stop.center, position.coords)) : "等待定位";
  if (fieldWalk) {
    showStop(run);
    evaluateFieldArrival(run, stop, position);
    return;
  }
  if (!stop) {
    if (run.playing === null) {
      showStatus(run.stops.length === 1 ? "本点已到达，继续定位" : "路线已到达终点，继续定位",
        accurate ? "距离和精度继续更新，本轮已到达的景点不会重复触发。点「结束」才停止定位。" :
          "本轮不会重播。正在等待更新、更准确的定位；点「结束」才停止定位。");
    } else showStatus("路线点位已全部到达", "讲解继续按顺序播放，已到达不代表已听到声音。");
    return;
  }
  const distance = position ? distanceMetres(stop.center, position.coords) : null;
  if (accurate && distance >= run.radius + exitMargin) run.outside = true;
  if (!accurate) {
    showStatus("正在等更准确的定位", "下一站是" + stop.name + "。精度达到 " + metres(run.accuracyLimit) + "以内后继续检测。");
    return;
  }
  const name = run.stops.length === 1 ? "测试点" : stop.name;
  if (!run.outside) {
    showStatus("先走到测试范围外", "走到距" + name + "至少 " + metres(run.radius + exitMargin) + "，再向该点走回来。");
    return;
  }
  if (distance > run.radius) {
    showStatus("已在范围外，等待进入", "向" + name + "走，进入 " + metres(run.radius) + " 范围后会自动播报。");
    return;
  }
  startStop(run, stop, distance, position.coords.accuracy);
}

function evaluateFieldArrival(run, stop, position) {
  if (!stop) {
    showStatus(run.playing === null ? "三段讲解已播完" : "三站已触发",
      run.playing === null ? "点「结束」停止定位，可查看本轮记录。" : "最后一段讲解正在处理，请查看播放器。");
    return;
  }
  const radius = stop.radiusMeters;
  const accuracyLimit = Math.min(radius, maxAccuracy);
  if (!isAccurate(position, run, accuracyLimit)) {
    showStatus("正在等更准确的定位", "下一站是" + stop.name + "。定位精度需在 " + metres(accuracyLimit) + "以内。");
    return;
  }
  const distance = distanceMetres(stop.center, position.coords);
  // First-round real POI testing: a fresh, usable position inside an unvisited
  // destination is enough, including when the visitor starts inside its fence.
  // Do not require an artificial exit/reentry trip before the first narration.
  if (distance > radius) {
    showStatus("等待进入" + stop.name + "围栏", "走进 " + metres(radius) + " 范围后触发。");
    return;
  }
  if (run.playing !== null) {
    showStatus("已进入" + stop.name + "围栏", "上一段播完时仍在圈内，才自动播放本站。");
    return;
  }
  startStop(run, stop, distance, position.coords.accuracy);
}

function updatePosition(run, position) {
  if (session !== run || document.hidden) return;
  run.position = position;
  run.locationError = false;
  run.updates += 1;
  elements.accuracy.textContent = metres(position.coords.accuracy);
  showLocationUpdates(run);
  evaluatePosition(run);
}

function end() {
  if (!session) return;
  if (session.watch !== undefined) navigator.geolocation.clearWatch(session.watch);
  clearInterval(session.readingsTimer);
  showLocationUpdates(session, true);
  stopPlayback();
  if (session.playing !== null) session.stops[session.playing].playback = "已停止";
  renderStops(session.stops, session.next);
  session = undefined;
  fieldPoints.forEach(({ fieldset }) => { fieldset.disabled = false; });
  if (applyConfirmedPoints) applyConfirmedPoints.disabled = false;
  elements["test-kind"].disabled = false;
  elements.modes.disabled = false;
  elements.start.hidden = false;
  elements.anchor.hidden = true;
  elements.anchor.disabled = true;
  elements.stop.hidden = true;
  elements["demo-mode"].disabled = false;
  elements["audio-test"].disabled = false;
  elements["audio-retry"].hidden = true;
  elements["audio-status"].textContent = "本轮已结束，声音已停止。";
  elements["map-preview"].hidden = true;
}

elements.start.addEventListener("click", () => {
  const demo = elements["demo-mode"].checked;
  if (!demo && (!window.isSecureContext || !navigator.geolocation)) {
    showStatus("当前页面无法定位", "请在系统浏览器打开 HTTPS 测试链接。");
    return;
  }
  if (fieldWalk) {
    if (!fieldPoints.length) return;
    if (!demo) {
      const invalid = fieldPoints.find(({ latitude, longitude, radius }) =>
        !latitude.validity.valid || !longitude.validity.valid || !radius.validity.valid);
      if (invalid) {
        showStatus("请填写" + invalid.stop.name + "的测试参数", "三个点均需有效的经纬度与半径。也可以先勾选「流程演示」试听。");
        invalid.fieldset.querySelector(":invalid")?.reportValidity();
        return;
      }
    }
    saveFieldPoints();
    fieldPoints.forEach(({ fieldset }) => { fieldset.disabled = true; });
    if (applyConfirmedPoints) applyConfirmedPoints.disabled = true;
  } else if (!elements.radius.reportValidity()) return;
  const radius = elements.radius.valueAsNumber;
  const run = {
    stops: makeStops(),
    radius,
    accuracyLimit: Math.min(radius, maxAccuracy),
    next: 0,
    outside: false,
    playing: null,
    updates: 0,
    queue: [],
    demo,
  };
  session = run;
  elements["map-preview"].hidden = !demo;
  elements["demo-mode"].disabled = true;
  elements["audio-test"].disabled = true;
  elements["test-kind"].disabled = true;
  elements.modes.disabled = true;
  elements.start.hidden = true;
  elements.stop.hidden = false;
  resetReadings();
  run.readingsTimer = setInterval(() => {
    if (session !== run || document.hidden) return;
    showLocationUpdates(run);
    if (fieldWalk && run.position && Date.now() - run.position.timestamp > maxPositionAge) evaluatePosition(run);
  }, 1000);
  showStop(run);
  // The first play call happens directly inside this user gesture. Every later
  // clip reuses this same element; failures leave the queue available to retry.
  playClip("ready.mp3");
  if (demo) {
    if (!fieldWalk) run.stops.forEach((stop, index) => { stop.center ||= templeStops[index].center; });
    elements["preview-arrive"].textContent = "模拟到达" + run.stops[0].name;
    elements["map-caption"].textContent = "流程演示 · 模拟到达，真实播放测试语音；不使用手机定位。";
    elements["location-updates"].textContent = "流程演示 · 不使用真实定位";
    clearInterval(run.readingsTimer);
    showStatus("导览已开始", "点地图下方的「模拟到达」按钮试听整段路线。");
    return;
  }
  showStatus("正在定位", "保持页面在前台，并等待定位更新。");
  try {
    run.watch = navigator.geolocation.watchPosition(
      (position) => updatePosition(run, position),
      (error) => {
        if (session !== run) return;
        run.position = undefined;
        run.locationError = true;
        elements.distance.textContent = "—";
        elements.accuracy.textContent = "—";
        elements["map-distance"].textContent = "定位暂不可用";
        showLocationUpdates(run);
        if (fieldWalk) showStop(run);
        elements.anchor.disabled = true;
        if (error.code === 1) {
          end();
          showStatus("定位权限未开启", "在手机的浏览器或系统设置里允许精确定位，再点开始。");
        } else if (run.playing === null) {
          showStatus("暂时取不到位置", "请在开阔处等待下一次定位。");
        }
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 }
    );
  } catch {
    if (session !== run) return;
    end();
    showStatus("定位启动失败", "请检查定位权限后重试；也可切换流程演示试听路线。");
  }
});

elements.anchor.addEventListener("click", () => {
  const run = session;
  const stop = run?.stops.find((item) => !item.center);
  if (!stop) return;
  if (!isAccurate(run.position, run)) {
    showStatus("正在等新的定位", "等定位更新后再设测试点。");
    return;
  }
  stop.center = run.position.coords;
  elements.anchor.hidden = true;
  showStop(run);
  evaluatePosition(run);
});

function changeSelection(event) {
  if (event.target.name === "mode") elements.radius.value = radii[selected("mode")];
  resetReadings();
  showStatus("等待开始", "开始后允许定位，步行时保持页面在前台。");
  preview();
}

elements.modes.addEventListener("change", changeSelection);
elements["test-kind"].addEventListener("change", changeSelection);
elements["preview-arrive"].addEventListener("click", () => {
  if (!session?.demo) return;
  const run = session;
  const stop = run.stops[run.next];
  if (!stop) return;
  startStop(run, stop, 0, 0);
  elements["map-distance"].hidden = true;
});
elements["audio-test"].addEventListener("click", () => {
  if (session) return;
  const clip = fieldWalk ? fieldPoints[0]?.stop.audio : "ready.mp3";
  if (clip) playClip(clip);
});
elements["audio-retry"].addEventListener("click", () => {
  if (session?.playing !== null && session?.playing !== undefined) playStop(session, session.playing);
});
elements["audio-confirm"].addEventListener("click", () => {
  const run = session;
  if (!run) {
    elements["audio-confirmation"].textContent = "你已确认听到试听声音";
    return;
  }
  const stop = run.stops[run.playing ?? run.lastAudio];
  if (!stop?.audioStarted) {
    elements["audio-confirmation"].textContent = "尚无已开始的本站音频，请先试听或播放讲解。";
    return;
  }
  stop.heard = true;
  elements["audio-confirmation"].textContent = "你已确认听到" + stop.name + "的声音";
  showStop(run);
});
elements.stop.addEventListener("click", () => {
  end();
  showStatus("本轮已结束", "可以截图记录结果，或点「开始测试」重新走一次。");
});
window.addEventListener("pagehide", end);

if (requestedMode === "route") {
  elements["route-mode"].checked = true;
}
if (southWalk) {
  document.title = "风物志 · 圜丘到皇穹宇";
  document.getElementById("intro-title").textContent = "圜丘 → 天心石 → 皇穹宇";
  document.getElementById("intro-hint").textContent = "从南门进园，在走近圜丘前点「开始导览」。";
  document.getElementById("intro-kicker").hidden = true;
  document.getElementById("nearby-option").hidden = true;
  document.getElementById("demo-hint").textContent = "想先试听，可勾选后模拟到达圜丘和皇穹宇。";
  document.getElementById("audio-edition").textContent = "合成语音 · 实走样稿";
  elements["route-stops"].setAttribute("aria-label", "两站触发记录");
  elements["test-kind"].hidden = true;
  elements["demo-mode"].checked = false;
  elements.radius.value = 30;
}
if (fieldWalk) {
  document.title = "风物志 · 天坛三景点实走测试";
  document.getElementById("intro-title").textContent = "圜丘 → 天心石 → 皇穹宇";
  document.getElementById("intro-hint").textContent = "填好三个景点，点「开始导览」。走进目标范围自动播放；开始时已在圈内也可触发。";
  document.getElementById("intro-kicker").hidden = true;
  document.getElementById("field-link").hidden = true;
  elements["map-title"].textContent = "天坛 · 三点实走";
  elements["map-next"].textContent = "正在加载点位";
  elements["stop-name"].textContent = "圜丘";
  document.getElementById("audio-edition").textContent = "三段景点完整讲解 · 首轮测试";
  document.getElementById("demo-hint").textContent = "勾选后用「模拟到达」依次试听，不使用定位。";
  document.getElementById("test-footer").textContent = "实测版 8 · 目标圈内首次自动播放完整讲解，无需先出圈。每站本轮一次，上一段结束后才播放下一段。请保持页面在前台。";
  elements.modes.hidden = true;
  elements["test-kind"].hidden = true;
  elements["demo-mode"].checked = false;
  elements["field-settings"].hidden = false;
  elements["field-position"].hidden = false;
  elements["field-readings"].open = true;
  elements.start.disabled = true;
  elements["audio-test"].disabled = true;
  loadFieldPoints().then(() => {
    elements.start.disabled = false;
    elements["audio-test"].disabled = false;
    elements["audio-test"].textContent = "试听圜丘完整讲解";
    showStatus("等待开始", "核对坐标和半径后开始；进入目标范围自动播放，已在圈内也可触发。无需先打开试听。");
    preview();
  }).catch(() => {
    elements["map-next"].textContent = "点位加载失败";
    showStatus("三景点数据加载失败", "请刷新页面重试。");
  });
} else {
  preview();
}
