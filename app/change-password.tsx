
import { useState } from 'react';
import {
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

import { useApp } from '../context/AppContext';
import { colors } from '../constants/colors';

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data;
    const message = data?.error || data?.message;

    if (Array.isArray(message)) {
      return message.join(', ');
    }

    if (typeof message === 'string') {
      return message;
    }

    if (error.response?.status === 401) {
      return 'Your session has expired. Please sign in again.';
    }

    return error.message || 'Unable to change password.';
  }

  return error instanceof Error
    ? error.message
    : 'An unexpected error occurred.';
}

export default function ChangePassword() {
  const { completePasswordChange, mustChangePassword } = useApp();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [success, setSuccess] = useState(false);

  async function handleChangePassword() {
    setErrorMessage('');

    if (!currentPassword || !newPassword || !confirmPassword) {
      setErrorMessage('Please complete all three password fields.');
      return;
    }

    if (newPassword.length < 12) {
      setErrorMessage(
        'Your new password must contain at least 12 characters.',
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMessage(
        'Your new password and confirmation do not match.',
      );
      return;
    }

    if (currentPassword === newPassword) {
      setErrorMessage(
        'Your new password must be different from your current password.',
      );
      return;
    }

    try {
      setLoading(true);

      await completePasswordChange(
        currentPassword,
        newPassword,
      );

      setSuccess(true);
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }

  return (
    <ScrollView
      style={s.page}
      contentContainerStyle={{ paddingBottom: 35 }}
      keyboardShouldPersistTaps="handled"
    >
      {!mustChangePassword && !success ? (
        <Button
          title="← Back to Home"
          onPress={() => {
            if (router.canGoBack()) {
              router.back();
            } else {
              router.replace('/(tabs)/home');
            }
          }}
        />
      ) : null}

      <Title
        sub={
          mustChangePassword
            ? 'You must change your temporary password before continuing.'
            : 'Update your account password using the form below.'
        }
      >
        Change password
      </Title>

      <Text
        style={{
          color: colors.muted,
          lineHeight: 22,
          marginBottom: 22,
        }}
      >
        Choose a password of at least 12 characters. You will need
        to sign in again after changing it.
      </Text>

      {errorMessage ? (
        <View
          style={{
            backgroundColor: colors.dangerLight,
            borderColor: colors.danger,
            borderWidth: 1,
            borderRadius: 12,
            padding: 14,
            marginBottom: 18,
          }}
        >
          <Text style={{ color: colors.danger, lineHeight: 21 }}>
            {errorMessage}
          </Text>
        </View>
      ) : null}

      {success ? (
        <View
          style={{
            backgroundColor: colors.successLight,
            borderColor: colors.success,
            borderWidth: 1,
            borderRadius: 12,
            padding: 16,
            marginBottom: 20,
          }}
        >
          <Text
            style={{
              color: colors.success,
              fontWeight: '700',
              marginBottom: 7,
            }}
          >
            Password changed successfully
          </Text>

          <Text style={{ color: colors.text, lineHeight: 22 }}>
            Your new password has been saved. Your previous session
            has been signed out. Please sign in with your new password.
          </Text>
        </View>
      ) : (
        <>
          <Field
            label="Current password"
            value={currentPassword}
            onChangeText={setCurrentPassword}
            placeholder="Enter your current password"
            secureTextEntry
            autoCapitalize="none"
          />

          <Field
            label="New password"
            value={newPassword}
            onChangeText={setNewPassword}
            placeholder="At least 12 characters"
            secureTextEntry
            autoCapitalize="none"
          />

          <Field
            label="Confirm new password"
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            placeholder="Enter the new password again"
            secureTextEntry
            autoCapitalize="none"
          />

          <Button
            title={loading ? 'Changing password...' : 'Change password'}
            onPress={handleChangePassword}
            disabled={loading}
          />
        </>
      )}

      {success ? (
        <Button
          title="Continue to sign in"
          onPress={() => router.replace('/sign-in')}
        />
      ) : null}
    </ScrollView>
  );
}
