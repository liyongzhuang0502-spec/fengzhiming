// Auditions work independently of route loading, GPS and saved bindings.
(() => {
  const player = document.getElementById('clip-player');
  const narration = document.getElementById('narration');
  const panel = document.getElementById('listen');
  const title = document.getElementById('listen-title');
  const status = document.getElementById('clip-status');
  const open = document.getElementById('open-clip');
  const choices = [...document.querySelectorAll('#clip-list a')];
  function showError(error) {
    status.textContent = error?.name === 'NotAllowedError'
      ? '请点试听播放器的播放键继续试听。'
      : '未能播放此文件，可点「单独打开这段 MP3」重试。';
  }
  function select({src,name,id}, reveal) {
    if (!narration.paused && !narration.ended) {
      if (reveal) panel.scrollIntoView({block:'center'});
      status.textContent = '导览讲解正在播放，请先暂停后试听。';
      return;
    }
    const url = new URL(src, document.baseURI).href;
    title.textContent = name;
    open.href = url;
    choices.forEach(link => link.toggleAttribute('aria-current', link.dataset.clip === id));
    if (player.src !== url) player.src = url;
    if (reveal) panel.scrollIntoView({block:'center'});
    status.textContent = '正在加载…';
    try {
      player.play().catch(error => {
        if (player.src === url && error.name !== 'AbortError') showError(error);
      });
    } catch(error) { showError(error); }
  }
  document.addEventListener('audition-clip',e=>select(e.detail,true));
  choices.forEach(link=>link.addEventListener('click',e=>{
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    select({src:link.href,name:link.textContent,id:link.dataset.clip},false);
  }));
  player.onplaying = () => { status.textContent = '正在试听'; };
  player.onpause = () => { if (!player.ended) status.textContent = '试听已暂停'; };
  player.onended = () => { status.textContent = '试听已结束'; };
  player.onerror = () => showError();
  narration.addEventListener('play',()=>player.pause());
  choices[0].setAttribute('aria-current','true');
})();
