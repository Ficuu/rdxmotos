/**
 * HTML de descripciones de productos → el Markdown acotado de la tienda (ver `src/lib/markdown.tsx`).
 * No ejecuta ni guarda HTML: se queda con el texto, títulos, listas, negritas, cursivas y links http(s).
 * Imágenes, videos y scripts se descartan.
 */

type Node = string | { tag: string; attrs: string; children: Node[] };

const VOID = new Set(["br", "hr", "img", "input", "meta", "link", "source", "wbr", "col", "area", "base", "embed", "param", "track"]);
const SKIP = new Set(["script", "style", "noscript", "head", "title", "svg", "template", "object", "select", "button", "form"]);
const MEDIA = new Set(["img", "iframe", "video", "audio", "picture", "embed", "object"]);
const BLOCK = new Set([
  "p", "div", "section", "article", "header", "footer", "aside", "main", "nav", "blockquote", "pre", "figure", "figcaption",
  "table", "thead", "tbody", "tfoot", "center", "address", "dl", "dt", "dd", "hr",
]);

const ENTITIES: Record<string, string> = {
  nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'",
  aacute: "á", eacute: "é", iacute: "í", oacute: "ó", uacute: "ú", Aacute: "Á", Eacute: "É", Iacute: "Í", Oacute: "Ó", Uacute: "Ú",
  ntilde: "ñ", Ntilde: "Ñ", uuml: "ü", Uuml: "Ü", iexcl: "¡", iquest: "¿", ordm: "º", ordf: "ª", deg: "°",
  laquo: "«", raquo: "»", ndash: "–", mdash: "—", hellip: "…", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”",
  bull: "•", middot: "·", times: "×", copy: "©", reg: "®", trade: "™", euro: "€", cent: "¢", pound: "£",
};

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, name: string) => {
    if (name[0] === "#") {
      const code = name[1] === "x" || name[1] === "X" ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
      return code > 0 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff) ? String.fromCodePoint(code) : "";
    }
    return ENTITIES[name] ?? whole;
  });
}

function parse(html: string): { root: Node[]; media: number } {
  const root: Node[] = [];
  const stack: { tag: string; attrs: string; children: Node[] }[] = [];
  let media = 0;
  const current = () => (stack.length ? stack[stack.length - 1]!.children : root);
  const token = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<![^>]*>|<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b((?:[^>"']|"[^"]*"|'[^']*')*)>|([^<]+)|</g;
  for (let m = token.exec(html); m; m = token.exec(html)) {
    const [whole, closing, rawTag, attrs = "", text] = m;
    if (text !== undefined || whole === "<") {
      current().push(text ?? "<");
      continue;
    }
    if (!rawTag) continue; // comentarios y declaraciones
    const tag = rawTag.toLowerCase();
    if (closing) {
      const index = stack.map((n) => n.tag).lastIndexOf(tag);
      if (index >= 0) stack.length = index;
      continue;
    }
    if (MEDIA.has(tag)) media++;
    const node = { tag, attrs, children: [] as Node[] };
    current().push(node);
    if (SKIP.has(tag) || tag === "iframe" || tag === "video" || tag === "audio") {
      // El contenido de estos no se muestra: se saltea hasta el cierre.
      const close = new RegExp(`</${tag}\\s*>`, "i");
      const rest = html.slice(token.lastIndex);
      const end = close.exec(rest);
      token.lastIndex = end ? token.lastIndex + end.index + end[0].length : html.length;
      continue;
    }
    if (!VOID.has(tag) && !attrs.trimEnd().endsWith("/")) stack.push(node);
  }
  return { root, media };
}

function attr(attrs: string, name: string): string | null {
  const m = new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i").exec(attrs);
  return m ? decodeEntities(m[2] ?? m[3] ?? m[4] ?? "") : null;
}

function wrap(inner: string, mark: string): string {
  const text = inner.trim();
  if (!text || text.includes("\n")) return inner;
  const lead = inner.slice(0, inner.length - inner.trimStart().length);
  const trail = inner.slice(inner.trimEnd().length);
  return `${lead}${mark}${text.replaceAll(mark, "")}${mark}${trail}`;
}

const oneLine = (text: string) => text.replace(/\s*\n\s*/g, " ").trim();

function render(nodes: Node[], list: { ordered: boolean; n: number } | null = null): string {
  let out = "";
  for (const node of nodes) {
    if (typeof node === "string") {
      out += decodeEntities(node).replace(/[\s ]+/g, " ");
      continue;
    }
    const { tag, attrs, children } = node;
    if (SKIP.has(tag) || MEDIA.has(tag)) continue;
    const inner = () => render(children, list);
    if (tag === "br") out += "\n";
    else if (/^h[1-6]$/.test(tag)) {
      const text = oneLine(inner()).replaceAll("**", "");
      if (text) out += `\n\n${"#".repeat(Math.min(Number(tag[1]), 3))} ${text}\n\n`;
    } else if (tag === "ul" || tag === "ol") out += `\n\n${render(children, { ordered: tag === "ol", n: 0 })}\n\n`;
    else if (tag === "li") {
      const text = oneLine(inner());
      if (text) {
        const ordered = list?.ordered ?? false;
        const n = list ? ++list.n : 1;
        out += `\n${ordered ? `${n}.` : "-"} ${text}`;
      }
    } else if (tag === "strong" || tag === "b") out += wrap(inner(), "**");
    else if (tag === "em" || tag === "i") out += wrap(inner(), "*");
    else if (tag === "a") {
      const text = inner();
      const href = attr(attrs, "href")?.trim() ?? "";
      out += /^https?:\/\/[^\s()]+$/i.test(href) && oneLine(text) ? `[${oneLine(text).replaceAll("**", "")}](${href})` : text;
    } else if (tag === "tr") out += `\n${oneLine(inner())}\n`;
    else if (tag === "td" || tag === "th") out += ` ${inner()} `;
    else if (BLOCK.has(tag)) out += `\n\n${inner()}\n\n`;
    else out += inner();
  }
  return out;
}

export function htmlToMarkdown(html: string): { markdown: string; removedMedia: number } {
  const { root, media } = parse(html);
  const markdown = render(root)
    .split("\n")
    .map((line) => line.replace(/ {2,}/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { markdown, removedMedia: media };
}
