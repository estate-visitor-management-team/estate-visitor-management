import { useState } from 'react';
import {
  ActivityIndicator,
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

export default function Login() {
  const { signIn } = useApp();

  const params = useLocalSearchParams<{
    username?: string;
  }>();

  const [username, setUsername] = useState(
    params.username || '',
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

    try {
      setLoading(true);

      await signIn(username.trim(), password);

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
      <Title sub="Secure visitor registration, approval and estate access management">
        ESTATE VISITOR MANAGEMENT
      </Title>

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
            backgroundColor: '#FEE2E2',
            borderColor: '#FCA5A5',
            borderWidth: 1,
            borderRadius: 10,
            padding: 12,
            marginBottom: 12,
          }}
        >
          <Text style={{ color: '#991B1B', lineHeight: 21 }}>
            {errorMessage}
          </Text>
        </View>
      ) : null}

      <Button
        title={loading ? 'Signing in...' : 'Sign In'}
        onPress={handleLogin}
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
          title="Back to Welcome"
          kind="secondary"
          onPress={() => router.replace('/')}
        />
      </View>
    </ScrollView>
  );
}