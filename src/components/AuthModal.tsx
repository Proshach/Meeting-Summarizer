import { motion, AnimatePresence } from 'motion/react';
import { X, LogIn } from 'lucide-react';
import { cn } from '../lib/utils';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSignIn: () => void;
  onContinueAsGuest?: () => void;
  darkMode?: boolean;
  title?: string;
  description?: string;
}

export function AuthModal({
  isOpen,
  onClose,
  onSignIn,
  onContinueAsGuest,
  darkMode = false,
  title = "Authentication Required",
  description = "Please sign in to perform this action and save your progress."
}: AuthModalProps) {
  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className={cn(
              "relative w-full max-w-md p-8 rounded-3xl shadow-2xl overflow-hidden",
              darkMode ? "bg-slate-900 text-amber-50" : "bg-white text-slate-800"
            )}
          >
            {/* Background Accent */}
            <div className={cn(
              "absolute top-0 left-0 w-full h-1",
              darkMode ? "bg-gold" : "bg-indigo-600"
            )} />

            <button
              onClick={onClose}
              className="absolute top-4 right-4 p-2 rounded-full hover:bg-slate-500/20 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="text-center space-y-6">
              <div className={cn(
                "w-16 h-16 rounded-2xl flex items-center justify-center mx-auto shadow-lg",
                darkMode ? "bg-slate-800 text-gold" : "bg-indigo-50 text-indigo-600"
              )}>
                <LogIn className="w-8 h-8" />
              </div>

              <div className="space-y-2">
                <h2 className="text-2xl font-bold tracking-tight">{title}</h2>
                <p className={cn(
                  "text-sm leading-relaxed",
                  darkMode ? "text-slate-400" : "text-slate-500"
                )}>
                  {description}
                </p>
              </div>

              <div className="flex flex-col gap-3 pt-4">
                <button
                  onClick={onSignIn}
                  className={cn(
                    "w-full py-4 rounded-2xl font-bold flex items-center justify-center gap-3 transition-all transform active:scale-95 shadow-lg",
                    darkMode 
                      ? "bg-gold text-slate-900 hover:bg-amber-400" 
                      : "bg-indigo-600 text-white hover:bg-indigo-700"
                  )}
                >
                  <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" className="w-5 h-5" alt="Google" />
                  Sign in with Google
                </button>

                {onContinueAsGuest && (
                  <button
                    onClick={onContinueAsGuest}
                    className={cn(
                      "w-full py-4 rounded-2xl font-bold transition-all hover:bg-slate-500/10",
                      darkMode ? "text-slate-400" : "text-slate-500"
                    )}
                  >
                    Continue without saving
                  </button>
                )}
                
                <button
                  onClick={onClose}
                  className={cn(
                    "w-full py-2 text-sm font-medium opacity-60 hover:opacity-100 transition-opacity",
                    darkMode ? "text-slate-400" : "text-slate-500"
                  )}
                >
                  Cancel
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
