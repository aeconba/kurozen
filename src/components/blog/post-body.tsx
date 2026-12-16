import Link from "next/link";
import { Fragment } from "react";
import { parseInline, parseMarkdown, type Block } from "@/lib/blog";
import { PhotoView } from "../photo";
import { cn } from "../ui/cn";

/** Bold, italic and links, drawn as React elements (the text never becomes HTML). */
export const InlineText = ({ text }: { text: string }) => (
  <>
    {parseInline(text).map((part, index) => {
      if (part.type === "b") return <strong key={index} className="font-semibold text-fg">{part.text}</strong>;
      if (part.type === "i") return <em key={index}>{part.text}</em>;
      if (part.type === "a") {
        const className = "font-medium text-fg underline decoration-line-strong underline-offset-4 hover:decoration-fg";
        return part.href.startsWith("/") ? (
          <Link key={index} href={part.href} className={className}>{part.text}</Link>
        ) : (
          <a key={index} href={part.href} className={className} target="_blank" rel="noopener noreferrer nofollow">{part.text}</a>
        );
      }
      return <Fragment key={index}>{part.text}</Fragment>;
    })}
  </>
);

const BlockView = ({ block }: { block: Block }) => {
  switch (block.type) {
    case "h2":
      return <h2 className="mt-12 font-display text-2xl font-bold tracking-tight text-fg sm:text-[1.65rem]"><InlineText text={block.text} /></h2>;
    case "h3":
      return <h3 className="mt-8 font-display text-lg font-bold text-fg sm:text-xl"><InlineText text={block.text} /></h3>;
    case "p":
      return <p className="mt-5"><InlineText text={block.text} /></p>;
    case "quote":
      return <blockquote className="mt-6 border-l-2 border-fg pl-5 text-lg italic text-fg"><InlineText text={block.text} /></blockquote>;
    case "ul":
    case "ol": {
      const List = block.type;
      return (
        <List className={cn("mt-5 flex flex-col gap-2 pl-6", block.type === "ul" ? "list-disc" : "list-decimal", "marker:text-subtle")}>
          {block.items.map((item, index) => (
            <li key={index} className="pl-1"><InlineText text={item} /></li>
          ))}
        </List>
      );
    }
    case "img":
      return (
        <figure className="mt-8">
          <PhotoView photo={{ kind: "server", id: block.photoId, alt: block.alt }} alt={block.alt} sizes="aspect-[16/9]" className="overflow-hidden rounded-xl border border-line" />
          {block.alt && <figcaption className="mt-2 text-center text-sm text-subtle">{block.alt}</figcaption>}
        </figure>
      );
    case "hr":
      return <hr className="my-10 border-line" />;
  }
};

/** A post's body in reading type: 17–18 px, a comfortable measure, headings that keep the page's style. */
export const PostBody = ({ source, className }: { source: string; className?: string }) => (
  <div className={cn("text-[17px] leading-[1.75] text-muted sm:text-lg [&>*:first-child]:mt-0", className)}>
    {parseMarkdown(source).map((block, index) => (
      <BlockView key={index} block={block} />
    ))}
  </div>
);
