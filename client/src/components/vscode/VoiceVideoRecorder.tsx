import React, { useState, useRef, useEffect } from 'react';
import { Mic, Video, Square, Play, Pause, Send, X } from 'lucide-react';

export interface VoiceNotePayload {
  kind: 'voice' | 'video_note';
  blob: Blob;
  durationSec: number;
  waveform: number[];
}

export interface VoiceVideoRecorderProps {
  onSendMedia: (payload: VoiceNotePayload) => void;
}

export const VoiceVideoRecorder: React.FC<VoiceVideoRecorderProps> = ({ onSendMedia }) => {
  const [mode, setMode] = useState<'idle' | 'voice' | 'video_note'>('idle');
  const [seconds, setSeconds] = useState(0);
  const [waveform, setWaveform] = useState<number[]>([20, 35, 50, 30, 60, 40, 25]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const videoPreviewRef = useRef<HTMLVideoElement | null>(null);
  const waveformRef = useRef<number[]>([]);
  const secondsRef = useRef(0);

  const stopTracks = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    return () => stopTracks();
  }, []);

  const startRecording = async (targetMode: 'voice' | 'video_note') => {
    setErrorMsg(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia(
        targetMode === 'video_note'
          ? { audio: true, video: { width: 320, height: 320, facingMode: 'user' } }
          : { audio: true }
      );
      streamRef.current = stream;
      chunksRef.current = [];
      waveformRef.current = [];
      secondsRef.current = 0;
      setSeconds(0);
      setMode(targetMode);

      if (targetMode === 'video_note' && videoPreviewRef.current) {
        videoPreviewRef.current.srcObject = stream;
      }

      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.start(250);

      timerRef.current = setInterval(() => {
        secondsRef.current += 1;
        setSeconds(secondsRef.current);
        const bar = Math.floor(20 + Math.random() * 75);
        waveformRef.current = [...waveformRef.current.slice(-23), bar];
        setWaveform(waveformRef.current);
      }, 1000);
    } catch {
      setErrorMsg(
        targetMode === 'video_note'
          ? 'Camera/mic access denied'
          : 'Microphone access denied'
      );
      setTimeout(() => setErrorMsg(null), 3000);
    }
  };

  const finishRecording = (sendNow: boolean) => {
    const activeMode = mode;
    const recorder = recorderRef.current;
    if (!recorder || activeMode === 'idle') {
      stopTracks();
      setMode('idle');
      return;
    }

    recorder.onstop = () => {
      const mimeType =
        activeMode === 'video_note' ? 'video/webm' : 'audio/webm';
      const blob = new Blob(chunksRef.current, { type: mimeType });
      const finalWave =
        waveformRef.current.length > 0
          ? waveformRef.current
          : [25, 45, 70, 55, 80, 40, 60, 35, 50, 30];
      stopTracks();
      setMode('idle');
      if (sendNow && blob.size > 0) {
        onSendMedia({
          kind: activeMode,
          blob,
          durationSec: Math.max(1, secondsRef.current),
          waveform: finalWave,
        });
      }
    };

    if (recorder.state !== 'inactive') {
      recorder.stop();
    } else {
      stopTracks();
      setMode('idle');
    }
  };

  const formatDuration = (s: number) => {
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  if (mode === 'idle') {
    return (
      <div className="flex items-center gap-0.5 relative">
        {errorMsg && (
          <div className="absolute bottom-full left-0 mb-2 px-2.5 py-1 rounded bg-[#f38ba8]/20 border border-[#f38ba8]/40 text-[#f38ba8] text-[11px] whitespace-nowrap">
            {errorMsg}
          </div>
        )}
        <button
          type="button"
          onClick={() => void startRecording('voice')}
          title="Record Voice Note"
          className="p-1.5 rounded text-[#a6adc8] hover:text-[#cba6f7] hover:bg-[#313244]/60 transition-colors cursor-pointer"
        >
          <Mic className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => void startRecording('video_note')}
          title="Record Instant Video Note"
          className="p-1.5 rounded text-[#a6adc8] hover:text-[#cba6f7] hover:bg-[#313244]/60 transition-colors cursor-pointer"
        >
          <Video className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2.5 px-2.5 py-1 rounded-lg bg-[#11111b] border border-[#cba6f7]/50">
      {mode === 'video_note' && (
        <video
          ref={videoPreviewRef}
          autoPlay
          muted
          playsInline
          className="w-8 h-8 rounded-full object-cover border border-[#cba6f7]"
        />
      )}
      <span className="w-2 h-2 rounded-full bg-[#f38ba8] animate-pulse" />
      <span className="text-[11px] font-vscode-code text-[#cdd6f4]">
        {formatDuration(seconds)}
      </span>

      <div className="hidden sm:flex items-center gap-0.5 h-4">
        {waveform.slice(-12).map((h, i) => (
          <span
            key={`bar-${i}`}
            className="w-0.5 bg-[#cba6f7] rounded-full transition-all"
            style={{ height: `${Math.max(20, h)}%` }}
          />
        ))}
      </div>

      <button
        type="button"
        onClick={() => finishRecording(false)}
        title="Cancel Recording"
        className="p-1 text-[#a6adc8] hover:text-[#f38ba8] cursor-pointer"
      >
        <X className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={() => finishRecording(true)}
        title="Send Recording"
        className="px-2 py-0.5 rounded bg-[#cba6f7] text-[#11111b] text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
      >
        <Square className="w-2.5 h-2.5 fill-current" />
        <Send className="w-3 h-3" />
      </button>
    </div>
  );
};

export interface WaveformAudioPlayerProps {
  src: string;
  durationSec?: number;
  waveform?: number[];
}

export const WaveformAudioPlayer: React.FC<WaveformAudioPlayerProps> = ({
  src,
  durationSec = 5,
  waveform = [30, 55, 75, 45, 90, 65, 40, 70, 85, 50, 35, 60, 45, 75, 40, 30],
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [playbackRate, setPlaybackRate] = useState<1 | 1.5 | 2>(1);

  const cycleRate = () => {
    const next: 1 | 1.5 | 2 = playbackRate === 1 ? 1.5 : playbackRate === 1.5 ? 2 : 1;
    setPlaybackRate(next);
    if (audioRef.current) {
      audioRef.current.playbackRate = next;
    }
  };

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.playbackRate = playbackRate;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      void audio.play();
      setIsPlaying(true);
    }
  };

  return (
    <div className="flex items-center gap-2.5 py-1 min-w-[200px] max-w-[280px]">
      <audio
        ref={audioRef}
        src={src}
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          if (el.duration > 0) setProgress(el.currentTime / el.duration);
        }}
        onEnded={() => {
          setIsPlaying(false);
          setProgress(0);
        }}
      />
      <button
        type="button"
        onClick={togglePlay}
        className="w-8 h-8 rounded-full bg-[#cba6f7] text-[#11111b] flex items-center justify-center flex-shrink-0 cursor-pointer hover:brightness-110"
      >
        {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
      </button>

      <div className="flex-1 flex flex-col gap-1">
        <div className="flex items-center gap-0.5 h-5">
          {waveform.map((val, idx) => {
            const filled = idx / waveform.length <= progress;
            return (
              <span
                key={`w-${idx}`}
                className={`flex-1 rounded-full transition-colors ${
                  filled ? 'bg-[#cba6f7]' : 'bg-[#45475a]'
                }`}
                style={{ height: `${Math.max(20, Math.min(100, val))}%` }}
              />
            );
          })}
        </div>
        <div className="flex items-center justify-between text-[10px] font-vscode-code text-[#a6adc8]">
          <span>
            Voice Note • {Math.floor(durationSec / 60)}:{(durationSec % 60).toString().padStart(2, '0')}
          </span>
          <button
            type="button"
            onClick={cycleRate}
            title="Playback Speed"
            className="px-1.5 py-0.5 rounded bg-[#181825] border border-[#313244] text-[#cba6f7] hover:bg-[#313244] cursor-pointer"
          >
            {playbackRate}x
          </button>
        </div>
      </div>
    </div>
  );
};
