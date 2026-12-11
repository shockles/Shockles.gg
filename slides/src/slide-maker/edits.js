// Moving and removing whole Points and Verses, as the person preparing slides did in the Preview.
// What moves and goes as one is everything with one id (see the Slide's id in slides.js): a Point
// with its Label and all its Slides, a Label on its own Slide, a Verse, a Loose verse, a Passage
// without verse numbers. Nothing smaller, since a split Point's sentence breaks move with the Words
// per Slide.

import { FIRST_PLACE, LAST_PLACE, placeSeriesGraphics } from './series-graphics.js';

/**
 * The Points and Verses, each with its Slides, from the Slides in doc order: [{ id, slides }].
 */
export function pointsAndVerses(slides) {
  const list = [];
  for (const madeSlide of slides) {
    if (list.at(-1)?.id === madeSlide.id) list.at(-1).slides.push(madeSlide);
    else list.push({ id: madeSlide.id, slides: [madeSlide] });
  }
  return list;
}

/**
 * The Points and Verses (from pointsAndVerses) in the edited order, each marked removed or not:
 * [{ id, slides, removed }]. order is the ids in the order wanted, removed the ids of the removed ones.
 *   - An id not in this doc is ignored, and a repeated one counts once, where it first comes.
 *   - A Point or Verse missing from order goes right after the one before it in the doc (first
 *     when it is first in the doc), so a doc that gained a Point keeps it in its place.
 *   - Removed ones keep their place in the order: where they come back when restored, and where a
 *     Series graphic placed before one shows (see series-graphics.js).
 */
export function editedOrder(inDocOrder, { order = [], removed = [] } = {}) {
  const byId = new Map(inDocOrder.map((pointOrVerse) => [pointOrVerse.id, pointOrVerse]));
  const ordered = [...new Set(order)].filter((id) => byId.has(id));
  const listed = new Set(ordered);
  inDocOrder.forEach(({ id }, i) => {
    if (listed.has(id)) return;
    ordered.splice(i === 0 ? 0 : ordered.indexOf(inDocOrder[i - 1].id) + 1, 0, id);
  });
  const removedIds = new Set(removed);
  return ordered.map((id) => ({ ...byId.get(id), removed: removedIds.has(id) }));
}

// ---------- Editing the order, as the person preparing slides does in the Preview ----------
//
// The page and ISM Slides keep the edits (they are page state); these say how a move, a remove or
// a restore changes them. Each takes { docOrder, order, removed, id } and returns the new
// { order, removed }, or the very same arrays when nothing changes (an id that isn't shown, a move
// to where it already is):
//   - docOrder: the ids of the Points and Verses in doc order, as the Preview shows them before any
//     edit; order and removed: as editedOrder takes them, an empty order meaning doc order.
//   - The Preview shows the order without the removed ones (every id of the order stays in place;
//     see editedOrder), or docOrder before the first edit.
//   - The first edit starts the order from docOrder, so it then holds every Point and Verse.
//   - Edits that leave the doc's order with nothing removed are no edit at all: the order comes
//     back empty (so the page's Back to the doc's order hides).

/**
 * Moves the Point or Verse id into the gap before the gap-th one the Preview shows (after the last
 * when gap is how many it shows), or one Point or Verse up (step -1) or down (step 1). Between two
 * it goes in ahead of any removed Points and Verses there, so a Series graphic placed before one of
 * those, which shows before the next one still shown, stays with that one, as the page's drop line
 * shows. At the start it goes in after them: their Series graphics show in the first place, which
 * stays first.
 */
export function moveInOrder({ docOrder, order = [], removed = [], id, gap, step }) {
  const shown = shownInPreview({ docOrder, order, removed });
  const from = shown.indexOf(id);
  const to = step === undefined ? gap : step < 0 ? from + step : from + step + 1;
  if (from === -1 || !Number.isInteger(to) || to < 0 || to > shown.length || to === from || to === from + 1) return { order, removed };
  const moved = (order.length > 0 ? order : docOrder).filter((each) => each !== id);
  let at = to < shown.length ? moved.indexOf(shown[to]) : moved.indexOf(shown.at(-1)) + 1;
  if (to > 0 && to < shown.length) while (at > 0 && removed.includes(moved[at - 1])) at--;
  moved.splice(at, 0, id);
  return withoutEmptyEdits(docOrder, moved, removed);
}

/** Removes the Point or Verse id; it keeps its place in the order, where it comes back when restored. */
export function removeFromOrder({ docOrder, order = [], removed = [], id }) {
  if (!shownInPreview({ docOrder, order, removed }).includes(id)) return { order, removed };
  return { order: order.length > 0 ? order : [...docOrder], removed: [...removed, id] };
}

