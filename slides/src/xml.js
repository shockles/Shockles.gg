// A small XML parser for the well-formed XML inside a .docx. It runs in the
// browser and in Node alike (Node has no DOMParser).
//
// parseXml(text) returns the root element: { name, attrs, children }, where
// children are elements or strings (text, entities decoded).
//
// It reads in one pass, in time proportional to the text, since a Sermon Doc may be crafted or
// damaged: a comment, processing instruction, CDATA section, declaration or tag that is never
// closed ends the text it reads.

export function parseXml(text) {
  const root = { name: '#document', attrs: {}, children: [] };
  const stack = [root];
  let at = 0;
  while (at < text.length) {
    const parent = stack[stack.length - 1];
    if (text[at] !== '<') {
      const end = endOf(text, '<', at, 0);
      parent.children.push(decodeEntities(text.slice(at, end)));
      at = end;
    } else if (text.startsWith('<!--', at)) {
      at = endOf(text, '-->', at + 4, 3);
    } else if (text.startsWith('<?', at)) {
      at = endOf(text, '?>', at + 2, 2);
    } else if (text.startsWith('<![CDATA[', at)) {
      const end = endOf(text, ']]>', at + 9, 0);
      parent.children.push(text.slice(at + 9, end));
      at = Math.min(end + 3, text.length);
    } else if (text.startsWith('<!', at)) {
      at = endOf(text, '>', at + 2, 1);
    } else {
      const end = tagEnd(text, at + 1);
      if (end === text.length) break;
      readTag(text.slice(at + 1, end), stack);
      at = end + 1;
    }
  }
  return root.children.find((child) => typeof child === 'object') ?? root;
}

// Where the text from `from` ends: just past `closing` (`skip` is its length), or at the text's end
// when it never comes.
function endOf(text, closing, from, skip) {
  const found = text.indexOf(closing, from);
  return found === -1 ? text.length : found + skip;
}

// The index of the '>' closing the tag whose name starts at `from`, past any quoted attribute
// values, or the text's length when it never closes.
function tagEnd(text, from) {
  let at = from;
  while (at < text.length) {
    const char = text[at];
    if (char === '>') return at;
    if (char === '"' || char === "'") {
      const close = text.indexOf(char, at + 1);
      if (close === -1) return text.length;
      at = close + 1;
    } else {
      at += 1;
    }
  }
  return text.length;
}

// One tag's text, between its '<' and '>': a closing tag ends the open element; an opening tag
// adds an element, which stays open unless it closes itself.
function readTag(tag, stack) {
  if (tag[0] === '/') {
    if (stack.length > 1) stack.pop();
    return;
  }
  const selfClosing = tag.endsWith('/');
  const body = selfClosing ? tag.slice(0, -1) : tag;
  const name = /^[^\s/>]+/.exec(body)?.[0];
  if (!name) return;
  const element = { name, attrs: parseAttrs(body, name.length), children: [] };
  stack[stack.length - 1].children.push(element);
  if (!selfClosing) stack.push(element);
}

// name="value" or name='value' pairs from `from` on, stopping at the first that isn't one.
function parseAttrs(body, from) {
  const attrs = {};
  const attribute = /\s+([^\s=]+)\s*=\s*(["'])/y;
  attribute.lastIndex = from;
  let match;
  while ((match = attribute.exec(body))) {
    const [, name, quote] = match;
    const close = body.indexOf(quote, attribute.lastIndex);
    if (close === -1) break;
    attrs[name] = decodeEntities(body.slice(attribute.lastIndex, close));
    attribute.lastIndex = close + 1;
  }
  return attrs;
}

/** Child elements with the given name (direct children only). */
export function childrenNamed(element, name) {
  return element.children.filter((child) => typeof child === 'object' && child.name === name);
}

export function childNamed(element, name) {
  return element.children.find((child) => typeof child === 'object' && child.name === name) ?? null;
}

const NAMED_ENTITIES = Object.assign(Object.create(null), { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" });

function decodeEntities(text) {
  return text.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (whole, entity) => {
    if (entity[0] === '#') {
      const code = entity[1] === 'x' ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
      return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    }
    return NAMED_ENTITIES[entity] ?? whole;
  });
}
