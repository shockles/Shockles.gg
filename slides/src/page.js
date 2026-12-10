// Page: the drop area and file picker, the settings card (the Design, Words per Slide, the Series
// graphic and the Series background with their Scalings), the Preview with its graphic places, the
// Warnings and the two downloads.
// It shows what Convert a Sermon Doc returns and adds no rules of its own: it keeps the dropped
// Sermon Doc's bytes and converts again whenever a setting or a Series graphic placement changes.
//
// Remembered on this computer: the Design, the Words per Slide, the two Scalings and whether they
// are linked in localStorage, the two pictures in IndexedDB (too big for localStorage). While the
// Scalings are linked, choosing either sets both; linking them again sets the Series background's
// to the Series graphic's. Placements live only in memory and clear when a new Sermon Doc is dropped.
// When a Sermon Doc is dropped, or a Series graphic is picked where there was none, the placements
// become the graphic places the result marks automatic, as soon as both are there; the person
// preparing slides can then remove or add any.

import { convertSermonDoc, DESIGNS, pictureFormat, SCALINGS, WORDS_PER_SLIDE } from './convert-sermon-doc.js';

const DOWNLOAD_HELP = 'In Google Docs, choose File → Download → Microsoft Word (.docx), then drop that file here.';
const KIND_NAMES = { verse: 'Verse', point: 'Point', seriesGraphic: 'Series graphic' };
const PICTURE_NAMES = { seriesGraphic: 'Series graphic', seriesBackground: 'Series background' };
const WORDS_KEY = 'sermon-slides.words-per-slide';
const DESIGN_KEY = 'sermon-slides.design';
const SCALING_KEYS = { seriesGraphic: 'sermon-slides.series-graphic-scaling', seriesBackground: 'sermon-slides.series-background-scaling' };
const LINKED_KEY = 'sermon-slides.scalings-linked';
const DESIGN_NAMES = DESIGNS.all.map((choice) => choice.name);
const SCALING_NAMES = SCALINGS.all.map((scaling) => scaling.name);

const byId = (elementId) => document.getElementById(elementId);
const drop = byId('drop');
const fileInput = byId('file');
const wordsRange = byId('words-range');
const wordsNumber = byId('words-number');
const slideList = byId('slides');

let doc = null; // the dropped Sermon Doc: { bytes, fileName }
let wordsPerSlide = WORDS_PER_SLIDE.default; // until a remembered one is read below
let design = rememberedChoice(DESIGN_KEY, DESIGN_NAMES) ?? DESIGNS.default;
const scalings = Object.fromEntries(
  Object.entries(SCALING_KEYS).map(([role, key]) => [role, rememberedChoice(key, SCALING_NAMES) ?? SCALINGS.default]),
);
let scalingsLinked = rememberedChoice(LINKED_KEY, ['true', 'false']) !== 'false';
// In case one of them wasn't remembered, linked Scalings are made the same again.
if (scalingsLinked && scalings.seriesBackground !== scalings.seriesGraphic) {
  scalings.seriesBackground = scalings.seriesGraphic;
  remember(SCALING_KEYS.seriesBackground, scalings.seriesBackground);
}
const pictures = {}; // by role: the picture as Convert a Sermon Doc takes it, plus url, its thumbnail's object URL
let placements = new Set(); // graphic place ids with a Series graphic
let automaticPlacementsDue = false; // the next refresh with a Series graphic places the automatic ones (see above)
let downloadUrls = [];
let refreshQueued = false;

// ---------- The Sermon Doc ----------

fileInput.addEventListener('change', () => {
  if (fileInput.files.length) handleFiles(fileInput.files);
  fileInput.value = ''; // so choosing the same file again still fires 'change'
});

// Accept a drop anywhere on the page, so a near miss doesn't open the file in the browser.
document.addEventListener('dragover', (event) => {
  event.preventDefault();
  drop.classList.add('dragging');
});
document.addEventListener('dragleave', (event) => {
  if (!event.relatedTarget) drop.classList.remove('dragging');
});
document.addEventListener('drop', (event) => {
  event.preventDefault();
  drop.classList.remove('dragging');
  if (event.dataTransfer.files.length) handleFiles(event.dataTransfer.files);
});

