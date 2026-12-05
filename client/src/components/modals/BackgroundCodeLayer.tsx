import React, { useEffect, useState } from 'react';

interface CodeStreamConfig {
  lines: string[];
  initialCharCount: number;
  speedMs: number;
}

const STREAM_TWO_SUM: CodeStreamConfig = {
  initialCharCount: 420,
  speedMs: 36,
  lines: [
    '// Two Sum - O(n) optimal hash-map pass',
    'export function twoSum(nums: number[], target: number): number[] {',
    '  const seen = new Map<number, number>();',
    '  for (let i = 0; i < nums.length; i++) {',
    '    const complement = target - nums[i];',
    '    if (seen.has(complement)) {',
    '      return [seen.get(complement)!, i];',
    '    }',
    '    seen.set(nums[i], i);',
    '  }',
    '  return [];',
    '}',
    '',
    '// Binary Search on rotated sorted array',
    'export function searchRotated(nums: number[], target: number): number {',
    '  let left = 0;',
    '  let right = nums.length - 1;',
    '  while (left <= right) {',
    '    const mid = (left + right) >> 1;',
    '    if (nums[mid] === target) return mid;',
    '    if (nums[left] <= nums[mid]) {',
    '      if (target >= nums[left] && target < nums[mid]) {',
    '        right = mid - 1;',
    '      } else {',
    '        left = mid + 1;',
    '      }',
    '    } else {',
    '      if (target > nums[mid] && target <= nums[right]) {',
    '        left = mid + 1;',
    '      } else {',
    '        right = mid - 1;',
    '      }',
    '    }',
    '  }',
    '  return -1;',
    '}',
    '',
    '// Status: "OK" • 48/48 cases passed in 0.04ms',
  ],
};

const STREAM_TRAPPING_RAIN: CodeStreamConfig = {
  initialCharCount: 460,
  speedMs: 32,
  lines: [
    '// Trapping Rain Water - O(n) two-pointer pass',
    'int trap(vector<int>& height) {',
    '  int left = 0;',
    '  int right = height.size() - 1;',
    '  int leftMax = 0, rightMax = 0;',
    '  int water = 0;',
    '  while (left < right) {',
    '    if (height[left] < height[right]) {',
    '      leftMax = max(leftMax, height[left]);',
    '      water += leftMax - height[left];',
    '      left++;',
    '    } else {',
    '      rightMax = max(rightMax, height[right]);',
    '      water += rightMax - height[right];',
    '      right--;',
    '    }',
    '  }',
    '  return water;',
    '}',
    '',
    '// Kadane Maximum Subarray - O(n) time, O(1) space',
    'int maxSubArray(vector<int>& nums) {',
    '  int current = nums[0];',
    '  int best = nums[0];',
    '  for (int i = 1; i < nums.size(); i++) {',
    '    current = max(nums[i], current + nums[i]);',
    '    best = max(best, current);',
    '  }',
    '  return best;',
    '}',
    '',
    '// Benchmark: "OK" • 320/320 passed in 0.08ms',
  ],
};

const STREAM_LRU_CACHE: CodeStreamConfig = {
  initialCharCount: 440,
  speedMs: 40,
  lines: [
    '# LRU Cache - O(1) get and put operations',
    'def create_lru_cache(capacity: int):',
    '  cache = OrderedDict()',
    '  def get(key: int) -> int:',
    '    if key not in cache:',
    '      return -1',
    '    cache.move_to_end(key)',
    '    return cache[key]',
    '',
    '  def put(key: int, value: int) -> List:',
    '    if key in cache:',
    '      cache.move_to_end(key)',
    '    cache[key] = value',
    '    if len(cache) > capacity:',
    '      cache.popitem(last=False)',
    '    return ["OK"]',
    '  return get, put',
    '',
    '# Merge K Sorted Lists - Min-Heap O(N log k)',
    'def merge_k_lists(lists: List) -> List:',
    '  heap = []',
    '  for idx, node in enumerate(lists):',
    '    if node:',
    '      heappush(heap, (node.val, idx, node))',
    '  result = []',
    '  while heap:',
    '    val, idx, node = heappop(heap)',
    '    result.append(val)',
    '    if node.next:',
    '      heappush(heap, (node.next.val, idx, node.next))',
    '  return result',
    '',
    '# Runner: "OK" • 132/132 passed in 0.06ms',
  ],
};

