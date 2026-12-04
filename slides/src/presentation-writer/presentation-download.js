// The Presentation download: the plain .pro when no picture is used, or else a .proBundle.
//
// The .proBundle's layout (the one description of it; other comments point here): a normal deflate
// zip holding, all at the zip root,
//   - the .pro, named after the Presentation ("Fire; Gospel.pro")
//   - each picture used, named after its role plus its own extension ("Series graphic.png",
//     "Series background.jpg"), so two pictures with the same file name can't clash. The .pro's
//     media references point at these names (see pictures.js).
//
// presentationDownload(name, proBytes, pictures) returns { bytes, fileName }, named after the
// Presentation ("Fire; Gospel.pro" or "Fire; Gospel.proBundle"). pictures: the bundled pictures
// (see pictures.js).

import { zipSync } from '../../vendor/fflate/fflate.js';
import { downloadFileNames } from './file-names.js';
import { anyPictureUsed } from './pictures.js';

export function presentationDownload(name, proBytes, pictures) {
  const { pro, proBundle } = downloadFileNames(name);
  if (!anyPictureUsed(pictures)) return { bytes: proBytes, fileName: pro };
  const files = { [pro]: proBytes };
  for (const picture of Object.values(pictures)) files[picture.name] = picture.bytes;
  return { bytes: zipSync(files), fileName: proBundle };
}
