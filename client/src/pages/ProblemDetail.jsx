import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuthStore } from '../store/authStore';
import CodeEditor from '../components/CodeEditor';
import SubmissionPanel from '../components/SubmissionPanel';
import HintPanel from '../components/HintPanel';

export default function ProblemDetail() {
  const { id } = useParams();
  const [problem, setProblem] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [code, setCode] = useState('// Write your code here...\n');
  const [language, setLanguage] = useState('cpp');

  const { token, isAuthenticated } = useAuthStore();
  const navigate = useNavigate();

  useEffect(() => {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }

    const fetchProblem = async () => {
      try {
        const res = await axios.get(`http://localhost:5050/api/problems/${id}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        setProblem(res.data);
        setDefaultCode('cpp');
      } catch (err) {
        console.error('Error fetching problem detail:', err);
        setErr(err.response?.data?.error || 'Failed to load problem details');
      } finally {
        setLoading(false);
      }
    };

    fetchProblem();
  }, [id, token, isAuthenticated, navigate]);

  const setDefaultCode = (lang) => {
    if (lang === 'cpp') {
      setCode(`#include <iostream>\nusing namespace std;\n\nint main() {\n    int a, b;\n    if (cin >> a >> b) {\n        // Solve Two Sum or check inputs\n        cout << a + b << endl;\n    }\n    return 0;\n}`);
    } else if (lang === 'python') {
      setCode(`# Write your Python solution here\nimport sys\n\ndef main():\n    # Read input values\n    line = sys.stdin.read().split()\n    if len(line) >= 2:\n        a = int(line[0])\n        b = int(line[1])\n        print(a + b)\n\nif __name__ == '__main__':\n    main()`);
    } else if (lang === 'javascript') {
      setCode(`// Write your JavaScript solution here\nconst fs = require('fs');\nconst input = fs.readFileSync(0, 'utf-8').trim().split(/\\s+/);\nif (input.length >= 2) {\n    const a = parseInt(input[0], 10);\n    const b = parseInt(input[1], 10);\n    console.log(a + b);\n}`);
    }
  };

  const handleLanguageChange = (e) => {
    const lang = e.target.value;
    setLanguage(lang);
    setDefaultCode(lang);
  };

  if (loading) return <div className="loader">Loading workspace...</div>;
  if (err) return <div className="error-message" id="problem-detail-error">{err}</div>;
  if (!problem) return <div className="error-message">Problem not found.</div>;

  return (
    <div className="workspace-container">
      <div className="workspace-left">
        <div className="problem-description-card">
          <h1>{problem.title}</h1>
          <div className="problem-meta">
            <span className={`badge badge-${problem.difficulty.toLowerCase()}`}>
              {problem.difficulty}
            </span>
            <span className="constraints-tag">⏱️ {problem.constraints.timeLimitMs}ms limit</span>
            <span className="constraints-tag">💾 {problem.constraints.memoryLimitMb}MB limit</span>
          </div>

          <div 
            className="problem-statement-body" 
            dangerouslySetInnerHTML={{ __html: problem.statement.replace(/\n/g, '<br/>') }}
          />

          <h2>Sample Test Cases</h2>
          <div className="samples-container">
            {problem.testCases && problem.testCases.map((tc, idx) => (
              <div key={idx} className="sample-block">
                <div className="sample-header">Sample Case #{idx + 1}</div>
                <div className="sample-grid">
                  <div>
                    <strong>Input:</strong>
                    <pre className="sample-pre">{tc.input}</pre>
                  </div>
                  <div>
                    <strong>Expected Output:</strong>
                    <pre className="sample-pre">{tc.expectedOutput}</pre>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="workspace-right" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <CodeEditor 
          code={code}
          onChange={setCode}
          language={language}
          onLanguageChange={handleLanguageChange}
        />

        <SubmissionPanel 
          problemId={id}
          code={code}
          language={language}
          token={token}
        />

        <HintPanel 
          problemId={id}
          code={code}
          language={language}
          token={token}
        />
      </div>
    </div>
  );
}

