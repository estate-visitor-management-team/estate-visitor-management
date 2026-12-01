
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  api,
  clearSession,
  getSavedSession,
  saveSession,
} from '../services/api';

import {
  AppUser,
  AuthMeResponse,
  LoginResponse,
  UserRole,
  Visitor,
} from '../types';

type ContextValue = {
  user: AppUser | null;
  visitors: Visitor[];
  isReady: boolean;
  mustChangePassword: boolean;
  signIn: (
    username: string,
    password: string,
    expectedRole?: UserRole,
  ) => Promise<void>;
  completePasswordChange: (
    currentPassword: string,
    newPassword: string,
  ) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  addVisitor: (visitor: Visitor) => void;
  updateVisitor: (
    id: string,
    patch: Partial<Visitor>,
  ) => void;
};

const Ctx = createContext<ContextValue | null>(null);

function mapRole(
  role: AuthMeResponse['user']['role'],
): UserRole {
  switch (role) {
    case 'ADMIN':
      return 'admin';

    case 'RESIDENT':
      return 'resident';

    case 'SECURITY':
      return 'security';

    default:
      throw new Error('Unsupported account role.');
  }
}

function mapUser(
  data: AuthMeResponse['user'],
): AppUser {
  return {
    id: data.id,
    name: data.fullName,
    username: data.username,
    role: mapRole(data.role),
    phone: data.phone,
    estateId: data.estateId,
    houseId: data.houseId,
    houseNumber: data.houseNumber,
    staffId: data.staffId,
  };
}

