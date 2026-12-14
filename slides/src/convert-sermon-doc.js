// Convert a Sermon Doc: the one entry point the page and the tests use.
//
// convertSermonDoc(docxBytes, templateBytes?, { fileName, wordsPerSlide, seriesGraphic, seriesGraphicPlacements, seriesBackground,
//                  seriesGraphicScaling, seriesBackgroundScaling, design, order, removed }?)
// returns { name, slides, screenTexts, groups, graphicPlaces, warnings, removed, pro, text, textLeavesOutPictures, fileNames }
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
// screenTexts: one string per Slide in slides, the text its text box shows on screen, as the .pro
//           has it: the Slide's text, with the Reference as its last line when the Template's Verse
//           slide has no Reference element (no built-in Design's has; with a Template that has one,
//           the Reference goes in that element instead), and '' for a Series graphic Slide (see
//           screenTexts in presentation-writer/pro-file.js). ISM Slides' tiles draw it.
// groups:   the Presentation's groups in order, as the .pro has them, each with the index of its
//           first Slide and how many it has (the shape: see presentationGroups in presentation-writer/groups.js)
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
// outlineMakesSlides(text) says whether a Sermon outline has anything to build: a Point or a Passage line
// (not when it is still the empty template).
// outlinePassages(text) lists the Passages of a Sermon outline (the Sermon item's description text)
// whose verses must be fetched, in order: [{ reference, translation, usfmPassageIds }]
// (what each holds: see slide-maker/sermon-outline.js).
// convertSermonOutline(outlineText, passageTexts, { seriesTitle, itemTitle, wordsPerSlide, seriesGraphic,
//                  seriesGraphicPlacements, seriesBackground, seriesGraphicScaling, seriesBackgroundScaling,
//                  design, order, removed }?)
// returns what convertSermonDoc returns, for a Sermon outline in place of a Sermon Doc, always in a
// built-in Design.
// passageTexts: an array, passageTexts[i] being the fetched text of outlinePassages(outlineText)[i]:
//           an array of the YouVersion Platform's HTML content, one string per usfmPassageIds entry
//           (null for one not fetched), or null for the whole Passage (see readSermonOutline in
//           slide-maker/sermon-outline.js)
// seriesTitle, itemTitle: the Plan's series and the Sermon item's title, which name the Presentation
//           with the outline's Message Title (see outlineName in slide-maker/index.js)
//
// WORDS_PER_SLIDE: { min, max, default }, the Words per Slide range the page offers and its starting value.
// SCALINGS: the Scalings the page offers, in ProPresenter's names, each with how it meets the screen
//           (its shape: see presentation-writer/pictures.js).
// DESIGNS: the Designs the page offers, with where each one's text box sits on the screen and how
//           its text looks (its shape: see presentation-writer/designs.js).
// GROUP_COLORS: the color of each kind of group in the .pro, Verses (Passages and Loose verses),
//           Points and Series graphics, so ISM Slides colors its Preview to match (the shape: see
//           presentation-writer/groups.js).
//
// REFUSED_DOC_MESSAGE: the message of the error convertSermonDoc throws for a Sermon Doc that is too
//           large or damaged to read (never half read), an Error named 'RefusedDocError' so ISM Slides
//           can tell it from other errors; ISM Slides gives it too for a file too large to read at all.
//
// pictureFormat(bytes) tells the page whether a picked file can be the Series graphic or Series
// background before it is used: 'png' or 'jpeg' by its first bytes, or null for anything else.
//
// moveInOrder({ docOrder, order, removed, id, gap | step }), removeFromOrder({ docOrder, order, removed, id })
// and restoreToOrder({ docOrder, order, removed, id }) say how moving, removing or restoring a Point
// or Verse in the Preview changes the edits the page keeps and passes back as order and removed;
// each returns the new { order, removed } (how: see slide-maker/edits.js). docOrder is the ids in
// doc order, as the Preview shows them before any edit.
//
// moveSelectionInOrder({ docOrder, order, removed, placements, selection, gap | step }) says how
// moving a selection of Points, Verses and Series graphics into a gap of ISM Slides' Preview, or one
// item earlier or later, changes the edits and the Series graphic placements; it returns the new
// { order, removed, placements } and the moved selection, its Series graphics under their new places.
// canDropSelection({ docOrder, order, removed, placements, selection, gap }) says whether that gap
// can take the selection, so the app draws no drop bar where the move would change nothing. The
// selection is { ids, placements }, and gap counts the Preview's Points, Verses and Series graphic
// Slides (all of it: see slide-maker/edits.js).

