import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

import { Bullets, Cell, Code, CodeBlock, ExternalLink, folderColour, Heading, Item, Paragraph, Prose, Quote, Rule, ScrollTable, WikiLink } from "@/components/ui";
import { type KnownNotes, remarkWikiLinks } from "@/lib/notes/wikilinks";

// The titles the page knows, as plain entries so a server page can hand them to the editor's preview.
export type KnownEntries = [title: string, note: { id: string; folder: string }][];

// RNC-08: every element is a `components/ui` primitive and no HTML renderer is installed, so raw HTML stays text.
const components: Components = {
  h1: ({ children }) => <Heading level={1}>{children}</Heading>,
  h2: ({ children }) => <Heading level={2}>{children}</Heading>,
  h3: ({ children }) => <Heading level={3}>{children}</Heading>,
  h4: ({ children }) => <Heading level={4}>{children}</Heading>,
  h5: ({ children }) => <Heading level={5}>{children}</Heading>,
  h6: ({ children }) => <Heading level={6}>{children}</Heading>,
  p: Paragraph,
  ul: Bullets,
  ol: ({ children }) => <Bullets ordered>{children}</Bullets>,
  li: Item,
  blockquote: Quote,
  hr: Rule,
  code: Code,
  pre: CodeBlock,
  table: ScrollTable,
  th: ({ children }) => <Cell header>{children}</Cell>,
  td: ({ children }) => <Cell>{children}</Cell>,
  a: ({ href = "", children, ...props }) => {
    const wiki = props as { "data-folder"?: string; "data-pending"?: string };
    if (wiki["data-folder"] !== undefined) return <WikiLink href={href} folderColour={folderColour(wiki["data-folder"])}>{children}</WikiLink>;
    if (wiki["data-pending"] !== undefined) return <WikiLink href={href} pending>{children}</WikiLink>;
    // Only a path inside Cerebro stays in the tab; `//host`, `https:`, `#x` and the rest leave it.
    return /^\/(?!\/)/.test(href) ? <WikiLink href={href}>{children}</WikiLink> : <ExternalLink href={href}>{children}</ExternalLink>;
  },
};

// RC-29: a note's body rendered, its `[[links]]` leading to their notes or to creating them.
// `inline` drops the reading column's measure and margins, for one line of the diary.
export function MarkdownBody({ body, known, inline }: { body: string; known: KnownEntries; inline?: boolean }) {
  const notes: KnownNotes = new Map(known);
  return (
    <Prose inline={inline}>
      <Markdown remarkPlugins={[remarkGfm, [remarkWikiLinks, { known: notes }]]} components={components}>
        {body}
      </Markdown>
    </Prose>
  );
}
