import React, { createContext, useContext, useState, useEffect } from 'react';
import { User } from '../types';
import { getApiUrl } from '../utils/api';

interface AuthContextType {
  user: User | null;
  token: string | null;
  isAdmin: boolean;
  isCustomer: boolean;
  loading: boolean;
  login: (email: string, password: string) => Promise<{ success: boolean; message?: string }>;
  signup: (name: string, email: string, phone: string, password: string) => Promise<{ success: boolean; message?: string }>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => {
    try {
      const saved = localStorage.getItem('dryfruit_user');
      return saved && saved !== 'undefined' && saved !== 'null' ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [token, setToken] = useState<string | null>(() => {
    const saved = localStorage.getItem('dryfruit_token');
    return saved && saved !== 'undefined' && saved !== 'null' ? saved : null;
  });

  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    // Only verify profile if a valid non-empty token exists
    const validToken = token && token !== 'null' && token !== 'undefined' && token.trim() !== '' ? token.trim() : null;

    if (!validToken) {
      setLoading(false);
      return;
    }

    let isMounted = true;

    fetch(getApiUrl('/api/auth/me'), {
      headers: { Authorization: `Bearer ${validToken}` }
    })
      .then(async res => {
        if (!res.ok) {
          // If token is invalid or expired (401/403), silently clear without console errors
          throw new Error('AUTH_EXPIRED');
        }
        return res.json();
      })
      .then(userData => {
        if (isMounted && userData && (userData.id || userData._id)) {
          setUser(userData);
          localStorage.setItem('dryfruit_user', JSON.stringify(userData));
        }
      })
      .catch(() => {
        // Silently reset state if session expired or failed
        if (isMounted) {
          logout();
        }
      })
      .finally(() => {
        if (isMounted) {
          setLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [token]);

  const login = async (email: string, password: string): Promise<{ success: boolean; message?: string }> => {
    try {
      const res = await fetch(getApiUrl('/api/auth/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });

      let data: any = {};
      try {
        data = await res.json();
      } catch {
        return {
          success: false,
          message: res.status >= 500
            ? 'Server error: Backend returned an unexpected response'
            : 'Invalid response from server'
        };
      }

      if (!res.ok) {
        return {
          success: false,
          message: data.error || (res.status === 401 ? 'Invalid credentials' : 'Login failed')
        };
      }

      if (!data.token) {
        return { success: false, message: 'Authentication failed: No token received' };
      }

      setToken(data.token);
      setUser(data.user);
      localStorage.setItem('dryfruit_token', data.token);
      localStorage.setItem('dryfruit_user', JSON.stringify(data.user));
      return { success: true };
    } catch (err: any) {
      return {
        success: false,
        message: err.message?.includes('fetch')
          ? 'Unable to connect to backend server. Please verify backend is running.'
          : (err.message || 'Network error occurred')
      };
    }
  };

  const signup = async (name: string, email: string, phone: string, password: string): Promise<{ success: boolean; message?: string }> => {
    try {
      const res = await fetch(getApiUrl('/api/auth/signup'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, phone, password })
      });

      let data: any = {};
      try {
        data = await res.json();
      } catch {
        return { success: false, message: 'Invalid response from server' };
      }

      if (!res.ok) {
        return { success: false, message: data.error || 'Failed to sign up' };
      }

      setToken(data.token);
      setUser(data.user);
      localStorage.setItem('dryfruit_token', data.token);
      localStorage.setItem('dryfruit_user', JSON.stringify(data.user));
      return { success: true };
    } catch (err: any) {
      return { success: false, message: err.message || 'Network error occurred' };
    }
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    localStorage.removeItem('dryfruit_token');
    localStorage.removeItem('dryfruit_user');
  };

  const isAdmin = user?.role === 'admin';
  const isCustomer = user?.role === 'customer';

  return (
    <AuthContext.Provider value={{ user, token, isAdmin, isCustomer, loading, login, signup, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
