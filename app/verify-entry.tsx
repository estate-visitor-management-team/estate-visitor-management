
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';

import { Button, Card, Field, Title, s } from '../components/UI';
import { api } from '../services/api';
import { colors } from '../constants/colors';

type EntryVisitor = {
  id: string;
  fullName: string;
  phone: string;
  purpose: string;
  expectedAt: string;
  status:
    | 'EXPECTED'
    | 'AWAITING_APPROVAL'
    | 'APPROVED'
    | 'REJECTED'
    | 'INSIDE'
    | 'EXIT_REQUESTED'
    | 'EXITED'
    | 'COMPLETED'
    | 'EXPIRED';
  residentName: string;
  residentPhone: string;
  houseNumber: string;
};

export default function VerifyEntry() {
  const [token, setToken] = useState('');
  const [visitor, setVisitor] = useState<EntryVisitor | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function lookup() {
    if (!token.trim()) {
      setError('Enter the visitor entry token.');
      return;
    }

    setLoading(true);
    setError('');
    setMessage('');
    setVisitor(null);

    try {
      const response = await api.post<EntryVisitor>(
        '/visitors/gate/entry/lookup',
        { token: token.trim() },
      );

      setVisitor(response.data);
    } catch (err: any) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          'Unable to verify this entry token.',
      );
    } finally {
      setLoading(false);
    }
  }

  async function requestPermission() {
    if (!visitor || visitor.status !== 'EXPECTED') {
      setError('This visitor is not eligible for an approval request.');
      return;
    }

    setLoading(true);
    setError('');
    setMessage('');

    try {
      await api.post(
        `/visitors/gate/${visitor.id}/request-permission`,
      );

      setVisitor({
        ...visitor,
        status: 'AWAITING_APPROVAL',
      });

      setMessage(
        'Approval request sent to the resident. Wait for approval.',
      );
    } catch (err: any) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          'Could not request resident approval.',
      );
    } finally {
      setLoading(false);
    }
  }

  async function confirmEntry() {
    if (!visitor || visitor.status !== 'APPROVED') {
      setError('Resident approval is required before entry.');
      return;
    }

    setLoading(true);
    setError('');
    setMessage('');

    try {
      await api.post(
        `/visitors/gate/${visitor.id}/confirm-entry`,
      );

      setVisitor({
        ...visitor,
        status: 'INSIDE',
      });

      setMessage(
        'Entry successfully recorded. Visitor is now inside the estate.',
      );
    } catch (err: any) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          'Could not confirm visitor entry.',
      );
    } finally {
      setLoading(false);
    }
  }

  function clearVisitor() {
    setVisitor(null);
    setToken('');
    setError('');
    setMessage('');
  }

  return (
    <ScrollView
      style={s.page}
      contentContainerStyle={{ paddingBottom: 35 }}
    >
      <Title sub="Verify a visitor's one-time entry pass before granting access">
        Verify Visitor Entry
      </Title>

      <Button
        title="← Back to Security Dashboard"
        kind="secondary"
        onPress={() => router.replace('/home')}
        disabled={loading}
      />

      <Field
        label="Entry token"
        value={token}
        onChangeText={(value) => {
          setToken(value);
          setError('');
        }}
        placeholder="Enter visitor entry token"
      />

      <Button
        title={loading ? 'PLEASE WAIT...' : 'LOOK UP VISITOR'}
        onPress={lookup}
        disabled={loading}
      />

      {error ? (
        <Text style={{ color: '#DC2626', marginTop: 12 }}>
          {error}
        </Text>
      ) : null}

      {message ? (
        <Text style={{ color: '#15803D', marginTop: 12 }}>
          {message}
        </Text>
      ) : null}

      {visitor ? (
        <Card>
          <Text style={{ fontWeight: '900', fontSize: 18 }}>
            {visitor.fullName}
          </Text>

          <Text style={{ marginTop: 5 }}>
            {visitor.phone} · {visitor.purpose}
          </Text>

          <Text style={{ marginTop: 5 }}>
            Expected: {new Date(visitor.expectedAt).toLocaleString()}
          </Text>

          <Text style={{ marginTop: 12, fontWeight: '800' }}>
            HOST INFORMATION
          </Text>

          <Text style={{ marginTop: 5 }}>
            {visitor.residentName} · House {visitor.houseNumber}
          </Text>

          <Text style={{ marginTop: 5 }}>
            Resident phone: {visitor.residentPhone}
          </Text>

          <Text style={{ marginTop: 12, fontWeight: '900' }}>
            VISITOR STATUS: {visitor.status}
          </Text>

          {visitor.status === 'EXPECTED' ? (
            <Button
              title="REQUEST RESIDENT APPROVAL"
              onPress={requestPermission}
              disabled={loading}
            />
          ) : null}

          {visitor.status === 'AWAITING_APPROVAL' ? (
            <Text style={{ marginTop: 12, color: colors.muted }}>
              Approval requested. Please wait for the resident to respond.
              Look up the token again after the resident makes a decision.
            </Text>
          ) : null}

          {visitor.status === 'APPROVED' ? (
            <>
              <Text style={{ marginTop: 12, color: '#15803D' }}>
                Resident approval received. You may now confirm entry.
              </Text>

              <Button
                title={loading ? 'RECORDING ENTRY...' : 'CONFIRM ENTRY'}
                onPress={confirmEntry}
                disabled={loading}
              />
            </>
          ) : null}

          {visitor.status === 'INSIDE' ? (
            <Text style={{ marginTop: 12, color: '#15803D' }}>
              Entry has already been recorded. Visitor is inside the estate.
            </Text>
          ) : null}

          {visitor.status === 'REJECTED' ? (
            <Text style={{ marginTop: 12, color: '#DC2626' }}>
              The resident rejected this visitor's entry.
            </Text>
          ) : null}

          {visitor.status === 'EXPIRED' ||
          visitor.status === 'EXITED' ||
          visitor.status === 'COMPLETED' ? (
            <Text style={{ marginTop: 12 }}>
              This visitor pass is no longer valid for entry.
            </Text>
          ) : null}

          <View style={{ marginTop: 12 }}>
            <Button
              title="Verify another visitor"
              kind="secondary"
              onPress={clearVisitor}
              disabled={loading}
            />
          </View>
        </Card>
      ) : null}

      <Button
        title="Return to Security Dashboard"
        kind="secondary"
        onPress={() => router.replace('/home')}
        disabled={loading}
      />
    </ScrollView>
  );
}
