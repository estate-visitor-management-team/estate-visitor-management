import { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  ScrollView,
  Text,
  View,
} from 'react-native';
import axios from 'axios';
import { router } from 'expo-router';

import { api } from '../services/api';
import { Button, Card, Field, Title, s } from '../components/UI';
import { colors } from '../constants/colors';
import { useApp } from '../context/AppContext';

type VisitorRegistrationResponse = {
  visitorId: string;
  entryToken: string;
  expiresAt: string;
  qrDataUrl: string;
};

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const message = error.response?.data?.message;

    return Array.isArray(message)
      ? message.join(', ')
      : message ||
          error.response?.data?.error ||
          error.message ||
          'Unable to register this visitor.';
  }

  return error instanceof Error
    ? error.message
    : 'An unexpected error occurred.';
}

export default function RegisterVisitor() {
  const { user } = useApp();

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [purpose, setPurpose] = useState('');

  const [date, setDate] = useState(
    new Date(Date.now() + 3600000).toISOString().slice(0, 16),
  );

  const [extra, setExtra] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [registration, setRegistration] =
    useState<VisitorRegistrationResponse | null>(null);

  async function submit() {
    setError('');
    setRegistration(null);

    if (!user || user.role !== 'resident') {
      setError('Only resident accounts can register visitors.');
      return;
    }

    if (!name.trim() || phone.trim().length < 7 || !purpose.trim()) {
      setError(
        'Enter the visitor name, a valid phone number and the purpose of the visit.',
      );
      return;
    }

    const expectedDate = new Date(date);

    if (Number.isNaN(expectedDate.getTime())) {
      setError('Enter a valid expected arrival date and time.');
      return;
    }

    if (expectedDate.getTime() <= Date.now()) {
      setError('The expected arrival time must be in the future.');
      return;
    }

    try {
      setSaving(true);

      const response = await api.post<VisitorRegistrationResponse>(
        '/visitors',
        {
          fullName: name.trim(),
          phone: phone.trim(),
          purpose: purpose.trim(),
          expectedAt: expectedDate.toISOString(),
          additionalInfo: extra.trim() || undefined,
        },
      );

      if (
        !response.data?.visitorId ||
        !response.data?.entryToken ||
        !response.data?.qrDataUrl
      ) {
        throw new Error(
          'The visitor was submitted, but the server did not return a complete entry pass. Refresh your visitor list or contact the estate administrator.',
        );
      }

      setRegistration(response.data);

      setName('');
      setPhone('');
      setPurpose('');
      setDate(
        new Date(Date.now() + 3600000).toISOString().slice(0, 16),
      );
      setExtra('');
    } catch (requestError) {
      console.error('Visitor registration error:', requestError);
      setError(getErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  return (
    <ScrollView
      style={s.page}
      contentContainerStyle={{ paddingBottom: 40 }}
      keyboardShouldPersistTaps="handled"
    >
      <Title sub="Create an invitation for a visitor">
        Register New Visitor
      </Title>

      {registration ? (
        <Card>
          <Text style={{ fontSize: 19, fontWeight: '800' }}>
            Visitor registered successfully
          </Text>

          <Text style={{ color: colors.muted, marginTop: 7, lineHeight: 21 }}>
            Your visitor record has been saved. Show or share this entry
            pass with the visitor so it can be presented at the estate gate.
          </Text>

          <View
            style={{
              alignItems: 'center',
              marginTop: 18,
              marginBottom: 12,
            }}
          >
            <Image
              source={{ uri: registration.qrDataUrl }}
              style={{
                width: 220,
                height: 220,
                backgroundColor: '#FFFFFF',
              }}
              resizeMode="contain"
            />
          </View>

          <Text style={credentialLabel}>Entry pass token</Text>

          <Text selectable style={tokenValue}>
            {registration.entryToken}
          </Text>

          <Text style={{ color: colors.muted, marginTop: 12, lineHeight: 20 }}>
            Pass expires: {new Date(registration.expiresAt).toLocaleString()}
          </Text>

          <Text style={{ color: '#92400E', marginTop: 10, lineHeight: 20 }}>
            Keep this pass private. It is used to identify this visitor's
            entry request at the gate.
          </Text>

          <View style={{ marginTop: 16, gap: 8 }}>
            <Button
              title="Register another visitor"
              onPress={() => {
                setRegistration(null);
                setError('');
              }}
            />

            <Button
              title="Back to dashboard"
              kind="secondary"
              onPress={() => router.replace('/(tabs)/home')}
            />
          </View>
        </Card>
      ) : (
        <>
          <Field
            label="Visitor full name"
            value={name}
            onChangeText={setName}
            placeholder="Enter full name"
          />

          <Field
            label="Phone number"
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            placeholder="080..."
          />

          <Field
            label="Purpose of visit"
            value={purpose}
            onChangeText={setPurpose}
            placeholder="e.g. Family visit"
          />

          <Field
            label="Expected arrival (YYYY-MM-DDTHH:mm)"
            value={date}
            onChangeText={setDate}
            placeholder="2026-11-30T18:30"
          />

          <Field
            label="Additional information (optional)"
            value={extra}
            onChangeText={setExtra}
            placeholder="Any additional details"
          />

          <Text
            style={{
              color: colors.muted,
              marginBottom: 14,
              lineHeight: 21,
            }}
          >
            Your assigned house and resident contact details are linked
            automatically to your account.
          </Text>

          {error ? (
            <Card>
              <Text style={{ color: '#B91C1C', lineHeight: 21 }}>
                {error}
              </Text>
            </Card>
          ) : null}

          <Button
            title={
              saving
                ? 'Registering visitor...'
                : 'Register visitor & generate entry pass'
            }
            onPress={submit}
            disabled={saving}
          />

          {saving ? (
            <ActivityIndicator
              color={colors.primary}
              size="large"
              style={{ marginTop: 18 }}
            />
          ) : null}

          <View style={{ marginTop: 10 }}>
            <Button
              title="Cancel"
              kind="secondary"
              onPress={() => router.back()}
              disabled={saving}
            />
          </View>
        </>
      )}
    </ScrollView>
  );
}

const credentialLabel = {
  color: colors.muted,
  fontWeight: '700' as const,
  marginTop: 8,
  marginBottom: 6,
};

const tokenValue = {
  color: '#111827',
  backgroundColor: '#F3F0FA',
  borderWidth: 1,
  borderColor: '#DDD6EF',
  borderRadius: 9,
  padding: 13,
  fontSize: 16,
  fontWeight: '800' as const,
  textAlign: 'center' as const,
};