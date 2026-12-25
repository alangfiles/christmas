const $ = (selector) => document.querySelector(selector);
const audio = $('#audio');
const mostPlayedIds = new Set([
  '0JuapdXV2a8-7',
  'Co2_NKg_usI-1',
  'Co2_NKg_usI-6',
  'IcoUbiOtTfw-2',
  'IcoUbiOtTfw-3',
  'IcoUbiOtTfw-6',
  '-GOXinXX40A-4',
  'ZrlL12DqWaE-1',
  'ojIqaM2rMhs-1',
  'ojIqaM2rMhs-2',
  'ojIqaM2rMhs-3',
  'ojIqaM2rMhs-4',
  '_WdyeDXwsTI-1',
  '_WdyeDXwsTI-4',
  'hN7ycOspCcI-2',
  'xklpBaW0Gk4-1',
]);
let catalog = [];
let queue = [];
let current = null;
let history = [];
let randomPlay = false;
let randomScope = 'filtered';
let randomRemaining = [];

function storageGet(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
  catch { return fallback; }
}
function save() {
  try {
    localStorage.setItem('christmas-queue', JSON.stringify(queue));
    localStorage.setItem('christmas-current', JSON.stringify(current));
  } catch {
    showMessage('Your browser could not save the queue. Playback still works.');
  }
}
function showMessage(message) {
  $('#message').textContent = message;
  $('#message').hidden = !message;
}
function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return '0:00';
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
}
function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
function button(text, label, action, className = '') {
  const result = element('button', className, text);
  result.type = 'button';
  result.setAttribute('aria-label', label);
  result.addEventListener('click', action);
  return result;
}
function cover(track) {
  const img = document.createElement('img');
  img.src = track.cover;
  img.alt = '';
  img.loading = 'lazy';
  return img;
}
function singerText(track) {
  return track.singers.length ? track.singers.join(', ') : 'Singer not yet credited';
}
function trackById(id) { return catalog.find((track) => track.id === id); }
function filteredTracks() {
  const query = $('#search').value.toLowerCase().trim();
  const year = $('#year').value;
  const singer = $('#singer').value;
  return catalog.filter((track) =>
    (!year || String(track.year) === year) &&
    (!singer || track.singers.includes(singer)) &&
    [track.title, track.album, String(track.year), ...track.singers].join(' ').toLowerCase().includes(query));
}
function renderTracks() {
  const tracks = filteredTracks();
  $('#track-count').textContent = `${tracks.length} ${tracks.length === 1 ? 'track' : 'tracks'} in view`;
  const list = $('#tracks');
  list.replaceChildren();
  if (!tracks.length) list.append(element('p', 'muted', 'No tracks match your search.'));
  for (const track of tracks) {
    const row = element('div', 'track');
    const info = element('div', 'track-info');
    info.append(element('strong', '', track.title), element('span', '', `${singerText(track)} · ${track.year}${track.needsReview ? ' · Needs review' : ''}`));
    row.append(cover(track), info, element('span', 'track-time', formatTime(track.duration)),
      button('▶', `Play ${track.title}`, () => playTrack(track.id)),
      button('+ Queue', `Add ${track.title} to queue`, () => { queue.push(track.id); save(); renderQueue(); }, 'add'));
    list.append(row);
  }
}
function renderQueue() {
  const list = $('#queue');
  list.replaceChildren();
  $('#empty-queue').hidden = queue.length > 0;
  queue.forEach((id, index) => {
    const track = trackById(id);
    if (!track) return;
    const item = element('li', 'queue-item');
    const info = element('div');
    info.append(element('strong', '', track.title), element('span', '', singerText(track)));
    const move = (offset) => {
      const target = index + offset;
      if (target < 0 || target >= queue.length) return;
      [queue[index], queue[target]] = [queue[target], queue[index]];
      save(); renderQueue();
    };
    const up = button('↑', `Move ${track.title} up`, () => move(-1));
    const down = button('↓', `Move ${track.title} down`, () => move(1));
    up.disabled = index === 0;
    down.disabled = index === queue.length - 1;
    item.append(cover(track), info, up, down,
      button('×', `Remove ${track.title} from queue`, () => { queue.splice(index, 1); save(); renderQueue(); }));
    list.append(item);
  });
}
function startHeroSlideshow() {
  const albums = [...new Map(catalog.map(({ cover, album, year }) =>
    [cover, { cover, album, year }])).values()];
  if (!albums.length) return;

  const image = $('#hero-image');
  const caption = $('#hero-caption');
  let index = 0;
  const showNextAlbum = () => {
    const album = albums[index];
    image.src = album.cover;
    image.alt = `${album.album} album cover`;
    caption.textContent = `${album.album} · ${album.year}`;
    index = (index + 1) % albums.length;
  };
  showNextAlbum();
  if (albums.length > 1) window.setInterval(showNextAlbum, 5000);
}
function selectTrack(id) {
  const track = trackById(id);
  if (!track) return false;
  current = id;
  randomRemaining = randomRemaining.filter((remainingId) => remainingId !== id);
  audio.src = track.audio;
  $('#now-cover').src = track.cover;
  $('#now-cover').hidden = false;
  $('#now-title').textContent = track.title;
  $('#now-singer').textContent = `${singerText(track)} · ${track.year}`;
  $('#seek').disabled = false;
  save();
  return true;
}
async function playTrack(id, remember = true) {
  if (remember && current) history.push(current);
  if (!selectTrack(id)) return;
  try { await audio.play(); }
  catch (error) {
    showMessage(error.name === 'NotAllowedError'
      ? 'Your browser blocked autoplay. Press play to start the playlist.'
      : 'Playback could not start. Please try pressing play again.');
  }
}
function next() {
  let id;
  if (queue.length) {
    id = queue.shift();
    renderQueue();
  } else if (randomPlay) {
    if (!randomRemaining.length) {
      const tracks = randomScope === 'all' ? catalog
        : randomScope === 'most-played' ? catalog.filter((track) => mostPlayedIds.has(track.id))
        : filteredTracks();
      randomRemaining = tracks.map((track) => track.id);
    }
    if (!randomRemaining.length) {
      showMessage('No tracks match the current filters for random play.');
      return;
    }
    const choices = randomRemaining.length > 1 ? randomRemaining.filter((trackId) => trackId !== current) : randomRemaining;
    id = choices[Math.floor(Math.random() * choices.length)];
  } else {
    return;
  }
  playTrack(id);
}
function updatePlayback() {
  const playing = !audio.paused;
  $('#play').textContent = playing ? '❚❚' : '▶';
  $('#play').setAttribute('aria-label', playing ? 'Pause' : 'Play');
  $('#elapsed').textContent = formatTime(audio.currentTime);
  $('#duration').textContent = formatTime(audio.duration);
  $('#seek').value = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.currentTime / audio.duration * 1000 : 0;
}
async function init() {
  try {
    const response = await fetch('catalog.json');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    catalog = await response.json();
    if (!Array.isArray(catalog)) throw new Error('Invalid catalog');
  } catch (error) {
    $('#track-count').textContent = 'Collection unavailable';
    showMessage(`Could not load the music catalog: ${error.message}. Build the library and serve the site as described in the README.`);
    return;
  }
  startHeroSlideshow();
  const savedQueue = storageGet('christmas-queue', []);
  queue = Array.isArray(savedQueue) ? savedQueue.filter((id) => trackById(id)) : [];
  for (const year of [...new Set(catalog.map((t) => t.year))].sort((a, b) => b - a)) $('#year').add(new Option(year, year));
  for (const singer of [...new Set(catalog.flatMap((t) => t.singers))].sort((a, b) => a.localeCompare(b))) $('#singer').add(new Option(singer, singer));
  renderTracks(); renderQueue();
  const playlist = new URLSearchParams(window.location.search);
  if (playlist.has('playlist')) {
    const year = playlist.get('playlist');
    const tracks = catalog.filter((track) => String(track.year) === year);
    if (tracks.length) {
      $('#year').value = year;
      queue = tracks.slice(1).map((track) => track.id);
      renderTracks(); renderQueue();
      await playTrack(tracks[0].id, false);
      return;
    }
    showMessage('No playlist found for that year.');
  }
  const savedCurrent = storageGet('christmas-current', null);
  if (savedCurrent) selectTrack(savedCurrent);
}
function filtersChanged() {
  if (randomScope === 'filtered') randomRemaining = [];
  if ($('#message').textContent === 'No tracks match the current filters for random play.') showMessage('');
  renderTracks();
}
$('#search').addEventListener('input', filtersChanged);
$('#year').addEventListener('change', filtersChanged);
$('#singer').addEventListener('change', filtersChanged);
$('#clear-queue').addEventListener('click', () => { queue = []; save(); renderQueue(); });
$('#shuffle-all').addEventListener('click', () => {
  randomPlay = true;
  randomScope = 'all';
  randomRemaining = [];
  $('#random').setAttribute('aria-pressed', 'true');
  if ($('#message').textContent === 'No tracks match the current filters for random play.') showMessage('');
  if (audio.paused) next();
});
$('#most-played').addEventListener('click', () => {
  if (!catalog.some((track) => mostPlayedIds.has(track.id))) {
    showMessage('No Most Played songs are available in the catalog.');
    return;
  }
  queue = [];
  renderQueue();
  randomPlay = true;
  randomScope = 'most-played';
  randomRemaining = [];
  $('#random').setAttribute('aria-pressed', 'true');
  showMessage('');
  next();
});
$('#random').addEventListener('click', () => {
  randomPlay = !randomPlay;
  randomScope = 'filtered';
  randomRemaining = [];
  $('#random').setAttribute('aria-pressed', String(randomPlay));
  if ($('#message').textContent === 'No tracks match the current filters for random play.') showMessage('');
  if (randomPlay && audio.paused) next();
});
$('#play').addEventListener('click', async () => {
  if (!current) { next(); return; }
  if (!audio.paused) { audio.pause(); return; }
  try { await audio.play(); } catch { showMessage('Playback could not start. Please try again.'); }
});
$('#previous').addEventListener('click', () => {
  if (audio.currentTime > 3) { audio.currentTime = 0; return; }
  const previous = history.pop();
  if (previous) { if (current) queue.unshift(current); renderQueue(); playTrack(previous, false); }
});
$('#next').addEventListener('click', next);
$('#seek').addEventListener('input', (event) => {
  if (Number.isFinite(audio.duration)) audio.currentTime = Number(event.target.value) / 1000 * audio.duration;
});
$('#volume').addEventListener('input', (event) => { audio.volume = Number(event.target.value); });
for (const event of ['timeupdate', 'durationchange', 'play', 'pause']) audio.addEventListener(event, updatePlayback);
audio.addEventListener('play', () => {
  if ($('#message').textContent === 'Your browser blocked autoplay. Press play to start the playlist.') showMessage('');
});
audio.addEventListener('ended', next);
audio.addEventListener('error', () => showMessage('This audio file could not be loaded. Check that the library was built correctly.'));
init();
