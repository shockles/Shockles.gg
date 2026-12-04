// Page: the drop area and file picker, the Preview, the Warnings and the two downloads.
// It shows what Convert a Sermon Doc returns and adds no rules of its own.

import { convertSermonDoc } from './convert-sermon-doc.js';

const DOWNLOAD_HELP = 'In Google Docs, choose File → Download → Microsoft Word (.docx), then drop that file here.';
const KIND_NAMES = { verse: 'Verse', point: 'Point' };

const byId = (elementId) => document.getElementById(elementId);
const drop = byId('drop');
const fileInput = byId('file');
let downloadUrls = [];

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
  let result;
  try {
    result = convertSermonDoc(new Uint8Array(await file.arrayBuffer()), undefined, { fileName: file.name });
  } catch (error) {
    console.error(error);
    return showMessage(`“${file.name}” couldn't be read as a Word file; it may be damaged or not really a .docx. ${DOWNLOAD_HELP}`);
  }
  showResult(result);
}

function showMessage(text) {
  byId('message-text').textContent = text;
  byId('message').hidden = false;
}

function clearResult() {
  byId('message').hidden = true;
  byId('result').hidden = true;
  drop.classList.remove('compact');
  for (const url of downloadUrls) URL.revokeObjectURL(url);
  downloadUrls = [];
}

function showResult(result) {
  byId('name').textContent = result.name;

  setDownload(byId('download-pro'), new Blob([result.pro], { type: 'application/octet-stream' }), result.fileNames.pro);
  setDownload(byId('download-text'), new Blob([result.text], { type: 'text/plain;charset=utf-8' }), result.fileNames.text);

  byId('warnings').hidden = result.warnings.length === 0;
  byId('warnings-title').textContent = count(result.warnings.length, 'Warning');
  byId('warnings-list').replaceChildren(...result.warnings.map((warning) => element('li', {}, warning)));

  byId('preview-title').textContent = `Preview: ${count(result.slides.length, 'Slide')}`;
  byId('slides').replaceChildren(...result.slides.map(slideItem));

  byId('result').hidden = false;
  drop.classList.add('compact'); // the drop area shrinks to a bar above the result
}

function slideItem(slide, index) {
  const item = element('li', { class: `slide ${slide.kind}${slide.warnings.length ? ' has-warning' : ''}` });
  const meta = element('p', { class: 'slide-meta' });
  meta.append(element('span', { class: 'slide-kind' }, KIND_NAMES[slide.kind] ?? slide.kind), ` · Group: ${slide.group}`);
  item.append(
    element('span', { class: 'slide-number', 'aria-label': `Slide ${index + 1}` }, String(index + 1)),
    meta,
    element('p', { class: 'slide-text' }, slide.text),
  );
  if (slide.reference) item.append(element('p', { class: 'slide-reference' }, `Reference: ${slide.reference}`));
  for (const warning of slide.warnings) item.append(element('p', { class: 'slide-warning' }, `Warning: ${warning}`));
  return item;
}

function setDownload(link, blob, fileName) {
  const url = URL.createObjectURL(blob);
  downloadUrls.push(url);
  link.href = url;
  link.download = fileName;
}

function element(tag, attributes, text) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  if (text !== undefined) node.textContent = text;
  return node;
}

function count(amount, noun) {
  return `${amount} ${noun}${amount === 1 ? '' : 's'}`;
}