/** Restores the removed Point or Verse id, in its place in the order. */
export function restoreToOrder({ docOrder, order = [], removed = [], id }) {
  if (!removed.includes(id)) return { order, removed };
  return withoutEmptyEdits(docOrder, order, removed.filter((each) => each !== id));
}

function shownInPreview({ docOrder, order, removed }) {
  return order.length > 0 ? order.filter((id) => !removed.includes(id)) : docOrder;
}

function withoutEmptyEdits(docOrder, order, removed) {
  const inDocOrder = removed.length === 0 && order.length === docOrder.length && order.every((id, i) => id === docOrder[i]);
  return { order: inDocOrder ? [] : order, removed };
}

// ---------- Moving a selection, as the person preparing slides does in ISM Slides' Preview ----------
//
// The Preview's items are what can be selected, in the order it shows them: each Point or Verse
// shown (all of its Slides: a split Point and a Passage without verse numbers are one item), and
// each Series graphic Slide (one item however many placements it shows). Both functions take
// { docOrder, order, removed, placements, selection, gap }:
//   - docOrder, order, removed: as the edits above take them.
//   - placements: the Series graphic placements the Preview shows, as Convert a Sermon Doc takes
//     them (none when no Series graphic is picked).
//   - selection: { ids, placements }: the ids of the selected Points and Verses, and the placements
//     of the selected Series graphic Slides. A Series graphic Slide is selected when any placement
//     it shows is listed, and it moves with all of them. Anything the Preview doesn't show is ignored.
//   - gap: the gap before the gap-th item (counting from 0), or after the last when gap is how many
//     items there are. There is no gap inside a split Point or a Passage without verse numbers.

/**
 * Moves the selection into the gap and returns the new { order, removed, placements, selection }:
 *   - In place of gap, step -1 or 1 moves it one item earlier or later (⌥← and ⌥→): into the gap
 *     before the item before its first item, or after the item after its last, or on past every gap
 *     canDropSelection refuses, until the start or the end.
 *   - The selected items land side by side in the gap, in the order the Preview shows them, and
 *     everything else keeps its order.
 *   - Every Series graphic, selected or not, is then placed where it ends up: before the Point or
 *     Verse now after it, in the last place when none is, in the first place when it ends up first.
 *     So an unselected one stays where it is when the Point or Verse after it moves away, and two
 *     left side by side become one Slide. One whose placements already show there keeps them (such
 *     as one placed before a removed Point or Verse, which comes back in front of it when restored).
 *   - selection is the moved selection, as it is now: the ids of the selected Points and Verses shown,
 *     and the placements of each selected Series graphic where it moved to, so it can stay selected.
 *   - A move that changes nothing (a gap that isn't one, nothing shown selected, a selection already
 *     there, or one canDropSelection refuses) returns the very same order, removed, placements and
 *     selection.
 * The selected Points and Verses go in the order between two shown ones ahead of any removed ones
 * there, as moveInOrder does, unless an unselected Series graphic is right before them: then after
 * the removed ones, whose Series graphics that is.
 */
export function moveSelectionInOrder({ docOrder, order = [], removed = [], placements = [], selection = {}, gap, step }) {
  const unchanged = { order, removed, placements, selection };
  const items = previewItems({ docOrder, order, removed, placements });
  const picked = pickedItems(items, selection);
  const after = step === undefined ? droppedInto(items, picked, gap) : steppedInto(items, picked, step);
  if (!after || after.every((item, i) => item === items[i])) return unchanged;

  const inOrder = editedOrder(stubs(docOrder), { order, removed }).map(({ id }) => id);
  const movedIds = after.filter((item) => picked.has(item) && !isSeriesGraphic(item)).map(({ id }) => id);
  let newOrder = inOrder;
  if (movedIds.length > 0) {
    newOrder = inOrder.filter((id) => !movedIds.includes(id));
    const first = after.findIndex((item) => item.id === movedIds[0]);
    const shownBefore = after.slice(0, first).findLast((item) => !isSeriesGraphic(item));
    const shownAfter = after.slice(first).find((item) => !isSeriesGraphic(item) && !picked.has(item));
    const afterGraphic = isSeriesGraphic(after[first - 1] ?? {}) && !picked.has(after[first - 1]);
    const at = afterGraphic
      ? (shownAfter ? newOrder.indexOf(shownAfter.id) : newOrder.length)
      : (shownBefore ? newOrder.indexOf(shownBefore.id) + 1 : 0);
    newOrder.splice(at, 0, ...movedIds);
  }

  // Where each placement would show in the new order, and where each Series graphic should.
  const shownAt = new Map();
  for (const item of previewItems({ docOrder, order: newOrder, removed, placements })) {
    if (isSeriesGraphic(item)) for (const placement of item.placements) shownAt.set(placement, item.place);
  }
  const replaced = new Map();
  after.forEach((item, i) => {
    if (!isSeriesGraphic(item)) return;
    const place = placeAt(after, i);
    if (item.placements.some((placement) => shownAt.get(placement) !== place)) for (const placement of item.placements) replaced.set(placement, place);
  });
  const movedTo = (placement) => replaced.get(placement) ?? placement;
  const newPlacements = replaced.size === 0 ? placements : [...new Set(placements.map(movedTo))];
  const movedGraphics = after.filter((item) => picked.has(item) && isSeriesGraphic(item));
  return {
    ...(movedIds.length > 0 ? withoutEmptyEdits(docOrder, newOrder, removed) : { order, removed }),
    placements: newPlacements,
    selection: { ids: movedIds, placements: [...new Set(movedGraphics.flatMap((item) => item.placements.map(movedTo)))] },
  };
}

