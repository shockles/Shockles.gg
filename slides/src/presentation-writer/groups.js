// The Presentation's groups, worked out once for the .pro file and the plain-text backup alike.
//
// ProPresenter keeps each group's slides together in one block, so to keep the doc's order there is
// one group per run of consecutive Slides with the same group name. A Slide with a Reference ends a
// run of a Passage (see slide-maker/slides.js), so it also ends its group: each run of a Passage (even one stopped by a Series graphic, even a repeated
// one, even straight after itself) is its own group named by its Reference; a run of Points is a group named "Point";
// a run of Loose verses is a group named "Verse"; a Series graphic Slide is a group named "Series graphic".
//
// groupSlides(slides) returns [{ name, kind, slides }] in doc order, where kind is the kind of the
// group's Slides ('verse' for Passages and Loose verses, 'point' for Points, 'seriesGraphic' for
// Series graphics).
//
// presentationGroups(slides) is the same groups as Convert a Sermon Doc returns them, for ISM
// Slides' Preview: [{ name, kind, first, count }], where first is the index in slides of the
// group's first Slide and count how many Slides it has.
//
// GROUP_COLORS: { verse, point, seriesGraphic }, each group's color in the .pro by its kind, as
// { red, green, blue, alpha } from 0 to 1: every Passage and Loose verse group in one color, every
// Point group in a second, every Series graphic group in a third. ISM Slides colors its Preview's
// groups from these.

export const GROUP_COLORS = {
  verse: { red: 0.2, green: 0.5, blue: 1, alpha: 1 },
  point: { red: 1, green: 0.6, blue: 0.1, alpha: 1 },
  seriesGraphic: { red: 0.6, green: 0.3, blue: 0.9, alpha: 1 },
};

export function groupSlides(slides) {
  const groups = [];
  let previous = null;
  for (const slide of slides) {
    if (!previous || slide.group !== previous.group || previous.reference) {
      groups.push({ name: slide.group, kind: slide.kind, slides: [] });
    }
    groups.at(-1).slides.push(slide);
    previous = slide;
  }
  return groups;
}

export function presentationGroups(slides) {
  let first = 0;
  return groupSlides(slides).map(({ name, kind, slides: own }) => {
    const group = { name, kind, first, count: own.length };
    first += own.length;
    return group;
  });
}
