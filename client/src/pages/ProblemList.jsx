import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';
import { useAuthStore } from '../store/authStore';

export default function ProblemList() {
  // --- CF problems state ---
  const [cfProblems, setCfProblems] = useState([]);
  const [cfLoading, setCfLoading] = useState(false);
  const [cfErr, setCfErr] = useState('');
  const [cfPage, setCfPage] = useState(1);
  const [cfTotal, setCfTotal] = useState(0);
  const [cfTotalPages, setCfTotalPages] = useState(1);
  const CF_LIMIT = 50;

  // --- Filters (raw input values) ---
  const [searchInput, setSearchInput] = useState('');
  const [difficultyFilter, setDifficultyFilter] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [minRating, setMinRating] = useState('');
  const [maxRating, setMaxRating] = useState('');

  // Debounced search value — only updates 300ms after the user stops typing
  const [search, setSearch] = useState('');
  const debounceRef = useRef(null);

  // Ref to cancel in-flight requests so stale responses never overwrite fresh ones
  const abortRef = useRef(null);

  const { isAuthenticated } = useAuthStore();

  // Debounce: update committed search 300ms after last keystroke
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setSearch(searchInput);
      setCfPage(1);
    }, 300);
    return () => clearTimeout(debounceRef.current);
  }, [searchInput]);

  // Reset page to 1 when non-search filters change
  useEffect(() => {
    setCfPage(1);
  }, [difficultyFilter, tagFilter, minRating, maxRating]);

  // ---------------------------------------------------------------------------
  // Fetch CF problems (paginated, with filters)
  // ---------------------------------------------------------------------------
  const fetchCFProblems = useCallback(() => {
    if (!isAuthenticated) return;

    // Cancel any previous in-flight request
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;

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

    api.get(`/cf/problems?${params}`, { signal: controller.signal })
      .then((res) => {
        setCfProblems(res.data.problems);
        setCfTotal(res.data.total);
        setCfTotalPages(res.data.totalPages);
      })
      .catch((err) => {
        if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED') return; // stale request, ignore
        setCfErr(err.response?.data?.error || 'Failed to fetch CF problems');
      })
      .finally(() => setCfLoading(false));
  }, [isAuthenticated, cfPage, search, difficultyFilter, tagFilter, minRating, maxRating]);

  useEffect(() => {
    fetchCFProblems();
  }, [fetchCFProblems]);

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
        <p>Challenge yourself and level up your algorithmic skills with Codeforces.</p>
      </div>

      {/* Filters */}
      <div className="filters-section">
        <input
          type="text"
          placeholder="Search by name or #2242F..."
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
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
          <option value="Unrated">Unrated</option>
        </select>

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
      </div>

      {/* --- CF problems table --- */}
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
    </div>
  );
}