export function AppProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [visitors, setVisitors] = useState<Visitor[]>([]);
  const [isReady, setIsReady] = useState(false);
  const [mustChangePassword, setMustChangePassword] =
    useState(false);

  // Prevent startup restoration from overwriting a newer login.
  const sessionVersion = useRef(0);

  const refreshProfile = useCallback(async () => {
    const response = await api.get<AuthMeResponse>(
      '/auth/me',
    );

    const authenticatedUser = mapUser(response.data.user);

    setUser(authenticatedUser);
    setMustChangePassword(
      response.data.user.mustChangePassword,
    );
  }, []);

  // Restore an existing session when the application starts.
  useEffect(() => {
    let mounted = true;
    const versionAtStart = sessionVersion.current;

    async function restoreSession() {
      try {
        const saved = await getSavedSession();

        // No previous session exists. Do not clear storage here:
        // a login may be saving a new session concurrently.
        if (!saved.accessToken) {
          return;
        }

        const response = await api.get<AuthMeResponse>(
          '/auth/me',
        );

        // Ignore restoration if a login/logout occurred meanwhile.
        if (
          !mounted ||
          sessionVersion.current !== versionAtStart
        ) {
          return;
        }

        const authenticatedUser = mapUser(
          response.data.user,
        );

        setUser(authenticatedUser);
        setMustChangePassword(
          response.data.user.mustChangePassword,
        );
      } catch (error) {
        console.error(
          'Session restoration failed:',
          error,
        );

        // Only clear the session if it is still the same
        // session that this restoration attempt was checking.
        if (
          sessionVersion.current === versionAtStart
        ) {
          await clearSession();

          if (mounted) {
            setUser(null);
            setMustChangePassword(false);
          }
        }
      } finally {
        if (mounted) {
          setIsReady(true);
        }
      }
    }

    restoreSession();

    return () => {
      mounted = false;
    };
  }, []);

  // Authenticate and establish the application session.
  const signIn = useCallback(
    async (
      username: string,
      password: string,
      expectedRole?: UserRole,
    ) => {
      // Invalidate any startup restoration already in progress.
      sessionVersion.current += 1;

      const loginVersion = sessionVersion.current;

      const response = await api.post<LoginResponse>(
        '/auth/login',
        {
          username: username.trim(),
          password,
        },
      );

      const result = response.data;
      const actualRole = mapRole(result.user.role);

      if (
        !result.accessToken ||
        !result.refreshToken
      ) {
        throw new Error(
          'The server did not return a valid login session.',
        );
      }

      // Verify that the selected account type matches.
      if (
        expectedRole &&
        actualRole !== expectedRole
      ) {
        throw new Error(
          `This account is registered as ${actualRole}. Please choose the correct account type.`,
        );
      }

      const temporaryUser: AppUser = {
        id: result.user.id,
        name: username.trim(),
        username: username.trim(),
        role: actualRole,
        phone: '',
        estateId: '',
      };

      // Save the tokens immediately after successful login.
      await saveSession(
        result.accessToken,
        result.refreshToken,
        temporaryUser,
        result.mustChangePassword,
      );

      try {
        const profile = await api.get<AuthMeResponse>(
          '/auth/me',
        );

        const authenticatedUser = mapUser(
          profile.data.user,
        );

        if (
          expectedRole &&
          authenticatedUser.role !== expectedRole
        ) {
          throw new Error(
            'The account role could not be verified. Please contact your estate administrator.',
          );
        }

        // Confirm that this login has not been superseded.
        if (
          sessionVersion.current !== loginVersion
        ) {
          throw new Error(
            'This login session was replaced. Please sign in again.',
          );
        }

        await saveSession(
          result.accessToken,
          result.refreshToken,
          authenticatedUser,
          profile.data.user.mustChangePassword,
        );

        setUser(authenticatedUser);
        setMustChangePassword(
          profile.data.user.mustChangePassword,
        );
        setVisitors([]);
      } catch (error) {
        // Do not clear a newer session created by another login.
        if (
          sessionVersion.current === loginVersion
        ) {
          await clearSession();

          setUser(null);
          setMustChangePassword(false);
        }

        throw error;
      }
    },
    [],
  );

  // Change the temporary password and require a fresh login.
  const completePasswordChange = useCallback(
    async (
      currentPassword: string,
      newPassword: string,
    ) => {
      const saved = await getSavedSession();

      if (!saved.accessToken) {
        throw new Error(
          'Your login session is missing. Please sign in again.',
        );
      }

      // Explicitly attach the saved access token.
      await api.post(
        '/auth/change-password',
        {
          currentPassword,
          newPassword,
        },
        {
          headers: {
            Authorization: `Bearer ${saved.accessToken}`,
          },
        },
      );

      // Only clear local session after server confirmation.
      sessionVersion.current += 1;

      await clearSession();

      setUser(null);
      setMustChangePassword(false);
      setVisitors([]);
    },
    [],
  );

    // Revoke the backend session where possible, then always sign out locally.
  const logout = useCallback(async () => {
    sessionVersion.current += 1;

    try {
      if (user) {
        await api.post('/auth/logout');
      }
    } catch (error) {
      // Continue local sign-out even if the server cannot be reached.
      console.warn('Backend logout request failed:', error);
    } finally {
      try {
        await clearSession();
      } finally {
        setUser(null);
        setMustChangePassword(false);
        setVisitors([]);
      }
    }
  }, [user]);

  // Temporary compatibility methods.
  // Visitor screens will be moved to real API operations next.
  const addVisitor = useCallback(
    (visitor: Visitor) => {
      setVisitors((current) => [
        visitor,
        ...current,
      ]);
    },
    [],
  );

  const updateVisitor = useCallback(
    (id: string, patch: Partial<Visitor>) => {
      setVisitors((current) =>
        current.map((visitor) =>
          visitor.id === id
            ? { ...visitor, ...patch }
            : visitor,
        ),
      );
    },
    [],
  );

  const value = useMemo(
    () => ({
      user,
      visitors,
      isReady,
      mustChangePassword,
      signIn,
      completePasswordChange,
      logout,
      refreshProfile,
      addVisitor,
      updateVisitor,
    }),
    [
      user,
      visitors,
      isReady,
      mustChangePassword,
      signIn,
      completePasswordChange,
      logout,
      refreshProfile,
      addVisitor,
      updateVisitor,
    ],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
    </Ctx.Provider>
  );
}

export function useApp(): ContextValue {
  const context = useContext(Ctx);

  if (!context) {
    throw new Error(
      'useApp must be used inside AppProvider',
    );
  }

  return context;
}