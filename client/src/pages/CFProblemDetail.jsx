import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import axios from 'axios';
import { useAuthStore } from '../store/authStore';
import CodeEditor from '../components/CodeEditor';

const API = 'http://localhost:5050/api';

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
    axios.get(`${API}/cf/problems/${contestId}/${index}`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((res) => {
        setProblem(res.data);
        setDefaultCode('cpp');
      })
      .catch((e) => setErr(e.response?.data?.error || 'Failed to load CF problem'))
      .finally(() => setLoading(false));
  }, [contestId, index, token, isAuthenticated, navigate]);

  const setDefaultCode = (lang) => {
    if (lang === 'cpp') {
      setCode(`#include <iostream>\nusing namespace std;\n\nint main() {\n    ios_base::sync_with_stdio(false);\n    cin.tie(NULL);\n    // Write your solution\n    return 0;\n}`);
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
          token={token}
        />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Inline CF hint panel
// ---------------------------------------------------------------------------
function CFHintPanel({ contestId, index, problem, code, language, token }) {
  const [hints, setHints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [requesting, setRequesting] = useState(false);
  const [err, setErr] = useState('');

  const hintBase = `${API}/cf/problems/${contestId}/${index}/hints`;

  useEffect(() => {
    axios.get(hintBase, { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => setHints(res.data.hints || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [hintBase, token]);

  const requestHint = async () => {
    setRequesting(true);
    setErr('');
    try {
      const res = await axios.post(
        hintBase,
        { code, language },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setHints(res.data.hints || []);
    } catch (e) {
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
        <span>💡 AI Hint Engine</span>
        <span className="hint-level-counter">{highestLevel}/4 unlocked</span>
      </div>

      {loading && <div style={{ color: 'var(--text-muted)', fontSize: 13, padding: 8 }}>Loading hints...</div>}
      {err && <div className="hint-error" id="cf-hint-error">{err}</div>}

      {/* Unlocked hints */}
      {hints.map((h) => (
        <div key={h._id} className={`hint-card hint-level-${h.hintLevel}`} id={`cf-hint-${h.hintLevel}`}>
          <div className="hint-card-header">
            Level {h.hintLevel}: {levelNames[h.hintLevel - 1]}
          </div>
          <p className="hint-card-text">{h.hintText}</p>
        </div>
      ))}

      {/* Locked placeholders */}
      {!loading && [1, 2, 3, 4].filter((l) => l > highestLevel).map((l) => (
        <div key={l} className="hint-card hint-locked" id={`cf-hint-lock-${l}`}>
          <div className="hint-card-header">🔒 Level {l}: {levelNames[l - 1]}</div>
          <p className="hint-card-text hint-locked-text">Unlock to reveal this hint.</p>
        </div>
      ))}

      {!loading && highestLevel < 4 && (
        <button
          className="btn btn-hint"
          id="cf-request-hint-btn"
          onClick={requestHint}
          disabled={requesting}
        >
          {requesting ? 'Generating hint...' : `Unlock Level ${highestLevel + 1} Hint`}
        </button>
      )}

      {!loading && highestLevel >= 4 && (
        <div className="hint-exhausted">All 4 hints unlocked. Submit on Codeforces!</div>
      )}
    </div>
  );
}
