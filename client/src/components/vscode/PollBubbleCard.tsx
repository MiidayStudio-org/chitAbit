import React, { useEffect, useState, useCallback } from 'react';
import { Socket } from 'socket.io-client';
import { BarChart3, CheckCircle2, XCircle, HelpCircle } from 'lucide-react';

export interface PollView {
  id: string;
  channelId: string | null;
  dmRecipientId: string | null;
  creatorId: string;
  question: string;
  options: string[];
  isMultiple: boolean;
  isAnonymous: boolean;
  isQuiz: boolean;
  correctOptionIndex: number | null;
  explanation: string;
  counts: number[];
  totalVoters: number;
  myVotes: number[];
}

export interface PollBubbleCardProps {
  pollId: string;
  socket?: Socket | null;
}

export const PollBubbleCard: React.FC<PollBubbleCardProps> = ({ pollId, socket }) => {
  const [poll, setPoll] = useState<PollView | null>(null);
  const [selectedMulti, setSelectedMulti] = useState<number[]>([]);
  const [voting, setVoting] = useState(false);

  const loadPoll = useCallback(async () => {
    try {
      const res = await fetch(`/api/platform/polls/${pollId}`);
      if (!res.ok) return;
      const data = (await res.json()) as { poll?: PollView };
      if (data.poll) {
        setPoll(data.poll);
        setSelectedMulti(data.poll.myVotes || []);
      }
    } catch {
      // Ignore transient load errors
    }
  }, [pollId]);

  useEffect(() => {
    void loadPoll();
  }, [loadPoll]);

  useEffect(() => {
    if (!socket) return;
    const onPollUpdated = (data: { pollId: string }) => {
      if (data.pollId === pollId) void loadPoll();
    };
    socket.on('poll:updated', onPollUpdated);
    return () => {
      socket.off('poll:updated', onPollUpdated);
    };
  }, [socket, pollId, loadPoll]);

  const submitVote = async (indices: number[]) => {
    if (!poll || indices.length === 0 || voting) return;
    setVoting(true);
    try {
      const res = await fetch(`/api/platform/polls/${pollId}/vote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ optionIndices: indices }),
      });
      if (res.ok) {
        const data = (await res.json()) as { poll?: PollView };
        if (data.poll) setPoll(data.poll);
        socket?.emit('poll:vote', {
          pollId,
          channelId: poll.channelId,
          dmRecipientId: poll.dmRecipientId,
        });
      }
    } finally {
      setVoting(false);
    }
  };

  if (!poll) {
    return (
      <div className="p-3 rounded-xl bg-[#181818] border border-[#3c3c3c] text-xs font-vscode-code text-[#858585]">
        Loading poll...
      </div>
    );
  }

  const hasVoted = poll.myVotes.length > 0;
  const totalVotesSum = Math.max(1, poll.counts.reduce((a, b) => a + b, 0));

  return (
    <div className="w-72 sm:w-80 p-3.5 rounded-xl bg-[#181818] border border-[#3c3c3c] space-y-2.5">
      <div className="flex items-center justify-between text-[10px] font-vscode-code text-[#007acc] uppercase">
        <span className="flex items-center gap-1">
          {poll.isQuiz ? <HelpCircle className="w-3 h-3" /> : <BarChart3 className="w-3 h-3" />}
          {poll.isQuiz ? 'Quiz' : poll.isMultiple ? 'Multiple Choice' : 'Poll'}
        </span>
        <span className="text-[#858585]">
          {poll.isAnonymous ? 'Anonymous' : 'Public'} • {poll.totalVoters} vote
          {poll.totalVoters === 1 ? '' : 's'}
        </span>
      </div>

      <div className="text-[13px] font-semibold text-[#cccccc]">{poll.question}</div>

      <div className="space-y-1.5">
        {poll.options.map((opt, idx) => {
          const count = poll.counts[idx] || 0;
          const pct = Math.round((count / totalVotesSum) * 100);
          const isMine = poll.myVotes.includes(idx);
          const isSelectedMulti = selectedMulti.includes(idx);
          const isCorrect = poll.isQuiz && hasVoted && poll.correctOptionIndex === idx;
          const isWrongMine =
            poll.isQuiz && hasVoted && isMine && poll.correctOptionIndex !== idx;

          return (
            <button
              key={idx}
              type="button"
              onClick={() => {
                if (poll.isMultiple) {
                  setSelectedMulti((prev) =>
                    prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
                  );
                } else {
                  void submitVote([idx]);
                }
              }}
              className={`relative w-full text-left px-3 py-2 rounded-lg border overflow-hidden cursor-pointer transition-colors ${
                isCorrect
                  ? 'border-[#89d185]/60 bg-[#89d185]/10'
                  : isWrongMine
                  ? 'border-[#f48771]/60 bg-[#f48771]/10'
                  : isMine || isSelectedMulti
                  ? 'border-[#007acc]/60 bg-[#007acc]/10'
                  : 'border-[#3c3c3c] bg-[#252526] hover:border-[#474747]'
              }`}
            >
              {hasVoted && (
                <div
                  className="absolute inset-y-0 left-0 bg-[#007acc]/15 transition-all"
                  style={{ width: `${pct}%` }}
                />
              )}
              <div className="relative flex items-center justify-between gap-2 text-xs text-[#cccccc]">
                <span className="flex items-center gap-1.5 truncate">
                  {isCorrect && <CheckCircle2 className="w-3.5 h-3.5 text-[#89d185] flex-shrink-0" />}
                  {isWrongMine && <XCircle className="w-3.5 h-3.5 text-[#f48771] flex-shrink-0" />}
                  <span className="truncate">{opt}</span>
                </span>
                {hasVoted && (
                  <span className="text-[10px] font-vscode-code text-[#9d9d9d] flex-shrink-0">
                    {pct}%
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {poll.isMultiple && (
        <button
          type="button"
          disabled={selectedMulti.length === 0 || voting}
          onClick={() => void submitVote(selectedMulti)}
          className="w-full py-1.5 rounded-lg bg-[#007acc] text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
        >
          Vote
        </button>
      )}

      {poll.isQuiz && hasVoted && poll.explanation && (
        <div className="p-2 rounded-lg bg-[#252526] border border-[#89d185]/30 text-[11px] text-[#89d185]">
          {poll.explanation}
        </div>
      )}
    </div>
  );
};
