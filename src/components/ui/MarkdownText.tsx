import React from 'react';

function renderInlineFormatting(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      parts.push(text.slice(lastIdx, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={key++} className="font-semibold text-[#171717]">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={key++}
          className="px-1.5 py-0.5 rounded bg-[#E6EFE6] text-[#2B4524] font-mono text-[11px]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(
        <em key={key++} className="italic text-[#4B5563]">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIdx = regex.lastIndex;
  }

  if (lastIdx < text.length) {
    parts.push(text.slice(lastIdx));
  }

  return parts;
}

/**
 * Lightweight, safe markdown-to-JSX renderer for DAWAI AI briefings & assistant replies.
 */
export const MarkdownText: React.FC<{ content: string; invert?: boolean }> = ({
  content,
  invert = false,
}) => {
  const lines = content.split('\n');
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];
  let blockKey = 0;

  const flushList = () => {
    if (listItems.length === 0) return;
    blocks.push(
      <ul key={`ul-${blockKey++}`} className="space-y-1.5 pl-4 list-disc">
        {listItems.map((item, idx) => (
          <li key={idx} className="leading-relaxed">
            {invert ? item : renderInlineFormatting(item)}
          </li>
        ))}
      </ul>
    );
    listItems = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      continue;
    }

    if (line.startsWith('### ') || line.startsWith('## ')) {
      flushList();
      const heading = line.replace(/^#{2,3}\s+/, '');
      blocks.push(
        <div
          key={`h-${blockKey++}`}
          className={`font-display font-bold text-xs pt-1 ${
            invert ? 'text-white' : 'text-[#171717]'
          }`}
        >
          {heading}
        </div>
      );
      continue;
    }

    if (line.startsWith('- ') || line.startsWith('* ')) {
      listItems.push(line.slice(2));
      continue;
    }

    flushList();
    blocks.push(
      <p key={`p-${blockKey++}`} className="leading-relaxed">
        {invert ? line : renderInlineFormatting(line)}
      </p>
    );
  }

  flushList();

  return <div className="space-y-2">{blocks}</div>;
};
