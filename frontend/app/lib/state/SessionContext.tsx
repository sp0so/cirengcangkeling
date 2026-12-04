'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { ToastViewport, type ToastMessage, type ToastTone } from '../../components/ui/Toast';
import { authService } from '@backend/services/authService';
import type { UserSession } from '../contracts';

interface FeedbackContextValue {
  showToast: (message: string, tone?: ToastTone, title?: string) => void;
  session: UserSession | null;
  isSessionLoading: boolean;
  refreshSession: () => Promise<UserSession | null>;
  logout: () => Promise<void>;
}

const FeedbackContext = createContext<FeedbackContextValue | null>(null);

export function SessionAndToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [session, setSession] = useState<UserSession | null>(null);
  const [isSessionLoading, setIsSessionLoading] = useState(true);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback((message: string, tone: ToastTone = 'info', title?: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, tone, title, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4000);
  }, []);

  const refreshSession = useCallback(async () => {
    setIsSessionLoading(true);
    try {
      const current = await authService.getCurrentSession();
      setSession(current);
      return current;
    } finally {
      setIsSessionLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    await authService.logout();
    setSession(null);
    showToast('Anda telah keluar dari sistem.', 'info');
  }, [showToast]);

  useEffect(() => {
    let active = true;
    authService
      .getCurrentSession()
      .then((current) => {
        if (active) setSession(current);
      })
      .finally(() => {
        if (active) setIsSessionLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <FeedbackContext.Provider
      value={{
        showToast,
        session,
        isSessionLoading,
        refreshSession,
        logout,
      }}
    >
      {children}
      <ToastViewport toasts={toasts} onDismiss={dismissToast} />
    </FeedbackContext.Provider>
  );
}

export function useSessionAndToast() {
  const ctx = useContext(FeedbackContext);
  if (!ctx) {
    throw new Error('useSessionAndToast must be used within SessionAndToastProvider');
  }
  return ctx;
}
