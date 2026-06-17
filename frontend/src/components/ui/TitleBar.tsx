import { Minus, Square, X, Dna } from 'lucide-react';
import { motion } from 'framer-motion';

export default function TitleBar() {
  const isElectron = !!window.electronAPI;

  return (
    <div
      className="flex items-center justify-between h-9 bg-surface border-b border-border select-none shrink-0"
      style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
    >
      {/* Logo */}
      <div className="flex items-center gap-2 px-4">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 20, repeat: Infinity, ease: 'linear' }}
          className="text-violet-400"
        >
          <Dna size={16} strokeWidth={2} />
        </motion.div>
        <span className="text-sm font-semibold tracking-wide">
          <span className="text-violet-400">Bio</span>
          <span className="text-text-primary">Lens</span>
        </span>
        <span className="text-xs text-text-muted ml-1">v0.3.0</span>
      </div>

      {/* Center drag area */}
      <div className="flex-1 h-full" />

      {/* Window controls */}
      {isElectron && (
        <div
          className="flex items-center h-full"
          style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
        >
          <button
            onClick={() => window.electronAPI!.minimize()}
            className="flex items-center justify-center w-11 h-full text-text-muted hover:text-text-primary hover:bg-muted transition-colors"
          >
            <Minus size={13} />
          </button>
          <button
            onClick={() => window.electronAPI!.maximize()}
            className="flex items-center justify-center w-11 h-full text-text-muted hover:text-text-primary hover:bg-muted transition-colors"
          >
            <Square size={11} />
          </button>
          <button
            onClick={() => window.electronAPI!.close()}
            className="flex items-center justify-center w-11 h-full text-text-muted hover:text-white hover:bg-rose-600 transition-colors"
          >
            <X size={13} />
          </button>
        </div>
      )}
    </div>
  );
}
