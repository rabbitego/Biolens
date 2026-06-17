import { useBioLensStore } from '../../store';
import AlignmentPanel from '../alignment/AlignmentPanel';
import AnalysisPanel from '../analysis/AnalysisPanel';
import MutationPanel from '../analysis/MutationPanel';
import PocketPanel from '../analysis/PocketPanel';
import ReportsPanel from '../reports/ReportsPanel';
import AIPanel from '../ai/AIPanel';
import DataPanel from './DataPanel';

export default function RightPanel() {
  const activePanel = useBioLensStore((s) => s.activePanel);

  const content = {
    viewer:    <DataPanel />,
    alignment: <AlignmentPanel />,
    analysis:  <AnalysisPanel />,
    mutation:  <MutationPanel />,
    pocket:    <PocketPanel />,
    reports:   <ReportsPanel />,
    ai:        <AIPanel />,
  }[activePanel] ?? <DataPanel />;

  return (
    <div className="flex flex-col h-full bg-panel border-l border-border overflow-hidden">
      {content}
    </div>
  );
}
