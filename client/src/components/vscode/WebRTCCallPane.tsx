import React, { useEffect, useRef, useState } from 'react';
import { Socket } from 'socket.io-client';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  MonitorUp,
  PhoneOff,
  Radio,
  Users,
} from 'lucide-react';

export interface ActiveCallState {
  mode: 'audio' | 'video' | 'stream';
  targetUserId?: string;
  targetName: string;
  roomId: string;
  isIncoming?: boolean;
  isGroupOrChannel?: boolean;
}

export interface WebRTCCallPaneProps {
  call: ActiveCallState;
  socket: Socket | null;
  currentUserId: string;
  onClose: () => void;
}

export const WebRTCCallPane: React.FC<WebRTCCallPaneProps> = ({
  call,
  socket,
  onClose,
}) => {
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);

  const [isMuted, setIsMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(call.mode === 'audio');
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [statusText, setStatusText] = useState(
    call.isGroupOrChannel
      ? call.mode === 'stream'
        ? 'Live Stream Active'
        : 'Group Voice/Video Room'
      : 'Connecting peer...'
  );

  useEffect(() => {
    let mounted = true;

    const setupMediaAndPeer = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: call.mode !== 'audio',
        });
        if (!mounted) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        localStreamRef.current = stream;
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }

        const pc = new RTCPeerConnection({
          iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
        });
        pcRef.current = pc;

        stream.getTracks().forEach((track) => pc.addTrack(track, stream));

        pc.ontrack = (event) => {
          if (remoteVideoRef.current && event.streams[0]) {
            remoteVideoRef.current.srcObject = event.streams[0];
            setStatusText('Connected (P2P Media)');
          }
        };

        pc.onicecandidate = (event) => {
          if (event.candidate && socket && call.targetUserId) {
            socket.emit('webrtc:ice-candidate', {
              targetUserId: call.targetUserId,
              candidate: event.candidate,
              roomId: call.roomId,
            });
          }
        };

        if (socket && call.targetUserId && !call.isIncoming) {
          socket.emit('webrtc:call-start', {
            targetUserId: call.targetUserId,
            roomId: call.roomId,
            callType: call.mode,
          });
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          socket.emit('webrtc:offer', {
            targetUserId: call.targetUserId,
            sdp: offer,
            roomId: call.roomId,
          });
          setStatusText('Calling...');
        } else if (call.isGroupOrChannel && socket) {
          socket.emit('webrtc:call-start', {
            roomId: call.roomId,
            callType: call.mode,
          });
        }
      } catch {
        setStatusText('Media device unavailable (Audio/Video permissions)');
      }
    };

    void setupMediaAndPeer();

    if (!socket) return;

    const handleOffer = async (data: {
      fromUserId: string;
      sdp: RTCSessionDescriptionInit;
    }) => {
      const pc = pcRef.current;
      if (!pc) return;
      await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socket.emit('webrtc:answer', {
        targetUserId: data.fromUserId,
        sdp: answer,
        roomId: call.roomId,
      });
      setStatusText('Connected');
    };

    const handleAnswer = async (data: { sdp: RTCSessionDescriptionInit }) => {
      const pc = pcRef.current;
      if (!pc) return;
      await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
      setStatusText('Connected');
    };

    const handleIce = async (data: { candidate: RTCIceCandidateInit }) => {
      const pc = pcRef.current;
      if (!pc || !data.candidate) return;
      try {
        await pc.addIceCandidate(new RTCIceCandidate(data.candidate));
      } catch {
        // Ignore stale ICE candidates
      }
    };

    const handleEnded = () => {
      onClose();
    };

    socket.on('webrtc:offer', handleOffer);
    socket.on('webrtc:answer', handleAnswer);
    socket.on('webrtc:ice-candidate', handleIce);
    socket.on('webrtc:call-ended', handleEnded);

    return () => {
      mounted = false;
      socket.off('webrtc:offer', handleOffer);
      socket.off('webrtc:answer', handleAnswer);
      socket.off('webrtc:ice-candidate', handleIce);
      socket.off('webrtc:call-ended', handleEnded);
      pcRef.current?.close();
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [call.roomId, call.targetUserId, call.mode, call.isIncoming, call.isGroupOrChannel, socket, onClose]);

  const toggleMute = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const next = !isMuted;
    stream.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
    setIsMuted(next);
  };

  const toggleCamera = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const next = !isCameraOff;
    stream.getVideoTracks().forEach((t) => {
      t.enabled = !next;
    });
    setIsCameraOff(next);
  };

  const toggleScreenShare = async () => {
    if (isScreenSharing) {
      setIsScreenSharing(false);
      return;
    }
    try {
      const screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const screenTrack = screenStream.getVideoTracks()[0];
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = screenStream;
      }
      const sender = pcRef.current
        ?.getSenders()
        .find((s) => s.track?.kind === 'video');
      if (sender && screenTrack) {
        await sender.replaceTrack(screenTrack);
      }
      setIsScreenSharing(true);
      screenTrack.onended = () => setIsScreenSharing(false);
    } catch {
      // User cancelled screen share
    }
  };

  const hangUp = () => {
    if (socket && call.targetUserId) {
      socket.emit('webrtc:call-end', {
        targetUserId: call.targetUserId,
        roomId: call.roomId,
      });
    }
    onClose();
  };

  return (
    <aside className="w-[340px] border-l border-[#3c3c3c] bg-[#252526] flex flex-col h-full flex-shrink-0 font-vscode-ui">
      {/* Split-Editor Media Pane Header */}
      <div className="h-9 px-3 bg-[#181818] border-b border-[#3c3c3c] flex items-center justify-between text-xs">
        <div className="flex items-center gap-2 text-[#cccccc] font-vscode-code truncate">
          {call.mode === 'stream' ? (
            <Radio className="w-3.5 h-3.5 text-[#f48771] animate-pulse" />
          ) : (
            <Users className="w-3.5 h-3.5 text-[#89d185]" />
          )}
          <span className="truncate">{call.targetName}</span>
        </div>
        <span className="text-[10px] text-[#89d185] font-vscode-code">{statusText}</span>
      </div>

      {/* Video Stage */}
      <div className="flex-1 p-3 flex flex-col gap-3 bg-[#181818]/60 overflow-y-auto">
        <div className="relative rounded-lg overflow-hidden bg-[#181818] border border-[#3c3c3c] aspect-video flex items-center justify-center">
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            className="w-full h-full object-cover"
          />
          <div className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-[#181818]/80 text-[10px] font-vscode-code text-[#cccccc]">
            {call.targetName}
          </div>
        </div>

        <div className="relative rounded-lg overflow-hidden bg-[#252526] border border-[#3c3c3c] aspect-video flex items-center justify-center">
          <video
            ref={localVideoRef}
            autoPlay
            muted
            playsInline
            className="w-full h-full object-cover"
          />
          <div className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-[#181818]/80 text-[10px] font-vscode-code text-[#007acc]">
            You {isScreenSharing ? '(Screen)' : ''}
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="p-3 border-t border-[#3c3c3c] bg-[#181818] flex items-center justify-center gap-2.5">
        <button
          type="button"
          onClick={toggleMute}
          title={isMuted ? 'Unmute' : 'Mute'}
          className={`p-2.5 rounded-lg border transition-colors cursor-pointer ${
            isMuted
              ? 'bg-[#f48771]/20 border-[#f48771]/40 text-[#f48771]'
              : 'bg-[#252526] border-[#3c3c3c] text-[#cccccc] hover:bg-[#3c3c3c]'
          }`}
        >
          {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={toggleCamera}
          title={isCameraOff ? 'Turn Camera On' : 'Turn Camera Off'}
          className={`p-2.5 rounded-lg border transition-colors cursor-pointer ${
            isCameraOff
              ? 'bg-[#f48771]/20 border-[#f48771]/40 text-[#f48771]'
              : 'bg-[#252526] border-[#3c3c3c] text-[#cccccc] hover:bg-[#3c3c3c]'
          }`}
        >
          {isCameraOff ? <VideoOff className="w-4 h-4" /> : <Video className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={() => void toggleScreenShare()}
          title="Share Screen"
          className={`p-2.5 rounded-lg border transition-colors cursor-pointer ${
            isScreenSharing
              ? 'bg-[#007acc]/20 border-[#007acc] text-[#007acc]'
              : 'bg-[#252526] border-[#3c3c3c] text-[#cccccc] hover:bg-[#3c3c3c]'
          }`}
        >
          <MonitorUp className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={hangUp}
          title="End Call"
          className="px-3.5 py-2.5 rounded-lg bg-[#f48771] text-[#181818] font-semibold text-xs flex items-center gap-1.5 hover:brightness-110 cursor-pointer"
        >
          <PhoneOff className="w-4 h-4" />
          <span>End</span>
        </button>
      </div>
    </aside>
  );
};
