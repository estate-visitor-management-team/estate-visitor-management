
import { useState } from 'react';
import { ScrollView, Text } from 'react-native';

import { Button, Card, Field, Title, s } from '../components/UI';
import { api } from '../services/api';

type ExitVisitor = {
  id: string;
  fullName: string;
  phone: string;
  purpose: string;
  status: string;
  residentName: string;
  residentPhone: string;
  houseNumber: string;
  entryAt?: string | null;
};

export default function VerifyExit() {
  const [token, setToken] = useState('');
  const [visitor, setVisitor] = useState<ExitVisitor | null>(null);
  const [called, setCalled] = useState(false);
  const [callOutcome, setCallOutcome] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function lookup() {
    if (!token.trim()) {
      setError('Enter the visitor exit token.');
      return;
    }

    setLoading(true);
    setError('');
    setMessage('');
    setVisitor(null);
    setCalled(false);
    setCallOutcome('');

    try {
      const response = await api.post<ExitVisitor>(
        '/visitors/gate/exit/lookup',
        { token: token.trim() },
      );

      setVisitor(response.data);
    } catch (err: any) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          'Unable to verify this exit token.',
      );
    } finally {
      setLoading(false);
    }
  }

  async function confirmExit() {
    if (!visitor || visitor.status !== 'EXIT_REQUESTED') {
      setError('This visitor does not have a pending exit request.');
      return;
    }

    if (!called) {
      setError('Call the resident before confirming the visitor exit.');
      return;
    }

    if (callOutcome.trim().length < 2) {
      setError('Enter the outcome of the resident phone call.');
      return;
    }

    setLoading(true);
    setError('');
    setMessage('');

    try {
      await api.post(
        `/visitors/gate/${visitor.id}/confirm-exit`,
        {
          residentPhoneCalled: true,
          callOutcome: callOutcome.trim(),
        },
      );

      setVisitor({
        ...visitor,
        status: 'EXITED',
      });

      setMessage('Visitor exit successfully recorded.');
    } catch (err: any) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          'Could not confirm visitor exit.',
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <ScrollView style={s.page}>
      <Title sub="Verify the one-time exit credential and contact the resident">
        Verify Visitor Exit
      </Title>

      <Field
        label="Exit token"
        value={token}
        onChangeText={setToken}
        placeholder="Enter visitor exit token"
      />

      <Button
        title={loading ? 'PLEASE WAIT...' : 'LOOK UP EXIT PASS'}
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

          <Text>{visitor.phone} · {visitor.purpose}</Text>

          <Text>
            Entry time:{' '}
            {visitor.entryAt
              ? new Date(visitor.entryAt).toLocaleString()
              : '—'}
          </Text>

          <Text style={{ marginTop: 12, fontWeight: '800' }}>
            HOST INFORMATION
          </Text>

          <Text>
            {visitor.residentName} · House {visitor.houseNumber}
          </Text>

          <Text>Resident phone: {visitor.residentPhone}</Text>

          <Text style={{ marginTop: 12, fontWeight: '900' }}>
            STATUS: {visitor.status}
          </Text>

          {visitor.status === 'EXIT_REQUESTED' ? (
            <>
              <Button
                title={
                  called
                    ? 'RESIDENT CALL CONFIRMED'
                    : 'I HAVE CALLED THE RESIDENT'
                }
                kind="secondary"
                onPress={() => {
                  setCalled(true);
                  setError('');
                }}
                disabled={loading || called}
              />

              {called ? (
                <>
                  <Field
                    label="Resident call outcome"
                    value={callOutcome}
                    onChangeText={setCallOutcome}
                    placeholder="Describe the call outcome"
                  />

                  <Button
                    title="CONFIRM VISITOR SIGN-OUT"
                    onPress={confirmExit}
                    disabled={loading}
                  />
                </>
              ) : null}
            </>
          ) : null}

          {visitor.status === 'EXITED' ||
          visitor.status === 'COMPLETED' ? (
            <Text style={{ marginTop: 12 }}>
              This visitor's exit has already been recorded.
            </Text>
          ) : null}
        </Card>
      ) : null}
    </ScrollView>
  );
}
