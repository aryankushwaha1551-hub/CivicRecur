import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  ArrowLeft,
  Bot,
  ClipboardCheck,
  FileSpreadsheet,
  GitBranch,
  Languages,
  Menu,
  Presentation,
  Search,
  X,
} from 'lucide-react';
import type {
  Analysis,
  AnalyzedComplaint,
  Dataset,
  District,
  Workflow,
} from '../foundation.ts';
import {
  DEMO_LABEL,
  IMPORT_LABEL,
  analyzeInWorker,
  clearWorkflow,
  loadDemo,
  loadWorkflow,
  newWorkflow,
  saveWorkflow,
} from '../foundation.ts';
import { JURY_STEPS, JuryBar } from './components/JuryBar.tsx';
import { Badge, TicketDrawer } from './components/Primitives.tsx';
import { navCopy, type NavTab, type UiLang } from './labels.ts';
import { ClustersView } from './views/ClustersView.tsx';
import { ExplorerView } from './views/ExplorerView.tsx';
import { ImportEvalView } from './views/ImportEvalView.tsx';
import { IntelligenceView } from './views/IntelligenceView.tsx';
import { OverviewView } from './views/OverviewView.tsx';
import { PreventionView } from './views/PreventionView.tsx';
import { CitizenView } from './views/CitizenView.tsx';
import { AccountPortal } from './views/AccountPortal.tsx';
import { OfficerAccess } from './views/OfficerQueue.tsx';
import { initialWorkspace } from './authRedirect.ts';
import { RoleLandingView } from './views/RoleLandingView.tsx';

const NAV_ITEMS: { id: NavTab; icon: typeof Activity }[] = [
  { id: 'overview', icon: Activity },
  { id: 'explorer', icon: Search },
  { id: 'clusters', icon: GitBranch },
  { id: 'intelligence', icon: Bot },
  { id: 'prevention', icon: ClipboardCheck },
  { id: 'import-eval', icon: FileSpreadsheet },
];

