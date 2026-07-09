import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuthStore } from '../store/authStore';

export default function ProblemList() {
  const [problems, setProblems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [search, setSearch] = useState('');
  const [difficultyFilter, setDifficultyFilter] = useState('');

  const { token, isAuthenticated } = useAuthStore();
  const navigate = useNavigate();

  useEffect(() => {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }

    const fetchProblems = async () => {
      try {
        const res = await axios.get('http://localhost:5000/api/problems', {
          headers: { Authorization: `Bearer ${token}` }
        });
        setProblems(res.data);
      } catch (err) {
        console.error('Error fetching problems:', err);
        setErr(err.response?.data?.error || 'Failed to fetch problems');
      } finally {
        setLoading(false);
      }
    };

    fetchProblems();
  }, [token, isAuthenticated, navigate]);

  const filteredProblems = problems.filter((prob) => {
    const matchesSearch = 
      prob.title.toLowerCase().includes(search.toLowerCase()) ||
      prob.tags.some(tag => tag.toLowerCase().includes(search.toLowerCase()));
    const matchesDifficulty = difficultyFilter ? prob.difficulty === difficultyFilter : true;
    return matchesSearch && matchesDifficulty;
  });

  return (
    <div className="catalog-container">
      <div className="catalog-header">
        <h1>Problem Catalog</h1>
        <p>Challenge yourself and level up your algorithmic skills.</p>
      </div>

      <div className="filters-section">
        <input
          type="text"
          placeholder="Search by title or tag..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="search-input"
          id="search-filter"
        />
        <select
          value={difficultyFilter}
          onChange={(e) => setDifficultyFilter(e.target.value)}
          className="filter-select"
          id="difficulty-filter"
        >
          <option value="">All Difficulties</option>
          <option value="Easy">Easy</option>
          <option value="Medium">Medium</option>
          <option value="Hard">Hard</option>
        </select>
      </div>

      {loading ? (
        <div className="loader">Loading problems...</div>
      ) : err ? (
        <div className="error-message" id="catalog-error">{err}</div>
      ) : filteredProblems.length === 0 ? (
        <div className="no-results">No problems found matching criteria.</div>
      ) : (
        <div className="table-responsive">
          <table className="problems-table">
            <thead>
              <tr>
                <th>Title</th>
                <th>Difficulty</th>
                <th>Tags</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredProblems.map((prob) => (
                <tr key={prob._id} className="problem-row">
                  <td className="problem-title-cell">
                    <Link to={`/problems/${prob._id}`} className="problem-title-link">
                      {prob.title}
                    </Link>
                  </td>
                  <td>
                    <span className={`badge badge-${prob.difficulty.toLowerCase()}`}>
                      {prob.difficulty}
                    </span>
                  </td>
                  <td>
                    <div className="tags-container">
                      {prob.tags.map((tag, idx) => (
                        <span key={idx} className="tag-pill">
                          {tag}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td>
                    <Link to={`/problems/${prob._id}`} className="btn btn-primary btn-sm">
                      Solve
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
