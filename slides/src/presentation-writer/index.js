// Presentation writer: turns a Presentation ({ name, slides }) plus the Template
// into ProPresenter .pro bytes, and separately into the plain-text backup, and
// names the two downloads.

export { writeProFile } from './pro-file.js';
export { writeTextBackup } from './text-backup.js';
export { downloadFileNames } from './file-names.js';
