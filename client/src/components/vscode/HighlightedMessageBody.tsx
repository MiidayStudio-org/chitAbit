import React, { useMemo, useState } from 'react';
import ReactMarkdown, { Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { parseMessageLanguageAndContent } from '../../utils/shikiHighlighter';
import { CodeBlock } from './CodeBlock';

export interface HighlightedMessageBodyProps {
  rawContent: string;
  messageLanguage?: string;
  theme?: string;
  highlightAllMessages?: boolean;
  onAskBot?: (query: string) => void;
  onHashtagClick?: (hashtag: string) => void;
  isDraft?: boolean;
  isLightMode?: boolean;
}

const SpoilerToken: React.FC<{ text: string }> = ({ text }) => {
  const [revealed, setRevealed] = useState(false);
  return (
    <span
      role="button"
      tabIndex={0}
      onClick={(e) => {
        e.stopPropagation();
        setRevealed((prev) => !prev);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          setRevealed((prev) => !prev);
        }
      }}
      title={revealed ? 'Click to hide spoiler' : 'Click to reveal spoiler'}
      className={`px-1 rounded cursor-pointer transition-all select-none ${
        revealed
          ? 'bg-[#3c3c3c]/70 text-[#cccccc]'
          : 'bg-[#474747] text-transparent blur-[4px] hover:blur-[2px]'
      }`}
    >
      {text}
    </span>
  );
};

function preprocessSpoilersAndHashtags(input: string): string {
  // Split by fenced code blocks and inline code so we never alter code syntax
  const parts = input.split(/(```[\s\S]*?```|`[^`]+`)/g);
  return parts
    .map((part, idx) => {
      if (idx % 2 === 1) return part;
      let out = part.replace(/\|\|([^|\n]+)\|\|/g, (_, inner: string) => {
        return `[${inner}](spoiler://${encodeURIComponent(inner)})`;
      });
      out = out.replace(/(^|\s)#([a-zA-Z0-9_]{2,32})\b/g, (_, prefix: string, tag: string) => {
        return `${prefix}[#${tag}](hashtag://${encodeURIComponent(tag)})`;
      });
      return out;
    })
    .join('');
}

export const HighlightedMessageBody: React.FC<HighlightedMessageBodyProps> = ({
  rawContent,
  messageLanguage = 'typescript',
  theme = 'dark-plus',
  onAskBot,
  onHashtagClick,
  isDraft = false,
  isLightMode = false,
}) => {
  const { content: cleanContent } = useMemo(
    () => parseMessageLanguageAndContent(rawContent, messageLanguage),
    [rawContent, messageLanguage]
  );

  const processedContent = useMemo(
    () => preprocessSpoilersAndHashtags(cleanContent),
    [cleanContent]
  );

  const markdownComponents: Components = useMemo(
    () => ({
      code({ className, children, ...props }) {
        const match = /language-(\w+)/.exec(className || '');
        const codeText = String(children).replace(/\n$/, '');
        if (match || codeText.includes('\n')) {
          return (
            <CodeBlock
              language={match ? match[1] : ''}
              code={codeText}
              onAskBot={onAskBot}
              isLightMode={isLightMode}
              theme={theme}
            />
          );
        }
        return (
          <code
            className="px-1.5 py-0.5 rounded bg-[#181818] border border-[#3c3c3c] text-[#007acc] font-vscode-code text-[12px]"
            {...props}
          >
            {children}
          </code>
        );
      },
      a({ href, children }) {
        if (href?.startsWith('spoiler://')) {
          const decoded = decodeURIComponent(href.slice('spoiler://'.length));
          return <SpoilerToken text={decoded} />;
        }
        if (href?.startsWith('hashtag://')) {
          const tag = decodeURIComponent(href.slice('hashtag://'.length));
          return (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onHashtagClick?.(`#${tag}`);
              }}
              className="text-[#007acc] hover:underline font-vscode-code cursor-pointer"
            >
              #{tag}
            </button>
          );
        }
        return (
          <a
            href={href}
            target="_blank"
            rel="noreferrer"
            className="text-[#3794ff] hover:underline"
          >
            {children}
          </a>
        );
      },
      p({ children }) {
        return <p className="my-0.5 leading-relaxed">{children}</p>;
      },
      h1({ children }) {
        return <h1 className="text-base font-bold text-[#cccccc] mt-1 mb-0.5">{children}</h1>;
      },
      h2({ children }) {
        return <h2 className="text-[15px] font-bold text-[#cccccc] mt-1 mb-0.5">{children}</h2>;
      },
      h3({ children }) {
        return <h3 className="text-[14px] font-semibold text-[#cccccc] mt-1 mb-0.5">{children}</h3>;
      },
      ul({ children }) {
        return <ul className="list-disc list-inside my-1 space-y-0.5">{children}</ul>;
      },
      ol({ children }) {
        return <ol className="list-decimal list-inside my-1 space-y-0.5">{children}</ol>;
      },
      blockquote({ children }) {
        return (
          <blockquote className="border-l-2 border-[#007acc] pl-2.5 my-1 text-[#9d9d9d] italic">
            {children}
          </blockquote>
        );
      },
      strong({ children }) {
        return <strong className="font-bold text-white">{children}</strong>;
      },
    }),
    [onAskBot, onHashtagClick, isLightMode, theme]
  );

  return (
    <div className="text-[13px] leading-relaxed break-words text-[#cccccc] font-vscode-ui">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
        {processedContent}
      </ReactMarkdown>
      {isDraft && (
        <span className="inline-block w-1.5 h-3.5 bg-[#007acc] animate-pulse align-middle ml-0.5" />
      )}
    </div>
  );
};
