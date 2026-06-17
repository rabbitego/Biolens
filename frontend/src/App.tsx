import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Panel, PanelGroup, PanelResizeHandle } from 'react-resizable-panels';
import { useBioLensStore } from './store';
import TitleBar from './components/ui/TitleBar';
import Sidebar from './components/sidebar/Sidebar';
import ViewerPanel from './components/viewer/ViewerPanel';
import RightPanel from './components/panels/RightPanel';
import CommandPalette from './components/ui/CommandPalette';
import StatusBar from './components/ui/StatusBar';
import SplashScreen from './components/ui/SplashScreen';
import { healthCheck } from './utils/api';

export default function App() {
  const [ready, setReady] = useState(false);
  const [backendOnline, setBackendOnline] = useState(false);
  const commandPaletteOpen = useBioLensStore((s) => s.commandPaletteOpen);
  const setCommandPaletteOpen = useBioLensStore((s) => s.setCommandPaletteOpen);

  useEffect(() => {
    // Poll backend until ready
    let attempts = 0;
    const check = async () => {
      const ok = await healthCheck();
      if (ok) {
        setBackendOnline(true);
        setTimeout(() => setReady(true), 800);
      } else if (attempts < 20) {
        attempts++;
        setTimeout(check, 500);
      } else {
        setReady(true); // show UI even if backend is slow
      }
    };
    check();

    // Global keyboard shortcuts
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        setCommandPaletteOpen(true);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [setCommandPaletteOpen]);

  return (
    <>
      <AnimatePresence>
        {!ready && <SplashScreen backendOnline={backendOnline} />}
      </AnimatePresence>

      {ready && (
        <div className="flex flex-col h-screen bg-void overflow-hidden">
          <TitleBar />

          <div className="flex flex-1 overflow-hidden">
            <PanelGroup direction="horizontal" className="flex-1">
              {/* Left sidebar */}
              <Panel defaultSize={18} minSize={14} maxSize={28} className="flex flex-col">
                <Sidebar />
              </Panel>

              <PanelResizeHandle className="w-px bg-border hover:bg-violet-600 transition-colors duration-150" />

              {/* Main viewer */}
              <Panel defaultSize={58} minSize={40} className="flex flex-col relative">
                <ViewerPanel />
              </Panel>

              <PanelResizeHandle className="w-px bg-border hover:bg-violet-600 transition-colors duration-150" />

              {/* Right analysis panel */}
              <Panel defaultSize={24} minSize={18} maxSize={36} className="flex flex-col">
                <RightPanel />
              </Panel>
            </PanelGroup>
          </div>

          <StatusBar backendOnline={backendOnline} />

          <AnimatePresence>
            {commandPaletteOpen && (
              <CommandPalette onClose={() => setCommandPaletteOpen(false)} />
            )}
          </AnimatePresence>
        </div>
      )}
    </>
  );
}
