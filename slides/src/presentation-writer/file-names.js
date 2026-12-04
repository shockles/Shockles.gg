// The download file names for a Presentation: its name, with the characters a file name can't hold
// on macOS or Windows replaced by "-" ("Fire; Gospel.pro", "Fire; Gospel.proBundle",
// "Fire; Gospel.txt").

const UNSAFE_IN_FILE_NAMES = /[\\/:*?"<>|]/g;

export function downloadFileNames(name) {
  const base = name.replace(UNSAFE_IN_FILE_NAMES, '-');
  return { pro: `${base}.pro`, proBundle: `${base}.proBundle`, text: `${base}.txt` };
}
