import { motion } from 'motion/react';
import { ArrowRight, Check, Languages, ShieldCheck, UserRound } from 'lucide-react';
import { DEMO_LABEL } from '../../foundation.ts';
import { Badge } from '../components/Primitives.tsx';
import type { UiLang } from '../labels.ts';
import { PolicyLinks } from './PoliciesView.tsx';

export function RoleLandingView({
  uiLang,
  onToggleLang,
  onSelectRole,
}: {
  uiLang: UiLang;
  onToggleLang: () => void;
  onSelectRole: (role: 'citizen' | 'citizen-demo' | 'officer') => void;
}) {
  return (
    <div className="landing-shell">
      <header className="topbar">
        <div className="topbar-left">
          <div className="brand-mark" aria-hidden="true">CR</div>
          <div>
            <div className="brand-title">CivicRecur</div>
            <div className="brand-sub">Madhya Pradesh Civic Grievance Platform</div>
          </div>
          <Badge tone="accent">{DEMO_LABEL}</Badge>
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
        </div>
      </header>

      <main className="landing-main">
        <motion.div
          className="landing-hero"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
        >
          <span className="kpi-label">
            {uiLang === 'hi' ? 'भूमिका चुनें' : 'Select workspace'}
          </span>
          <h1 className="landing-title">
            {uiLang === 'hi'
              ? 'चुनें कि आप प्लेटफ़ॉर्म का उपयोग कैसे करना चाहते हैं'
              : 'Choose how you want to use the platform'}
          </h1>
          <p className="landing-sub">
            {uiLang === 'hi'
              ? 'स्थानीय समस्याएँ दर्ज करें या अपने क्षेत्र में बार-बार आने वाली समस्याओं को हल करने में मदद करें।'
              : 'Report local problems or help resolve recurring issues in your community.'}
          </p>
        </motion.div>

        <div className="role-grid">
          <motion.section
            className="role-card"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, delay: 0.04, ease: [0.22, 1, 0.36, 1] }}
            onClick={() => onSelectRole('citizen')}
          >
            <div className="stack" style={{ gap: 16 }}>
              <div className="row" style={{ gap: 12 }}>
                <div className="role-icon-box" aria-hidden="true">
                  <UserRound size={22} strokeWidth={1.5} />
                </div>
                <div>
                  <h2 className="card-title" style={{ fontSize: 18 }}>
                    {uiLang === 'hi' ? 'नागरिक डैशबोर्ड' : 'Citizen Dashboard'}
                  </h2>
                  <p className="card-desc">For people reporting local problems</p>
                </div>
              </div>

              <ul className="feature-list">
                <li><Check size={15} strokeWidth={1.75} color="var(--accent)" /> Register Complaints</li>
                <li><Check size={15} strokeWidth={1.75} color="var(--accent)" /> Track Status</li>
                <li><Check size={15} strokeWidth={1.75} color="var(--accent)" /> View History</li>
                <li><Check size={15} strokeWidth={1.75} color="var(--accent)" /> Give Feedback</li>
              </ul>
            </div>

            <div className="row" style={{ gap: 10 }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={e => {
                  e.stopPropagation();
                  onSelectRole('citizen');
                }}
              >
                {uiLang === 'hi' ? 'नागरिक साइन-इन' : 'Continue as Citizen'} <ArrowRight size={16} strokeWidth={1.5} />
              </button>
              <button
                type="button"
                className="btn"
                onClick={e => {
                  e.stopPropagation();
                  onSelectRole('citizen-demo');
                }}
              >
                {uiLang === 'hi' ? 'नागरिक डेमो देखें' : 'Explore Citizen Demo'}
              </button>
            </div>
          </motion.section>

          <motion.section
            className="role-card"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
            onClick={() => onSelectRole('officer')}
          >
            <div className="stack" style={{ gap: 16 }}>
              <div className="row" style={{ gap: 12 }}>
                <div className="role-icon-box" aria-hidden="true">
                  <ShieldCheck size={22} strokeWidth={1.5} />
                </div>
                <div>
                  <h2 className="card-title" style={{ fontSize: 18 }}>
                    {uiLang === 'hi' ? 'अधिकारी / एडमिन डैशबोर्ड' : 'Officer / Admin Dashboard'}
                  </h2>
                  <p className="card-desc">For authorized officers managing civic problems</p>
                </div>
              </div>

              <ul className="feature-list">
                <li><Check size={15} strokeWidth={1.75} color="var(--accent)" /> View Incoming Complaints</li>
                <li><Check size={15} strokeWidth={1.75} color="var(--accent)" /> Manage Complaint Status</li>
                <li><Check size={15} strokeWidth={1.75} color="var(--accent)" /> Detect Repeated Issues</li>
                <li><Check size={15} strokeWidth={1.75} color="var(--accent)" /> Investigate Possible Causes</li>
              </ul>
            </div>

            <button
              type="button"
              className="btn btn-primary"
              style={{ alignSelf: 'flex-start' }}
              onClick={e => {
                e.stopPropagation();
                onSelectRole('officer');
              }}
            >
              Open Officer Dashboard <ArrowRight size={16} strokeWidth={1.5} />
            </button>
          </motion.section>
        </div>
        <PolicyLinks />
      </main>
    </div>
  );
}
