/* One player per browser tab, shared with same-origin section views. */
(() => {
'use strict';
try {
  if (window.parent !== window && window.parent.ArtStudioPlayer?.owns(window)) {
    window.parent.ArtStudioPlayer.attachView(document);
    return;
  }
} catch (_) { /* Ordinary standalone page if embedded elsewhere. */ }
/*
  Музыкальный плеер ArtS13Studio.

  Все кнопки треков управляют одним сворачиваемым плеером. В режиме
  непрерывного прослушивания страницы меняются без пересоздания audio.

  ВАЖНО: порядок tracks должен совпадать с data-track-index карточек
  в music/index.html. Индексы начинаются с нуля.
*/

// Строим абсолютные пути относительно самого player.js, поэтому скрипт работает
// и на главной, и во вложенной папке music/.
const playerScript = document.currentScript;
const assetsBase = new URL("./", playerScript?.src ?? window.location.href);
// The persistent audio dock belongs to the page where the visitor first started listening.
if (!document.body.classList.contains("music-controls")) {
  const stylesheet = document.createElement("link");
  stylesheet.rel = "stylesheet";
  stylesheet.href = new URL("music-controls.css?v=20261208-alignment", assetsBase).href;
  document.head.append(stylesheet);
  document.body.classList.add("music-controls");
}
const controlIcon = (name) => new URL(`controls/${name}.svg`, assetsBase).href;
const transportIcon = (name) => controlIcon(`transport/${name}`);

// Единый каталог доступных аудиофайлов. Будущие треки без готового MP3 сюда не добавлять.
const tracks = [
  { title: "#Old Norse — Один народ", cover: "music/small/old-norse-odin-narod-player.webp?v=square", src: "audio/old-norse-odin-narod.mp3?v=square" },
  { title: "#Код ворона", cover: "music/small/kod-vorona-cover.webp", src: "audio/kod-vorona.mp3?v=20261110-info1" },
  { title: "До последнего света", cover: "music/small/do-poslednego-sveta-cover.webp", src: "audio/do-poslednego-sveta.mp3?v=20261110-info1" },
  { title: "С разных сторон", cover: "music/small/s-raznykh-storon-cover.webp", src: "audio/s-raznykh-storon.mp3?v=20261110-info1" },
  { title: "Море не делит", cover: "music/small/more-ne-delit-cover.webp", src: "audio/more-ne-delit.mp3?v=20261110-info1" },
  { title: "На плечах", cover: "music/small/na-plechakh-cover.webp", src: "audio/na-plechakh.mp3?v=20261110-info1" },
  { title: "Зверь в проводах", cover: "music/small/zver-v-provodakh-cover.webp", src: "audio/zver-v-provodakh.mp3?v=20261110-info1" },
  { title: "Мы ещё здесь", cover: "music/small/my-eshche-zdes-cover.webp", src: "audio/my-eshche-zdes.mp3?v=20261110-info1" },
  { title: "Пока горим", cover: "music/small/poka-gorim-cover.webp", src: "audio/poka-gorim.mp3" },
  { title: "Последний круг", cover: "music/small/posledniy-krug-cover.webp", src: "audio/posledniy-krug.mp3" },
  { title: "#Руна на частоте", cover: "music/small/runa-na-chastote-cover.webp", src: "audio/runa-na-chastote.mp3" },
  { title: "Разные голоса", cover: "music/small/raznye-golosa-cover.webp", src: "audio/raznye-golosa.mp3" },
  { title: "RE:GAME — Своя легенда", cover: "music/small/regame-svoya-legenda-cover.webp", src: "audio/regame-svoya-legenda.mp3" },
  { title: "Шествия", cover: "music/small/shestviya-cover.webp", src: "audio/shestviya.mp3" },
  { title: "Маска у цеха", cover: "music/small/maska-u-tsekha-cover.webp", src: "audio/maska-u-tsekha.mp3" },
  { title: "Пока помнят имена", cover: "music/small/poka-pomnyat-imena-cover.webp", src: "audio/poka-pomnyat-imena.mp3" },
  { title: "#Стражи порога", cover: "music/small/strazhi-poroga-cover.webp", src: "audio/strazhi-poroga.mp3" },
  { title: "#Лис, кицунэ и пука", cover: "music/small/lis-kitsune-i-puka-cover.webp", src: "audio/lis-kitsune-i-puka.mp3" },
  { title: "#Кузница трёх знаков", cover: "music/small/kuznitsa-trekh-znakov-cover.webp", src: "audio/kuznitsa-trekh-znakov.mp3" },
  { title: "#Old Norse — Своим богам я родня", cover: "music/small/old-norse-rodnya-cover.webp", src: "audio/old-norse-rodnya.mp3" },
];

// Одна общая панель, первоначально свёрнутая, на каждой странице сайта.
document.body.insertAdjacentHTML("beforeend", `
  <aside class="global-player" id="studio-player" aria-label="Музыкальный плеер" aria-hidden="true" inert>
    <div class="player-toolbar">
      <button type="button" data-player-continuous aria-pressed="false">Музыка на всём сайте</button>
      <span data-player-continuous-status>Включите, чтобы слушать при переходах</span>
      <button type="button" data-player-collapse>Свернуть плеер</button>
    </div>
    <div class="global-player-inner">
      <div class="global-player-track">
        <img data-player-cover src="" alt="" />
        <div><span data-player-status role="status" aria-live="polite">Готов к прослушиванию</span><strong data-player-title></strong></div>
      </div>
      <div class="global-player-transport">
        <button type="button" data-player-previous aria-label="Предыдущий трек" title="Предыдущий трек"><img class="global-player-control-icon" src="${transportIcon("previous")}" alt="" aria-hidden="true" /></button>
        <button class="global-player-main-button" type="button" data-player-toggle aria-label="Воспроизвести" title="Воспроизвести"><img class="global-player-control-icon" data-player-main-icon src="${transportIcon("play")}" alt="" aria-hidden="true" /></button>
        <button type="button" data-player-next aria-label="Следующий трек" title="Следующий трек"><img class="global-player-control-icon" src="${transportIcon("next")}" alt="" aria-hidden="true" /></button>
      </div>
      <div class="global-player-options">
        <div class="global-player-modes" role="group" aria-label="Режим воспроизведения">
          <button class="player-mode-button" type="button" data-player-mode="repeat-one" aria-label="Повторять один трек" aria-pressed="false" title="Повторять один трек"><span class="player-mode-icon" aria-hidden="true">↻</span><span class="player-mode-label">Один</span></button>
          <button class="player-mode-button is-active" type="button" data-player-mode="sequential" aria-label="Слушать все треки подряд" aria-pressed="true" title="Слушать всё подряд"><span class="player-mode-icon player-mode-icon-list" aria-hidden="true">≡</span><span class="player-mode-label">Подряд</span></button>
        </div>
        <div class="global-player-volume">
          <button type="button" data-player-mute aria-label="Выключить звук" title="Выключить звук"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3z"/><path data-player-volume-icon /></svg></button>
          <input data-player-volume type="range" min="0" max="100" step="1" value="100" aria-label="Громкость" />
          <output data-player-volume-value aria-live="polite">100%</output>
        </div>
      </div>
      <div class="global-player-progress">
        <span data-player-current>0:00</span>
        <input data-player-progress type="range" min="0" max="0" step="0.1" value="0" aria-label="Позиция воспроизведения" />
        <span data-player-duration>0:00</span>
      </div>
    </div>
    <audio data-global-audio preload="none"></audio>
  </aside>
  <button type="button" class="player-launcher" data-player-open aria-controls="studio-player" aria-expanded="false" aria-label="Открыть плеер" hidden><span>Плеер</span><small data-player-mini-title>13 AI the Dark</small></button>
`);

const audio = document.querySelector("[data-global-audio]");
const playerStatus = document.querySelector("[data-player-status]");
const cover = document.querySelector("[data-player-cover]");
const title = document.querySelector("[data-player-title]");
const toggle = document.querySelector("[data-player-toggle]");
const toggleIcon = document.querySelector("[data-player-main-icon]");
const previous = document.querySelector("[data-player-previous]");
const next = document.querySelector("[data-player-next]");
const progress = document.querySelector("[data-player-progress]");
const currentTime = document.querySelector("[data-player-current]");
const duration = document.querySelector("[data-player-duration]");
const modeButtons = document.querySelectorAll("[data-player-mode]");
const mute = document.querySelector("[data-player-mute]");
const volume = document.querySelector("[data-player-volume]");
const volumeIcon = document.querySelector("[data-player-volume-icon]");
const volumeValue = document.querySelector("[data-player-volume-value]");
let viewDocument = document;
const player = document.querySelector('.global-player');
const launcher = document.querySelector('[data-player-open]');
const continuousButton = document.querySelector('[data-player-continuous]');
let expanded = false, continuous = false, effectTimer, stopEffect, effectAudio;
const attached = new WeakSet();
const navigation = window.createMusicNavigation({ attachView, measure: measurePlayer });
window.ArtStudioPlayer = { attachView, owns: navigation.owns };

function measurePlayer() {
  const height = expanded ? Math.ceil(player.getBoundingClientRect().height) : 0;
  document.documentElement.style.setProperty('--player-height', height + 'px');
  document.documentElement.style.setProperty('--player-space', height + 'px');
  const launcherSpace = launcher.hidden ? 0 : Math.ceil(launcher.getBoundingClientRect().height) + 12;
  document.documentElement.style.setProperty('--player-launcher-space', launcherSpace + 'px');
  const frame = navigation.frame();
  if (frame) frame.style.height = 'calc(100dvh - ' + height + 'px)';
  if (viewDocument !== document) {
    viewDocument.documentElement.style.setProperty('--player-height', '0px');
    viewDocument.documentElement.style.setProperty('--player-launcher-space', launcherSpace + 'px');
  }
}
function stormTransition() {
  clearTimeout(effectTimer);stopEffect?.();document.querySelector('.player-snow')?.remove();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const canvas=document.createElement('canvas');canvas.className='player-snow';canvas.setAttribute('aria-hidden','true');
  canvas.style.height=Math.min(innerHeight*.6,player.getBoundingClientRect().height+90)+'px';
  document.body.append(canvas);stopEffect=window.ArtSnow?.start(canvas,{compact:true,duration:.8});
  effectTimer=setTimeout(()=>{stopEffect?.();canvas.remove();},850);
  // A short, quiet gust for the controls, never the full entrance soundtrack.
  const AudioContextClass=window.AudioContext||window.webkitAudioContext;
  if(!AudioContextClass)return;
  try {
    effectAudio?.close().catch(()=>{});
    const context=new AudioContextClass();effectAudio=context;
    const buffer=context.createBuffer(1,Math.ceil(context.sampleRate*.7),context.sampleRate);
    const data=buffer.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
    const source=context.createBufferSource();source.buffer=buffer;
    const filter=context.createBiquadFilter();filter.type='lowpass';filter.frequency.value=750;
    const gain=context.createGain();gain.gain.setValueAtTime(0,context.currentTime);
    gain.gain.linearRampToValueAtTime(.075,context.currentTime+.12);gain.gain.linearRampToValueAtTime(0,context.currentTime+.65);
    source.connect(filter);filter.connect(gain);gain.connect(context.destination);
    source.onended=()=>{context.close().catch(()=>{});if(effectAudio===context)effectAudio=null;};
    context.resume().catch(()=>{});source.start();source.stop(context.currentTime+.7);
  }catch(_){}
}
function setExpanded(value, animate=true) {
  if(expanded===value)return;
  expanded=value;if(animate)stormTransition();
  player.inert=!value;player.setAttribute('aria-hidden',String(!value));
  player.classList.toggle('is-expanded',value);launcher.hidden=value;
  launcher.setAttribute('aria-expanded',String(value));
  measurePlayer();
  if(!value)launcher.focus({preventScroll:true});
}
function attachView(doc) {
  viewDocument=doc;
  navigation.bindView(doc);
  if(!attached.has(doc)) {
    attached.add(doc);
    doc.addEventListener('click',event=>{
      const button=event.target.closest('[data-track-play], [data-home-release-play], [data-player-show]');
      if(button) {
        event.preventDefault();
        if(button.matches('[data-player-show]')){setExpanded(true);toggle.focus({preventScroll:true});return;}
        const index=button.matches('[data-home-release-play]')?0:Number(button.closest('[data-track-index]').dataset.trackIndex);
        if(index===currentIndex){if(audio.paused)playSelected();else audio.pause();}
        else selectTrack(index);
      }
      navigation.click(event,doc);
    });
  }
  updatePlayerState();measurePlayer();
}
launcher.addEventListener('click',()=>{setExpanded(true);toggle.focus({preventScroll:true});});
document.querySelector('[data-player-collapse]').addEventListener('click',()=>setExpanded(false));
continuousButton.addEventListener('click',()=>{
  continuous=!continuous;navigation.setEnabled(continuous);
  continuousButton.setAttribute('aria-pressed',String(continuous));
  document.querySelector('[data-player-continuous-status]').textContent=continuous?'Трек продолжится в любом разделе':'При переходе музыка остановится';
  if(continuous&&audio.paused)playSelected();
});
new ResizeObserver(measurePlayer).observe(player);
new ResizeObserver(measurePlayer).observe(launcher);
window.addEventListener('pagehide',()=>{stopEffect?.();effectAudio?.close().catch(()=>{});});

// Текущее состояние плеера.
let currentIndex = 0;
let playbackMode = "sequential";
let playerVolume = 1;
let lastAudibleVolume = 1;
let audioContext = null;
let audioSource = null;
let gainNode = null;
let selectionId = 0;

// На мобильных Safari HTMLMediaElement.volume работает только как 0 или 100%.
// GainNode даёт настоящее плавное изменение громкости во всех современных браузерах.
function ensureAudioGraph() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return false;

  try {
    if (!audioContext) {
      audioContext = new AudioContextClass();
      audioSource = audioContext.createMediaElementSource(audio);
      gainNode = audioContext.createGain();
      audioSource.connect(gainNode);
      gainNode.connect(audioContext.destination);
      gainNode.gain.value = playerVolume;
    }
    if (audioContext.state === "suspended") audioContext.resume().catch(() => {});
    return true;
  } catch {
    return false;
  }
}

function applyPlayerVolume(nextVolume) {
  playerVolume = Math.min(1, Math.max(0, Number(nextVolume) || 0));
  if (playerVolume > 0) lastAudibleVolume = playerVolume;

  if (ensureAudioGraph()) {
    audio.muted = false;
    audio.volume = 1;
    const now = audioContext.currentTime;
    gainNode.gain.cancelScheduledValues(now);
    gainNode.gain.setTargetAtTime(playerVolume, now, 0.015);
  } else {
    audio.volume = playerVolume;
    audio.muted = playerVolume === 0;
  }

  updateVolumeState();
}

function formatTime(value) {
  if (!Number.isFinite(value)) return "0:00";
  const minutes = Math.floor(value / 60);
  const seconds = String(Math.floor(value % 60)).padStart(2, "0");
  return `${minutes}:${seconds}`;
}

// Подсвечивает активную карточку и меняет её кнопку Слушать/Пауза.
function updateTrackCards() {
  viewDocument.querySelectorAll("[data-track-index]").forEach((card) => {
    const cardIndex = Number(card.dataset.trackIndex);
    const isCurrent = cardIndex === currentIndex;
    const isPlaying = isCurrent && !audio.paused;
    card.classList.toggle("is-current", isCurrent);
    card.classList.toggle("is-playing", isPlaying);
    const button = card.querySelector("[data-track-play]");
    if (!button) return;
    const label = isPlaying ? "Пауза" : "Слушать";
    button.innerHTML = `<img class="track-play-button-icon" src="${controlIcon(isPlaying ? "pause" : "play")}" alt="" aria-hidden="true" /><span class="track-play-button-label">${label}</span>`;
    const cardTrack = tracks[cardIndex];
    if (cardTrack) button.setAttribute("aria-label", `${label}: ${cardTrack.title}`);
  });
}

function updatePlayerState() {
  const homeButton=viewDocument.querySelector('[data-home-release-play]');
  if(homeButton){
    const playing=currentIndex===0&&!audio.paused;
    homeButton.innerHTML=`<img class="track-play-button-icon" src="${controlIcon(playing?'pause':'play')}" alt="" /><span>${playing?'Пауза':'Слушать'}</span>`;
    homeButton.setAttribute('aria-label',(playing?'Пауза':'Слушать')+': '+tracks[0].title);
  }
  launcher.classList.toggle('is-playing',!audio.paused);
  launcher.querySelector('span').textContent=audio.paused?'Плеер':'Играет';
  launcher.setAttribute('aria-label','Открыть плеер'+(!audio.paused?': '+tracks[currentIndex].title:''));
  document.querySelector('[data-player-mini-title]').textContent=tracks[currentIndex].title;
  const playing = !audio.paused;
  if ("mediaSession" in navigator) navigator.mediaSession.playbackState = playing ? "playing" : "paused";
  toggleIcon.src = transportIcon(playing ? "pause" : "play");
  toggle.setAttribute("aria-label", playing ? "Пауза" : "Воспроизвести");
  toggle.setAttribute("title", playing ? "Пауза" : "Воспроизвести");
  updateTrackCards();
}

function setStatus(text, isError = false) {
  playerStatus.textContent = text;
  playerStatus.classList.toggle('is-error', isError);
}

async function playSelected() {
  setExpanded(true);
  const requestId = selectionId;
  ensureAudioGraph();
  if (audio.error) audio.load();
  setStatus('Загрузка…');
  try {
    await audio.play();
  } catch (error) {
    // Смена трека или пауза отменяет старый play(): это не ошибка нового трека.
    if (requestId !== selectionId || error.name === 'AbortError') return;
    setStatus(error.name === 'NotAllowedError' ? 'Нажмите ▶ для запуска' : 'Не удалось загрузить. Нажмите ▶ ещё раз', true);
    updatePlayerState();
  }
}

function updatePosition() {
  const length = Number.isFinite(audio.duration) ? audio.duration : 0;
  progress.max = String(length);
  progress.disabled = length <= 0;
  progress.value = String(length ? Math.min(audio.currentTime, length) : 0);
  progress.style.setProperty('--played', (length ? Number(progress.value) / length * 100 : 0) + '%');
  currentTime.textContent = formatTime(audio.currentTime);
  duration.textContent = formatTime(length);
  progress.setAttribute('aria-valuetext', `${formatTime(audio.currentTime)} из ${formatTime(length)}`);
  if ('mediaSession' in navigator && navigator.mediaSession.setPositionState && length > 0) {
    try { navigator.mediaSession.setPositionState({ duration: length, playbackRate: audio.playbackRate, position: Math.min(length, audio.currentTime) }); } catch {}
  }
}

function seekTo(value) {
  if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;
  const target = Number(value);
  if (!Number.isFinite(target)) return;
  audio.currentTime = Math.min(audio.duration, Math.max(0, target));
  updatePosition();
}

// Ручные кнопки переключают по кругу. Подряд останавливается в конце списка.
function selectTrack(index, autoplay = true) {
  if (!Number.isInteger(index)) return;
  selectionId++;
  currentIndex = ((index % tracks.length) + tracks.length) % tracks.length;
  const track = tracks[currentIndex];
  audio.pause();
  audio.src = new URL(track.src, assetsBase).href;
  cover.src = new URL(track.cover, assetsBase).href;
  cover.alt = `Обложка: ${track.title}`;
  title.textContent = track.title;
  progress.value = '0';
  progress.max = '0';
  progress.disabled = true;
  currentTime.textContent = duration.textContent = '0:00';
  setStatus('Готов к прослушиванию');
  updatePlayerState();
  if ('mediaSession' in navigator && 'MediaMetadata' in window) {
    navigator.mediaSession.metadata = new MediaMetadata({ title: track.title, artist: '13 AI the Dark', album: currentIndex >= 13 ? '3 поколения' : currentIndex >= 1 && currentIndex <= 7 ? '#Dark Music' : 'Синглы', artwork: [{ src: cover.src }] });
    try { navigator.mediaSession.setPositionState?.(); } catch {}
  }
  if (autoplay) playSelected();
}

function setPlaybackMode(selectedMode) {
  if (selectedMode !== "repeat-one" && selectedMode !== "sequential") return;
  playbackMode = selectedMode;
  // Нативный loop надёжнее повторного запуска через событие ended.
  audio.loop = playbackMode === "repeat-one";
  modeButtons.forEach((button) => {
    const isActive = button.dataset.playerMode === playbackMode;
    button.classList.toggle("is-active", isActive);
    button.setAttribute("aria-pressed", String(isActive));
  });
}

function updateVolumeState() {
  const percent = Math.round(playerVolume * 100);
  volume.value = String(percent);
  volume.style.setProperty('--played', percent + '%');
  volumeValue.textContent = percent + "%";
  const nearWave = 'M15 9q2.5 3 0 6';
  const farWave = playerVolume < 0.5 ? '' : ' M18 6q5 6 0 12';
  volumeIcon.setAttribute('d', playerVolume === 0 ? 'M16 9l5 6m0-6-5 6' : nearWave + farWave);
  mute.setAttribute("aria-label", playerVolume === 0 ? "Включить звук" : "Выключить звук");
  mute.setAttribute("title", playerVolume === 0 ? "Включить звук" : "Выключить звук");
  mute.classList.toggle("is-muted", playerVolume === 0);
}

toggle.addEventListener("click", () => {
  ensureAudioGraph();
  if (audio.paused) playSelected();
  else audio.pause();
});
previous.addEventListener("click", () => {
  ensureAudioGraph();
  selectTrack(currentIndex - 1);
});
next.addEventListener("click", () => {
  ensureAudioGraph();
  selectTrack(currentIndex + 1);
});
modeButtons.forEach((button) => button.addEventListener("click", () => setPlaybackMode(button.dataset.playerMode)));

const handleVolumeInput = () => applyPlayerVolume(Number(volume.value) / 100);
volume.addEventListener("input", handleVolumeInput);
volume.addEventListener("change", handleVolumeInput);
mute.addEventListener("click", () => {
  applyPlayerVolume(playerVolume === 0 ? lastAudibleVolume : 0);
});

progress.addEventListener('input', () => seekTo(progress.value));
audio.addEventListener('play', updatePlayerState);
audio.addEventListener('playing', () => { setStatus('Сейчас играет'); updatePlayerState(); });
audio.addEventListener('pause', () => { if (!audio.error) setStatus('На паузе'); updatePlayerState(); });
audio.addEventListener('waiting', () => { if (!audio.paused) setStatus('Загрузка…'); });
audio.addEventListener('error', () => { setStatus('Не удалось загрузить. Нажмите ▶ ещё раз', true); updatePlayerState(); });
audio.addEventListener('volumechange', updateVolumeState);
audio.addEventListener('timeupdate', updatePosition);
audio.addEventListener('loadedmetadata', updatePosition);
audio.addEventListener('durationchange', updatePosition);
if ('mediaSession' in navigator) {
  const handlers = {
    play: playSelected, pause: () => audio.pause(),
    previoustrack: () => selectTrack(currentIndex - 1), nexttrack: () => selectTrack(currentIndex + 1),
    seekto: event => seekTo(event.seekTime),
    seekbackward: event => seekTo(audio.currentTime - (event.seekOffset || 10)),
    seekforward: event => seekTo(audio.currentTime + (event.seekOffset || 10))
  };
  Object.entries(handlers).forEach(([action, handler]) => { try { navigator.mediaSession.setActionHandler(action, handler); } catch {} });
}
// Поведение после окончания зависит от выбранного режима.
audio.addEventListener("ended", () => {
  if (playbackMode === "sequential" && currentIndex < tracks.length - 1) {
    selectTrack(currentIndex + 1);
    return;
  }
  setStatus("Плейлист завершён");
  updatePlayerState();
});

// Загружаем первый трек, но не запускаем его без действия пользователя.
setPlaybackMode("sequential");
updateVolumeState();
selectTrack(0, false);
attachView(document);
})();
