// Presentation writer: turns a Presentation ({ name, slides }) plus the Template and the pictures
// into ProPresenter .pro bytes, wrapped with the pictures in a .proBundle when there are any (see
// presentation-download.js), and separately into the plain-text backup, and names the downloads.

export { screenTexts, writeProFile } from './pro-file.js';
export { writeTextBackup } from './text-backup.js';
export { downloadFileNames } from './file-names.js';
export { anyPictureUsed, bundledPictures, pictureFormat, SCALINGS } from './pictures.js';
export { presentationDownload } from './presentation-download.js';
export { checkDesign, DESIGNS } from './designs.js';
export { GROUP_COLORS, presentationGroups } from './groups.js';
