import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import api from '@/utils/api';
import { setAuthTokens, clearAuthTokens, isAuthenticated } from '@/utils/auth';

interface User {
  id: number;
  username: string;
  email: string;
  avatar?: string;
  points: number;
  is_admin: boolean;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<void>;
  loginByCode: (email: string, code: string) => Promise<void>;
  register: (
    username: string,
    email: string,
    password: string,
    code: string,
  ) => Promise<void>;
  resetPassword: (email: string, code: string, newPassword: string) => Promise<void>;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchUser = async () => {
    if (!isAuthenticated()) {
      setLoading(false);
      return;
    }

    try {
      const { data } = await api.get('/users/me');
      setUser(data);
    } catch {
      clearAuthTokens();
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUser();
  }, []);

  const login = async (username: string, password: string) => {
    const { data } = await api.post('/auth/login', { username, password });
    setAuthTokens(data.access_token, data.refresh_token);
    setUser(data.user);
  };

  const loginByCode = async (email: string, code: string) => {
    const { data } = await api.post('/auth/login-by-code', { email, code });
    setAuthTokens(data.access_token, data.refresh_token);
    setUser(data.user);
  };

  const register = async (
    username: string,
    email: string,
    password: string,
    code: string,
  ) => {
    const { data } = await api.post('/auth/register', {
      username,
      email,
      password,
      code,
    });
    setAuthTokens(data.access_token, data.refresh_token);
    setUser(data.user);
  };

  const resetPassword = async (email: string, code: string, newPassword: string) => {
    const { data } = await api.post('/auth/reset-password', {
      email,
      code,
      new_password: newPassword,
    });
    setAuthTokens(data.access_token, data.refresh_token);
    setUser(data.user);
  };

  const logout = () => {
    clearAuthTokens();
    setUser(null);
  };

  const refreshUser = async () => {
    await fetchUser();
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, loginByCode, register, resetPassword, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};
