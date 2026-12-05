// Convert a Sermon Doc: the one entry point the page and the tests use.
//
// convertSermonDoc(docxBytes, templateBytes?, { fileName, wordsPerSlide, seriesGraphic, seriesGraphicPlacements, seriesBackground }?)
// returns { name, slides, graphicPlaces, warnings, pro, text, textLeavesOutPictures, fileNames }
// docxBytes, templateBytes: Uint8Array or ArrayBuffer. templateBytes is the Template .pro; without
//           it the built-in design is used (see presentation-writer/pro-file.js for which
//           Template slide is the Verse design and which the Point design).
// wordsPerSlide: the Words per Slide, a whole number (WORDS_PER_SLIDE.default when not given); the
//           page keeps it from WORDS_PER_SLIDE.min to WORDS_PER_SLIDE.max
// seriesGraphic: the Series graphic picture (its shape: see presentation-writer/pictures.js). Each
//           Series graphic Slide shows it filling the screen (how: see presentation-writer/pro-file.js).
// seriesGraphicPlacements: the graphic place ids (from graphicPlaces) that get a Series graphic Slide;
//           ids that aren't places in this doc are ignored, and a repeated id makes one Slide.
//           Without a seriesGraphic they make no Slides.
// fileName: the dropped file's name, which names the Presentation (Google Docs names downloads
//           after the doc); without it, or when it is generic ("document"), the first line does
// seriesBackground: the Series background picture (its shape: see presentation-writer/pictures.js).
//           Every Verse and Point Slide plays it on ProPresenter's Media layer (see pro-file.js).
// name:     the Presentation's name (see presentationName in slide-maker/index.js)
// slides:   the Slides in doc order, Series graphic Slides among them (their shape: see slide-maker/slides.js)
// graphicPlaces: every place a Series graphic can go (their shape: see slide-maker/series-graphics.js)
// warnings: every Warning, as plain strings
// pro:      the Presentation download (Uint8Array): the ProPresenter .pro, or, when a picture is
//           used, a .proBundle (its layout: see presentation-writer/presentation-download.js)
// text:     the plain-text backup for ProPresenter's text import: the text Slides only
// textLeavesOutPictures: true when a picture is used, which the plain-text backup can't hold
// fileNames: { pro, text }, the names to download them as ("Fire; Gospel.pro" or
//           "Fire; Gospel.proBundle", "Fire; Gospel.txt")
//
// WORDS_PER_SLIDE: { min, max, default }, the Words per Slide range the page offers and its starting value.
//
// pictureFormat(bytes) tells the page whether a picked file can be the Series graphic or Series
// background before it is used: 'png' or 'jpeg' by its first bytes, or null for anything else.

import { readSermonDoc } from './doc-reader.js';
import { makeSlides, WORDS_PER_SLIDE } from './slide-maker/index.js';
import {
  anyPictureUsed,
  bundledPictures,
  downloadFileNames,
  presentationDownload,
  pictureFormat,
  writeProFile,
  writeTextBackup,
} from './presentation-writer/index.js';

export { pictureFormat, WORDS_PER_SLIDE };

export function convertSermonDoc(docxBytes, templateBytes, { fileName, wordsPerSlide, seriesGraphic, seriesGraphicPlacements, seriesBackground } = {}) {
  const paragraphs = readSermonDoc(docxBytes);
  // Without a Series graphic, placements make no Slides, so the page's Preview matches the download;
  // and without a Series graphic Slide, the picture isn't used, so it stays out of the .proBundle.
  const presentation = makeSlides(paragraphs, { fileName, wordsPerSlide, seriesGraphicPlacements: seriesGraphic ? seriesGraphicPlacements : [] });
  const seriesGraphicUsed = presentation.slides.some((slide) => slide.kind === 'seriesGraphic');
  const pictures = bundledPictures({ seriesGraphic: seriesGraphicUsed ? seriesGraphic : null, seriesBackground });
  const download = presentationDownload(presentation.name, writeProFile(presentation, templateBytes, pictures), pictures);
  return {
    ...presentation,
    pro: download.bytes,
    text: writeTextBackup(presentation),
    textLeavesOutPictures: anyPictureUsed(pictures),
    fileNames: { pro: download.fileName, text: downloadFileNames(presentation.name).text },
  };
}
