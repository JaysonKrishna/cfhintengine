import React, { useState, useEffect, useRef, useCallback } from 'react';
import api from '../services/api';
import HintSourceBadge from './HintSourceBadge';

export default function HintPanel({ problemId, code, language, token }) {
  const [hints, setHints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [requesting, setRequesting] = useState(false);
  const [error, setError] = useState('');
  const [confirmUnlock, setConfirmUnlock] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  const cooldownTimerRef = useRef(null);

  const startCooldownTimer = useCallback((initialSeconds) => {
    if (cooldownTimerRef.current) {
      clearInterval(cooldownTimerRef.current);
    }
    
    let secondsLeft = initialSeconds;
    cooldownTimerRef.current = setInterval(() => {
      secondsLeft -= 1;
      if (secondsLeft <= 0) {
        setCooldown(0);
        clearInterval(cooldownTimerRef.current);
        localStorage.removeItem(`hint-cooldown:${problemId}`);
      } else {
        setCooldown(secondsLeft);
      }
    }, 1000);
  }, [problemId]);

  // Load existing hints & initialize cooldown on mount/problemId change
  useEffect(() => {
    const fetchHints = async () => {
      setLoading(true);
      setError('');
      try {
        const res = await api.get(`/problems/${problemId}/hints`);
        setHints(res.data.hints || []);
      } catch (err) {
        console.error('Error fetching hints:', err);
        setError(err.response?.data?.error || 'Failed to load hints');
      } finally {
        setLoading(false);
      }
    };

    fetchHints();

    // Check localStorage for active cooldown
    const cooldownEnd = localStorage.getItem(`hint-cooldown:${problemId}`);
    if (cooldownEnd) {
      const remaining = Math.ceil((parseInt(cooldownEnd, 10) - Date.now()) / 1000);
      if (remaining > 0) {
        setCooldown(remaining);
        startCooldownTimer(remaining);
      } else {
        localStorage.removeItem(`hint-cooldown:${problemId}`);
      }
    }

    return () => {
      if (cooldownTimerRef.current) {
        clearInterval(cooldownTimerRef.current);
      }
    };
  }, [problemId, token, startCooldownTimer]);

  const handleRequestHint = async () => {
    setRequesting(true);
    setError('');
    setConfirmUnlock(false);

    try {
      const res = await api.post(
        `/problems/${problemId}/hints`,
        { code, language }
      );
      
      setHints(res.data.hints || []);
      
      // Successfully unlocked next level! Start cooldown limit
      const cooldownDuration = 180; // 3 minutes
      const endTimestamp = Date.now() + cooldownDuration * 1000;
      localStorage.setItem(`hint-cooldown:${problemId}`, endTimestamp.toString());
      setCooldown(cooldownDuration);
      startCooldownTimer(cooldownDuration);

    } catch (err) {
      console.error('Error requesting hint:', err);
      if (err.response?.status === 429) {
        // Rate limited. Try to extract remaining time if backend sent it, otherwise default to 180
        const msg = err.response.data?.error || '';
        const match = msg.match(/in (\d+) seconds/);
        const seconds = match ? parseInt(match[1], 10) : 180;
        
        const endTimestamp = Date.now() + seconds * 1000;
        localStorage.setItem(`hint-cooldown:${problemId}`, endTimestamp.toString());
        setCooldown(seconds);
        startCooldownTimer(seconds);
        setError('Rate limit active. Please wait for the cooldown timer.');
      } else {
        setError(err.response?.data?.error || 'Failed to request new hint. Please try again.');
      }
    } finally {
      setRequesting(false);
    }
  };

  const highestUnlockedLevel = hints.reduce((max, h) => Math.max(max, h.hintLevel), 0);
  const nextLevelToUnlock = highestUnlockedLevel < 4 ? highestUnlockedLevel + 1 : null;

  const hintLevels = [
    { level: 1, name: 'Level 1: Approach Nudge', description: 'A conceptual overview of how to think about the problem without naming algorithms.' },
    { level: 2, name: 'Level 2: Technique Nudge', description: 'Names the key paradigm or data structure required to solve the problem.' },
    { level: 3, name: 'Level 3: Structural Diagnostic', description: 'Diagnoses logic/indexing/complexity errors in your current code snapshot in words.' },
    { level: 4, name: 'Level 4: Pseudocode Skeleton', description: 'Step-by-step logic structure without syntactically valid code.' }
  ];

  if (loading) {
    return <div style={{ padding: '1rem', color: 'var(--text)' }}>Loading AI Hints...</div>;
  }

  return (
    <div className="hint-nudge-panel" style={{
      border: '1px solid var(--border)',
      borderRadius: '8px',
      padding: '1.5rem',
      backgroundColor: 'rgba(31, 32, 40, 0.2)',
      marginTop: '1rem'
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border)', paddingBottom: '0.75rem', marginBottom: '1rem' }}>
        <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 600, color: 'var(--text-h)' }}>🧠 AI Coach & Hint Engine</h3>
        {highestUnlockedLevel > 0 && (
          <span style={{ fontSize: '0.8rem', padding: '2px 8px', borderRadius: '12px', background: 'var(--accent-bg)', color: 'var(--accent)', fontWeight: 600 }}>
            Unlocked {highestUnlockedLevel}/4
          </span>
        )}
      </div>

      {error && (
        <div className="error-message" style={{ marginBottom: '1rem', fontSize: '0.85rem' }}>
          ❌ {error}
        </div>
      )}

      {/* Render the 4 progressive levels */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        {hintLevels.map((hl) => {
          const unlockedHint = hints.find(h => h.hintLevel === hl.level);
          const isUnlocked = !!unlockedHint;
          const isNext = hl.level === nextLevelToUnlock;
          const isFuture = hl.level > (nextLevelToUnlock || 4);

          return (
            <div key={hl.level} style={{
              border: '1px solid',
              borderColor: isUnlocked ? 'var(--accent-border)' : 'var(--border)',
              borderRadius: '6px',
              padding: '1rem',
              backgroundColor: isUnlocked ? 'rgba(192, 132, 252, 0.03)' : 'rgba(0, 0, 0, 0.1)',
              opacity: isFuture ? 0.5 : 1,
              transition: 'all 0.3s ease'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                <span style={{ fontWeight: 600, color: isUnlocked ? 'var(--accent)' : 'var(--text-h)', fontSize: '0.95rem' }}>
                  {hl.name}
                </span>
                <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  {isUnlocked && <HintSourceBadge source={unlockedHint.hintSource} />}
                  {isUnlocked ? '✅' : isNext ? '🔓 Next' : '🔒 Locked'}
                </span>
              </div>

              {isUnlocked ? (
                <div style={{
                  fontSize: '0.9rem',
                  lineHeight: '1.5',
                  color: 'var(--text-h)',
                  whiteSpace: 'pre-wrap',
                  backgroundColor: 'rgba(0,0,0,0.2)',
                  padding: '0.75rem',
                  borderRadius: '4px',
                  fontFamily: hl.level === 4 ? 'var(--mono)' : 'inherit'
                }}>
                  {unlockedHint.hintText}
                </div>
              ) : (
                <div style={{ fontSize: '0.85rem', color: 'var(--text)' }}>
                  {hl.description}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Action panel for unlocking next hint */}
      {nextLevelToUnlock && (
        <div style={{
          marginTop: '1.5rem',
          padding: '1rem',
          border: '1px solid var(--border)',
          borderRadius: '6px',
          backgroundColor: 'rgba(0, 0, 0, 0.15)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '0.75rem',
          textAlign: 'center'
        }}>
          {cooldown > 0 ? (
            <div style={{ color: 'var(--accent)', fontSize: '0.9rem', fontWeight: 600 }}>
              ⏱️ Cooldown active: Wait {cooldown}s before next request
            </div>
          ) : confirmUnlock ? (
            <>
              <div style={{ fontSize: '0.85rem', color: 'var(--text-h)' }}>
                {nextLevelToUnlock >= 3 ? (
                  <span style={{ color: '#f87171', fontWeight: 600 }}>
                    ⚠️ Note: Level {nextLevelToUnlock} diagnostic checks will analyze your code snapshot.
                  </span>
                ) : (
                  "Are you sure you want to unlock the next level nudge?"
                )}
              </div>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  className="btn btn-primary"
                  onClick={handleRequestHint}
                  disabled={requesting}
                  style={{ padding: '6px 16px', fontSize: '0.85rem' }}
                >
                  {requesting ? 'Unlocking...' : 'Yes, Unlock'}
                </button>
                <button
                  className="btn btn-secondary"
                  onClick={() => setConfirmUnlock(false)}
                  disabled={requesting}
                  style={{ padding: '6px 16px', fontSize: '0.85rem' }}
                >
                  Cancel
                </button>
              </div>
            </>
          ) : (
            <>
              <div style={{ fontSize: '0.85rem', color: 'var(--text)' }}>
                Stuck? Request the next nudge level to guide your learning.
              </div>
              <button
                className="btn btn-primary"
                onClick={() => setConfirmUnlock(true)}
                style={{ width: '100%' }}
              >
                Request Level {nextLevelToUnlock} Hint
              </button>
            </>
          )}
        </div>
      )}

      {highestUnlockedLevel === 4 && (
        <div style={{
          marginTop: '1.5rem',
          textAlign: 'center',
          fontSize: '0.9rem',
          color: 'var(--accent)',
          fontWeight: 600
        }}>
          🎉 You have unlocked all progressive hints. Try your best to code the solution!
        </div>
      )}
    </div>
  );
}
