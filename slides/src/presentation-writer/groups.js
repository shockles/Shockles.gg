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
