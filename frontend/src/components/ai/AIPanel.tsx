import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Send, BrainCircuit, Loader2, Cpu, Sparkles, ChevronDown } from 'lucide-react';
import { useBioLensStore } from '../../store';
import { runStabilityPrediction, runFunctionAnnotation, runDisorderPrediction, askAI } from '../../utils/api';
import PanelHeader from '../panels/PanelHeader';
import toast from 'react-hot-toast';

const DL_MODELS = [
  { id: 'stability', label: 'Stability Prediction', desc: 'ΔG & melting temperature via ESM2', icon: '🔥' },
  { id: 'function', label: 'Function Annotation', desc: 'GO terms & EC number prediction', icon: '⚙️' },
  { id: 'disorder', label: 'Disorder Prediction', desc: 'Intrinsically disordered regions', icon: '🌀' },
];

export default function AIPanel() {
  const [activeTab, setActiveTab] = useState<'dl' | 'chat'>('dl');
  const { structureA, dlPredictions, addDLPrediction, isDLRunning, setIsDLRunning,
          aiMessages, addAiMessage, structureAInfo, structureBInfo, alignmentResult } = useBioLensStore();
  const [runningModel, setRunningModel] = useState<string | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [aiMessages]);

  const runDLModel = async (modelId: string) => {
    if (!structureA) return toast.error('Load Structure A first');
    setRunningModel(modelId);
    setIsDLRunning(true);
    try {
      let result;
      if (modelId === 'stability') result = await runStabilityPrediction(structureA.content, structureA.id);
      else if (modelId === 'function') result = await runFunctionAnnotation(structureA.content, structureA.id);
      else result = await runDisorderPrediction(structureA.content.slice(0, 2000), structureA.id);
      addDLPrediction(result);
      toast.success(`${modelId} prediction complete`);
    } catch {
      toast.error(`${modelId} prediction failed`);
    } finally {
      setRunningModel(null);
      setIsDLRunning(false);
    }
  };

  const handleChat = async () => {
    if (!chatInput.trim()) return;
    const msg = chatInput.trim();
    setChatInput('');
    addAiMessage({ role: 'user', content: msg });
    setChatLoading(true);
    try {
      const answer = await askAI(msg, { structureA: structureAInfo ?? undefined, structureB: structureBInfo ?? undefined, alignmentResult: alignmentResult ?? undefined });
      addAiMessage({ role: 'assistant', content: answer });
    } catch {
      addAiMessage({ role: 'assistant', content: 'Sorry, AI assistant is unavailable. Make sure the backend is running.' });
    } finally {
      setChatLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <PanelHeader title="AI & Deep Learning" subtitle="Structure intelligence" />

      {/* Tab switcher */}
      <div className="flex mx-3 mt-3 bg-card rounded-xl p-0.5 shrink-0">
        {(['dl', 'chat'] as const).map((t) => (
          <button key={t} onClick={() => setActiveTab(t)}
            className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              activeTab === t ? 'bg-violet-600 text-white' : 'text-text-muted hover:text-text-primary'
            }`}
          >
            {t === 'dl' ? '🧠 DL Models' : '💬 Assistant'}
          </button>
        ))}
      </div>

      {/* DL Models tab */}
      {activeTab === 'dl' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          {DL_MODELS.map((model) => {
            const isRunning = runningModel === model.id;
            const results = dlPredictions.filter((p) => p.predictionType === model.id);
            return (
              <div key={model.id} className="bg-card rounded-2xl border border-border p-3 space-y-2">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-lg">{model.icon}</span>
                    <div>
                      <div className="text-xs font-semibold text-text-primary">{model.label}</div>
                      <div className="text-xs text-text-muted">{model.desc}</div>
                    </div>
                  </div>
                  <button
                    onClick={() => runDLModel(model.id)}
                    disabled={isRunning || isDLRunning || !structureA}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs bg-violet-600/20 text-violet-300 hover:bg-violet-600/40 transition-all disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                  >
                    {isRunning ? <Loader2 size={11} className="animate-spin" /> : <Cpu size={11} />}
                    {isRunning ? 'Running' : 'Run'}
                  </button>
                </div>

                {/* Results */}
                {results.length > 0 && (
                  <div className="pt-2 border-t border-border space-y-1">
                    {results.slice(-1).map((r, i) => (
                      <DLResultCard key={i} prediction={r} />
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          {/* ESM2 Embedding info */}
          <div className="bg-violet-600/5 border border-violet-600/20 rounded-2xl p-3 text-xs text-text-muted">
            <Sparkles size={12} className="inline text-violet-400 mr-1" />
            Models use ESM-2 (650M params) and ProtTrans for sequence embeddings.
            Stability via FoldX energy terms. GO annotation via DeepFRI.
          </div>
        </div>
      )}

      {/* Chat tab */}
      {activeTab === 'chat' && (
        <div className="flex flex-col flex-1 overflow-hidden">
          <div className="flex-1 overflow-y-auto p-3 space-y-3">
            {aiMessages.length === 0 && (
              <div className="text-center py-8 text-text-muted text-xs space-y-2">
                <BrainCircuit size={32} className="mx-auto text-violet-400/40 mb-3" />
                <p>Ask about your loaded structures.</p>
                <div className="space-y-1">
                  {['What fold does this protein have?', 'Explain the alignment result', 'Which residues are critical?'].map((q) => (
                    <button key={q} onClick={() => setChatInput(q)}
                      className="block w-full text-left text-xs text-violet-400/70 hover:text-violet-300 bg-violet-600/5 hover:bg-violet-600/10 rounded-lg px-3 py-1.5 transition-all">
                      "{q}"
                    </button>
                  ))}
                </div>
              </div>
            )}
            {aiMessages.map((m, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-xs ${
                  m.role === 'user'
                    ? 'bg-violet-600/30 text-text-primary rounded-br-sm'
                    : 'bg-card text-text-secondary rounded-bl-sm border border-border'
                }`}>
                  {m.role === 'assistant' && (
                    <div className="flex items-center gap-1 mb-1 text-violet-400">
                      <BrainCircuit size={10} /> <span className="font-semibold text-xs">BioLens AI</span>
                    </div>
                  )}
                  <p className="leading-relaxed whitespace-pre-wrap">{m.content}</p>
                </div>
              </motion.div>
            ))}
            {chatLoading && (
              <div className="flex justify-start">
                <div className="bg-card rounded-2xl rounded-bl-sm border border-border px-3 py-2">
                  <Loader2 size={12} className="animate-spin text-violet-400" />
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Input */}
          <div className="p-3 border-t border-border">
            <div className="flex items-center gap-2 bg-card border border-border rounded-xl px-3 py-2 focus-within:border-violet-500 transition-colors">
              <input
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleChat(); } }}
                placeholder="Ask about structures…"
                className="flex-1 bg-transparent text-xs text-text-primary outline-none placeholder-text-muted"
              />
              <button onClick={handleChat} disabled={!chatInput.trim() || chatLoading}
                className="text-violet-400 hover:text-violet-300 disabled:opacity-40 transition-colors">
                <Send size={13} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function DLResultCard({ prediction }: { prediction: import('../../types').DLPrediction }) {
  const result = prediction.result as Record<string, unknown>;
  return (
    <div className="bg-surface rounded-xl p-2 space-y-1">
      <div className="flex items-center justify-between">
        <span className="text-xs text-text-muted">{prediction.modelName}</span>
        <span className="text-xs text-emerald-400">{(prediction.confidence * 100).toFixed(0)}% conf.</span>
      </div>
      {Object.entries(result).slice(0, 4).map(([k, v]) => (
        <div key={k} className="flex items-center justify-between text-xs">
          <span className="text-text-muted capitalize">{k.replace(/_/g, ' ')}</span>
          <span className="text-text-primary font-mono">{typeof v === 'number' ? v.toFixed(3) : String(v)}</span>
        </div>
      ))}
    </div>
  );
}
