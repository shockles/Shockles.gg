// The plain-text backup, laid out for ProPresenter's text import with
// "Slides delimited by: paragraph": each Slide's text followed by a blank line,
// and a group-name line just above the first Slide of each group. The groups are
// the .pro file's (see groups.js), Series graphic Slides included, so a Series graphic still splits
// the group around it; then the Series graphic groups, which have no text, are left out: the backup
// holds text Slides only.
//
//   Point
//   God has to save us from ourselves
//
//   Acts 2:22-24
//   Men of Israel, hear these words!
//   ...

import { groupSlides } from './groups.js';

export function writeTextBackup(presentation) {
  const lines = [];
  const textGroups = groupSlides(presentation.slides).filter((group) => group.kind !== 'seriesGraphic');
  for (const group of textGroups) {
    lines.push(group.name);
    for (const slide of group.slides) {
      // A blank line inside a Slide would split it in two on import.
      lines.push(...slide.text.split('\n').filter((line) => line.trim() !== ''));
      lines.push('');
    }
  }
  return lines.join('\n');
}
