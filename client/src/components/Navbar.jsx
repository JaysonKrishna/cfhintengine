import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';

export default function Navbar() {
  const { isAuthenticated, user, logout } = useAuthStore();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <nav className="navbar" id="main-nav">
      <div className="nav-container">
        <Link to="/problems" className="nav-brand">
          <span className="brand-highlight">🚀 CF</span>HintEngine
        </Link>
        <div className="nav-links">
          {isAuthenticated ? (
            <>
              <Link to="/problems" className="nav-link">Problems</Link>
              <Link to="/dashboard" className="nav-link">Dashboard</Link>
              <div className="user-section">
                <span className="user-name">👤 {user?.username}</span>
                <button 
                  onClick={handleLogout} 
                  className="btn btn-logout"
                  id="logout-btn"
                >
                  Logout
                </button>
              </div>
            </>
          ) : (
            <>
              <Link to="/login" className="nav-link">Login</Link>
              <Link to="/register" className="btn btn-register">Register</Link>
            </>
          )}
        </div>
      </div>
    </nav>
  );
}
