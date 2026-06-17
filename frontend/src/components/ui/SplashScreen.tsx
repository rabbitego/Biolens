import { motion } from 'framer-motion';
import { Dna } from 'lucide-react';

interface Props { backendOnline: boolean; }

export default function SplashScreen({ backendOnline }: Props) {
  return (
    <motion.div
      key="splash"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-void"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.5 } }}
    >
      {/* Background ambient glow */}
      <div className="absolute inset-0 bg-violet-glow opacity-40 pointer-events-none" />

      {/* Logo */}
      <motion.div
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.6, ease: 'easeOut' }}
        className="flex flex-col items-center gap-6"
      >
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 8, repeat: Infinity, ease: 'linear' }}
          className="text-violet-400 glow-violet"
          style={{ filter: 'drop-shadow(0 0 20px rgba(124,58,237,0.6))' }}
        >
          <Dna size={64} strokeWidth={1.5} />
        </motion.div>

        <div className="text-center">
          <h1 className="text-5xl font-bold tracking-tight text-glow-violet">
            <span className="text-violet-400">Bio</span>
            <span className="text-text-primary">Lens</span>
          </h1>
          <p className="text-text-secondary text-sm mt-2 tracking-widest uppercase">
            Explore · Align · Understand
          </p>
        </div>

        {/* Loading bar */}
        <div className="w-48 h-0.5 bg-border rounded-full overflow-hidden mt-4">
          <motion.div
            className="h-full bg-gradient-to-r from-violet-600 to-cyan-400 rounded-full"
            initial={{ width: '0%' }}
            animate={{ width: backendOnline ? '100%' : '60%' }}
            transition={{ duration: 1.5, ease: 'easeInOut' }}
          />
        </div>

        <p className="text-text-muted text-xs">
          {backendOnline ? 'Backend ready' : 'Starting services…'}
        </p>
      </motion.div>
    </motion.div>
  );
}
