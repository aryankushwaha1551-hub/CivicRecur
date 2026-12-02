import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  FileText,
  Home,
  Languages,
  Menu,
  MessageSquare,
  PlusCircle,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { Department, District } from '../../foundation.ts';
import {
  DEMO_LABEL,
  DEPARTMENTS,
  classify,
  loadDemo,
  redactText,
} from '../../foundation.ts';
import { Badge, MetricCard } from '../components/Primitives.tsx';
import { deptLabel, type UiLang } from '../labels.ts';

import { ComplaintRequestError, complaintRequest, complaintStatusLabel, type ComplaintRow, type ComplaintStatus } from '../citizenApi.ts';

export type CitizenTab = 'home' | 'register' | 'track' | 'history' | 'feedback';

export interface CitizenSubmission {
  id: string;
  title: string;
  description: string;
  department: Department;
  district: District;
  locality: string;
  reportedOn: string;
  status: ComplaintStatus;
  redactions: number;
}

export interface CitizenFeedbackEntry {
  complaintId: string;
  rating: 'satisfied' | 'persists' | 'needs-followup';
  comment: string;
  submittedOn: string;
}

function demoStatus(status: 'open' | 'closed' | 'reopened' | 'unknown'): ComplaintStatus {
  if (status === 'closed') return 'resolved';
  if (status === 'reopened') return 'in_progress';
  return 'submitted';
}

