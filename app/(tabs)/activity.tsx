import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  Text,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import axios from 'axios';

import { Button, Card, Title, s } from '../../components/UI';
import { useApp } from '../../context/AppContext';
import { api } from '../../services/api';
import { Visitor } from '../../types';
import { colors } from '../../constants/colors';

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    return (
      error.response?.data?.message ||
      error.response?.data?.error ||
      error.message ||
      'Unable to load visitor history.'
    );
  }

  return error instanceof Error
    ? error.message
    : 'An unexpected error occurred.';
}

function fmt(value?: string | null) {
  return value ? new Date(value).toLocaleString() : '—';
}

export default function Activity() {
  const { user } = useApp();

  const [visitors, setVisitors] = useState<Visitor[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadHistory = useCallback(async () => {
    if (user?.role !== 'resident') return;

    try {
      setLoading(true);
      setError('');

      const response = await api.get<Visitor[]>('/visitors/mine');

      setVisitors(
        Array.isArray(response.data) ? response.data : [],
      );
    } catch (err) {
      console.error('Visitor history error:', err);
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [user?.role]);

  useFocusEffect(
    useCallback(() => {
      if (user?.role === 'resident') {
        void loadHistory();
      }
    }, [user?.role, loadHistory]),
  );

  if (!user) {
    return (
      <ScrollView style={s.page}>
        <Title>Visitor History</Title>
        <Card>
          <Text style={{ color: colors.muted }}>
            Please sign in to view visitor history.
          </Text>
        </Card>
      </ScrollView>
    );
  }

  if (user.role !== 'resident') {
    return (
      <ScrollView style={s.page}>
        <Title sub="Visitor records">
          Visitor History
        </Title>

        <Card>
          <Text style={{ color: colors.muted, lineHeight: 22 }}>
            This history screen is currently available to resident
            accounts. Use the Security Dashboard for gate activity.
          </Text>
        </Card>
      </ScrollView>
    );
  }

  return (
    <ScrollView
      style={s.page}
      contentContainerStyle={{ paddingBottom: 35 }}
    >
      <Title sub="Visit records retrieved from your estate database">
        Visitor History
      </Title>

      <Button
        title={loading ? 'Refreshing...' : 'Refresh History'}
        kind="secondary"
        onPress={loadHistory}
        disabled={loading}
      />

      {loading ? (
        <ActivityIndicator
          style={{ marginVertical: 20 }}
          color={colors.primary}
        />
      ) : null}

      {error ? (
        <Card>
          <Text style={{ color: '#B91C1C', lineHeight: 21 }}>
            {error}
          </Text>

          <Button
            title="Try again"
            kind="secondary"
            onPress={loadHistory}
          />
        </Card>
      ) : null}

      {!loading && !error && visitors.length === 0 ? (
        <Card>
          <Text style={{ color: colors.muted }}>
            No visitor history is available yet.
          </Text>
        </Card>
      ) : null}

      {visitors.map((visitor) => (
        <Card key={visitor.id}>
          <Text style={{ fontWeight: '900', fontSize: 16 }}>
            {visitor.fullName}
          </Text>

          <Text style={{ color: colors.muted, marginTop: 5 }}>
            {visitor.purpose} · {visitor.status.replaceAll('_', ' ')}
          </Text>

          <Text style={{ marginTop: 5 }}>
            Phone: {visitor.phone}
          </Text>

          <Text style={{ marginTop: 5 }}>
            House: {visitor.houseNumber}
          </Text>

          <Text style={{ marginTop: 8 }}>
            Expected: {fmt(visitor.expectedAt)}
          </Text>

          <Text style={{ marginTop: 5 }}>
            Entry: {fmt(visitor.entryAt)}
          </Text>

          <Text style={{ marginTop: 5 }}>
            Exit: {fmt(visitor.exitAt)}
          </Text>

          {visitor.additionalInfo ? (
            <Text style={{ marginTop: 8, color: colors.muted }}>
              Additional information: {visitor.additionalInfo}
            </Text>
          ) : null}

          {visitor.status === 'AWAITING_APPROVAL' ? (
            <Text style={{ marginTop: 8, color: colors.primary }}>
              Waiting for your approval.
            </Text>
          ) : null}

          {visitor.status === 'APPROVED' ? (
            <Text style={{ marginTop: 8, color: '#15803D' }}>
              Entry approved; awaiting security confirmation.
            </Text>
          ) : null}

          {visitor.status === 'INSIDE' ? (
            <Text style={{ marginTop: 8, color: '#15803D' }}>
              Visitor is currently inside the estate.
            </Text>
          ) : null}

          {visitor.status === 'EXIT_REQUESTED' ? (
            <Text style={{ marginTop: 8, color: colors.primary }}>
              Visitor checkout is awaiting security verification.
            </Text>
          ) : null}

          {visitor.status === 'EXITED' ||
          visitor.status === 'COMPLETED' ? (
            <Text style={{ marginTop: 8, color: '#15803D' }}>
              Visit completed.
            </Text>
          ) : null}

          {visitor.status === 'REJECTED' ? (
            <Text style={{ marginTop: 8, color: '#B91C1C' }}>
              Entry was rejected.
            </Text>
          ) : null}
        </Card>
      ))}
    </ScrollView>
  );
}