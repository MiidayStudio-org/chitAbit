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
        className="w-full max-w-sm rounded-xl bg-[#181825] border border-[#313244] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-[#313244] flex items-center justify-between bg-[#11111b]">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#cdd6f4]">
            <Trash2 className="w-4 h-4 text-[#f38ba8]" />
            <span>Delete Message</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-[#6c7086] hover:text-[#cdd6f4] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <div className="p-2.5 rounded-lg bg-[#11111b] border border-[#313244] text-xs font-vscode-code text-[#a6adc8] truncate">
            {messagePreview || 'Attachment'}
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={() => {
                onDeleteForMe();
                onClose();
              }}
              className="w-full px-3 py-2.5 rounded-lg bg-[#1e1e2e] hover:bg-[#313244] border border-[#313244] text-left flex items-center gap-2.5 cursor-pointer transition-colors"
            >
              <UserMinus className="w-4 h-4 text-[#f9e2af]" />
              <div>
                <div className="text-xs font-medium text-[#cdd6f4]">Delete for me</div>
                <div className="text-[11px] text-[#6c7086]">Removes this message from your view only</div>
              </div>
            </button>

            {canDeleteForEveryone && (
              <button
                type="button"
                onClick={() => {
                  onDeleteForEveryone();
                  onClose();
                }}
                className="w-full px-3 py-2.5 rounded-lg bg-[#f38ba8]/10 hover:bg-[#f38ba8]/20 border border-[#f38ba8]/30 text-left flex items-center gap-2.5 cursor-pointer transition-colors"
              >
                <Globe className="w-4 h-4 text-[#f38ba8]" />
                <div>
                  <div className="text-xs font-medium text-[#f38ba8]">Delete for everyone</div>
                  <div className="text-[11px] text-[#a6adc8]">Permanently removes for all participants</div>
                </div>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
