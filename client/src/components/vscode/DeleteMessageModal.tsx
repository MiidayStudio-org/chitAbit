import React from 'react';
import { Trash2, X, UserMinus, Globe } from 'lucide-react';

export interface DeleteMessageModalProps {
  isOpen: boolean;
  canDeleteForEveryone: boolean;
  messagePreview: string;
  onDeleteForMe: () => void;
  onDeleteForEveryone: () => void;
  onClose: () => void;
}

export const DeleteMessageModal: React.FC<DeleteMessageModalProps> = ({
  isOpen,
  canDeleteForEveryone,
  messagePreview,
  onDeleteForMe,
  onDeleteForEveryone,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[90] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-xl bg-[#252526] border border-[#3c3c3c] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-[#3c3c3c] flex items-center justify-between bg-[#181818]">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#cccccc]">
            <Trash2 className="w-4 h-4 text-[#f48771]" />
            <span>Delete Message</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-[#858585] hover:text-[#cccccc] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <div className="p-2.5 rounded-lg bg-[#181818] border border-[#3c3c3c] text-xs font-vscode-code text-[#9d9d9d] truncate">
            {messagePreview || 'Attachment'}
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={() => {
                onDeleteForMe();
                onClose();
              }}
              className="w-full px-3 py-2.5 rounded-lg bg-[#1e1e1e] hover:bg-[#3c3c3c] border border-[#3c3c3c] text-left flex items-center gap-2.5 cursor-pointer transition-colors"
            >
              <UserMinus className="w-4 h-4 text-[#cca700]" />
              <div>
                <div className="text-xs font-medium text-[#cccccc]">Delete for me</div>
                <div className="text-[11px] text-[#858585]">Removes this message from your view only</div>
              </div>
            </button>

            {canDeleteForEveryone && (
              <button
                type="button"
                onClick={() => {
                  onDeleteForEveryone();
                  onClose();
                }}
                className="w-full px-3 py-2.5 rounded-lg bg-[#f48771]/10 hover:bg-[#f48771]/20 border border-[#f48771]/30 text-left flex items-center gap-2.5 cursor-pointer transition-colors"
              >
                <Globe className="w-4 h-4 text-[#f48771]" />
                <div>
                  <div className="text-xs font-medium text-[#f48771]">Delete for everyone</div>
                  <div className="text-[11px] text-[#9d9d9d]">Permanently removes for all participants</div>
                </div>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