async function handleFiles(files) {
  clearResult();
  if (files.length > 1) return showMessage('Drop one Sermon Doc at a time.');
  const file = files[0];
  if (!/\.docx$/i.test(file.name)) {
    return showMessage(`“${file.name}” isn't a Word file (.docx). ${DOWNLOAD_HELP}`);
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const sermonDoc = { bytes, fileName: file.name };
  try {
    convert(sermonDoc, new Set());
  } catch (error) {
    console.error(error);
    return showMessage(`“${file.name}” couldn't be read as a Word file; it may be damaged or not really a .docx. ${DOWNLOAD_HELP}`);
  }
  doc = sermonDoc;
  placements = new Set();
  automaticPlacementsDue = true;
  refresh();
}

function convert(sermonDoc, placed) {
  const picture = (role) => {
    if (!pictures[role]) return undefined;
    const { bytes, fileName, width, height } = pictures[role];
    return { bytes, fileName, width, height };
  };
  return convertSermonDoc(sermonDoc.bytes, undefined, {
    fileName: sermonDoc.fileName,
    wordsPerSlide,
    seriesGraphic: picture('seriesGraphic'),
    seriesBackground: picture('seriesBackground'),
    seriesGraphicPlacements: [...placed],
    seriesGraphicScaling: scalings.seriesGraphic,
    seriesBackgroundScaling: scalings.seriesBackground,
    design,
  });
}

// Converts the Sermon Doc again with the current settings, then puts the focus on the control
// named by focusKey (data-focus), since the Preview is drawn anew.
function refresh(focusKey) {
  if (!doc) return;
  let result;
  try {
    result = convert(doc, placements);
    if (automaticPlacementsDue && pictures.seriesGraphic) {
      const automatic = new Set(result.graphicPlaces.filter((place) => place.automatic).map((place) => place.id));
      result = convert(doc, automatic);
      placements = automatic;
      automaticPlacementsDue = false;
    }
  } catch (error) {
    console.error(error);
    return showMessage(`The Presentation couldn't be made with these settings: ${error.message}.`);
  }
  byId('message').hidden = true;
  showResult(result);
  if (focusKey) [...document.querySelectorAll('[data-focus]')].find((node) => node.dataset.focus === focusKey)?.focus();
}

// Many changes in one frame (dragging the slider) make one conversion.
function queueRefresh() {
  if (refreshQueued) return;
  refreshQueued = true;
  requestAnimationFrame(() => {
    refreshQueued = false;
    refresh();
  });
}

function showMessage(text) {
  byId('message-text').textContent = text;
  byId('message').hidden = false;
}

function clearResult() {
  doc = null;
  byId('message').hidden = true;
  byId('picture-message').hidden = true;
  byId('result').hidden = true;
  drop.classList.remove('compact');
  revokeDownloads();
}

function revokeDownloads() {
  for (const url of downloadUrls) URL.revokeObjectURL(url);
  downloadUrls = [];
}

// ---------- The result ----------

function showResult(result) {
  byId('name').textContent = result.name;

  revokeDownloads();
  const proName = result.fileNames.pro;
  setDownload(byId('download-pro'), new Blob([result.pro], { type: 'application/octet-stream' }), proName);
  byId('download-pro-label').textContent = `Download ${proName.slice(proName.lastIndexOf('.'))}`;
  setDownload(byId('download-text'), new Blob([result.text], { type: 'text/plain;charset=utf-8' }), result.fileNames.text);
  byId('backup-leaves-out').hidden = !result.textLeavesOutPictures;

  byId('warnings').hidden = result.warnings.length === 0;
  byId('warnings-title').textContent = count(result.warnings.length, 'Warning');
  byId('warnings-list').replaceChildren(...result.warnings.map((warning) => element('li', {}, warning)));

  byId('preview-title').textContent = `Preview: ${count(result.slides.length, 'Slide')} in ${design}`;
  slideList.replaceChildren(...previewItems(result));

  byId('result').hidden = false;
  drop.classList.add('compact'); // the drop area shrinks to a bar above the result
}

// The Slides, with an "add Series graphic here" control at each graphic place that has no Series
// graphic yet, once a Series graphic is picked.
function previewItems(result) {
  const addBefore = new Map(); // Slide index → the id of the empty graphic place before it
  for (const place of result.graphicPlaces) {
    if (!place.placed) addBefore.set(place.before, place.id);
  }
  const items = [];
  const total = result.slides.length;
  for (let index = 0; index <= total; index++) {
    if (pictures.seriesGraphic && addBefore.has(index)) items.push(graphicPlaceItem(addBefore.get(index), index, total));
    if (index < total) items.push(slideItem(result.slides[index], index));
  }
  return items;
}

function graphicPlaceItem(placeId, before, total) {
  const item = element('li', { class: 'graphic-place' });
  const where = before < total ? `before Slide ${before + 1}` : 'after the last Slide';
  const button = element('button', {
    type: 'button', class: 'add-graphic', 'data-place': placeId, 'data-action': 'add', 'data-focus': `add:${placeId}`,
    'aria-label': `Add the Series graphic ${where}`,
  });
  button.append(icon('icon-plus'), 'Add Series graphic here');
  item.append(button);
  return item;
}

function slideItem(slide, index) {
  const item = element('li', { class: `slide ${slide.kind}${slide.warnings.length ? ' has-warning' : ''}` });
  const meta = element('p', { class: 'slide-meta' });
  meta.append(element('span', { class: 'slide-kind' }, KIND_NAMES[slide.kind] ?? slide.kind), ` · Group: ${slide.group}`);
  item.append(element('span', { class: 'slide-number', 'aria-label': `Slide ${index + 1}` }, String(index + 1)), meta);
  if (slide.kind === 'seriesGraphic') {
    const body = element('div', { class: 'slide-graphic' });
    if (pictures.seriesGraphic) body.append(scaledPicture('seriesGraphic', ''));
    const remove = element('button', {
      type: 'button', class: 'button secondary small', 'data-place': slide.place, 'data-action': 'remove', 'data-focus': `remove:${slide.place}`,
      'aria-label': `Remove the Series graphic at Slide ${index + 1}`,
    });
    remove.append(icon('icon-xmark'), 'Remove');
    body.append(remove);
    item.append(body);
  }
  if (slide.text) item.append(element('p', { class: 'slide-text' }, slide.text));
  if (slide.reference) item.append(element('p', { class: 'slide-reference' }, `Reference: ${slide.reference}`));
  for (const warning of slide.warnings) item.append(element('p', { class: 'slide-warning' }, `Warning: ${warning}`));
  return item;
}

slideList.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-place]');
  if (!button) return;
  const placeId = button.dataset.place;
  if (button.dataset.action === 'add') {
    placements.add(placeId);
    refresh(`remove:${placeId}`);
  } else {
    placements.delete(placeId);
    refresh(`add:${placeId}`);
  }
});

