import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';

export default function SubmissionPanel({ problemId, code, language, token }) {
  const [submitting, setSubmitting] = useState(false);
  const [polling, setPolling] = useState(false);
  const [result, setResult] = useState(null);
  const [submitError, setSubmitError] = useState('');

  const pollIntervalRef = useRef(null);

  // Clean up polling interval on unmount
  useEffect(() => {
    return () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
      }
    };
  }, []);

  const handleSubmit = async () => {
    setSubmitting(true);
    setPolling(false);
    setResult(null);
    setSubmitError('');

    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
    }

    try {
      // 1. Post code to enqueue submission
      const response = await axios.post(
        `http://localhost:5050/api/problems/${problemId}/submit`,
        { code, language },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      const initialSubmission = response.data.submission;
      setResult(initialSubmission);

      // 2. If it is pending, start polling
      if (initialSubmission.verdict === 'PENDING') {
        setPolling(true);
        startPolling(initialSubmission.id);
      }
    } catch (err) {
      console.error('Error submitting code:', err);
      setSubmitError(err.response?.data?.error || 'Execution server error occurred');
    } finally {
      setSubmitting(false);
    }
  };

  const startPolling = (submissionId) => {
    pollIntervalRef.current = setInterval(async () => {
      try {
        const response = await axios.get(
          `http://localhost:5050/api/submissions/${submissionId}/status`,
          { headers: { Authorization: `Bearer ${token}` } }
        );

        const updatedSubmission = response.data.submission;

        if (updatedSubmission.verdict !== 'PENDING') {
          // Verdict is resolved!
          setResult(updatedSubmission);
          setPolling(false);
          clearInterval(pollIntervalRef.current);
        } else {
          // Still pending, update result to show we are polling
          setResult(updatedSubmission);
        }
      } catch (err) {
        console.error('Error polling submission status:', err);
        setSubmitError(err.response?.data?.error || 'Failed to fetch submission status');
        setPolling(false);
        clearInterval(pollIntervalRef.current);
      }
    }, 1500); // Poll every 1.5 seconds
  };

  return (
    <div className="submission-panel-component">
      <div className="submit-action-bar" style={{ marginBottom: '1rem', marginTop: '1rem' }}>
        <button 
          className="btn btn-primary btn-sm" 
          onClick={handleSubmit} 
          disabled={submitting || polling}
          id="submit-code-btn"
        >
          {submitting ? 'Enqueuing...' : polling ? 'Executing...' : 'Submit Code'}
        </button>
      </div>

      {/* Submission Output Results Dashboard */}
      {(result || submitError) && (
        <div className="submission-result-panel" id="submission-result-box" style={{
          border: '1px solid #3a3f4b',
          borderRadius: '6px',
          padding: '1rem',
          backgroundColor: '#1e222b',
          color: '#abb2bf',
          marginTop: '1rem'
        }}>
          <h3 style={{ marginTop: 0, marginBottom: '0.75rem' }}>Submission Verdict</h3>
          
          {submitError ? (
            <div className="error-message" style={{ color: '#e06c75' }}>❌ {submitError}</div>
          ) : (
            <div className="result-details">
              <div className="result-header" style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '0.75rem' }}>
                {polling ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <div className="polling-spinner" style={{
                      width: '16px',
                      height: '16px',
                      border: '2px solid #528bff',
                      borderTop: '2px solid transparent',
                      borderRadius: '50%',
                      animation: 'spin 1s linear infinite'
                    }} />
                    <span className="verdict-badge verdict-pending" style={{
                      backgroundColor: '#4b5263',
                      color: '#ffffff',
                      padding: '0.25rem 0.5rem',
                      borderRadius: '4px',
                      fontSize: '0.85rem',
                      fontWeight: 'bold'
                    }}>
                      ⏳ In Queue / Running...
                    </span>
                  </div>
                ) : (
                  <span className={`verdict-badge verdict-${result.verdict.toLowerCase()}`} style={{
                    padding: '0.25rem 0.5rem',
                    borderRadius: '4px',
                    fontSize: '0.85rem',
                    fontWeight: 'bold',
                    backgroundColor: 
                      result.verdict === 'AC' ? '#2e3f2f' :
                      result.verdict === 'WA' ? '#4f2a2d' :
                      result.verdict === 'CE' ? '#4f442d' : '#3e4451',
                    color:
                      result.verdict === 'AC' ? '#98c379' :
                      result.verdict === 'WA' ? '#e06c75' :
                      result.verdict === 'CE' ? '#d19a66' : '#abb2bf'
                  }}>
                    {result.verdict === 'AC' && '✅ Accepted (AC)'}
                    {result.verdict === 'WA' && '❌ Wrong Answer (WA)'}
                    {result.verdict === 'TLE' && '⏱️ Time Limit Exceeded (TLE)'}
                    {result.verdict === 'MLE' && '💾 Memory Limit Exceeded (MLE)'}
                    {result.verdict === 'CE' && '⚠️ Compilation Error (CE)'}
                    {result.verdict === 'RE' && '💥 Runtime Error (RE)'}
                  </span>
                )}
                
                {!polling && (
                  <>
                    <span className="metric-tag" style={{ fontSize: '0.9rem' }}>🕒 {result.runtimeMs}ms</span>
                    <span className="metric-tag" style={{ fontSize: '0.9rem' }}>📦 {result.memoryMb}MB</span>
                  </>
                )}
              </div>
              
              {result.error && (
                <pre className="compile-error-log" style={{
                  backgroundColor: '#181a1f',
                  border: '1px solid #3e4451',
                  padding: '0.75rem',
                  borderRadius: '4px',
                  overflowX: 'auto',
                  fontFamily: 'monospace',
                  fontSize: '0.85rem',
                  color: '#e06c75',
                  margin: 0
                }}>
                  <code>{result.error}</code>
                </pre>
              )}
            </div>
          )}
        </div>
      )}
      
      {/* Inject custom spinner animation */}
      <style>{`
        @keyframes spin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}
