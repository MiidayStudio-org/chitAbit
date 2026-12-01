import React, { useMemo } from 'react';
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
  isDraft?: boolean;
  isLightMode?: boolean;
}

export const HighlightedMessageBody: React.FC<HighlightedMessageBodyProps> = ({
  rawContent,
  messageLanguage = 'typescript',
  theme = 'dark-plus',
  onAskBot,
  isDraft = false,
  isLightMode = false,
}) => {
  const { content: cleanContent } = useMemo(
    () => parseMessageLanguageAndContent(rawContent, messageLanguage),
    [rawContent, messageLanguage]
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
            className="px-1.5 py-0.5 rounded bg-[#11111b] border border-[#313244] text-[#cba6f7] font-vscode-code text-[12px]"
            {...props}
          >
            {children}
          </code>
        );
      },
      a({ href, children }) {
        return (
          <a
            href={href}
            target="_blank"
            rel="noreferrer"
            className="text-[#89b4fa] hover:underline"
          >
            {children}
          </a>
        );
      },
      p({ children }) {
        return <p className="my-0.5 leading-relaxed">{children}</p>;
      },
      h1({ children }) {
        return <h1 className="text-base font-bold text-[#cdd6f4] mt-1 mb-0.5">{children}</h1>;
      },
      h2({ children }) {
        return <h2 className="text-[15px] font-bold text-[#cdd6f4] mt-1 mb-0.5">{children}</h2>;
      },
      h3({ children }) {
        return <h3 className="text-[14px] font-semibold text-[#cdd6f4] mt-1 mb-0.5">{children}</h3>;
      },
      ul({ children }) {
        return <ul className="list-disc list-inside my-1 space-y-0.5">{children}</ul>;
      },
      ol({ children }) {
        return <ol className="list-decimal list-inside my-1 space-y-0.5">{children}</ol>;
      },
      blockquote({ children }) {
        return (
          <blockquote className="border-l-2 border-[#cba6f7] pl-2.5 my-1 text-[#a6adc8] italic">
            {children}
          </blockquote>
        );
      },
      strong({ children }) {
        return <strong className="font-bold text-white">{children}</strong>;
      },
    }),
    [onAskBot, isLightMode, theme]
  );

  return (
    <div className="text-[13px] leading-relaxed break-words text-[#cdd6f4] font-vscode-ui">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
        {cleanContent}
      </ReactMarkdown>
      {isDraft && (
        <span className="inline-block w-1.5 h-3.5 bg-[#cba6f7] animate-pulse align-middle ml-0.5" />
      )}
    </div>
  );
};
