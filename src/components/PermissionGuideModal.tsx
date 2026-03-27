import React from 'react';
import { X, Mic, Settings } from 'lucide-react';

interface PermissionGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PermissionGuideModal: React.FC<PermissionGuideModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 max-w-md w-full shadow-2xl">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-xl font-bold flex items-center gap-2">
            <Mic className="text-rose-500" />
            Microphone Access
          </h2>
          <button onClick={onClose} className="p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-full">
            <X size={20} />
          </button>
        </div>
        <div className="space-y-4 text-sm">
          <p>It looks like microphone access was blocked. To fix this:</p>
          <ol className="list-decimal list-inside space-y-2">
            <li>Click the <strong>Lock icon</strong> (or settings icon) in your browser address bar.</li>
            <li>Find <strong>Microphone</strong> in the list.</li>
            <li>Change the setting to <strong>Allow</strong>.</li>
            <li><strong>Refresh</strong> this page.</li>
          </ol>
          <p className="text-xs opacity-70">If you still have issues, ensure your system settings allow microphone access for your browser.</p>
        </div>
        <button
          onClick={() => window.location.reload()}
          className="mt-6 w-full bg-rose-600 text-white font-bold py-2 px-4 rounded-lg hover:bg-rose-700 transition-colors"
        >
          Refresh Page
        </button>
      </div>
    </div>
  );
};