import { readSermonDoc, REFUSED_DOC_MESSAGE } from './doc-reader.js';
import {
  canDropSelection,
  makeOutlineSlides,
  makeSlides,
  moveInOrder,
  moveSelectionInOrder,
  outlineMakesSlides,
  outlinePassages,
  removeFromOrder,
  restoreToOrder,
  WORDS_PER_SLIDE,
} from './slide-maker/index.js';
import {
  anyPictureUsed,
  bundledPictures,
  checkDesign,
  DESIGNS,
  downloadFileNames,
  GROUP_COLORS,
  presentationDownload,
  pictureFormat,
  presentationGroups,
  SCALINGS,
  screenTexts,
  writeProFile,
  writeTextBackup,
} from './presentation-writer/index.js';

export {
  canDropSelection,
  DESIGNS,
  GROUP_COLORS,
  moveInOrder,
  moveSelectionInOrder,
  outlineMakesSlides,
  outlinePassages,
  pictureFormat,
  REFUSED_DOC_MESSAGE,
  removeFromOrder,
  restoreToOrder,
  SCALINGS,
  WORDS_PER_SLIDE,
};

export function convertSermonDoc(docxBytes, templateBytes, { fileName, wordsPerSlide, seriesGraphic, seriesGraphicPlacements, order, removed, ...pictures } = {}) {
  checkDesign(pictures.design ?? DESIGNS.default);
  const paragraphs = readSermonDoc(docxBytes);
  // Without a Series graphic, placements make no Slides, so the page's Preview matches the download.
  const presentation = makeSlides(paragraphs, { fileName, wordsPerSlide, seriesGraphicPlacements: seriesGraphic ? seriesGraphicPlacements : [], order, removed });
  return presentationResult(presentation, templateBytes, { seriesGraphic, ...pictures });
}

export function convertSermonOutline(outlineText, passageTexts, { seriesTitle, itemTitle, wordsPerSlide, seriesGraphic, seriesGraphicPlacements, order, removed, ...pictures } = {}) {
  checkDesign(pictures.design ?? DESIGNS.default);
  const presentation = makeOutlineSlides(outlineText, passageTexts, {
    seriesTitle,
    itemTitle,
    wordsPerSlide,
    seriesGraphicPlacements: seriesGraphic ? seriesGraphicPlacements : [],
    order,
    removed,
  });
  return presentationResult(presentation, undefined, { seriesGraphic, ...pictures });
}

// The Slide maker's Presentation with everything the page needs from the Presentation writer.
function presentationResult(presentation, templateBytes, { seriesGraphic, seriesBackground, seriesGraphicScaling, seriesBackgroundScaling, design = DESIGNS.default }) {
  // Without a Series graphic Slide, the picture isn't used, so it stays out of the .proBundle.
  const seriesGraphicUsed = presentation.slides.some((slide) => slide.kind === 'seriesGraphic');
  const pictures = bundledPictures({
    seriesGraphic: { picture: seriesGraphicUsed ? seriesGraphic : null, scaling: seriesGraphicScaling },
    seriesBackground: { picture: seriesBackground, scaling: seriesBackgroundScaling },
  });
  const fileNames = downloadFileNames(presentation.name, design);
  const download = presentationDownload(fileNames, writeProFile(presentation, { templateBytes, design, pictures }), pictures);
  return {
    ...presentation,
    screenTexts: screenTexts(presentation, { templateBytes, design }),
    groups: presentationGroups(presentation.slides),
    pro: download.bytes,
    text: writeTextBackup(presentation),
    textLeavesOutPictures: anyPictureUsed(pictures),
    fileNames: { pro: download.fileName, text: fileNames.text },
  };
}
