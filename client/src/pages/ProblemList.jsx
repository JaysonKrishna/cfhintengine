import React, { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../services/api';
import { useAuthStore } from '../store/authStore';

export default function ProblemList() {
  // --- Source toggle: 'local' | 'cf' ---
  const [source, setSource] = useState('local');

  // --- Local problems state ---
  const [localProblems, setLocalProblems] = useState([]);
  const [localLoading, setLocalLoading] = useState(false);
  const [localErr, setLocalErr] = useState('');

  // --- CF problems state ---
  const [cfProblems, setCfProblems] = useState([]);
  const [cfLoading, setCfLoading] = useState(false);
  const [cfErr, setCfErr] = useState('');
  const [cfPage, setCfPage] = useState(1);
  const [cfTotal, setCfTotal] = useState(0);
  const [cfTotalPages, setCfTotalPages] = useState(1);
  const CF_LIMIT = 50;

  // --- Shared filters ---
  const [search, setSearch] = useState('');
  const [difficultyFilter, setDifficultyFilter] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [minRating, setMinRating] = useState('');
  const [maxRating, setMaxRating] = useState('');

  const { token, isAuthenticated } = useAuthStore();
  const navigate = useNavigate();

  // ---------------------------------------------------------------------------
  // Fetch local problems (one-shot, no pagination)
  // ---------------------------------------------------------------------------
  useEffect(() => {
    if (!isAuthenticated) { navigate('/login'); return; }
    if (source !== 'local') return;

    setLocalLoading(true);
    setLocalErr('');
    api.get('/problems')
      .then((res) => setLocalProblems(res.data))
      .catch((err) => setLocalErr(err.response?.data?.error || 'Failed to fetch problems'))
      .finally(() => setLocalLoading(false));
  }, [source, token, isAuthenticated, navigate]);

  // ---------------------------------------------------------------------------
  // Fetch CF problems (paginated, with filters)
  // ---------------------------------------------------------------------------
  const fetchCFProblems = useCallback(() => {
    if (!isAuthenticated) return;
    setCfLoading(true);
    setCfErr('');

    const params = new URLSearchParams({
      page: cfPage,
      limit: CF_LIMIT,
      ...(search && { search }),
      ...(difficultyFilter && { difficulty: difficultyFilter }),
      ...(tagFilter && { tags: tagFilter }),
      ...(minRating && { minRating }),
      ...(maxRating && { maxRating })
    });

    api.get(`/cf/problems?${params}`)
      .then((res) => {
        setCfProblems(res.data.problems);
        setCfTotal(res.data.total);
        setCfTotalPages(res.data.totalPages);
      })
      .catch((err) => setCfErr(err.response?.data?.error || 'Failed to fetch CF problems'))
      .finally(() => setCfLoading(false));
  }, [isAuthenticated, token, cfPage, search, difficultyFilter, tagFilter, minRating, maxRating]);

  useEffect(() => {
    if (source === 'cf') fetchCFProblems();
  }, [source, fetchCFProblems]);

  // Reset to page 1 when filters change
  useEffect(() => {
    setCfPage(1);
  }, [search, difficultyFilter, tagFilter, minRating, maxRating]);

  // ---------------------------------------------------------------------------
  // Local filter (client-side)
  // ---------------------------------------------------------------------------
  const filteredLocal = localProblems.filter((prob, idx) => {
    const lc = search.toLowerCase().trim();
    const cleanSearch = lc.replace(/^#/, '').replace(/\s+/g, '');
    const matchesSearch =
      !search ||
      prob.title.toLowerCase().includes(lc) ||
      prob.tags.some((t) => t.toLowerCase().includes(lc)) ||
      (cleanSearch && (idx + 1).toString() === cleanSearch) ||
      (cleanSearch && prob._id.toString().toLowerCase().includes(cleanSearch));
    const matchesDiff = difficultyFilter ? prob.difficulty === difficultyFilter : true;
    return matchesSearch && matchesDiff;
  });

  const handleSourceSwitch = (s) => {
    setSource(s);
    setSearch('');
    setDifficultyFilter('');
    setTagFilter('');
    setMinRating('');
    setMaxRating('');
    setCfPage(1);
  };

  const difficultyBadge = (d) => {
    const map = { Easy: 'easy', Medium: 'medium', Hard: 'hard', Unrated: 'unrated' };
    return map[d] || 'unrated';
  };

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------
  return (
    <div className="catalog-container">
      <div className="catalog-header">
        <h1>Problem Catalog</h1>
        <p>Challenge yourself and level up your algorithmic skills.</p>
      </div>

      {/* Source toggle */}
      <div className="source-toggle" id="source-toggle">
        <button
          className={`toggle-btn ${source === 'local' ? 'active' : ''}`}
          id="toggle-local"
          onClick={() => handleSourceSwitch('local')}
        >
          My Problems
        </button>
        <button
          className={`toggle-btn ${source === 'cf' ? 'active' : ''}`}
          id="toggle-cf"
          onClick={() => handleSourceSwitch('cf')}
        >
          Codeforces
          <span className="cf-badge">10K+</span>
        </button>
      </div>

      {/* Filters */}
      <div className="filters-section">
        <input
          type="text"
          placeholder={source === 'cf' ? 'Search by name or #...' : 'Search by title, tag or #...'}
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
          <option value="Easy">Easy (≤1200)</option>
          <option value="Medium">Medium (1201-1900)</option>
          <option value="Hard">Hard (≥1901)</option>
          {source === 'cf' && <option value="Unrated">Unrated</option>}
        </select>

        {source === 'cf' && (
          <>
            <input
              type="text"
              placeholder="Tags (e.g. dp,greedy)"
              value={tagFilter}
              onChange={(e) => setTagFilter(e.target.value)}
              className="search-input"
              id="tag-filter"
              style={{ maxWidth: '180px' }}
            />
            <input
              type="number"
              min="800"
              step="100"
              placeholder="Min rating"
              value={minRating}
              onChange={(e) => setMinRating(e.target.value)}
              className="search-input"
              id="min-rating"
              style={{ maxWidth: '110px' }}
            />
            <input
              type="number"
              min="800"
              step="100"
              placeholder="Max rating"
              value={maxRating}
              onChange={(e) => setMaxRating(e.target.value)}
              className="search-input"
              id="max-rating"
              style={{ maxWidth: '110px' }}
            />
          </>
        )}
      </div>

      {/* --- LOCAL problems table --- */}
      {source === 'local' && (
        <>
          {localLoading ? (
            <div className="loader">Loading problems...</div>
          ) : localErr ? (
            <div className="error-message" id="catalog-error">{localErr}</div>
          ) : filteredLocal.length === 0 ? (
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
                  {filteredLocal.map((prob) => (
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
                            <span key={idx} className="tag-pill">{tag}</span>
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
        </>
      )}

      {/* --- CF problems table --- */}
      {source === 'cf' && (
        <>
          {cfLoading ? (
            <div className="loader">Loading Codeforces problems...</div>
          ) : cfErr ? (
            <div className="error-message" id="cf-catalog-error">{cfErr}</div>
          ) : cfProblems.length === 0 ? (
            <div className="no-results">No CF problems match the current filters.</div>
          ) : (
            <>
              <div className="cf-meta-row">
                <span className="cf-total-label">
                  {cfTotal.toLocaleString()} problems
                </span>
                <span className="cf-page-label">
                  Page {cfPage} / {cfTotalPages}
                </span>
              </div>
              <div className="table-responsive">
                <table className="problems-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Title</th>
                      <th>Rating</th>
                      <th>Difficulty</th>
                      <th>Tags</th>
                      <th>Solved</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cfProblems.map((prob) => (
                      <tr key={`${prob.contestId}-${prob.index}`} className="problem-row">
                        <td className="cf-id-cell">
                          <span className="cf-id">{prob.contestId}{prob.index}</span>
                        </td>
                        <td className="problem-title-cell">
                          <Link
                            to={`/problems/cf/${prob.contestId}/${prob.index}`}
                            className="problem-title-link"
                          >
                            {prob.name}
                          </Link>
                        </td>
                        <td>
                          {prob.rating ? (
                            <span className="cf-rating">{prob.rating}</span>
                          ) : (
                            <span className="cf-rating-unrated">—</span>
                          )}
                        </td>
                        <td>
                          <span className={`badge badge-${difficultyBadge(prob.difficulty)}`}>
                            {prob.difficulty}
                          </span>
                        </td>
                        <td>
                          <div className="tags-container">
                            {prob.tags.slice(0, 3).map((tag, i) => (
                              <span key={i} className="tag-pill">{tag}</span>
                            ))}
                            {prob.tags.length > 3 && (
                              <span className="tag-pill tag-more">+{prob.tags.length - 3}</span>
                            )}
                          </div>
                        </td>
                        <td>
                          <span className="cf-solved">{prob.solvedCount.toLocaleString()}</span>
                        </td>
                        <td>
                          <Link
                            to={`/problems/cf/${prob.contestId}/${prob.index}`}
                            className="btn btn-primary btn-sm"
                          >
                            Hint
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <div className="cf-pagination" id="cf-pagination">
                <button
                  className="btn btn-secondary btn-sm"
                  id="cf-prev-page"
                  disabled={cfPage <= 1}
                  onClick={() => setCfPage((p) => Math.max(1, p - 1))}
                >
                  ← Prev
                </button>
                <span className="page-indicator">{cfPage} / {cfTotalPages}</span>
                <button
                  className="btn btn-secondary btn-sm"
                  id="cf-next-page"
                  disabled={cfPage >= cfTotalPages}
                  onClick={() => setCfPage((p) => Math.min(cfTotalPages, p + 1))}
                >
                  Next →
                </button>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
