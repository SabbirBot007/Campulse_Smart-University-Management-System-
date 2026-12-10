import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authApi, userApi, TOKEN_STORAGE_KEY, parseApiError } from '../services/api';
import { connectSocket, disconnectSocket } from '../services/socket';
import { useToast } from './ToastContext';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const { toast } = useToast();
  const [user, setUser] = useState(null);
  const [permissions, setPermissions] = useState(null);
  const [loading, setLoading] = useState(true);
  const [socketConnected, setSocketConnected] = useState(false);

  const attachSocketListeners = useCallback(() => {
    const sock = connectSocket();
    if (!sock) return;

    const onConnect = () => setSocketConnected(true);
    const onDisconnect = () => setSocketConnected(false);

    sock.off('connect', onConnect);
    sock.off('disconnect', onDisconnect);
    sock.on('connect', onConnect);
    sock.on('disconnect', onDisconnect);
    setSocketConnected(sock.connected);
  }, []);

  const refreshUser = useCallback(async () => {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!token) {
      setUser(null);
      setPermissions(null);
      setLoading(false);
      return null;
    }

    try {
      const [meData, profileData] = await Promise.all([
        authApi.me(),
        userApi.getProfile().catch(() => null),
      ]);

      const mergedUser = profileData?.user
        ? profileData.user
        : {
            id: meData.id,
            email: meData.email,
            fullName: meData.fullName,
            role: meData.role,
            department: meData.department,
            section: meData.section,
            universityId: meData.universityId,
          };

      setUser(mergedUser);
      setPermissions(meData.permissions || null);
      attachSocketListeners();
      return mergedUser;
    } catch (_err) {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      disconnectSocket();
      setUser(null);
      setPermissions(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, [attachSocketListeners]);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  useEffect(() => {
    const handleUnauthorized = (event) => {
      disconnectSocket();
      setSocketConnected(false);
      setUser(null);
      setPermissions(null);
      toast.warning(
        event.detail?.message || 'Your session expired. Please sign in again.',
        'Session Ended'
      );
    };
    window.addEventListener('campulse:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('campulse:unauthorized', handleUnauthorized);
  }, [toast]);

  const establishSession = useCallback(
    async (authResponse) => {
      const token = authResponse.token || authResponse.sessionToken;
      if (token) {
        localStorage.setItem(TOKEN_STORAGE_KEY, token);
      }
      setUser(authResponse.user);
      try {
        const meData = await authApi.me();
        setPermissions(meData.permissions || null);
      } catch (_err) {
        // Fallback permissions derived from role
        const role = authResponse.user?.role;
        setPermissions({
          canHostAttendance: ['instructor', 'admin'].includes(role),
          canCheckInAttendance: role === 'student',
          canUseCvBuilder: role === 'student',
          canManageSystem: role === 'admin',
        });
      }
      attachSocketListeners();
      return authResponse.user;
    },
    [attachSocketListeners]
  );

  const login = useCallback(
    async (credentials) => {
      const data = await authApi.login(credentials);
      return establishSession(data);
    },
    [establishSession]
  );

  const register = useCallback(
    async (payload) => {
      const data = await authApi.register(payload);
      return establishSession(data);
    },
    [establishSession]
  );

  const googleLogin = useCallback(
    async (payload) => {
      const data = await authApi.google(payload);
      return establishSession(data);
    },
    [establishSession]
  );

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch (err) {
      const parsed = parseApiError(err);
      if (parsed.status !== 401) {
        // Even if server logout fails, clear client state cleanly
        console.warn('Logout API warning:', parsed.message);
      }
    } finally {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      disconnectSocket();
      setSocketConnected(false);
      setUser(null);
      setPermissions(null);
      toast.info('You have been signed out securely.', 'Signed Out');
    }
  }, [toast]);

  const updateLocalUser = useCallback((updatedUser) => {
    setUser((prev) => ({ ...(prev || {}), ...updatedUser }));
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        permissions,
        loading,
        isAuthenticated: Boolean(user),
        socketConnected,
        login,
        register,
        googleLogin,
        logout,
        refreshUser,
        updateLocalUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
