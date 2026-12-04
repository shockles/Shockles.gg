// ProPresenter's message types, from the vendored protobuf.js and the ProPresenter7-Proto schemas
// for ProPresenter 22.1 (see vendor/propresenter-proto/build-schema.js). Loads the same way in the
// browser and in Node: the protobuf.js bundle sets globalThis.protobuf when imported.

import '../../vendor/protobufjs/protobuf.min.js';
import schema from '../../vendor/propresenter-schema.js';

const protobuf = globalThis.protobuf;

// Keep fields a Template has that these schemas don't know (a newer ProPresenter may add some),
// and write them back out, rather than silently dropping part of the Template's design.
protobuf.Reader.discardUnknown = false;

const root = protobuf.Root.fromJSON(schema);

export const Presentation = root.lookupType('rv.data.Presentation');
export const Cue = root.lookupType('rv.data.Cue');
export const UUID = root.lookupType('rv.data.UUID');
export const Action = root.lookupType('rv.data.Action');
