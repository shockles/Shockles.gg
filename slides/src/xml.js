// A small XML parser for the well-formed XML inside a .docx. It runs in the
// browser and in Node alike (Node has no DOMParser).
//
// parseXml(text) returns the root element: { name, attrs, children }, where
// children are elements or strings (text, entities decoded).

export function parseXml(text) {
  const root = { name: '#document', attrs: {}, children: [] };
  const stack = [root];
  const tokens = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<!DOCTYPE[^>]*>|<\/([^\s>]+)\s*>|<([^\s/>]+)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  let match;
  while ((match = tokens.exec(text))) {
    const [, cdata, closeName, openName, attrText, selfClosing, textContent] = match;
    const parent = stack[stack.length - 1];
    if (cdata !== undefined) {
      parent.children.push(cdata);
    } else if (closeName) {
      if (stack.length > 1) stack.pop();
    } else if (openName) {
      const element = { name: openName, attrs: parseAttrs(attrText), children: [] };
      parent.children.push(element);
      if (!selfClosing) stack.push(element);
    } else if (textContent !== undefined) {
      parent.children.push(decodeEntities(textContent));
    }
  }
  return root.children.find((child) => typeof child === 'object') ?? root;
}

/** Child elements with the given name (direct children only). */
export function childrenNamed(element, name) {
  return element.children.filter((child) => typeof child === 'object' && child.name === name);
}

export function childNamed(element, name) {
  return element.children.find((child) => typeof child === 'object' && child.name === name) ?? null;
}

function parseAttrs(attrText) {
  const attrs = {};
  if (!attrText) return attrs;
  for (const [, name, double, single] of attrText.matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    attrs[name] = decodeEntities(double ?? single);
  }
  return attrs;
}

const NAMED_ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function decodeEntities(text) {
  return text.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (whole, entity) => {
    if (entity[0] === '#') {
      const code = entity[1] === 'x' ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
      return String.fromCodePoint(code);
    }
    return NAMED_ENTITIES[entity] ?? whole;
  });
}
