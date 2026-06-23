import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Login } from './components/Login';
import { Register } from './components/Register';
import { Dashboard } from './components/Dashboard';
import { AccountDetail } from './components/AccountDetail';
import './i18n'; // Bootstraps translations

export const App: React.FC = () => {
  const [token, setToken] = useState<string | null>(localStorage.getItem('accessToken'));

  const handleLoginSuccess = (newToken: string) => {
    setToken(newToken);
  };

  const handleLogout = () => {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('username');
    localStorage.removeItem('role');
    setToken(null);
  };

  // JWT expiration check
  useEffect(() => {
    if (!token) return;

    try {
      const payload = JSON.parse(atob(token.split('.')[1]));
      const expiry = payload.exp * 1000;
      const now = Date.now();

      if (now >= expiry) {
        handleLogout();
      } else {
        // Schedule auto logout on expiration
        const timeToExpiry = expiry - now;
        const timer = setTimeout(() => {
          handleLogout();
          alert('Phiên đăng nhập đã hết hạn! Vui lòng đăng nhập lại. / Session expired. Please log in again.');
        }, timeToExpiry);
        return () => clearTimeout(timer);
      }
    } catch (e) {
      handleLogout();
    }
  }, [token]);

  return (
    <BrowserRouter>
      <Routes>
        {/* Public Routes */}
        <Route 
          path="/login" 
          element={token ? <Navigate to="/" /> : <Login onLoginSuccess={handleLoginSuccess} />} 
        />
        <Route 
          path="/register" 
          element={token ? <Navigate to="/" /> : <Register />} 
        />

        {/* Protected Dashboard Route */}
        <Route 
          path="/" 
          element={token ? <Dashboard token={token} onLogout={handleLogout} /> : <Navigate to="/login" />} 
        />

        {/* Protected Account Detail Route */}
        <Route 
          path="/account/:username" 
          element={token ? <AccountDetail token={token} /> : <Navigate to="/login" />} 
        />

        {/* Fallback routing */}
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    </BrowserRouter>
  );
};

export default App;
