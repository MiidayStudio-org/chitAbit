import React, { useState } from 'react';
import { BarChart3, Plus, Trash2, X, CheckCircle2 } from 'lucide-react';

export interface PollCreatePayload {
  question: string;
  options: string[];
  isMultiple: boolean;
  isAnonymous: boolean;
  isQuiz: boolean;
  correctOptionIndex: number | null;
  explanation: string;
}

export interface PollCreatorModalProps {
  isOpen: boolean;
  onCreatePoll: (payload: PollCreatePayload) => Promise<void>;
  onClose: () => void;
}

export const PollCreatorModal: React.FC<PollCreatorModalProps> = ({
  isOpen,
  onCreatePoll,
  onClose,
}) => {
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState<string[]>(['', '']);
  const [isMultiple, setIsMultiple] = useState(false);
  const [isAnonymous, setIsAnonymous] = useState(true);
  const [isQuiz, setIsQuiz] = useState(false);
  const [correctOptionIndex, setCorrectOptionIndex] = useState<number>(0);
  const [explanation, setExplanation] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const cleanOptions = options.map((o) => o.trim()).filter(Boolean);
  const canSubmit = question.trim().length > 0 && cleanOptions.length >= 2 && !submitting;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    try {
      await onCreatePoll({
        question: question.trim(),
        options: cleanOptions,
        isMultiple: isQuiz ? false : isMultiple,
        isAnonymous,
        isQuiz,
        correctOptionIndex: isQuiz ? correctOptionIndex : null,
        explanation: isQuiz ? explanation.trim() : '',
      });
      setQuestion('');
      setOptions(['', '']);
      setExplanation('');
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-xl bg-[#252526] border border-[#3c3c3c] shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-[#3c3c3c] flex items-center justify-between bg-[#181818]">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#cccccc]">
            <BarChart3 className="w-4 h-4 text-[#007acc]" />
            <span>Create Poll / Quiz</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-[#858585] hover:text-[#cccccc] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 overflow-y-auto">
          <div>
            <label className="block text-[11px] font-vscode-code text-[#9d9d9d] mb-1">
              Question
            </label>
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask a question..."
              autoFocus
              className="w-full px-3 py-2 rounded-lg bg-[#181818] border border-[#3c3c3c] text-xs text-[#cccccc] outline-none focus:border-[#007acc]"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-[11px] font-vscode-code text-[#9d9d9d]">Options</label>
            {options.map((opt, idx) => (
              <div key={idx} className="flex items-center gap-2">
                {isQuiz && (
                  <button
                    type="button"
                    onClick={() => setCorrectOptionIndex(idx)}
                    title="Mark as correct answer"
                    className={`p-1 rounded-full cursor-pointer ${
                      correctOptionIndex === idx ? 'text-[#89d185]' : 'text-[#858585]'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                  </button>
                )}
                <input
                  type="text"
                  value={opt}
                  onChange={(e) =>
                    setOptions((prev) => prev.map((item, i) => (i === idx ? e.target.value : item)))
                  }
                  placeholder={`Option ${idx + 1}`}
                  className="flex-1 px-3 py-1.5 rounded-lg bg-[#181818] border border-[#3c3c3c] text-xs text-[#cccccc] outline-none focus:border-[#007acc]"
                />
                {options.length > 2 && (
                  <button
                    type="button"
                    onClick={() => setOptions((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1 text-[#858585] hover:text-[#f48771] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
            {options.length < 8 && (
              <button
                type="button"
                onClick={() => setOptions((prev) => [...prev, ''])}
                className="inline-flex items-center gap-1.5 text-[11px] text-[#3794ff] hover:underline cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Option</span>
              </button>
            )}
          </div>

          <div className="pt-2 border-t border-[#3c3c3c] space-y-2 text-xs text-[#cccccc]">
            <label className="flex items-center justify-between cursor-pointer">
              <span>Anonymous Voting</span>
              <input
                type="checkbox"
                checked={isAnonymous}
                onChange={(e) => setIsAnonymous(e.target.checked)}
                className="accent-[#007acc]"
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span>Multiple Answers</span>
              <input
                type="checkbox"
                checked={isMultiple}
                disabled={isQuiz}
                onChange={(e) => setIsMultiple(e.target.checked)}
                className="accent-[#007acc]"
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span>Quiz Mode (1 correct answer)</span>
              <input
                type="checkbox"
                checked={isQuiz}
                onChange={(e) => setIsQuiz(e.target.checked)}
                className="accent-[#89d185]"
              />
            </label>
          </div>

          {isQuiz && (
            <div>
              <label className="block text-[11px] font-vscode-code text-[#9d9d9d] mb-1">
                Explanation (shown after voting)
              </label>
              <input
                type="text"
                value={explanation}
                onChange={(e) => setExplanation(e.target.value)}
                placeholder="Why this answer is correct..."
                className="w-full px-3 py-1.5 rounded-lg bg-[#181818] border border-[#3c3c3c] text-xs text-[#cccccc] outline-none focus:border-[#89d185]"
              />
            </div>
          )}
        </div>

        <div className="px-4 py-3 border-t border-[#3c3c3c] bg-[#181818] flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg text-xs text-[#9d9d9d] hover:text-[#cccccc] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!canSubmit}
            className="px-4 py-1.5 rounded-lg bg-[#007acc] text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
          >
            {submitting ? 'Creating...' : 'Create Poll'}
          </button>
        </div>
      </form>
    </div>
  );
};
