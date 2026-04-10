import React, { createContext, useContext, useState, useEffect } from 'react';
import { Manufacturer } from './types';
import { storageService } from './lib/storage';

interface AuthContextType {
  user: Manufacturer | 'admin' | null;
  login: (username: string, password: string) => boolean;
  logout: () => void;
  currentManufacturer: Manufacturer | null;
  updateManufacturer: (m: Manufacturer) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<Manufacturer | 'admin' | null>(() => {
    const saved = localStorage.getItem('ad_ai_session');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed === 'admin') return 'admin';
      // Re-fetch from storage to get latest data
      const manufacturers = storageService.getManufacturers();
      return manufacturers.find(m => m.id === parsed.id) || null;
    }
    return null;
  });

  const login = (username: string, password: string) => {
    const result = storageService.login(username, password);
    if (result) {
      setUser(result);
      localStorage.setItem('ad_ai_session', JSON.stringify(result === 'admin' ? 'admin' : { id: result.id }));
      return true;
    }
    return false;
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem('ad_ai_session');
  };

  const updateManufacturer = (m: Manufacturer) => {
    storageService.saveManufacturer(m);
    if (user && typeof user !== 'string' && user.id === m.id) {
      setUser(m);
    }
  };

  const currentManufacturer = user && typeof user !== 'string' ? user : null;

  return (
    <AuthContext.Provider value={{ user, login, logout, currentManufacturer, updateManufacturer }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