function setDownload(link, blob, fileName) {
  const url = URL.createObjectURL(blob);
  downloadUrls.push(url);
  link.href = url;
  link.download = fileName;
}

// ---------- Words per Slide ----------

for (const input of [wordsRange, wordsNumber]) {
  input.min = String(WORDS_PER_SLIDE.min);
  input.max = String(WORDS_PER_SLIDE.max);
}
byId('words-min').textContent = String(WORDS_PER_SLIDE.min);
byId('words-max').textContent = String(WORDS_PER_SLIDE.max);
wordsPerSlide = wordsInRange(remembered(WORDS_KEY) ?? wordsPerSlide);
showWords();

wordsRange.addEventListener('input', () => setWords(wordsRange.value));
// While typing, a whole number in range counts straight away; anything else waits for 'change'
// (Enter or leaving the box), which brings it back into range.
wordsNumber.addEventListener('input', () => {
  if (wordsNumber.value !== '' && Number(wordsNumber.value) === wordsInRange(wordsNumber.value)) setWords(wordsNumber.value);
});
wordsNumber.addEventListener('change', () => setWords(wordsNumber.value));

function setWords(value) {
  wordsPerSlide = wordsInRange(value);
  showWords();
  remember(WORDS_KEY, wordsPerSlide);
  queueRefresh();
}

