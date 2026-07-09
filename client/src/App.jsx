import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import Navbar from './components/Navbar';
import Login from './pages/Login';
import Register from './pages/Register';
import ProblemList from './pages/ProblemList';
import ProblemDetail from './pages/ProblemDetail';
import CFProblemDetail from './pages/CFProblemDetail';
import Dashboard from './pages/Dashboard';
import { useAuthStore } from './store/authStore';
import './App.css';

// ProtectedRoute component guard
function ProtectedRoute({ children }) {
  const { isAuthenticated } = useAuthStore();
  return isAuthenticated ? children : <Navigate to="/login" replace />;
}

function App() {
  return (
    <Router>
      <Navbar />
      <main className="main-content">
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route 
            path="/problems" 
            element={
              <ProtectedRoute>
                <ProblemList />
              </ProtectedRoute>
            } 
          />
          <Route 
            path="/problems/cf/:contestId/:index" 
            element={
              <ProtectedRoute>
                <CFProblemDetail />
              </ProtectedRoute>
            } 
          />
          <Route 
            path="/problems/:id" 
            element={
              <ProtectedRoute>
                <ProblemDetail />
              </ProtectedRoute>
            } 
          />
          <Route 
            path="/dashboard" 
            element={
              <ProtectedRoute>
                <Dashboard />
              </ProtectedRoute>
            } 
          />
          {/* Fallback redirect */}
          <Route path="*" element={<Navigate to="/problems" replace />} />
        </Routes>
      </main>
    </Router>
  );
}

export default App;