export function App() {
  const [dataset, setDataset] = useState<Dataset>(() => loadDemo());
  const [asOfOverride, setAsOfOverride] = useState<string>('');
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [analyzing, setAnalyzing] = useState<boolean>(true);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  const [workflow, setWorkflow] = useState<Workflow>(() => newWorkflow(dataset.version));
  const [persistence, setPersistence] = useState<'device' | 'memory' | 'unavailable' | 'invalid-stored-state' | 'conflict'>('device');

  const [role, setRole] = useState<'landing' | 'citizen' | 'citizen-demo' | 'officer' | 'demo'>(() =>
    initialWorkspace(new URL(window.location.href)));

  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [uiLang, setUiLang] = useState<UiLang>('en');
  const [selectedClusterId, setSelectedClusterId] = useState<string | null>(null);
  const [explorerDistrict, setExplorerDistrict] = useState<District | 'all'>('all');
  const [drawerComplaint, setDrawerComplaint] = useState<AnalyzedComplaint | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [juryOpen, setJuryOpen] = useState(false);
  const [juryStep, setJuryStep] = useState(0);

  // Load workflow whenever dataset changes
  useEffect(() => {
    const loaded = loadWorkflow(dataset);
    setWorkflow(loaded.state);
    setPersistence(loaded.persistence);
  }, [dataset]);

  // Run analysis in Web Worker with AbortController
  useEffect(() => {
    const controller = new AbortController();
    setAnalyzing(true);
    setAnalysisError(null);
    analyzeInWorker(dataset, asOfOverride || undefined, controller.signal)
      .then(result => {
        if (controller.signal.aborted) return;
        setAnalysis(result);
        setAnalyzing(false);
        setSelectedClusterId(prev =>
          prev && result.clusters.some(c => c.id === prev)
            ? prev
            : (result.alerts[0]?.id ?? result.clusters.find(c => c.recurring)?.id ?? result.clusters[0]?.id ?? null),
        );
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setAnalyzing(false);
        setAnalysisError(err instanceof Error ? err.message : 'Dataset analysis failed.');
      });
    return () => controller.abort();
  }, [dataset, asOfOverride]);

  function handleUpdateWorkflow(next: Workflow) {
    const res = saveWorkflow(dataset, workflow, next);
    if (res === 'conflict') {
      const reloaded = loadWorkflow(dataset);
      setWorkflow(reloaded.state);
      setPersistence('conflict');
      return;
    }
    setWorkflow(next);
    setPersistence(res === 'saved' ? 'device' : res);
  }

  function handleClearWorkflow() {
    clearWorkflow(dataset);
    const empty = newWorkflow(dataset.version);
    setWorkflow(empty);
    setPersistence(dataset.origin === 'synthetic-demo' ? 'device' : 'memory');
  }

  function handleCommitDataset(next: Dataset) {
    setAsOfOverride('');
    setExplorerDistrict('all');
    setDataset(next);
    setActiveTab('overview');
  }

  function handleResetDemo() {
    setAsOfOverride('');
    setExplorerDistrict('all');
    setDataset(loadDemo());
    setActiveTab('overview');
  }

  function handleSelectCluster(clusterId: string, targetTab: NavTab) {
    setSelectedClusterId(clusterId);
    setActiveTab(targetTab);
    setMobileMenuOpen(false);
  }

  function handleFilterDistrict(district: District) {
    setExplorerDistrict(district);
    setActiveTab('explorer');
  }

  function applyJuryStep(index: number) {
    const clamped = Math.max(0, Math.min(JURY_STEPS.length - 1, index));
    const step = JURY_STEPS[clamped]!;
    setJuryStep(clamped);
    setActiveTab(step.tab);
    if (step.clusterId && analysis?.clusters.some(c => c.id === step.clusterId)) {
      setSelectedClusterId(step.clusterId);
    }
  }

  const navCounts = useMemo<Partial<Record<NavTab, number>>>(() => {
    if (!analysis) return {};
    return {
      overview: analysis.alerts.length,
      explorer: analysis.complaints.length,
      clusters: analysis.clusters.filter(c => c.recurring).length,
      prevention: workflow.actions.length,
    };
  }, [analysis, workflow.actions.length]);

  const originLabel = dataset.origin === 'synthetic-demo' ? DEMO_LABEL : IMPORT_LABEL;
  const coverageText = dataset.coverage
    ? `Coverage: ${dataset.coverage.from} to ${dataset.coverage.through}`
    : 'Coverage: Unknown';

  if (role === 'landing') {
    return (
      <RoleLandingView
        uiLang={uiLang}
        onToggleLang={() => setUiLang(l => (l === 'en' ? 'hi' : 'en'))}
        onSelectRole={selected => setRole(selected)}
      />
    );
  }

  if (role === 'citizen-demo') {
    return (
      <CitizenView
        mode="demo"
        uiLang={uiLang}
        onToggleLang={() => setUiLang(l => (l === 'en' ? 'hi' : 'en'))}
        onSwitchRole={() => setRole('landing')}
      />
    );
  }

  if (role === 'citizen' || role === 'officer') {
    return (
      <AccountPortal
        officer={role === 'officer'}
        onBack={() => setRole('landing')}
        onDemo={() => setRole(role === 'officer' ? 'demo' : 'citizen-demo')}
      >
        {(session, signOut) => role === 'citizen' ? <CitizenView
          key={session.user.id}
          mode="account"
          token={session.access_token}
          uiLang={uiLang}
          onToggleLang={() => setUiLang(l => (l === 'en' ? 'hi' : 'en'))}
          onSwitchRole={signOut}
        /> : <OfficerAccess key={session.access_token} token={session.access_token} onExit={signOut} onDemo={() => setRole('demo')} />}
      </AccountPortal>
    );
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileMenuOpen ? 'open' : ''}`} aria-label="Primary navigation">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">CR</div>
          <div style={{ flex: 1 }}>
            <div className="brand-title">CivicRecur</div>
            <div className="brand-sub">Public analytics demo</div>
          </div>
          {mobileMenuOpen && (
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation"
            >
              <X size={16} />
            </button>
          )}
        </div>

        <nav className="nav-list">
          {NAV_ITEMS.map(({ id, icon: Icon }) => {
            const active = activeTab === id;
            const count = navCounts[id];
            return (
              <button
                key={id}
                type="button"
                className={`nav-item ${active ? 'active' : ''}`}
                onClick={() => {
                  setActiveTab(id);
                  setMobileMenuOpen(false);
                }}
                aria-current={active ? 'page' : undefined}
              >
                <span className="nav-item-left">
                  <Icon size={16} />
                  <span>{uiLang === 'hi' ? navCopy[id].hi : navCopy[id].en}</span>
                </span>
                {typeof count === 'number' && <span className="nav-count">{count}</span>}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <button type="button" className="btn btn-sm" onClick={() => setRole('landing')}>
            <ArrowLeft size={14} strokeWidth={1.5} /> Switch Role
          </button>
          <div>
            <strong>Provenance:</strong> {originLabel}
          </div>
          <div>
            Dataset <span className="mono">{dataset.version}</span>
          </div>
          <div>
            No API key required for public review. Local imports stay in tab memory.
          </div>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu size={18} />
            </button>
            <Badge tone={dataset.origin === 'synthetic-demo' ? 'accent' : 'watch'}>
              {originLabel}
            </Badge>
            <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{coverageText}</span>
          </div>

          <div className="topbar-right">
            <label className="row" style={{ gap: 6, fontSize: 12.5, color: 'var(--text-secondary)' }}>
              <span>As-of:</span>
              <input
                type="date"
                aria-label="As-of analysis date"
                className="input"
                style={{ padding: '4px 8px', fontSize: 12.5 }}
                value={asOfOverride || analysis?.asOf || ''}
                onChange={e => setAsOfOverride(e.target.value)}
              />
            </label>

            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setUiLang(l => (l === 'en' ? 'hi' : 'en'))}
              aria-label="Toggle English or Hindi interface labels"
            >
              <Languages size={14} /> {uiLang === 'en' ? 'EN | हिं' : 'हिं | EN'}
            </button>

            <button
              type="button"
              className={`btn btn-sm ${juryOpen ? 'btn-primary' : ''}`}
              onClick={() => {
                if (juryOpen) {
                  setJuryOpen(false);
                } else {
                  setJuryOpen(true);
                  applyJuryStep(0);
                }
              }}
            >
              <Presentation size={14} /> {juryOpen ? 'Exit Tour' : 'Jury Tour'}
            </button>

            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setRole('landing')}
            >
              <ArrowLeft size={14} strokeWidth={1.5} /> Switch Role
            </button>
          </div>
        </header>

        <main className="page-content">
          {analysisError ? (
            <div className="callout callout-error" role="alert">
              <strong>Analysis error:</strong> {analysisError}
            </div>
          ) : analyzing && !analysis ? (
            <div className="card" role="status">
              Analyzing {dataset.complaints.length} records in background worker…
            </div>
          ) : analysis ? (
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              >
                {activeTab === 'overview' && (
                  <OverviewView
                    analysis={analysis}
                    uiLang={uiLang}
                    onSelectCluster={handleSelectCluster}
                    onFilterDistrict={handleFilterDistrict}
                  />
                )}
                {activeTab === 'explorer' && (
                  <ExplorerView
                    analysis={analysis}
                    uiLang={uiLang}
                    initialDistrict={explorerDistrict}
                    onOpenComplaint={setDrawerComplaint}
                  />
                )}
                {activeTab === 'clusters' && (
                  <ClustersView
                    analysis={analysis}
                    uiLang={uiLang}
                    selectedClusterId={selectedClusterId}
                    onSelectClusterId={setSelectedClusterId}
                    onNavigate={setActiveTab}
                    onOpenComplaint={setDrawerComplaint}
                  />
                )}
                {activeTab === 'intelligence' && (
                  <IntelligenceView
                    dataset={dataset}
                    analysis={analysis}
                    uiLang={uiLang}
                    selectedClusterId={selectedClusterId}
                    onSelectClusterId={setSelectedClusterId}
                    onNavigate={setActiveTab}
                    onOpenComplaint={setDrawerComplaint}
                  />
                )}
                {activeTab === 'prevention' && (
                  <PreventionView
                    dataset={dataset}
                    analysis={analysis}
                    workflow={workflow}
                    persistence={persistence}
                    uiLang={uiLang}
                    selectedClusterId={selectedClusterId}
                    onSelectClusterId={setSelectedClusterId}
                    onUpdateWorkflow={handleUpdateWorkflow}
                    onClearWorkflow={handleClearWorkflow}
                  />
                )}
                {activeTab === 'import-eval' && (
                  <ImportEvalView
                    dataset={dataset}
                    uiLang={uiLang}
                    onCommitDataset={handleCommitDataset}
                    onResetDemo={handleResetDemo}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          ) : null}
        </main>
      </div>

      <TicketDrawer
        complaint={drawerComplaint}
        onClose={() => setDrawerComplaint(null)}
        uiLang={uiLang}
      />

      {juryOpen && (
        <JuryBar
          stepIndex={juryStep}
          onStep={applyJuryStep}
          onClose={() => setJuryOpen(false)}
        />
      )}
    </div>
  );
}