function showWords() {
  wordsRange.value = String(wordsPerSlide);
  wordsNumber.value = String(wordsPerSlide);
}

// A whole number within the Words per Slide range; anything that isn't a number keeps the current value.
function wordsInRange(value) {
  const number = Math.round(Number(value));
  if (value === '' || !Number.isFinite(number)) return wordsPerSlide;
  return Math.min(WORDS_PER_SLIDE.max, Math.max(WORDS_PER_SLIDE.min, number));
}

// ---------- The Design ----------

// A radio group: one Tab stop on the picked Design, the arrow keys move to and pick the next one.
const designButtons = byId('design-buttons');
designButtons.append(...DESIGNS.all.map(designButton));
showDesign();

function designButton({ name, textBox }) {
  const button = element('button', { type: 'button', role: 'radio', class: 'design-button', 'data-design': name });
  const screen = element('span', { class: 'design-screen', 'aria-hidden': 'true' });
  const box = element('span', { class: 'design-box' });
  const percent = (part, whole) => `${(part / whole) * 100}%`;
  Object.assign(box.style, {
    left: percent(textBox.x, DESIGNS.screen.width),
    top: percent(textBox.y, DESIGNS.screen.height),
    width: percent(textBox.width, DESIGNS.screen.width),
    height: percent(textBox.height, DESIGNS.screen.height),
  });
  screen.append(box);
  button.append(screen, element('span', { class: 'design-name' }, name));
  return button;
}

designButtons.addEventListener('click', (event) => {
  const button = event.target.closest('[data-design]');
  if (button) setDesign(button.dataset.design);
});
designButtons.addEventListener('keydown', (event) => {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
  if (!step) return;
  event.preventDefault();
  setDesign(DESIGN_NAMES[(DESIGN_NAMES.indexOf(design) + step + DESIGN_NAMES.length) % DESIGN_NAMES.length]);
  designButtons.querySelector('[aria-checked="true"]').focus();
});

function setDesign(name) {
  if (name === design) return;
  design = name;
  showDesign();
  remember(DESIGN_KEY, design);
  refresh();
}

function showDesign() {
  for (const button of designButtons.children) {
    const picked = button.dataset.design === design;
    button.setAttribute('aria-checked', String(picked));
    button.tabIndex = picked ? 0 : -1;
  }
}

// ---------- Remembering settings ----------

function remember(key, value) {
  try {
    localStorage.setItem(key, String(value));
  } catch (error) {
    console.warn(`Couldn't remember ${key}`, error);
  }
}