/**
 * Whether the gap can take the selection: false where moveSelectionInOrder would change nothing
 * because the gap isn't one, nothing shown is selected, a selected Series graphic would land right
 * next to another Series graphic (whose places: see Graphic place in GLOSSARY.md), or the gap is
 * before the opening Series graphic or after the closing one, which stay first and last unless
 * they are selected. True otherwise, also where the selection already is.
 */
export function canDropSelection({ docOrder, order = [], removed = [], placements = [], selection = {}, gap }) {
  const items = previewItems({ docOrder, order, removed, placements });
  return droppedInto(items, pickedItems(items, selection), gap) !== null;
}

// Every Point and Verse with a stand-in for its Slides, which is its item in the Preview.
const stubs = (ids) => ids.map((id) => ({ id, slides: [{ id }] }));
const isSeriesGraphic = (item) => item.kind === 'seriesGraphic';

// The Preview's items in order (see above): Series graphic Slides from placeSeriesGraphics, so they
// show where Convert a Sermon Doc puts them, and a stand-in { id } for each Point and Verse.
function previewItems({ docOrder, order, removed, placements }) {
  return placeSeriesGraphics(editedOrder(stubs(docOrder), { order, removed }), placements).slides;
}

function pickedItems(items, { ids = [], placements = [] }) {
  return new Set(items.filter((item) => (isSeriesGraphic(item) ? item.placements.some((placement) => placements.includes(placement)) : ids.includes(item.id))));
}

// The items after dropping the picked ones into the gap, or null when they can't go there.
function droppedInto(items, picked, gap) {
  if (picked.size === 0 || !Number.isInteger(gap) || gap < 0 || gap > items.length) return null;
  const unpicked = (item) => !picked.has(item);
  // The opening and closing Series graphics stay first and last unless they move themselves.
  const pinned = (item) => item && isSeriesGraphic(item) && unpicked(item);
  if ((gap === 0 && pinned(items[0])) || (gap === items.length && pinned(items.at(-1)))) return null;
  const after = [...items.slice(0, gap).filter(unpicked), ...items.filter((item) => picked.has(item)), ...items.slice(gap).filter(unpicked)];
  const nextToAnother = (i) => isSeriesGraphic(after[i - 1] ?? {}) || isSeriesGraphic(after[i + 1] ?? {});
  return after.some((item, i) => isSeriesGraphic(item) && picked.has(item) && nextToAnother(i)) ? null : after;
}

// The items after the picked ones step one item earlier (step < 0) or later, past the gaps they
// can't drop into (see moveSelectionInOrder), or null when no gap that way takes them.
function steppedInto(items, picked, step) {
  const at = items.flatMap((item, i) => (picked.has(item) ? [i] : []));
  if (at.length === 0) return null;
  const by = step < 0 ? -1 : 1;
  for (let gap = by < 0 ? at[0] - 1 : at.at(-1) + 2; gap >= 0 && gap <= items.length; gap += by) {
    const after = droppedInto(items, picked, gap);
    if (after) return after;
  }
  return null;
}

// The graphic place the i-th item (a Series graphic Slide) is in (see FIRST_PLACE and LAST_PLACE
// in series-graphics.js): the last place when no Point or Verse is after it, the first place when
// none is before it, or else the place before the Point or Verse after it.
function placeAt(items, i) {
  const next = items.slice(i + 1).find((item) => !isSeriesGraphic(item));
  if (!next) return LAST_PLACE;
  return items.slice(0, i).some((item) => !isSeriesGraphic(item)) ? next.id : FIRST_PLACE;
}
