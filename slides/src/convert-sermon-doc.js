// Convert a Sermon Doc: the one entry point the page and the tests use.
//
// convertSermonDoc(docxBytes, templateBytes?, { fileName }?) returns
//   { name, slides, warnings, pro, text, fileNames }
// docxBytes, templateBytes: Uint8Array or ArrayBuffer. templateBytes is the Template .pro; without
//           it the plain built-in design is used (see presentation-writer/pro-file.js for which
//           Template slide is the Verse design and which the Point design).
// fileName: the dropped file's name, used for the Presentation's name when the doc's first line
//           isn't "Series; Message" but the file name is (Google Docs names downloads after the doc)
// name:     the Presentation's name (see presentationName in slide-maker/index.js)
// slides:   [{ kind: 'verse' | 'point', text, reference, group, warnings }], in doc order
// warnings: every Warning, as plain strings
// pro:      the ProPresenter .pro bytes (Uint8Array)
// text:     the plain-text backup for ProPresenter's text import
// fileNames: { pro, text }, the names to download them as ("Fire; Gospel.pro", "Fire; Gospel.txt")

import { readSermonDoc } from './doc-reader.js';
import { makeSlides } from './slide-maker/index.js';
import { downloadFileNames, writeProFile, writeTextBackup } from './presentation-writer/index.js';

export function convertSermonDoc(docxBytes, templateBytes, { fileName } = {}) {
  const paragraphs = readSermonDoc(docxBytes);
  const presentation = makeSlides(paragraphs, { fileName });
  return {
    ...presentation,
    pro: writeProFile(presentation, templateBytes),
    text: writeTextBackup(presentation),
    fileNames: downloadFileNames(presentation.name),
  };
}