export function CitizenView({
  mode = 'account',
  token = '',
  uiLang,
  onToggleLang,
  onSwitchRole,
}: {
  mode?: 'account' | 'demo';
  token?: string;
  uiLang: UiLang;
  onToggleLang: () => void;
  onSwitchRole: () => void;
}) {
  const isDemo = mode === 'demo';
  const [tab, setTab] = useState<CitizenTab>('home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [submissions, setSubmissions] = useState<ComplaintRow[]>([]);
  const [demoSubmissions, setDemoSubmissions] = useState<CitizenSubmission[]>([]);
  const [feedbackList, setFeedbackList] = useState<CitizenFeedbackEntry[]>([]);
  const [historyError, setHistoryError] = useState('');
  const [refreshHistory, setRefreshHistory] = useState(0);
  const [offset, setOffset] = useState(0);
  const [saving, setSaving] = useState(false);
  const [expiredToken, setExpiredToken] = useState<string | null>(null);

  useEffect(() => {
    if (isDemo || !token) return;
    const controller = new AbortController();
    setHistoryError('');
    void complaintRequest<{ complaints: ComplaintRow[] }>(token, '?offset=' + offset, { signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) setSubmissions(result.complaints); })
      .catch(error => {
        if (controller.signal.aborted) return;
        if (error instanceof ComplaintRequestError && error.status === 401) {
          setSubmissions([]);
          setExpiredToken(token);
        }
        setHistoryError(error.message);
      });
    return () => controller.abort();
  }, [isDemo, token, refreshHistory, offset]);

  // Register form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [department, setDepartment] = useState<Department>('water');
  const [district, setDistrict] = useState<District>('Bhopal');
  const [locality, setLocality] = useState('');
  const [contact, setContact] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState<CitizenSubmission | null>(null);

  // Track / History state
  const [searchId, setSearchId] = useState('');
  const [selectedTrackId, setSelectedTrackId] = useState<string>('');

  // Feedback state
  const [fbComplaintId, setFbComplaintId] = useState('');
  const [fbRating, setFbRating] = useState<CitizenFeedbackEntry['rating']>('satisfied');
  const [fbComment, setFbComment] = useState('');
  const [fbSaved, setFbSaved] = useState<string | null>(null);

  const allComplaints = useMemo(() => {
    if (!isDemo) {
      return submissions.map(row => ({
        id: row.reference, title: deptLabel(row.category, uiLang), description: row.description,
        department: row.category as Department, district: row.district as District, locality: row.area,
        reportedOn: row.created_at.slice(0, 10), status: row.status,
        language: /\p{Script=Devanagari}/u.test(row.description) ? 'hi' : 'en',
        isSessionSubmission: false,
      }));
    }
    const localRows = demoSubmissions.map(item => ({
      id: item.id, title: item.title, description: item.description,
      department: item.department, district: item.district, locality: item.locality,
      reportedOn: item.reportedOn, status: item.status,
      language: /\p{Script=Devanagari}/u.test(item.description) ? 'hi' : 'en',
      isSessionSubmission: true,
    }));
    const demoRows = loadDemo().complaints.map(c => {
      const department = classify(c.text, c.serviceHint).department;
      return {
        id: c.id, title: deptLabel(department, uiLang), description: c.text,
        department, district: c.district, locality: 'Synthetic district record',
        reportedOn: c.reportedOn, status: demoStatus(c.status),
        language: c.language === 'hi' ? 'hi' : 'en', isSessionSubmission: false,
      };
    });
    return [...localRows, ...demoRows];
  }, [isDemo, submissions, demoSubmissions, uiLang]);

  const counts = useMemo(() => {
    const total = allComplaints.length;
    const pending = allComplaints.filter(c => c.status === 'submitted' || c.status === 'under_review').length;
    const inProgress = allComplaints.filter(c => c.status === 'in_progress').length;
    const resolved = allComplaints.filter(c => c.status === 'resolved').length;
    return { total, pending, inProgress, resolved };
  }, [allComplaints]);

  const filteredTrack = useMemo(() => {
    const q = searchId.trim().toLowerCase();
    if (!q) return allComplaints;
    return allComplaints.filter(c =>
      c.id.toLowerCase().includes(q) ||
      c.title.toLowerCase().includes(q) ||
      c.description.toLowerCase().includes(q) ||
      c.district.toLowerCase().includes(q),
    );
  }, [allComplaints, searchId]);

  const activeTracked = useMemo(
    () => allComplaints.find(c => c.id === selectedTrackId) ?? filteredTrack[0] ?? null,
    [allComplaints, selectedTrackId, filteredTrack],
  );

  async function handleRegisterSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setFormError(null);
    const cleanTitle = title.trim();
    const cleanDesc = description.trim();
    if (cleanTitle.length < 4 || cleanDesc.length < 10 || locality.trim().length < 2) {
      setFormError('Enter a title, a description of at least 10 characters and a ward or neighborhood.');
      return;
    }
    const knownPrivate = contact.trim() ? [contact.trim()] : [];
    const narrative = redactText(cleanTitle + '\n' + cleanDesc, knownPrivate);
    const area = redactText(locality, knownPrivate);

    if (isDemo) {
      const classified = classify(narrative.text, department === 'unknown' ? null : department);
      const demoItem: CitizenSubmission = {
        id: `CIT-DEMO-${String(101 + demoSubmissions.length)}`,
        title: redactText(cleanTitle, knownPrivate).text,
        description: narrative.text,
        department: classified.department !== 'unknown' ? classified.department : department,
        district,
        locality: area.text,
        reportedOn: new Date().toISOString().slice(0, 10),
        status: 'submitted',
        redactions: narrative.replacements + area.replacements + (contact.trim() ? 1 : 0),
      };
      setDemoSubmissions(prev => [demoItem, ...prev]);
      setConfirmed(demoItem);
      setTitle(''); setDescription(''); setLocality(''); setContact('');
      return;
    }

    setSaving(true);
    try {
      const { complaint: saved } = await complaintRequest<{ complaint: ComplaintRow }>(token, '', {
        method: 'POST', body: JSON.stringify({ district, category: department, area: area.text, description: narrative.text })
      });
      setConfirmed({ id: saved.reference, title: deptLabel(saved.category, uiLang), description: saved.description,
        department: saved.category, district: saved.district, locality: saved.area,
        reportedOn: saved.created_at.slice(0, 10), status: saved.status, redactions: narrative.replacements + area.replacements });
      setRefreshHistory(value => value + 1);
      setOffset(0);
      setTitle(''); setDescription(''); setLocality(''); setContact('');
    } catch (error) {
      if (error instanceof ComplaintRequestError && error.status === 401) {
        setSubmissions([]);
        setExpiredToken(token);
      }
      setFormError(error instanceof Error ? error.message : 'Submission failed.');
    }
    finally { setSaving(false); }
  }

  function handleFeedbackSubmit(e: React.FormEvent) {
    e.preventDefault();
    const targetId = fbComplaintId || allComplaints[0]?.id;
    if (!targetId) return;
    const redacted = redactText(fbComment.trim());
    setFeedbackList(entries => [{
      complaintId: targetId,
      rating: fbRating,
      comment: redacted.text,
      submittedOn: new Date().toISOString().slice(0, 10),
    }, ...entries]);
    setFbComment('');
    setFbSaved(`Feedback recorded locally for ${targetId}.`);
  }

  if (!isDemo && expiredToken === token) return <main className="card stack">
    <p role="status">Your session expired. Sign in again to access your complaints.</p>
    <button type="button" className="btn" onClick={onSwitchRole}>Sign out</button>
  </main>;

  const navItems: { id: CitizenTab; label: string; hi: string; icon: typeof Home }[] = [
    { id: 'home', label: 'Citizen Home', hi: 'नागरिक होम', icon: Home },
    { id: 'register', label: 'Register Complaint', hi: 'शिकायत दर्ज करें', icon: PlusCircle },
    { id: 'track', label: 'Track Status', hi: 'स्थिति ट्रैक करें', icon: ClipboardList },
    { id: 'history', label: 'My Complaints', hi: 'मेरी शिकायतें', icon: FileText },
    { id: 'feedback', label: 'Give Feedback', hi: 'प्रतिक्रिया दें', icon: MessageSquare },
  ];

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileMenuOpen ? 'open' : ''}`} aria-label="Citizen navigation">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">CR</div>
          <div style={{ flex: 1 }}>
            <div className="brand-title">CivicRecur</div>
            <div className="brand-sub">Citizen Portal</div>
          </div>
          {mobileMenuOpen && (
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setMobileMenuOpen(false)} aria-label="Close menu">
              <X size={16} strokeWidth={1.5} />
            </button>
          )}
        </div>

        <nav className="nav-list">
          {navItems.map(({ id, label, hi, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                className={`nav-item ${active ? 'active' : ''}`}
                onClick={() => {
                  setTab(id);
                  setMobileMenuOpen(false);
                }}
                aria-current={active ? 'page' : undefined}
              >
                <span className="nav-item-left">
                  <Icon size={16} strokeWidth={1.5} />
                  <span>{uiLang === 'hi' ? hi : label}</span>
                </span>
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <button type="button" className="btn btn-sm" onClick={onSwitchRole}>
            <ArrowLeft size={14} strokeWidth={1.5} /> {isDemo ? 'Switch Role' : 'Sign out'}
          </button>
          <div>
            {isDemo
              ? 'Demo reports stay in this browser tab only. Use Continue as Citizen for real account storage.'
              : 'Your reports are saved to your account. Keep personal details out of complaint text.'}
          </div>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button type="button" className="mobile-menu-btn" onClick={() => setMobileMenuOpen(true)} aria-label="Open menu">
              <Menu size={18} strokeWidth={1.5} />
            </button>
            <Badge tone="accent">{isDemo ? DEMO_LABEL : 'Private account'}</Badge>
            {!isDemo && <button className="btn btn-sm" onClick={() => setRefreshHistory(value => value + 1)}>Refresh updates</button>}
            {!isDemo && offset > 0 && <button className="btn btn-sm" onClick={() => setOffset(value => value - 50)}>Previous reports</button>}
            {!isDemo && submissions.length === 50 && <button className="btn btn-sm" onClick={() => setOffset(value => value + 50)}>Older reports</button>}
            {historyError && <span role="alert">{historyError}</span>}
            <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              {isDemo ? 'Citizen Demo · Local Browser Session' : 'Citizen Account'}
            </span>
          </div>

          <div className="topbar-right">
            <button
              type="button"
              className="btn btn-sm"
              onClick={onToggleLang}
              aria-label="Toggle English or Hindi labels"
            >
              <Languages size={14} strokeWidth={1.5} /> {uiLang === 'en' ? 'EN | हिं' : 'हिं | EN'}
            </button>
            <button type="button" className="btn btn-sm" onClick={onSwitchRole}>
              <ArrowLeft size={14} strokeWidth={1.5} /> {isDemo ? 'Switch Role' : 'Sign out'}
            </button>
          </div>
        </header>

        <main className="page-content">
          {tab === 'home' && (
            <motion.div
              className="stack"
              style={{ gap: 22 }}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            >
              <header className="page-header">
                <div>
                  <h1 className="page-title">
                    {uiLang === 'hi' ? 'नागरिक शिकायत पोर्टल में आपका स्वागत है' : 'Welcome to the Citizen Portal'}
                  </h1>
                  <p className="page-subtitle">
                    Report local water, electricity, road, or sanitation problems, track status updates, and share resolution feedback.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    setConfirmed(null);
                    setTab('register');
                  }}
                >
                  <PlusCircle size={16} strokeWidth={1.5} /> Register New Complaint
                </button>
              </header>

              <section className="kpi-grid" aria-label="Complaint summary">
                <MetricCard
                  label="Total Complaints"
                  value={counts.total}
                  note={isDemo ? `${demoSubmissions.length} filed in this demo session` : `${submissions.length} in this history page`}
                />
                <MetricCard label="Pending" value={counts.pending} note="Open or awaiting assignment" />
                <MetricCard label="In Progress" value={counts.inProgress} note="Reopened or under review" />
                <MetricCard label="Resolved" value={counts.resolved} note="Marked closed" />
              </section>

              <section className="card stack">
                <div className="card-header" style={{ marginBottom: 4 }}>
                  <div>
                    <h2 className="card-title">{uiLang === 'hi' ? 'हाल की शिकायतें' : 'Recent Complaints'}</h2>
                    <p className="card-desc">Click any complaint to view full status history</p>
                  </div>
                  <button type="button" className="btn btn-sm" onClick={() => setTab('history')}>
                    View All & History
                  </button>
                </div>

                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Tracking ID</th>
                        <th>District & Department</th>
                        <th>Complaint Summary</th>
                        <th>Date</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {allComplaints.slice(0, 8).map(c => (
                        <tr
                          key={c.id}
                          className="clickable"
                          onClick={() => {
                            setSelectedTrackId(c.id);
                            setTab('track');
                          }}
                        >
                          <td className="mono" style={{ fontWeight: 600 }}>
                            {c.id}
                          </td>
                          <td>
                            <div style={{ fontWeight: 600 }}>{c.district}</div>
                            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{deptLabel(c.department, uiLang)}</div>
                          </td>
                          <td style={{ maxWidth: 420 }}>
                            <p lang={c.language === 'hi' ? 'hi' : undefined}>{c.description}</p>
                          </td>
                          <td className="tabular">{c.reportedOn}</td>
                          <td>
                            <Badge tone={c.status === 'resolved' ? 'accent' : c.status === 'in_progress' ? 'priority' : 'watch'}>
                              {complaintStatusLabel[c.status]}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </motion.div>
          )}

          {tab === 'register' && (
            <motion.div
              className="stack"
              style={{ gap: 20, maxWidth: 760 }}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            >
              <header className="page-header">
                <div>
                  <h1 className="page-title">{uiLang === 'hi' ? 'नई शिकायत दर्ज करें' : 'Register New Complaint'}</h1>
                  <p className="page-subtitle">
                    Describe a civic problem in English or Hindi. Personal identifiers are automatically masked in your browser.
                  </p>
                </div>
              </header>

              {confirmed ? (
                <section className="card stack" role="status" aria-live="polite">
                  <div className="row" style={{ gap: 10 }}>
                    <CheckCircle2 size={22} color="var(--accent)" strokeWidth={1.75} />
                    <h2 className="card-title" style={{ fontSize: 18 }}>Complaint Registered</h2>
                  </div>
                  <p style={{ color: 'var(--text-secondary)' }}>
                    Your complaint has been logged with tracking ID <strong className="mono">{confirmed.id}</strong>.
                  </p>
                  <div className="evidence-item">
                    <div><strong>Title:</strong> {confirmed.title}</div>
                    <div><strong>District & Locality:</strong> {confirmed.district} · {confirmed.locality}</div>
                    <div><strong>Routed Department:</strong> {deptLabel(confirmed.department, uiLang)}</div>
                    <div><strong>Privacy Masking:</strong> {confirmed.redactions > 0 ? `${confirmed.redactions} sensitive item(s) masked or excluded` : 'No personal contact saved'}</div>
                  </div>
                  <div className="row">
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => {
                        setSelectedTrackId(confirmed.id);
                        setTab('track');
                      }}
                    >
                      Track This Complaint
                    </button>
                    <button type="button" className="btn" onClick={() => setTab('history')}>
                      View My Complaints
                    </button>
                    <button type="button" className="btn" onClick={() => setConfirmed(null)}>
                      Register Another Complaint
                    </button>
                    <button type="button" className="btn btn-ghost" onClick={() => setTab('home')}>
                      Back to Home
                    </button>
                  </div>
                </section>
              ) : (
                <form className="card stack" style={{ gap: 16 }} onSubmit={handleRegisterSubmit} noValidate>
                  {formError && (
                    <div className="callout callout-error" role="alert">
                      <ShieldAlert size={16} strokeWidth={1.5} style={{ flexShrink: 0, marginTop: 2 }} />
                      <div>{formError}</div>
                    </div>
                  )}

                  <div className="field">
                    <label className="field-label" htmlFor="cit-title">Complaint Title *</label>
                    <input
                      id="cit-title"
                      type="text"
                      className="input"
                      placeholder="e.g. Low morning tap water pressure near ward market"
                      value={title}
                      onChange={e => setTitle(e.target.value)}
                      required
                    />
                  </div>

                  <div className="field">
                    <label className="field-label" htmlFor="cit-desc">Description (English or Hindi) *</label>
                    <textarea
                      id="cit-desc"
                      className="textarea"
                      style={{ fontFamily: 'var(--font-sans)', minHeight: 110 }}
                      placeholder="Describe what happened, since when, and nearby public landmark (do not include Aadhaar or bank details)"
                      value={description}
                      onChange={e => setDescription(e.target.value)}
                      required
                    />
                  </div>

                  <div className="grid-2">
                    <div className="field">
                      <label className="field-label" htmlFor="cit-dept">Category / Department</label>
                      <select id="cit-dept" className="select" value={department} onChange={e => setDepartment(e.target.value as Department)}>
                        {DEPARTMENTS.filter(value => value !== 'unknown').map(d => (
                          <option key={d} value={d}>{deptLabel(d, uiLang)}</option>
                        ))}
                      </select>
                    </div>

                    <div className="field">
                      <label className="field-label" htmlFor="cit-district">District</label>
                      <select id="cit-district" className="select" value={district} onChange={e => setDistrict(e.target.value as District)}>
                        <option value="Bhopal">Bhopal</option>
                        <option value="Indore">Indore</option>
                        <option value="Sehore">Sehore</option>
                      </select>
                    </div>
                  </div>

                  <div className="field">
                    <label className="field-label" htmlFor="cit-locality">Locality / Ward / Landmark</label>
                    <input
                      id="cit-locality"
                      type="text"
                      className="input"
                      placeholder="e.g. Ward 14, Near Bus Stand"
                      value={locality}
                      onChange={e => setLocality(e.target.value)}
                    />
                  </div>

                  <div className="callout callout-warn">
                    <ShieldAlert size={16} strokeWidth={1.5} style={{ flexShrink: 0, marginTop: 2 }} />
                    <div className="stack" style={{ gap: 6, flex: 1 }}>
                      <div>
                        <strong>Optional Contact Details (Sensitive PII):</strong> Phone numbers or emails are sensitive. Any contact entered here is used only to mask matching text and is never stored or transmitted.
                      </div>
                      <input
                        id="cit-contact"
                        type="text"
                        className="input"
                        aria-label="Optional contact details (sensitive)"
                        placeholder="Optional phone or email (will be masked, not saved)"
                        value={contact}
                        onChange={e => setContact(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="row" style={{ justifyContent: 'flex-end' }}>
                    <button type="button" className="btn" onClick={() => setTab('home')}>
                      Cancel
                    </button>
                    <button type="submit" className="btn btn-primary" disabled={saving}>
                      Submit Complaint
                    </button>
                  </div>
                </form>
              )}
            </motion.div>
          )}

          {tab === 'track' && (
            <motion.div
              className="stack"
              style={{ gap: 20 }}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            >
              <header className="page-header">
                <div>
                  <h1 className="page-title">{uiLang === 'hi' ? 'स्थिति और इतिहास देखें' : 'Track Status & View History'}</h1>
                  <p className="page-subtitle">
                    Search your recent complaints by reference or description.
                  </p>
                </div>
              </header>

              <div className="card row">
                <div className="field" style={{ flex: 1 }}>
                  <label className="field-label" htmlFor="track-search">Search by Tracking ID, keyword, or district</label>
                  <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                    <Search size={15} style={{ position: 'absolute', left: 10, color: 'var(--text-muted)' }} />
                    <input
                      id="track-search"
                      type="search"
                      className="input"
                      style={{ width: '100%', paddingLeft: 32 }}
                      placeholder="e.g. CIT-2026-101 or Bhopal"
                      value={searchId}
                      onChange={e => setSearchId(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <div className="split-pane">
                <div className="card stack" style={{ padding: 12, maxHeight: 480, overflowY: 'auto' }}>
                  {filteredTrack.length === 0 ? (
                    <p className="card-desc" style={{ padding: 8 }}>No complaints match that search.</p>
                  ) : (
                    filteredTrack.map(c => {
                      const active = activeTracked?.id === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setSelectedTrackId(c.id)}
                          style={{
                            textAlign: 'left',
                            padding: 12,
                            borderRadius: 'var(--radius-md)',
                            border: `1px solid ${active ? 'var(--accent)' : 'var(--border-light)'}`,
                            background: active ? 'var(--accent-tint)' : 'var(--bg-surface)',
                            cursor: 'pointer',
                          }}
                        >
                          <div className="row" style={{ justifyContent: 'space-between', marginBottom: 4 }}>
                            <strong className="mono">{c.id}</strong>
                            <Badge tone={c.status === 'resolved' ? 'accent' : c.status === 'in_progress' ? 'priority' : 'watch'}>
                              {complaintStatusLabel[c.status]}
                            </Badge>
                          </div>
                          <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                            {c.district} · {c.reportedOn}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>

                {activeTracked && (
                  <div className="card stack">
                    <div className="row" style={{ justifyContent: 'space-between' }}>
                      <div>
                        <span className="kpi-label">{activeTracked.district} · {deptLabel(activeTracked.department, uiLang)}</span>
                        <h2 className="card-title mono" style={{ fontSize: 18 }}>{activeTracked.id}</h2>
                      </div>
                      <Badge tone={activeTracked.status === 'resolved' ? 'accent' : activeTracked.status === 'in_progress' ? 'priority' : 'watch'}>
                        {complaintStatusLabel[activeTracked.status]}
                      </Badge>
                    </div>

                    <div className="evidence-item">
                      <span className="kpi-label">Complaint Description · {activeTracked.reportedOn}</span>
                      <p lang={activeTracked.language === 'hi' ? 'hi' : undefined}>{activeTracked.description}</p>
                    </div>

                    <div className="stack" style={{ gap: 8, fontSize: 13.5 }}>
                      <div><strong>Locality:</strong> {activeTracked.locality}</div>
                      <div><strong>Reported on:</strong> {activeTracked.reportedOn}</div>
                    </div>

                    <div className="row">
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() => {
                          setFbComplaintId(activeTracked.id);
                          setTab('feedback');
                        }}
                      >
                        <MessageSquare size={14} strokeWidth={1.5} /> Give Feedback on This Complaint
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {tab === 'history' && (
            <motion.div
              className="stack"
              style={{ gap: 20 }}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            >
              <header className="page-header">
                <div>
                  <h1 className="page-title">{uiLang === 'hi' ? 'मेरी शिकायतें' : 'My Complaints'}</h1>
                  <p className="page-subtitle">
                    {isDemo
                      ? 'Complaints registered in this demo session appear first, followed by synthetic demonstration records.'
                      : 'Complete history of complaints registered under your account.'}
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    setConfirmed(null);
                    setTab('register');
                  }}
                >
                  <PlusCircle size={15} strokeWidth={1.5} /> Register Complaint
                </button>
              </header>

              <section className="card" style={{ padding: 0, overflow: 'hidden' }}>
                <div className="table-wrap" style={{ border: 0 }}>
                  <table>
                    <thead>
                      <tr>
                        <th>Tracking ID</th>
                        <th>District & Department</th>
                        <th>Description</th>
                        <th>Date</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {allComplaints.length === 0 ? (
                        <tr>
                          <td colSpan={5} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 24 }}>
                            No complaints found yet.
                          </td>
                        </tr>
                      ) : allComplaints.map(c => (
                        <tr
                          key={c.id}
                          className="clickable"
                          onClick={() => {
                            setSelectedTrackId(c.id);
                            setTab('track');
                          }}
                        >
                          <td className="mono" style={{ fontWeight: 600 }}>
                            {c.id}
                            {c.isSessionSubmission && (
                              <div style={{ marginTop: 4 }}><Badge tone="accent">Demo session</Badge></div>
                            )}
                          </td>
                          <td>
                            <div style={{ fontWeight: 600 }}>{c.district}</div>
                            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{deptLabel(c.department, uiLang)}</div>
                          </td>
                          <td style={{ maxWidth: 420 }}>
                            <p lang={c.language === 'hi' ? 'hi' : undefined}>{c.description}</p>
                          </td>
                          <td className="tabular">{c.reportedOn}</td>
                          <td>
                            <Badge tone={c.status === 'resolved' ? 'accent' : c.status === 'in_progress' ? 'priority' : 'watch'}>
                              {complaintStatusLabel[c.status]}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </motion.div>
          )}

          {tab === 'feedback' && (
            <motion.div
              className="stack"
              style={{ gap: 20, maxWidth: 760 }}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            >
              <header className="page-header">
                <div>
                  <h1 className="page-title">{uiLang === 'hi' ? 'प्रतिक्रिया दें' : 'Give Feedback'}</h1>
                  <p className="page-subtitle">
                    Tell us whether a closed or ongoing complaint was actually resolved on the ground. Stored locally in this browser session.
                  </p>
                </div>
              </header>

              {fbSaved && (
                <div className="callout callout-accent" role="status">
                  <CheckCircle2 size={16} strokeWidth={1.5} />
                  <div>{fbSaved}</div>
                </div>
              )}

              <form className="card stack" style={{ gap: 14 }} onSubmit={handleFeedbackSubmit}>
                <div className="field">
                  <label className="field-label" htmlFor="cit-fb-id">Select Complaint</label>
                  <select
                    id="cit-fb-id"
                    className="select"
                    value={fbComplaintId || allComplaints[0]?.id || ''}
                    onChange={e => setFbComplaintId(e.target.value)}
                  >
                    {allComplaints.slice(0, 30).map(c => (
                      <option key={c.id} value={c.id}>
                        {c.id} · {c.district} · {c.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="cit-fb-rating">Your Experience</label>
                  <select
                    id="cit-fb-rating"
                    className="select"
                    value={fbRating}
                    onChange={e => setFbRating(e.target.value as CitizenFeedbackEntry['rating'])}
                  >
                    <option value="satisfied">Problem is resolved (Satisfied)</option>
                    <option value="persists">Problem still continues despite closure</option>
                    <option value="needs-followup">Need a field visit or follow-up</option>
                  </select>
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="cit-fb-comment">Optional Details</label>
                  <textarea
                    id="cit-fb-comment"
                    className="textarea"
                    style={{ fontFamily: 'var(--font-sans)', minHeight: 84 }}
                    placeholder="Share what happened after your complaint was logged or closed"
                    value={fbComment}
                    onChange={e => setFbComment(e.target.value)}
                  />
                </div>

                <button type="submit" className="btn btn-primary" style={{ alignSelf: 'flex-start' }}>
                  Submit Citizen Feedback
                </button>
              </form>

              {feedbackList.length > 0 && (
                <section className="card stack">
                  <h2 className="card-title">Your Session Feedback ({feedbackList.length})</h2>
                  <div className="stack" style={{ gap: 8 }}>
                    {feedbackList.map((f, idx) => (
                      <div key={`${f.complaintId}-${idx}`} className="evidence-item">
                        <div className="row" style={{ justifyContent: 'space-between' }}>
                          <strong className="mono">{f.complaintId}</strong>
                          <Badge tone={f.rating === 'satisfied' ? 'accent' : 'watch'}>{f.rating}</Badge>
                        </div>
                        {f.comment && <p>{f.comment}</p>}
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </motion.div>
          )}
        </main>
      </div>
    </div>
  );
}
