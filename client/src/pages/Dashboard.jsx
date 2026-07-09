import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useAuthStore } from '../store/authStore';

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');

  const { token } = useAuthStore();

  useEffect(() => {
    const fetchAnalytics = async () => {
      try {
        const res = await axios.get('http://localhost:5050/api/analytics/dashboard', {
          headers: { Authorization: `Bearer ${token}` }
        });
        setData(res.data);
      } catch (error) {
        console.error('Error fetching dashboard analytics:', error);
        setErr(error.response?.data?.error || 'Failed to load analytics dashboard data.');
      } finally {
        setLoading(false);
      }
    };

    if (token) {
      fetchAnalytics();
    }
  }, [token]);

  if (loading) {
    return (
      <div className="dashboard-loading">
        <div className="spinner"></div>
        <p>Loading your statistics and engine metrics...</p>
      </div>
    );
  }

  if (err) {
    return (
      <div className="dashboard-error-container">
        <div className="error-card">
          <h2>⚠️ Dashboard Error</h2>
          <p>{err}</p>
        </div>
      </div>
    );
  }

  const { summary, hintDependency, solveRates, guardrails } = data || {};

  return (
    <div className="dashboard-page">
      <header className="dashboard-header">
        <h1>Progress Analytics Dashboard</h1>
        <p>Real-time metrics tracking your solving patterns and AI hint dependency.</p>
      </header>

      {/* Grid of Key Stats Card Widgets */}
      <section className="stats-grid">
        <div className="stat-card glass-panel animate-fade-in">
          <div className="stat-icon">🏆</div>
          <div className="stat-info">
            <span className="stat-label">Problems Solved</span>
            <h2 className="stat-value">{summary?.solvedCount || 0}</h2>
            <span className="stat-sub">of {summary?.attemptedCount || 0} attempted</span>
          </div>
        </div>

        <div className="stat-card glass-panel animate-fade-in delay-1">
          <div className="stat-icon">🔥</div>
          <div className="stat-info">
            <span className="stat-label">Daily Streak</span>
            <h2 className="stat-value">{summary?.streak || 0} Days</h2>
            <span className="stat-sub">Keep the momentum going!</span>
          </div>
        </div>

        <div className="stat-card glass-panel animate-fade-in delay-2">
          <div className="stat-icon">🕒</div>
          <div className="stat-info">
            <span className="stat-label">Last Active</span>
            <h2 className="stat-value" style={{ fontSize: '1.4rem', marginTop: '8px' }}>
              {summary?.lastActive ? new Date(summary.lastActive).toLocaleDateString() : 'N/A'}
            </h2>
            <span className="stat-sub">System timestamp registered</span>
          </div>
        </div>
      </section>

      {/* Visual Analytics Charts Section */}
      <section className="charts-section">
        {/* Topic-wise Hint Dependency Card */}
        <div className="chart-card glass-panel animate-fade-in">
          <h3>📊 Topic Hint Dependency Index</h3>
          <p className="chart-description">
            Average unlocked hint level (1-4) per topic. Higher index indicates stronger dependency on hints for that topic.
          </p>

          <div className="dependency-bar-container">
            {hintDependency && hintDependency.length > 0 ? (
              hintDependency.map((item, idx) => {
                // Percentage representation (max level is 4)
                const percentage = (item.avgLevel / 4) * 100;
                
                // Color based on level
                let colorClass = 'bar-low';
                if (item.avgLevel > 3.0) colorClass = 'bar-critical';
                else if (item.avgLevel > 2.0) colorClass = 'bar-medium';

                return (
                  <div key={idx} className="dependency-row">
                    <div className="row-labels">
                      <span className="topic-name">{item.topic}</span>
                      <span className="topic-value">Level {item.avgLevel.toFixed(1)}</span>
                    </div>
                    <div className="bar-wrapper">
                      <div 
                        className={`bar-fill ${colorClass}`}
                        style={{ width: `${percentage}%` }}
                      ></div>
                    </div>
                  </div>
                );
              })
            ) : (
              <p className="no-data-msg">No hint requests logged yet. Solve more problems to unlock analytics!</p>
            )}
          </div>
        </div>

        {/* Solve Rate Comparison Chart */}
        <div className="chart-card glass-panel animate-fade-in delay-1">
          <h3>🎯 Solve Rate Comparison</h3>
          <p className="chart-description">
            Comparing your effectiveness and success rates when requesting AI hints versus solving independently.
          </p>

          <div className="solve-rate-comparison">
            <div className="rate-col">
              <div className="radial-wrapper">
                <svg viewBox="0 0 36 36" className="circular-chart primary-gradient">
                  <path className="circle-bg"
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  />
                  <style>{`
                    .circle-fill-hints {
                      stroke-dasharray: ${solveRates?.withHints?.rate || 0}, 100;
                      animation: progress 1.2s ease-out forwards;
                    }
                    @keyframes progress {
                      0% { stroke-dasharray: 0 100; }
                    }
                  `}</style>
                  <path className="circle circle-fill-hints"
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  />
                  <text x="18" y="20.35" className="percentage">{solveRates?.withHints?.rate || 0}%</text>
                </svg>
              </div>
              <div className="rate-label">With AI Hints</div>
              <span className="rate-subtext">
                {solveRates?.withHints?.solved || 0} solved / {solveRates?.withHints?.attempted || 0} attempted
              </span>
            </div>

            <div className="rate-col">
              <div className="radial-wrapper">
                <svg viewBox="0 0 36 36" className="circular-chart accent-gradient">
                  <path className="circle-bg"
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  />
                  <style>{`
                    .circle-fill-no-hints {
                      stroke-dasharray: ${solveRates?.withoutHints?.rate || 0}, 100;
                      animation: progress 1.2s ease-out forwards;
                    }
                  `}</style>
                  <path className="circle circle-fill-no-hints"
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  />
                  <text x="18" y="20.35" className="percentage">{solveRates?.withoutHints?.rate || 0}%</text>
                </svg>
              </div>
              <div className="rate-label">Without Hints</div>
              <span className="rate-subtext">
                {solveRates?.withoutHints?.solved || 0} solved / {solveRates?.withoutHints?.attempted || 0} attempted
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Guardrails and Sandbox Metrics */}
      <section className="metrics-summary glass-panel animate-fade-in delay-2">
        <div className="metrics-header-row">
          <h3>🛡️ Hint Engine Guardrail Performance</h3>
          <span className="shield-badge">Secured</span>
        </div>
        <p className="chart-description">
          Tracks the number of generated response suggestions blocked and rejected by the AI guardrail engine to prevent code/solution leakage.
        </p>

        <div className="guardrail-dashboard-stats">
          <div className="g-stat-box">
            <span className="g-val">{guardrails?.successfulHintsCount || 0}</span>
            <span className="g-lbl">Hints Delivered</span>
          </div>
          <div className="g-stat-box">
            <span className="g-val block-val">{guardrails?.violationsCount || 0}</span>
            <span className="g-lbl">Leakage Blocked</span>
          </div>
          <div className="g-stat-box">
            <span className="g-val">{guardrails?.blockRate || 0}%</span>
            <span className="g-lbl">Block Efficiency Rate</span>
          </div>

          <div className="guardrail-visual-progress">
            <div className="progress-label">
              <span>Leakage Prevention Activity</span>
              <span>{guardrails?.blockRate || 0}% Filtered</span>
            </div>
            <div className="progress-bar-track">
              <div 
                className="progress-bar-fill" 
                style={{ width: `${guardrails?.blockRate || 0}%` }}
              ></div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