const KEYWORDS = new Set([
  'function',
  'const',
  'let',
  'for',
  'if',
  'else',
  'return',
  'while',
  'int',
  'def',
  'export',
  'new',
  'in',
  'not',
  'and',
]);

const TYPES = new Set(['Map', 'number', 'vector', 'List', 'OrderedDict']);

function renderHighlightedLine(line: string): React.ReactNode {
  const slashCommentIdx = line.indexOf('//');
  const hashCommentIdx = line.trimStart().startsWith('#') ? line.indexOf('#') : -1;
  const commentIdx =
    slashCommentIdx >= 0 ? slashCommentIdx : hashCommentIdx >= 0 ? hashCommentIdx : -1;

  const codePart = commentIdx >= 0 ? line.slice(0, commentIdx) : line;
  const commentPart = commentIdx >= 0 ? line.slice(commentIdx) : '';

  const tokens = codePart.split(
    /("[^"]*"|\s+|[(){}[\]<>,.;:!]|\+\+|--|\+=|-=|===|==|<=|>=|>>|<|>|\+|-)/g
  );

  return (
    <>
      {tokens.map((tok, idx) => {
        if (!tok) return null;
        if (KEYWORDS.has(tok)) {
          return (
            <span key={idx} className="text-[#FBBF24]">
              {tok}
            </span>
          );
        }
        if (TYPES.has(tok)) {
          return (
            <span key={idx} className="text-[#7DD3FC]">
              {tok}
            </span>
          );
        }
        if (/^(?:"[^"]*"|\d+)$/.test(tok)) {
          return (
            <span key={idx} className="text-[#34D399]">
              {tok}
            </span>
          );
        }
        return (
          <span key={idx} className="text-[#F8FAFC]">
            {tok}
          </span>
        );
      })}
      {commentPart && <span className="text-[#94A3B8]">{commentPart}</span>}
    </>
  );
}

const LiveCodeStream: React.FC<{ config: CodeStreamConfig }> = ({ config }) => {
  const fullText = config.lines.join('\n');
  const [charCount, setCharCount] = useState(config.initialCharCount);

  useEffect(() => {
    const timer = setInterval(() => {
      setCharCount((prev) => (prev >= fullText.length + 28 ? 24 : prev + 1));
    }, config.speedMs);
    return () => clearInterval(timer);
  }, [fullText.length, config.speedMs]);

  const clamped = Math.min(charCount, fullText.length);
  const visibleLines = fullText.slice(0, clamped).split('\n');
  const activeLineIndex = Math.max(0, visibleLines.length - 1);

  return (
    <div className="font-mono text-[12px] leading-6 opacity-20 overflow-hidden">
      {config.lines.map((_, lineIdx) => {
        const lineText = visibleLines[lineIdx];
        if (lineText === undefined) return null;
        const isTypingLine = lineIdx === activeLineIndex;
        const lineNum = String(lineIdx + 1).padStart(2, '0');
        return (
          <div
            key={lineIdx}
            className={`flex items-start px-2 rounded-sm whitespace-pre ${
              isTypingLine ? 'bg-amber-500/[0.03]' : ''
            }`}
          >
            <span className="w-7 flex-shrink-0 text-right pr-3 text-[11px] text-zinc-600 select-none">
              {lineNum}
            </span>
            <span className="flex-1 min-w-0">
              {renderHighlightedLine(lineText)}
              {isTypingLine && (
                <span className="inline-block w-2 h-4 bg-amber-400/70 animate-pulse align-middle ml-0.5" />
              )}
            </span>
          </div>
        );
      })}
    </div>
  );
};

export const BackgroundCodeLayer: React.FC = () => {
  return (
    <div className="fixed inset-0 w-screen h-screen overflow-hidden pointer-events-none select-none z-0 bg-[#050507]">
      {/* Full-Screen Multi-Column Live Code Canvas */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 p-8 h-full w-full">
        <LiveCodeStream config={STREAM_TWO_SUM} />
        <div className="hidden md:block">
          <LiveCodeStream config={STREAM_TRAPPING_RAIN} />
        </div>
        <div className="hidden lg:block">
          <LiveCodeStream config={STREAM_LRU_CACHE} />
        </div>
      </div>

      {/* Soft Center Readability Mask */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle 340px at center, rgba(5,5,7,0.88) 0%, rgba(5,5,7,0.20) 75%, transparent 100%)',
        }}
      />
    </div>
  );
};
