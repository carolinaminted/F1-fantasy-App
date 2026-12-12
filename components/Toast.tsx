import React, { useEffect } from 'react';
import { GlassLayerSlot } from './liquid-glass/lazy.tsx';

export interface ToastMessage {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

interface ToastContainerProps {
  toasts: ToastMessage[];
  removeToast: (id: string) => void;
}

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, removeToast }) => {
  return (
    <div className="fixed top-4 left-1/2 transform -translate-x-1/2 z-[2000] flex flex-col gap-2 w-full max-w-sm px-4 pointer-events-none">
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} onRemove={() => removeToast(toast.id)} />
      ))}
    </div>
  );
};

const ToastItem: React.FC<{ toast: ToastMessage; onRemove: () => void }> = ({ toast, onRemove }) => {
  useEffect(() => {
    const timer = setTimeout(() => {
      onRemove();
    }, 5000); // 5 seconds
    return () => clearTimeout(timer);
  }, [onRemove]);

  // The tone's fill lives in styles/glass.css ([data-toast]). The accent edge is a stripe, not
  // border-l-4: the glass's own border, and the engine once it draws, would erase a border.
  const stripes = {
    success: 'bg-green-500',
    error: 'bg-primary-red',
    info: 'bg-white/60',
  };

  const icons = {
    success: (
      <svg className="w-6 h-6 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
    ),
    error: (
      <svg className="w-6 h-6 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
    ),
    info: (
      <svg className="w-6 h-6 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
    )
  };

  return (
    <div 
      // Pinned dark in both themes, like the other overlay set pieces. Two of the three
      // tone backgrounds (green-900, red-900) are dark whatever the theme, so flipping the
      // ink would leave those unreadable while fixing only the neutral one. A dark snackbar
      // over a light page is also the conventional shape.
      data-theme="dark"
      data-toast={toast.type}
      data-glass-host=""
      className="pointer-events-auto relative isolate flex items-start gap-3 p-4 pl-6 rounded-3xl glass-raised text-white animate-fade-in-down transition-all transform hover:scale-[1.02] cursor-pointer"
      onClick={onRemove}
      role="alert"
      aria-live="assertive"
    >
      <GlassLayerSlot tint={0.8} blur={6} swell={false} pull={false} />
      <span aria-hidden="true" className={`absolute inset-y-3 left-2.5 z-20 w-1 rounded-full ${stripes[toast.type]}`} />
      <div className="relative z-20 shrink-0 pt-0.5">
        {icons[toast.type]}
      </div>
      <p className="relative z-20 text-sm font-medium flex-1 pt-0.5 leading-tight">{toast.message}</p>
      <button 
        onClick={(e) => { e.stopPropagation(); onRemove(); }} 
        className="relative z-20 text-white/50 hover:text-white transition-colors"
        aria-label="Close notification"
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" /></svg>
      </button>
    </div>
  );
};
