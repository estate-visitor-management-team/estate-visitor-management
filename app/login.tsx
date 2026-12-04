
import { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import axios from 'axios';

import {
  Button,
  Field,
  Title,
  s,
} from '../components/UI';

import { useApp } from '../context/AppContext';
import { colors } from '../constants/colors';
import { UserRole } from '../types';

const estateLogo = require('../assets/estate-access-logo.png');

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    return (
      error.response?.data?.message ||
      error.response?.data?.error ||
      error.message ||
      'Unable to sign in.'
    );
  }

  return error instanceof Error
    ? error.message
    : 'An unexpected error occurred.';
}

const validRoles: UserRole[] = [
  'admin',
  'resident',
  'security',
];

const roleLabels: Record<UserRole, string> = {
  admin: 'Administrator',
  resident: 'Resident',
  security: 'Security Officer',
};

export default function Login() {
  const { signIn } = useApp();

  const params = useLocalSearchParams<{
    username?: string;
    role?: string;
  }>();

  const selectedRole = Array.isArray(params.role)
    ? params.role[0]
    : params.role;

  const selectedUsername = Array.isArray(params.username)
    ? params.username[0]
    : params.username;

  const [username, setUsername] = useState(
    selectedUsername || '',
  );

  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  async function handleLogin() {
    if (loading) return;

    setErrorMessage('');

    if (!username.trim() || !password) {
      setErrorMessage('Enter your username and password.');
      return;
    }

    if (
      selectedRole &&
      !validRoles.includes(selectedRole as UserRole)
    ) {
      setErrorMessage(
        'Invalid account type. Please return and choose your account type again.',
      );
      return;
    }

    try {
      setLoading(true);

      await signIn(
        username.trim(),
        password,
        selectedRole
          ? (selectedRole as UserRole)
          : undefined,
      );

      router.replace('/');
    } catch (error) {
      console.error('Login failed:', error);
      setErrorMessage(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }

  return (
    <ScrollView
      style={s.page}
      contentContainerStyle={{
        flexGrow: 1,
        justifyContent: 'center',
        paddingBottom: 35,
      }}
      keyboardShouldPersistTaps="handled"
    >
      <View
        style={{
          alignItems: 'center',
          marginBottom: 18,
        }}
      >
        <Image
          source={estateLogo}
          resizeMode="contain"
          style={{ width: 95, height: 75 }}
        />
      </View>

      <Title sub="Secure visitor registration, approval and estate access management">
        ESTATE VISITOR MANAGEMENT
      </Title>

      {selectedRole && validRoles.includes(selectedRole as UserRole) ? (
        <View
          style={{
            backgroundColor: colors.primaryLight,
            borderColor: colors.border,
            borderWidth: 1,
            borderRadius: 12,
            padding: 14,
            marginBottom: 20,
          }}
        >
          <Text
            style={{
              color: colors.muted,
              fontSize: 12,
              marginBottom: 4,
            }}
          >
            SIGNING IN AS
          </Text>

          <Text
            style={{
              color: colors.primary,
              fontSize: 17,
              fontWeight: '800',
            }}
          >
            {roleLabels[selectedRole as UserRole]}
          </Text>
        </View>
      ) : null}

      <Text
        style={{
          color: colors.muted,
          marginBottom: 25,
          lineHeight: 22,
        }}
      >
        Sign in with the account credentials provided by your estate
        administrator.
      </Text>

      <Field
        label="Username"
        value={username}
        onChangeText={setUsername}
        placeholder="Enter your username"
        autoCapitalize="none"
      />

      <Field
        label="Password"
        value={password}
        onChangeText={setPassword}
        placeholder="Enter your password"
        secureTextEntry
        autoCapitalize="none"
      />

      {errorMessage ? (
        <View
          style={{
            backgroundColor: colors.dangerLight,
            borderColor: colors.danger,
            borderWidth: 1,
            borderRadius: 10,
            padding: 12,
            marginBottom: 12,
          }}
        >
          <Text
            style={{
              color: colors.danger,
              lineHeight: 21,
            }}
          >
            {errorMessage}
          </Text>
        </View>
      ) : null}

      <Button
        title={loading ? 'Signing in...' : 'Sign In'}
        onPress={handleLogin}
        disabled={loading}
      />

      {loading ? (
        <ActivityIndicator
          style={{ marginTop: 15 }}
          color={colors.primary}
        />
      ) : null}

      <View style={{ marginTop: 25 }}>
        <Text
          style={{
            color: colors.muted,
            textAlign: 'center',
            lineHeight: 21,
            marginBottom: 12,
          }}
        >
          Registering a new estate?
        </Text>

        <Button
          title="Register an Estate"
          kind="secondary"
          onPress={() => router.push('/register-estate')}
        />
      </View>

      <View style={{ marginTop: 15 }}>
        <Button
          title="Back to Account Selection"
          kind="secondary"
          onPress={() => router.replace('/sign-in')}
        />
      </View>
    </ScrollView>
  );
}
