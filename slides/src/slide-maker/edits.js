// Moving and removing whole Points and Verses, as the person preparing slides did in the Preview.
// What moves and goes as one is everything with one id (see the Slide's id in slides.js): a Point
// with its Label and all its Slides, a Label on its own Slide, a Verse, a Loose verse, a Passage
// without verse numbers. Nothing smaller, since a split Point's sentence breaks move with the Words
// per Slide.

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
