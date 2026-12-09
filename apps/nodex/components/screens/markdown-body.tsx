import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

import { Bullets, Cell, Code, CodeBlock, ExternalLink, folderColour, Heading, Item, Paragraph, Prose, Quote, Rule, ScrollTable, TagLink, WikiLink } from "@/components/ui";
import { withoutTitle } from "@/lib/notes/body";
import { type KnownNotes, remarkTags, remarkWikiLinks } from "@/lib/notes/wikilinks";
import { TaskBox } from "./task-box";

// The titles the page knows, as plain entries so a server page can hand them to the editor's preview.
export type KnownEntries = [title: string, note: { id: string; folder: string }][];

// The box GFM puts first in a task item; the item swaps it for one that knows its line.
type Ticking = { id: string; version: number };
const Check = ({ checked }: { checked?: boolean }) => <TaskBox checked={Boolean(checked)} />;

function bindBoxes(children: ReactNode, bind: (box: ReactElement<{ checked?: boolean }>) => ReactNode): ReactNode {
  return Children.map(children, (child) => {
    if (!isValidElement(child)) return child;
    if (child.type === Check) return bind(child as ReactElement<{ checked?: boolean }>);
    // A loose list wraps the box in its paragraph.
    if (child.type === Paragraph) return cloneElement(child as ReactElement<{ children?: ReactNode }>, undefined, bindBoxes((child.props as { children?: ReactNode }).children, bind));
    return child;
  });
}

// RNC-08: every element is a `components/ui` primitive and no HTML renderer is installed, so raw HTML stays text.
const components = (ticking?: Ticking): Components => ({
  h1: ({ children }) => <Heading level={1}>{children}</Heading>,
  h2: ({ children }) => <Heading level={2}>{children}</Heading>,
  h3: ({ children }) => <Heading level={3}>{children}</Heading>,
  h4: ({ children }) => <Heading level={4}>{children}</Heading>,
  h5: ({ children }) => <Heading level={5}>{children}</Heading>,
  h6: ({ children }) => <Heading level={6}>{children}</Heading>,
  p: Paragraph,
  ul: Bullets,
  ol: ({ children }) => <Bullets ordered>{children}</Bullets>,
  input: Check,
  li: ({ node, className, children }) => {
    const line = node?.position?.start.line;
    if (!className?.includes("task-list-item")) return <Item>{children}</Item>;
    return <Item task>{bindBoxes(children, (box) => <TaskBox key={`${line}:${box.props.checked}`} checked={Boolean(box.props.checked)} line={line} note={ticking} />)}</Item>;
  },
  blockquote: Quote,
  hr: Rule,
  code: Code,
  pre: CodeBlock,
  table: ScrollTable,
  th: ({ children }) => <Cell header>{children}</Cell>,
  td: ({ children }) => <Cell>{children}</Cell>,
  a: ({ href = "", children, ...props }) => {
    const wiki = props as { "data-folder"?: string; "data-pending"?: string; "data-tag"?: string };
    if (wiki["data-tag"] !== undefined) return <TagLink href={href}>{children}</TagLink>;
    if (wiki["data-folder"] !== undefined) return <WikiLink href={href} folderColour={folderColour(wiki["data-folder"])}>{children}</WikiLink>;
    if (wiki["data-pending"] !== undefined) return <WikiLink href={href} pending>{children}</WikiLink>;
    // Only a path inside Nodex stays in the tab; `//host`, `https:`, `#x` and the rest leave it.
    return /^\/(?!\/)/.test(href) ? <WikiLink href={href}>{children}</WikiLink> : <ExternalLink href={href}>{children}</ExternalLink>;
  },
});

// Without a note to save, one set serves every render, so a preview that re-renders at each key keeps its elements.
const plain = components();

// RC-59: a note's body rendered, its `[[links]]` leading to their notes or to creating them and its `#tags` to the notes that
// carry them. A body that opens with its «# Title» shows without it: the page names the note already.
// `inline` drops the reading column's margins, for one line of the diary. `ticking` makes the task boxes save the note.
export function MarkdownBody({ body, known, inline, ticking }: { body: string; known: KnownEntries; inline?: boolean; ticking?: Ticking }) {
  const notes: KnownNotes = new Map(known);
  return (
    <Prose inline={inline}>
      <Markdown remarkPlugins={[remarkGfm, [remarkWikiLinks, { known: notes }], remarkTags]} components={ticking ? components(ticking) : plain}>
        {inline ? body : withoutTitle(body)}
      </Markdown>
    </Prose>
  );
}
