
import { useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import axios from 'axios';

import {
  Button,
  Field,
  Title,
  s,
} from '../components/UI';

import { colors } from '../constants/colors';

const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL || 'http://localhost:5000/api';

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    return (
      error.response?.data?.message ||
      error.response?.data?.error ||
      error.message ||
      'Unable to register your estate.'
    );
  }

  return error instanceof Error
    ? error.message
    : 'An unexpected error occurred.';
}

export default function RegisterEstate() {
  const [estateName, setEstateName] = useState('');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  async function handleRegistration() {
    if (loading) return;

    setErrorMessage('');

    if (
      !estateName.trim() ||
      !fullName.trim() ||
      !username.trim() ||
      !phone.trim() ||
      !password ||
      !confirmPassword
    ) {
      setErrorMessage('Please complete all fields.');
      return;
    }

    if (password.length < 12) {
      setErrorMessage(
        'Your password must contain at least 12 characters.',
      );
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage('Your passwords do not match.');
      return;
    }

    try {
      setLoading(true);

      const normalizedUsername = username.trim().toLowerCase();

      await axios.post(
        `${API_BASE_URL}/auth/register-estate`,
        {
          estateName: estateName.trim(),
          fullName: fullName.trim(),
          username: normalizedUsername,
          phone: phone.trim(),
          password,
        },
        {
          headers: {
            'Content-Type': 'application/json',
          },
          timeout: 20000,
        },
      );

      router.replace({
        pathname: '/login',
        params: {
          username: normalizedUsername,
          role: 'admin',
        },
      });
    } catch (error) {
      console.error('Estate registration failed:', error);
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
        paddingBottom: 40,
      }}
      keyboardShouldPersistTaps="handled"
    >
      <Title sub="Create your estate and its first administrator account.">
        REGISTER YOUR ESTATE
      </Title>

      <Text
        style={{
          color: colors.muted,
          lineHeight: 22,
          marginBottom: 22,
        }}
      >
        The person registering the estate becomes its first administrator.
        You can create resident and security accounts after signing in.
      </Text>

      <Field
        label="Estate name"
        value={estateName}
        onChangeText={setEstateName}
        placeholder="e.g. Green Valley Estate"
        autoCapitalize="words"
      />

      <Field
        label="Administrator full name"
        value={fullName}
        onChangeText={setFullName}
        placeholder="Enter your full name"
        autoCapitalize="words"
      />

      <Field
        label="Administrator username"
        value={username}
        onChangeText={setUsername}
        placeholder="Choose a username"
        autoCapitalize="none"
      />

      <Field
        label="Phone number"
        value={phone}
        onChangeText={setPhone}
        placeholder="Enter your phone number"
        keyboardType="phone-pad"
      />

      <Field
        label="Password"
        value={password}
        onChangeText={setPassword}
        placeholder="Create a strong password"
        secureTextEntry
        autoCapitalize="none"
      />

      <Field
        label="Confirm password"
        value={confirmPassword}
        onChangeText={setConfirmPassword}
        placeholder="Enter your password again"
        secureTextEntry
        autoCapitalize="none"
      />

      <Text
        style={{
          color: colors.muted,
          fontSize: 12,
          lineHeight: 18,
          marginBottom: 15,
        }}
      >
        Use at least 12 characters for your password. Choose a unique
        password that you do not use elsewhere.
      </Text>

      {errorMessage ? (
        <View
          style={{
            backgroundColor: colors.dangerLight,
            borderColor: colors.danger,
            borderWidth: 1,
            borderRadius: 10,
            padding: 12,
            marginBottom: 15,
          }}
        >
          <Text style={{ color: colors.danger, lineHeight: 21 }}>
            {errorMessage}
          </Text>
        </View>
      ) : null}

      <Button
        title={loading ? 'Registering estate...' : 'Register Estate'}
        onPress={handleRegistration}
        disabled={loading}
      />

      {loading ? (
        <ActivityIndicator
          style={{ marginTop: 15 }}
          color={colors.primary}
        />
      ) : null}

      <View style={{ marginTop: 22 }}>
        <Button
          title="Back to Welcome"
          kind="secondary"
          onPress={() => router.replace('/')}
        />
      </View>
    </ScrollView>
  );
}
