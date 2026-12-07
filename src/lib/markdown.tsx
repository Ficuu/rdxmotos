import { Fragment, type ReactNode } from "react";

/**
 * Markdown acotado para descripciones y páginas cargadas desde el panel.
 * Arma elementos de React (nunca HTML crudo): lo que no se reconoce queda como texto.
 * Soporta títulos (#, ##, ###), párrafos, listas (- * 1.), **negrita**, *cursiva* y [links](https://...).
 */
export function Markdown({ source, className }: { source: string; className?: string }) {
  return <div className={className}>{renderBlocks(source)}</div>;
}

type Block =
  | { kind: "heading"; level: 2 | 3 | 4; text: string }
  | { kind: "paragraph"; lines: string[] }
  | { kind: "list"; ordered: boolean; items: string[] };

export function parseBlocks(source: string): Block[] {
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  const flush = () => {
    if (paragraph.length) blocks.push({ kind: "paragraph", lines: paragraph });
    if (list) blocks.push({ kind: "list", ...list });
    paragraph = [];
    list = null;
  };
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  // El título más alto del texto pasa a h2 (el h1 de la página es el título del producto o de la página) y
  // el resto queda relativo a ese, para no saltear niveles aunque el texto empiece con ## o ###.
  const top = Math.min(4, ...lines.map((l) => /^(#{1,3})\s+\S/.exec(l.trimEnd())?.[1]!.length ?? 4));
  for (const raw of lines) {
    const line = raw.trimEnd();
    const heading = /^(#{1,3})\s+(.+)$/.exec(line);
    const bullet = /^\s*[-*•]\s+(.+)$/.exec(line);
    const numbered = /^\s*\d{1,3}[.)]\s+(.+)$/.exec(line);
    if (!line.trim()) {
      flush();
    } else if (heading) {
      flush();
      blocks.push({ kind: "heading", level: (heading[1]!.length - top + 2) as 2 | 3 | 4, text: heading[2]! });
    } else if (bullet || numbered) {
      const ordered = Boolean(numbered);
      if (paragraph.length || (list && list.ordered !== ordered)) flush();
      list ??= { ordered, items: [] };
      list.items.push((bullet ?? numbered)![1]!);
    } else {
      if (list) flush();
      paragraph.push(line.trim());
    }
  }
  flush();
  return blocks;
}

function renderBlocks(source: string): ReactNode[] {
  return parseBlocks(source).map((block, i) => {
    switch (block.kind) {
      case "heading": {
        const Tag = `h${block.level}` as "h2" | "h3" | "h4";
        return <Tag key={i}>{renderInline(block.text)}</Tag>;
      }
      case "list": {
        const Tag = block.ordered ? "ol" : "ul";
        return (
          <Tag key={i}>
            {block.items.map((item, j) => (
              <li key={j}>{renderInline(item)}</li>
            ))}
          </Tag>
        );
      }
      case "paragraph":
        return (
          <p key={i}>
            {block.lines.map((line, j) => (
              <Fragment key={j}>
                {j > 0 && <br />}
                {renderInline(line)}
              </Fragment>
            ))}
          </p>
        );
    }
  });
}

/** Solo links internos, https, http, mailto y tel. Cualquier otro esquema (javascript:, data:) se descarta. */
export function safeHref(url: string): string | null {
  const u = url.trim();
  if (/^\/(?!\/)/.test(u)) return u;
  if (/^(https?:\/\/|mailto:|tel:)[^\s]+$/i.test(u)) return u;
  return null;
}

const INLINE = /\*\*(.+?)\*\*|\*(.+?)\*|_(.+?)_|\[([^\]]+)\]\(([^)\s]+)\)/g;

export function renderInline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let key = 0;
  for (const m of text.matchAll(INLINE)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const [, bold, italic, italic2, linkText, linkUrl] = m;
    if (bold !== undefined) out.push(<strong key={key++}>{renderInline(bold)}</strong>);
    else if (italic !== undefined || italic2 !== undefined) out.push(<em key={key++}>{italic ?? italic2}</em>);
    else {
      const href = safeHref(linkUrl!);
      const external = href !== null && /^https?:/i.test(href);
      out.push(
        href ? (
          <a key={key++} href={href} {...(external && { target: "_blank", rel: "noopener noreferrer nofollow" })}>
            {linkText}
          </a>
        ) : (
          linkText
        ),
      );
    }
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/**
 * Texto plano (para meta description). Saltea los títulos si hay otro texto, saca viñetas y marcas,
 * y une las líneas como oraciones.
 */
export function markdownToText(source: string, max = 160): string {
  const lines = source.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const body = lines.filter((l) => !/^#{1,6}\s/.test(l));
  const text = (body.length ? body : lines)
    .map((l) =>
      l
        .replace(/^(#{1,6}|[-*+]|\d+[.)]|>)\s+/, "")
        .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
        .replace(/[*_`#]/g, "")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .filter(Boolean)
    .map((l, i, all) => (i === all.length - 1 || /[.!?:;…]$/.test(l) ? l : `${l}.`))
    .join(" ");
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}
