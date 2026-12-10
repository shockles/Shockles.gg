// Convert a Sermon Doc: the one entry point the page and the tests use.
//
// convertSermonDoc(docxBytes, templateBytes?, { fileName, wordsPerSlide, seriesGraphic, seriesGraphicPlacements, seriesBackground,
//                  seriesGraphicScaling, seriesBackgroundScaling, design, order, removed }?)
// returns { name, slides, graphicPlaces, warnings, removed, pro, text, textLeavesOutPictures, fileNames }
// docxBytes, templateBytes: Uint8Array or ArrayBuffer. templateBytes is the Template .pro; without
//           it the Design's built-in Template is used (see presentation-writer/pro-file.js for which
//           of its slides is the Verse slide and which the Point slide).
// design:   the Design's name, one of DESIGNS.all (DESIGNS.default when not given). It changes only
//           the look and the file names, never the Slides, the graphic places or the Warnings.
// wordsPerSlide: the Words per Slide, a whole number (WORDS_PER_SLIDE.default when not given); the
//           page keeps it from WORDS_PER_SLIDE.min to WORDS_PER_SLIDE.max
// seriesGraphic: the Series graphic picture (its shape: see presentation-writer/pictures.js). Each
//           Series graphic Slide shows it with its Scaling (how: see presentation-writer/pro-file.js).
// seriesGraphicScaling, seriesBackgroundScaling: each picture's Scaling, one of SCALINGS.all
//           (SCALINGS.default when not given). Keeping the two the same is the page's business.
// seriesGraphicPlacements: the graphic place ids (from graphicPlaces) that get a Series graphic Slide;
//           ids that aren't places in this doc are ignored, and a repeated id makes one Slide.
//           Without a seriesGraphic they make no Slides.
// order:    the ids of Points and Verses (each text Slide's id) in the order wanted (how it is read:
//           see slide-maker/edits.js). Without it, doc order.
// removed:  the ids of the Points and Verses to leave out. Called without order and removed, the
//           Presentation is in doc order; with them, everything in the result follows the edits.
// fileName: the dropped file's name, which names the Presentation (Google Docs names downloads
//           after the doc); without it, or when it is generic ("document"), the first line does
// seriesBackground: the Series background picture (its shape: see presentation-writer/pictures.js).
//           Every Verse and Point Slide plays it on ProPresenter's Media layer (see pro-file.js).
// name:     the Presentation's name (see presentationName in slide-maker/index.js)
// slides:   the Slides in the edited order, Series graphic Slides among them (their shape: see slide-maker/slides.js)
// graphicPlaces: every place a Series graphic can go (their shape: see slide-maker/series-graphics.js)
// warnings: every Warning, as plain strings, except those whose Slides were all removed
// removed (in the result): the removed Points and Verses in doc order, with their Slides (the
//           shape: see slide-maker/index.js)
// pro:      the Presentation download (Uint8Array): the ProPresenter .pro, or, when a picture is
//           used, a .proBundle (its layout: see presentation-writer/presentation-download.js)
// text:     the plain-text backup for ProPresenter's text import: the text Slides only
// textLeavesOutPictures: true when a picture is used, which the plain-text backup can't hold
// fileNames: { pro, text }, the names to download them as ("Fire; Gospel.pro" or
//           "Fire; Gospel.proBundle", "Fire; Gospel.txt"), with the Design's name after the
//           Presentation's in any Design but the default ("Fire; Gospel Warehouse High.pro")
//
// WORDS_PER_SLIDE: { min, max, default }, the Words per Slide range the page offers and its starting value.
// SCALINGS: the Scalings the page offers, in ProPresenter's names, each with how it meets the screen
//           (its shape: see presentation-writer/pictures.js).
// DESIGNS: the Designs the page offers, with where each one's text box sits on the screen (its
//           shape: see presentation-writer/designs.js).
//
// pictureFormat(bytes) tells the page whether a picked file can be the Series graphic or Series
// background before it is used: 'png' or 'jpeg' by its first bytes, or null for anything else.

import { readSermonDoc } from './doc-reader.js';
import { makeSlides, WORDS_PER_SLIDE } from './slide-maker/index.js';
import {
  anyPictureUsed,
  bundledPictures,
  checkDesign,
  DESIGNS,
  downloadFileNames,
  presentationDownload,
  pictureFormat,
  SCALINGS,
  writeProFile,
  writeTextBackup,
} from './presentation-writer/index.js';

export { DESIGNS, pictureFormat, SCALINGS, WORDS_PER_SLIDE };

export function convertSermonDoc(
  docxBytes,
  templateBytes,
  {
    fileName,
    wordsPerSlide,
    seriesGraphic,
    seriesGraphicPlacements,
    seriesBackground,
    seriesGraphicScaling,
    seriesBackgroundScaling,
    design = DESIGNS.default,
    order,
    removed,
  } = {},
) {
  checkDesign(design);
  const paragraphs = readSermonDoc(docxBytes);
  // Without a Series graphic, placements make no Slides, so the page's Preview matches the download;
  // and without a Series graphic Slide, the picture isn't used, so it stays out of the .proBundle.
  const presentation = makeSlides(paragraphs, { fileName, wordsPerSlide, seriesGraphicPlacements: seriesGraphic ? seriesGraphicPlacements : [], order, removed });
  const seriesGraphicUsed = presentation.slides.some((slide) => slide.kind === 'seriesGraphic');
  const pictures = bundledPictures({
    seriesGraphic: { picture: seriesGraphicUsed ? seriesGraphic : null, scaling: seriesGraphicScaling },
    seriesBackground: { picture: seriesBackground, scaling: seriesBackgroundScaling },
  });
  const fileNames = downloadFileNames(presentation.name, design);
  const download = presentationDownload(fileNames, writeProFile(presentation, { templateBytes, design, pictures }), pictures);
  return {
    ...presentation,
    pro: download.bytes,
    text: writeTextBackup(presentation),
    textLeavesOutPictures: anyPictureUsed(pictures),
    fileNames: { pro: download.fileName, text: fileNames.text },
  };
}
