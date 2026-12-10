// The download file names for a Presentation: its name, with the characters a file name can't hold
// on macOS or Windows replaced by "-" ("Fire; Gospel.pro", "Fire; Gospel.proBundle",
// "Fire; Gospel.txt"). A download in a Design other than the default one (see designs.js)
// adds the Design's name ("Fire; Gospel Warehouse Higher.proBundle"), so two Designs of one
// Presentation download as two files.

import { DESIGNS } from './designs.js';

const UNSAFE_IN_FILE_NAMES = /[\\/:*?"<>|]/g;

export function downloadFileNames(name, design) {
  const base = (design === DESIGNS.default ? name : `${name} ${design}`).replace(UNSAFE_IN_FILE_NAMES, '-');
  return { pro: `${base}.pro`, proBundle: `${base}.proBundle`, text: `${base}.txt` };
}
