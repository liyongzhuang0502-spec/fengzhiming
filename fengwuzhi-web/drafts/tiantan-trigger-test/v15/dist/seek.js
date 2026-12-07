for (const player of document.querySelectorAll('audio')) {
  const label = document.createElement('label');
  const slider = document.createElement('input');
  const timestamp = document.createElement('span');
  slider.type = 'range';
  slider.min = 0;
  slider.step = 'any';
  slider.setAttribute('aria-label', '点击或拖动选择播放位置');
  label.className = 'seek-control';
  label.append('点击或拖动跳转 ', timestamp, slider);
  player.after(label);
  const clock = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
  function sync() {
    label.hidden = !Number.isFinite(player.duration) || player.duration <= 0;
    if (label.hidden) return;
    slider.max = player.duration;
    slider.value = player.currentTime;
    timestamp.textContent = clock(player.currentTime) + ' / ' + clock(player.duration);
    slider.setAttribute('aria-valuetext', timestamp.textContent);
  }
  slider.addEventListener('input', () => {
    if (Number.isFinite(player.duration)) player.currentTime = Number(slider.value);
  });
  for (const name of ['emptied','durationchange','timeupdate','seeked']) player.addEventListener(name, sync);
  sync();
}
