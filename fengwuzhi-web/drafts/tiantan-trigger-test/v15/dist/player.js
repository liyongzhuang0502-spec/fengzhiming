let mediaVersion = 0;
function distanceMetres(a, b) {
  const radians = Math.PI / 180;
  const lat = (b.latitude - a.latitude) * radians;
  const lon = (b.longitude - a.longitude) * radians;
  const arc = Math.sin(lat / 2) ** 2 +
    Math.cos(a.latitude * radians) * Math.cos(b.latitude * radians) * Math.sin(lon / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.min(1, Math.sqrt(arc)));
}

function stopPlayback() {
  mediaVersion += 1;
  const audio = elements.narration;
  audio.onloadedmetadata = audio.onended = audio.onplaying = audio.onerror = audio.ontimeupdate = audio.onpause = null;
  audio.pause();
  audio.removeAttribute("src");
  audio.load();
}

function playClip(name, { finished, started, failed, paused, offset = 0 } = {}) {
  stopPlayback();
  const version = mediaVersion;
  const audio = elements.narration;
  // Reuse one native media element. Safari can route it as media playback,
  // unlike an ambient Web Audio context that can be silent on iPhones.
  try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch {}
  const fail = (error) => {
    if (version !== mediaVersion) return;
    const reason = error?.name === "NotAllowedError" ? "浏览器阻止自动播放，请点播放器的播放按钮；当前讲解也可点「继续播放讲解」" :
      "音频未能播放，请检查网络后用播放器重试；当前讲解也可点「继续播放讲解」";
    elements["audio-status"].textContent = reason;
    failed?.(reason);
  };
  audio.onplaying = () => {
    if (version !== mediaVersion) return;
    elements["audio-status"].textContent = "播放器正在运行，请确认是否实际听到声音。";
    started?.();
  };
  audio.ontimeupdate = () => {
    if (version !== mediaVersion || audio.paused || audio.ended) return;
    const duration = Number.isFinite(audio.duration) ? " / " + Math.ceil(audio.duration) + " 秒" : " 秒";
    elements["audio-status"].textContent = "播放进度 " + Math.floor(audio.currentTime) + duration + " · 以实际听到为准";
  };
  audio.onpause = () => {
    if (version !== mediaVersion || audio.ended) return;
    elements["audio-status"].textContent = "播放已暂停，可使用播放器继续。";
    paused?.();
  };
  audio.onerror = () => fail();
  audio.onended = () => {
    if (version !== mediaVersion) return;
    elements["audio-status"].textContent = "播放流程结束 · 是否听到声音请另行确认";
    finished?.();
  };
  if (offset > 0) audio.onloadedmetadata = () => {
    if (version === mediaVersion) audio.currentTime = Math.min(offset, audio.duration || offset);
  };
  audio.src = name;
  audio.volume = 1;
  audio.muted = false;
  audio.load();
  elements["audio-status"].textContent = "正在载入测试语音…";
  try { audio.play()?.catch(fail); } catch (error) { fail(error); }
}

