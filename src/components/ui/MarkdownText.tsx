import React from 'react';

function renderInlineFormatting(text: string, invert = false): React.ReactNode[] {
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
        <strong
          key={key++}
          className={invert ? 'font-semibold text-white' : 'font-semibold text-[#171717]'}
        >
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={key++}
          className={`px-1.5 py-0.5 rounded font-mono text-[11px] ${
            invert ? 'bg-white/15 text-white' : 'bg-[#E6EFE6] text-[#2B4524]'
          }`}
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(
        <em key={key++} className={invert ? 'italic text-white/90' : 'italic text-[#4B5563]'}>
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

function isTableSeparatorLine(line: string): boolean {
  return /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?$/.test(line);
}

function parseTableRow(line: string): string[] {
  const trimmed = line.replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

/**
 * Lightweight, safe markdown-to-JSX renderer for DAWAI AI briefings & assistant replies.
 * Supports headings (##, ###, ####), bullet lists, numbered lists, and markdown tables.
 */
export const MarkdownText: React.FC<{ content: string; invert?: boolean }> = ({
  content,
  invert = false,
}) => {
  const lines = content.split('\n');
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];
  let orderedItems: string[] = [];
  let blockKey = 0;

  const flushList = () => {
    if (listItems.length > 0) {
      blocks.push(
        <ul key={`ul-${blockKey++}`} className="space-y-1.5 pl-4 list-disc">
          {listItems.map((item, idx) => (
            <li key={idx} className="leading-relaxed">
              {renderInlineFormatting(item, invert)}
            </li>
          ))}
        </ul>
      );
      listItems = [];
    }
    if (orderedItems.length > 0) {
      blocks.push(
        <ol key={`ol-${blockKey++}`} className="space-y-1.5 pl-4 list-decimal">
          {orderedItems.map((item, idx) => (
            <li key={idx} className="leading-relaxed">
              {renderInlineFormatting(item, invert)}
            </li>
          ))}
        </ol>
      );
      orderedItems = [];
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) {
      flushList();
      continue;
    }

    // Markdown table block detection: header row + separator row + >= 0 body rows
    if (
      line.includes('|') &&
      i + 1 < lines.length &&
      isTableSeparatorLine(lines[i + 1].trim())
    ) {
      flushList();
      const headers = parseTableRow(line);
      const rows: string[][] = [];
      let j = i + 2;
      while (j < lines.length) {
        const rowLine = lines[j].trim();
        if (!rowLine || !rowLine.includes('|')) break;
        rows.push(parseTableRow(rowLine));
        j++;
      }
      i = j - 1;

      blocks.push(
        <div
          key={`tbl-${blockKey++}`}
          className="overflow-x-auto rounded-lg border border-[#DCE5DC] bg-white my-1"
        >
          <table className="w-full text-left border-collapse text-[11px]">
            <thead>
              <tr className="bg-[#FAFDF9] border-b border-[#E5ECE5] text-[#718096] font-semibold">
                {headers.map((h, idx) => (
                  <th key={idx} className="py-2 px-2.5 whitespace-nowrap">
                    {renderInlineFormatting(h, false)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2EE] text-[#171717]">
              {rows.map((cells, rIdx) => (
                <tr key={rIdx} className="hover:bg-[#F7FAF7]">
                  {headers.map((_, cIdx) => (
                    <td key={cIdx} className="py-2 px-2.5 align-top tabular-nums">
                      {renderInlineFormatting(cells[cIdx] ?? '', false)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    if (line.startsWith('#### ') || line.startsWith('### ') || line.startsWith('## ')) {
      flushList();
      const heading = line.replace(/^#{2,4}\s+/, '');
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
      if (orderedItems.length > 0) flushList();
      listItems.push(line.slice(2));
      continue;
    }

    const orderedMatch = line.match(/^\d+\.\s+(.+)$/);
    if (orderedMatch) {
      if (listItems.length > 0) flushList();
      orderedItems.push(orderedMatch[1]);
      continue;
    }

    flushList();
    blocks.push(
      <p key={`p-${blockKey++}`} className="leading-relaxed">
        {renderInlineFormatting(line, invert)}
      </p>
    );
  }

  flushList();

  return <div className="space-y-2">{blocks}</div>;
};
