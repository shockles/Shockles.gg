// The Presentation download: the plain .pro when no picture is used, or else a .proBundle.
//
// The .proBundle's layout (the one description of it; other comments point here), as ProPresenter
// 22.1's own export lays one out: a normal deflate zip holding
//   - the .pro at the zip root, named as the download is ("Fire; Gospel.pro"; see file-names.js)
//   - each picture used in "Media/Assets/", named after its role plus its own extension
//     ("Media/Assets/Series graphic.png", "Media/Assets/Series background.jpg"), so two pictures
//     with the same file name can't clash. The .pro's media references point at these paths
//     (see pictures.js).
//
// presentationDownload(fileNames, proBytes, pictures) returns { bytes, fileName }: fileNames are the
// download's names from downloadFileNames (file-names.js), and fileName the .pro's or the
// .proBundle's. pictures: the bundled pictures (see pictures.js).

import { zipSync } from '../../vendor/fflate/fflate.js';
import { anyPictureUsed } from './pictures.js';

export function presentationDownload({ pro, proBundle }, proBytes, pictures) {
  if (!anyPictureUsed(pictures)) return { bytes: proBytes, fileName: pro };
  const files = { [pro]: proBytes };
  for (const picture of Object.values(pictures)) files[picture.path] = picture.bytes;
  return { bytes: zipSync(files), fileName: proBundle };
}