function remembered(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

// A remembered value that is still one of the choices, else null.
function rememberedChoice(key, choices) {
  const value = remembered(key);
  return choices.includes(value) ? value : null;
}

// ---------- The Series graphic and Series background ----------

const scalingLink = byId('scaling-link');

for (const setting of document.querySelectorAll('.picture-setting')) {
  const role = setting.dataset.role;
  const input = setting.querySelector('input[type=file]');
  input.addEventListener('change', () => {
    if (input.files.length) pickPicture(role, input.files[0]);
    input.value = '';
  });
  setting.addEventListener('click', (event) => {
    const action = event.target.closest('button[data-action]')?.dataset.action;
    if (action === 'choose') input.click();
    if (action === 'remove') removePicture(role);
  });
  setting.addEventListener('change', (event) => {
    if (event.target.matches('select[data-action="scaling"]')) setScaling(role, event.target.value);
  });
  showPicker(role);
}
loadRememberedPictures();

scalingLink.addEventListener('click', () => {
  scalingsLinked = !scalingsLinked;
  remember(LINKED_KEY, scalingsLinked);
  if (scalingsLinked) setScaling('seriesBackground', scalings.seriesGraphic);
  else showScalings();
});
showScalings();

// Sets a picture's Scaling, and the other's too while they are linked.
function setScaling(role, scaling) {
  for (const each of scalingsLinked ? Object.keys(scalings) : [role]) {
    scalings[each] = scaling;
    remember(SCALING_KEYS[each], scaling);
  }
  showScalings();
  refresh();
}

// Brings the Scaling selects, the pictures drawn with them and the link up to date.
function showScalings() {
  for (const select of document.querySelectorAll('select[data-action="scaling"]')) select.value = scalings[select.dataset.role];
  for (const frame of document.querySelectorAll('.thumbnail[data-role]')) frame.className = thumbnailClass(frame.dataset.role);
  scalingLink.hidden = Object.keys(pictures).length === 0; // nothing to link until a picture is picked
  scalingLink.setAttribute('aria-pressed', String(scalingsLinked));
  scalingLink.title = scalingsLinked
    ? 'Linked: one Scaling sets both. Click to give each picture its own.'
    : 'Unlinked: each picture has its own Scaling. Click to set the Series background’s to the Series graphic’s.';
  scalingLink.querySelector('use').setAttribute('href', scalingsLinked ? '#icon-link' : '#icon-link-off');
}

// The thumbnail's classes for a role's Scaling, from how the Scaling meets the screen and whether it
// is blurred (see .thumbnail in page.css).
function thumbnailClass(role) {
  const { fit, blurred } = SCALINGS.all.find((scaling) => scaling.name === scalings[role]);
  return `thumbnail ${fit}${blurred ? ' blurred' : ''}`;
}

// A picture drawn on a small screen with its role's Scaling (see .thumbnail in page.css): the
// picture, and behind it a blurred copy that shows only for Scale + Blur. alt: '' when decorative.
function scaledPicture(role, alt) {
  const frame = element('div', { class: thumbnailClass(role), 'data-role': role });
  if (alt) frame.setAttribute('role', 'img');
  if (alt) frame.setAttribute('aria-label', alt);
  frame.append(
    element('img', { class: 'blur-fill', src: pictures[role].url, alt: '' }),
    element('img', { src: pictures[role].url, alt: '' }),
  );
  return frame;
}

async function pickPicture(role, file) {
  byId('picture-message').hidden = true;
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!pictureFormat(bytes)) {
    return showPictureMessage(`“${file.name}” isn't a PNG or JPEG picture. Export the ${PICTURE_NAMES[role]} as PNG or JPEG, then choose that file.`);
  }
  let size;
  try {
    size = await pixelSize(bytes);
  } catch (error) {
    console.error(error);
    return showPictureMessage(`“${file.name}” couldn't be opened as a picture; it may be damaged. Choose another PNG or JPEG file.`);
  }
  if (role === 'seriesGraphic' && !pictures.seriesGraphic) automaticPlacementsDue = true;
  setPicture(role, { bytes, fileName: file.name, ...size });
  rememberPicture(role, { bytes: bytes.buffer, fileName: file.name, ...size });
  showPicker(role, 'choose');
  refresh();
}

function removePicture(role) {
  setPicture(role, null);
  if (role === 'seriesGraphic') placements = new Set();
  forgetPicture(role);
  showPicker(role, 'choose');
  refresh();
}

function setPicture(role, picture) {
  if (pictures[role]) URL.revokeObjectURL(pictures[role].url);
  if (!picture) return delete pictures[role];
  const url = URL.createObjectURL(new Blob([picture.bytes], { type: `image/${pictureFormat(picture.bytes)}` }));
  pictures[role] = { ...picture, url };
}

async function pixelSize(bytes) {
  const bitmap = await createImageBitmap(new Blob([bytes], { type: `image/${pictureFormat(bytes)}` }));
  const size = { width: bitmap.width, height: bitmap.height };
  bitmap.close();
  return size;
}

function showPictureMessage(text) {
  byId('picture-message-text').textContent = text;
  byId('picture-message').hidden = false;
}

