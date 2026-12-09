import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import api from '../services/api';
import { useAuthStore } from '../store/authStore';
import CodeEditor from '../components/CodeEditor';
import HintSourceBadge from '../components/HintSourceBadge';

const difficultyClass = (d) => {
  const map = { Easy: 'easy', Medium: 'medium', Hard: 'hard', Unrated: 'unrated' };
  return map[d] || 'unrated';
};

export default function CFProblemDetail() {
  const { contestId, index } = useParams();
  const [problem, setProblem] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [code, setCode] = useState('// Write your solution here\n');
  const [language, setLanguage] = useState('cpp');

  const { token, isAuthenticated } = useAuthStore();
  const navigate = useNavigate();

  useEffect(() => {
    if (!isAuthenticated) { navigate('/login'); return; }

    setLoading(true);
    setErr('');
    api.get(`/cf/problems/${contestId}/${index}`)
      .then((res) => {
        setProblem(res.data);
        setDefaultCode('cpp');
      })
      .catch((e) => setErr(e.response?.data?.error || 'Failed to load CF problem'))
      .finally(() => setLoading(false));
  }, [contestId, index, token, isAuthenticated, navigate]);

  const setDefaultCode = (lang) => {
    if (lang === 'cpp') {
      setCode(`#include <bits/stdc++.h>\nusing namespace std;\n\n#define fast_io ios::sync_with_stdio(false); cin.tie(nullptr);\n\nint32_t main() {\n    fast_io;\n    //write the solution\n    return 0;\n}`);
    } else if (lang === 'python') {
      setCode(`import sys\ninput = sys.stdin.readline\n\ndef solve():\n    # Write your solution\n    pass\n\nsolve()`);
    } else if (lang === 'javascript') {
      setCode(`const lines = require('fs').readFileSync(0,'utf-8').trim().split('\\n');\n// Write your solution`);
    }
  };

  const handleLanguageChange = (e) => {
    const lang = e.target.value;
    setLanguage(lang);
    setDefaultCode(lang);
  };

  if (loading) {
    return <div className="loader" id="cf-detail-loading">Loading CF problem...</div>;
  }

  if (err) {
    return (
      <div className="workspace-container">
        <div className="error-message" id="cf-detail-error">{err}</div>
        <Link to="/problems" className="btn btn-secondary" style={{ marginTop: '1rem', display: 'inline-block' }}>
          ← Back to Problems
        </Link>
      </div>
    );
  }

  if (!problem) return <div className="error-message">Problem not found.</div>;

  const cfUrl = problem.cfUrl || `https://codeforces.com/contest/${contestId}/problem/${index.toUpperCase()}`;

  return (
    <div className="workspace-container">
      {/* ── Left panel: CF problem statement via iframe ─────── */}
      <div className="workspace-left">
        <div className="problem-description-card" style={{ padding: 0, overflow: 'hidden' }}>
          {/* Header bar above iframe */}
          <div className="cf-iframe-header">
            <div className="cf-problem-meta-bar">
              <span className="cf-id" style={{ fontSize: '15px', fontWeight: 700 }}>
                {problem.contestId}{problem.index}
              </span>
              <span className={`badge badge-${difficultyClass(problem.difficulty)}`}>
                {problem.difficulty}
              </span>
              {problem.rating && <span className="cf-rating">⭐ {problem.rating}</span>}
              {problem.solvedCount > 0 && (
                <span className="cf-solved">✅ {problem.solvedCount.toLocaleString()} solved</span>
              )}
            </div>
            <a
              href={cfUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="cf-external-link"
              id="cf-external-link"
            >
              Open on CF ↗
            </a>
          </div>

          {/* Tags */}
          {problem.tags && problem.tags.length > 0 && (
            <div className="tags-container" style={{ padding: '8px 16px', borderBottom: '1px solid var(--border)' }}>
              {problem.tags.map((tag, i) => (
                <span key={i} className="tag-pill">{tag}</span>
              ))}
            </div>
          )}

          {/* Hints-only banner */}
          <div className="cf-hints-banner" style={{ margin: '12px 16px', borderRadius: 8 }}>
            <span className="cf-hints-icon">💡</span>
            <div>
              <strong>Hint Engine Active</strong>
              <p>Use the hint panel to get guided nudges. Submit your final solution on Codeforces.</p>
            </div>
          </div>

          {/* Custom statement placeholder card */}
          <div className="cf-statement-placeholder" id="cf-statement-placeholder">
            <div className="cf-placeholder-icon">🚀</div>
            <h2>Problem Statement Workspace</h2>
            <p className="cf-placeholder-desc">
              To protect against clickjacking, Codeforces does not allow embedding its pages inside external platforms. Open the problem in a new tab to view the full description, constraints, and sample cases.
            </p>

            <a
              href={cfUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-primary cf-action-btn"
              id="cf-open-contest-btn"
            >
              Open Problem on Codeforces ↗
            </a>

            <div className="cf-workflow-guide">
              <h3>Recommended Workspace Flow:</h3>
              <ol className="cf-steps-list">
                <li>
                  <span className="step-num">1</span>
                  <span className="step-text">Open the problem page on Codeforces to read the description and sample cases.</span>
                </li>
                <li>
                  <span className="step-num">2</span>
                  <span className="step-text">Use the code editor on the right to draft your solution.</span>
                </li>
                <li>
                  <span className="step-num">3</span>
                  <span className="step-text">Request progressive AI hints if you get stuck on implementation or logic.</span>
                </li>
                <li>
                  <span className="step-num">4</span>
                  <span className="step-text">Once confident, copy your code and submit it directly to Codeforces.</span>
                </li>
              </ol>
            </div>
          </div>
        </div>
      </div>

      {/* ── Right panel: editor + CF hint panel ───────────────── */}
      <div className="workspace-right" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <CodeEditor
          code={code}
          onChange={setCode}
          language={language}
          onLanguageChange={handleLanguageChange}
        />

        <CFHintPanel
          contestId={contestId}
          index={index}
          problem={problem}
          code={code}
          language={language}
        />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Editorial status: hints come from the official editorial first, the AI otherwise
// ---------------------------------------------------------------------------
const EDITORIAL_COPY = {
  found: { icon: '📘', text: 'Official editorial found: hints follow the setters\' intended solution.' },
  no_prose: { icon: '🤖', text: 'The editorial has no readable tutorial for this problem, so the AI generates hints on its own.' },
  not_found: { icon: '🤖', text: 'No editorial found yet, so the AI generates hints on its own.' },
  error: { icon: '🤖', text: 'Could not load the editorial, so the AI generates hints on its own.' },
  pending: { icon: '⏳', text: 'Looking for the official editorial…' }
};

function EditorialStatus({ contestId, index, info, onChange }) {
  const [url, setUrl] = useState('');
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const status = info?.status || 'pending';
  const copy = EDITORIAL_COPY[status] || EDITORIAL_COPY.pending;

  const attach = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErr('');
    try {
      const res = await api.post(`/cf/problems/${contestId}/${index}/editorial`, { url });
      onChange(res.data.editorial);
      setOpen(false);
      setUrl('');
    } catch (e2) {
      setErr(e2.response?.data?.error || 'Could not attach editorial');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="hint-editorial-status" style={{ fontSize: 12, padding: '8px 10px', borderRadius: 6, border: '1px solid var(--border)', marginBottom: 10 }}>
      <div>
        {copy.icon} {copy.text}
        {status === 'found' && info?.authorHints > 0 && ` Includes ${info.authorHints} setter-written hint${info.authorHints > 1 ? 's' : ''}.`}
        {info?.url && (
          <> <a href={info.url} target="_blank" rel="noopener noreferrer">Source ↗</a></>
        )}
      </div>
      {status !== 'found' && status !== 'pending' && !open && (
        <button type="button" className="btn btn-secondary" style={{ marginTop: 6, padding: '2px 10px', fontSize: 12 }} onClick={() => setOpen(true)}>
          Link the editorial
        </button>
      )}
      {open && (
        <form onSubmit={attach} style={{ display: 'flex', gap: 6, marginTop: 6 }}>
          <input
            type="url"
            required
            placeholder="https://codeforces.com/blog/entry/…"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            style={{ flex: 1, minWidth: 0, fontSize: 12 }}
          />
          <button className="btn btn-primary" disabled={saving} style={{ padding: '2px 10px', fontSize: 12 }}>
            {saving ? 'Checking…' : 'Use'}
          </button>
        </form>
      )}
      {err && <div className="hint-error" style={{ marginTop: 6 }}>{err}</div>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Inline CF hint panel
// ---------------------------------------------------------------------------
function CFHintPanel({ contestId, index, problem, code, language }) {
  const [hints, setHints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [requesting, setRequesting] = useState(false);
  const [err, setErr] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [editorialInfo, setEditorialInfo] = useState(problem?.editorialInfo || null);

  const hintPath = `/cf/problems/${contestId}/${index}/hints`;

  useEffect(() => {
    api.get(hintPath)
      .then((res) => setHints(res.data.hints || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [hintPath]);

  // Editorial discovery runs in the background after the first open; poll briefly for it.
  const [polls, setPolls] = useState(0);
  useEffect(() => {
    if ((editorialInfo && editorialInfo.status !== 'pending') || polls >= 8) return undefined;
    const t = setTimeout(() => {
      setPolls((n) => n + 1);
      api.get(`/cf/problems/${contestId}/${index}`)
        .then((res) => setEditorialInfo(res.data.editorialInfo || { status: 'not_found' }))
        .catch(() => setEditorialInfo({ status: 'error' }));
    }, 4000);
    return () => clearTimeout(t);
  }, [contestId, index, editorialInfo, polls]);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const requestHint = async () => {
    setRequesting(true);
    setErr('');
    try {
      const res = await api.post(hintPath, { code, language });
      setHints(res.data.hints || []);
      if (res.data.editorial) setEditorialInfo(res.data.editorial);
      setCooldown(180);
    } catch (e) {
      if (e.response?.status === 429) setCooldown(e.response.data?.retryAfterSeconds || 180);
      setErr(e.response?.data?.error || 'Failed to get hint');
    } finally {
      setRequesting(false);
    }
  };

  const highestLevel = hints.reduce((m, h) => Math.max(m, h.hintLevel), 0);
  const levelNames = ['Approach Nudge', 'Technique Nudge', 'Diagnostic Nudge', 'Pseudocode Skeleton'];

  return (
    <div className="hint-panel" id="cf-hint-panel">
      <div className="hint-panel-header">
        <span>💡 Hint Engine</span>
        <span className="hint-level-counter">{highestLevel}/4 unlocked</span>
      </div>

      <EditorialStatus contestId={contestId} index={index} info={editorialInfo} onChange={setEditorialInfo} />

      {loading && <div style={{ color: 'var(--text-muted)', fontSize: 13, padding: 8 }}>Loading hints...</div>}
      {err && <div className="hint-error" id="cf-hint-error">{err}</div>}

      {/* Unlocked hints */}
      {hints.map((h) => (
        <div key={h._id} className={`hint-card hint-level-${h.hintLevel}`} id={`cf-hint-${h.hintLevel}`}>
          <div className="hint-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <span>Level {h.hintLevel}: {levelNames[h.hintLevel - 1]}</span>
            <HintSourceBadge source={h.hintSource} />
          </div>
          <p className="hint-card-text" style={{ whiteSpace: 'pre-wrap' }}>{h.hintText}</p>
        </div>
      ))}

      {/* Locked placeholders */}
      {!loading && [1, 2, 3, 4].filter((l) => l > highestLevel).map((l) => (
        <div key={l} className="hint-card hint-locked" id={`cf-hint-lock-${l}`}>
          <div className="hint-card-header">🔒 Level {l}: {levelNames[l - 1]}</div>
          <p className="hint-card-text hint-locked-text">
            {l >= 3 ? 'Unlock to reveal this hint (uses your current code).' : 'Unlock to reveal this hint.'}
          </p>
        </div>
      ))}

      {!loading && highestLevel < 4 && (
        <button
          className="btn btn-hint"
          id="cf-request-hint-btn"
          onClick={requestHint}
          disabled={requesting || cooldown > 0}
        >
          {requesting
            ? 'Generating hint...'
            : cooldown > 0
              ? `Next hint in ${cooldown}s`
              : `Unlock Level ${highestLevel + 1} Hint`}
        </button>
      )}

      {!loading && highestLevel >= 4 && (
        <div className="hint-exhausted">All 4 hints unlocked. Submit on Codeforces!</div>
      )}
    </div>
  );
}
