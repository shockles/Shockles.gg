// The pictures a Presentation uses (the Series graphic and the Series background), and how the
// .pro points at them.
//
// A picture, as Convert a Sermon Doc's seriesGraphic and seriesBackground options give it (the one
// description of its shape; other comments point here): { bytes, fileName, width, height }
//   bytes:  a Uint8Array or ArrayBuffer of a PNG or JPEG file
//   fileName: the picked file's name, whose extension the picture keeps when it fits its type
//   width, height: its size in pixels, which the page reads in the browser
//
// bundledPictures({ seriesGraphic, seriesBackground }) returns { seriesGraphic?, seriesBackground? },
// each picture ready for the .proBundle as { name, bytes, width, height, format }.
//   name: its file name in the .proBundle, its role's name plus its extension (the layout: see
//         presentation-download.js)
//
// anyPictureUsed(bundled) says whether bundledPictures gave any picture: then the download is a
// .proBundle and the plain-text backup leaves pictures out.
//
// pictureFormat(bytes) returns 'png' or 'jpeg' when the bytes are a PNG or JPEG file, judged by
// their first bytes rather than a file name, and null for anything else.
//
// mediaReference(picture) returns the rv.data.Media pointing at a bundled picture, as fields for
// fromObject, drawn filling the screen.

import { newUuid } from './new-uuid.js';
import { asBytes } from './bytes.js';

// Each picture role's name in the .proBundle.
const ROLE_NAMES = {
  seriesGraphic: 'Series graphic',
  seriesBackground: 'Series background',
};

const PNG_START = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG_START = [0xff, 0xd8, 0xff];

const URL_PLATFORM_MACOS = 1;
const ROOT_CURRENT_RESOURCE = 12; // URL.LocalRelativePath.Root: beside the .pro, inside the .proBundle
const SCALE_BEHAVIOR_FILL = 1; // fills the screen, cropping the edges if it isn't 16:9

export function bundledPictures(pictures) {
  const bundled = {};
  for (const [role, roleName] of Object.entries(ROLE_NAMES)) {
    if (pictures[role]) bundled[role] = bundledPicture(roleName, pictures[role]);
  }
  return bundled;
}

export function anyPictureUsed(bundled) {
  return Object.keys(bundled).length > 0;
}

function bundledPicture(roleName, { bytes, fileName = '', width, height }) {
  bytes = asBytes(bytes);
  const type = pictureType(bytes);
  if (!type) throw new Error(`The ${roleName} must be a PNG or JPEG picture`);
  const ownExtension = fileName.match(/\.([^.]+)$/)?.[1].toLowerCase();
  const extension = type.extensions.includes(ownExtension) ? ownExtension : type.extensions[0];
  return { name: `${roleName}.${extension}`, bytes, width, height, format: type.format };
}

export function pictureFormat(bytes) {
  return pictureType(asBytes(bytes))?.format ?? null;
}

// The picture's type, by its first bytes rather than its file name.
function pictureType(bytes) {
  const startsWith = (start) => start.every((byte, i) => bytes[i] === byte);
  if (startsWith(PNG_START)) return { format: 'png', extensions: ['png'] };
  if (startsWith(JPEG_START)) return { format: 'jpeg', extensions: ['jpg', 'jpeg'] };
  return null;
}

// The media's url and the image's file url are set identically, `local` included: without it
// ProPresenter shows "image not found" (see docs/propresenter-pro-format.md).
export function mediaReference(picture) {
  const url = () => ({
    platform: URL_PLATFORM_MACOS,
    absolute_string: picture.name,
    local: { root: ROOT_CURRENT_RESOURCE, path: picture.name },
  });
  return {
    uuid: newUuid(),
    url: url(),
    metadata: { format: picture.format },
    image: {
      drawing: { scale_behavior: SCALE_BEHAVIOR_FILL, natural_size: { width: picture.width, height: picture.height } },
      file: { local_url: url() },
    },
  };
}