// Draws the picker: a Choose button, or the picked picture's thumbnail with Change and Remove.
// focusAction names the button to focus afterwards ('choose' is the Choose or Change button).
function showPicker(role, focusAction) {
  const setting = document.querySelector(`.picture-setting[data-role="${role}"]`);
  const name = PICTURE_NAMES[role];
  const picture = pictures[role];
  const body = element('div', { class: 'picture-body' });
  const button = (action, iconId, text, label, kind = 'secondary') => {
    const node = element('button', { type: 'button', class: `button ${kind} small`, 'data-action': action, 'aria-label': label });
    node.append(icon(iconId), text);
    return node;
  };
  if (picture) {
    body.append(scaledPicture(role, `${name}: ${picture.fileName}`), element('div', { class: 'picture-details' }));
    const scalingChoice = element('label', { class: 'scaling-choice' }, 'Scaling');
    const select = element('select', { 'data-action': 'scaling', 'data-role': role, 'aria-label': `The ${name}'s Scaling` });
    select.append(...SCALING_NAMES.map((scaling) => element('option', { value: scaling }, scaling)));
    select.value = scalings[role];
    scalingChoice.append(select);
    body.lastChild.append(
      element('p', { class: 'picture-name' }, picture.fileName),
      element('p', { class: 'picture-size' }, `${picture.width} × ${picture.height} pixels`),
      scalingChoice,
      element('div', { class: 'picture-buttons' }),
    );
    body.querySelector('.picture-buttons').append(
      button('choose', 'icon-photo', 'Change', `Change the ${name}`),
      button('remove', 'icon-xmark', 'Remove', `Remove the ${name}`),
    );
  } else {
    body.append(button('choose', 'icon-photo', 'Choose picture…', `Choose the ${name}`));
  }
  setting.querySelector('.picture-body')?.remove();
  setting.append(body);
  showScalings();
  if (focusAction) body.querySelector(`[data-action="${focusAction}"]`).focus();
}

// IndexedDB keeps each picture as Convert a Sermon Doc takes it (see presentation-writer/pictures.js),
// its bytes as an ArrayBuffer, keyed by role.
// When it isn't available (some private windows) the pictures just aren't remembered.
function pictureStore(mode, use) {
  return new Promise((resolve, reject) => {
    const opening = indexedDB.open('sermon-slides', 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore('pictures');
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => {
      const db = opening.result;
      const transaction = db.transaction('pictures', mode);
      const request = use(transaction.objectStore('pictures'));
      transaction.oncomplete = () => {
        db.close();
        resolve(request.result);
      };
      transaction.onerror = () => reject(transaction.error);
    };
  });
}

async function loadRememberedPictures() {
  let changed = false;
  for (const role of Object.keys(PICTURE_NAMES)) {
    try {
      const stored = await pictureStore('readonly', (store) => store.get(role));
      if (!stored || pictures[role]) continue;
      const bytes = new Uint8Array(stored.bytes);
      if (!pictureFormat(bytes)) continue;
      setPicture(role, { ...stored, bytes });
      showPicker(role);
      changed = true;
    } catch (error) {
      console.warn(`Couldn't load the remembered ${PICTURE_NAMES[role]}`, error);
    }
  }
  if (changed) refresh();
}

function rememberPicture(role, stored) {
  pictureStore('readwrite', (store) => store.put(stored, role))
    .catch((error) => console.warn(`Couldn't remember the ${PICTURE_NAMES[role]}`, error));
}

function forgetPicture(role) {
  pictureStore('readwrite', (store) => store.delete(role))
    .catch((error) => console.warn(`Couldn't forget the ${PICTURE_NAMES[role]}`, error));
}

// ---------- Helpers ----------

function element(tag, attributes, text) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  if (text !== undefined) node.textContent = text;
  return node;
}

// One of the page's icons (the sprite in index.html); decorative, so hidden from screen readers.
function icon(iconId) {
  const holder = document.createElement('span');
  holder.innerHTML = `<svg aria-hidden="true"><use href="#${iconId}"/></svg>`;
  return holder.firstChild;
}

function count(amount, noun) {
  return `${amount} ${noun}${amount === 1 ? '' : 's'}`;
}
