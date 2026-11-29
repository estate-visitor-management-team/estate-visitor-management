
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import axios from 'axios';

import { Button, Card, Stat, Title, s } from '../../components/UI';
import { useApp } from '../../context/AppContext';
import { Visitor } from '../../types';
import { api } from '../../services/api';
import { colors } from '../../constants/colors';

type AdminDashboard = {
  houses: number;
  residents: number;
  securityOfficers: number;
  visitorsToday: number;
  currentlyInside: number;
  pendingApprovals: number;
  visitorsExitedToday: number;
};

const emptyDashboard: AdminDashboard = {
  houses: 0,
  residents: 0,
  securityOfficers: 0,
  visitorsToday: 0,
  currentlyInside: 0,
  pendingApprovals: 0,
  visitorsExitedToday: 0,
};

function fmt(value?: string) {
  return value ? new Date(value).toLocaleString() : '—';
}

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    return (
      error.response?.data?.message ||
      error.response?.data?.error ||
      error.message ||
      'Unable to load dashboard.'
    );
  }

  return error instanceof Error
    ? error.message
    : 'An unexpected error occurred.';
}

export default function Home() {
  const { user, visitors, updateVisitor } = useApp();

  const [dashboard, setDashboard] =
    useState<AdminDashboard>(emptyDashboard);

  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [dashboardError, setDashboardError] = useState('');

  const loadAdminDashboard = useCallback(async () => {
    if (user?.role !== 'admin') return;

    try {
      setDashboardLoading(true);
      setDashboardError('');

      const response = await api.get<AdminDashboard>(
        '/admin/dashboard',
      );

      setDashboard(response.data);
    } catch (error) {
      console.error('Admin dashboard error:', error);
      setDashboardError(getErrorMessage(error));
    } finally {
      setDashboardLoading(false);
    }
  }, [user?.role]);

  useEffect(() => {
    if (user?.role === 'admin') {
      loadAdminDashboard();
    }
  }, [user?.role, loadAdminDashboard]);

  if (!user) {
    return (
      <View style={s.page}>
        <Text>Please sign in.</Text>
      </View>
    );
  }

  const mine =
    user.role === 'resident'
      ? visitors.filter((v) => v.residentPhone === user.phone)
      : visitors;

  const inside = mine.filter((v) => v.status === 'INSIDE');

  const pending = mine.filter(
    (v) => v.status === 'AWAITING_APPROVAL',
  );

  const expected = mine.filter(
    (v) => v.status === 'EXPECTED',
  );

  const completed = mine.filter((v) =>
    ['EXITED', 'COMPLETED'].includes(v.status),
  );

  const makeCheckout = (visitor: Visitor) => {
    const token =
      'EV-EXIT-' +
      Math.random().toString(36).slice(2, 8).toUpperCase();

    updateVisitor(visitor.id, {
      status: 'EXIT_REQUESTED',
      exitToken: token,
    });

    Alert.alert(
      'Exit pass generated',
      `Share this one-time demo exit token with the visitor:\n\n${token}`,
    );
  };

  return (
    <ScrollView
      style={s.page}
      contentContainerStyle={{ paddingBottom: 35 }}
    >
      <Title sub={`${user.name} · ${user.role.toUpperCase()}`}>
        {user.role === 'resident'
          ? 'Resident Dashboard'
          : user.role === 'security'
            ? 'Gate Security Dashboard'
            : 'Estate Management Dashboard'}
      </Title>

      {/* RESIDENT DASHBOARD */}
      {user.role === 'resident' ? (
        <>
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              gap: 10,
            }}
          >
            <Stat label="Today's visitors" value={mine.length} />
            <Stat label="Expected" value={expected.length} />
            <Stat label="Currently visiting" value={inside.length} />
            <Stat label="Pending approvals" value={pending.length} />
            <Stat label="Completed visits" value={completed.length} />
          </View>

          <Button
            title="＋ Register new visitor"
            onPress={() => router.push('/register-visitor')}
          />

          <Title sub="Visitors linked to your house">
            My active visitors
          </Title>

          {mine.length === 0 ? (
            <Card>
              <Text style={{ color: colors.muted }}>
                You have no visitor records yet.
              </Text>
            </Card>
          ) : null}

          {mine.map((visitor) => (
            <Card key={visitor.id}>
              <Text style={{ fontWeight: '800', fontSize: 16 }}>
                {visitor.fullName}
              </Text>

              <Text style={{ color: colors.muted, marginTop: 4 }}>
                {visitor.purpose} · {visitor.status.replaceAll('_', ' ')}
              </Text>

              <Text style={{ marginTop: 5 }}>
                Entry token: {visitor.entryToken}
              </Text>

              {visitor.status === 'INSIDE' ? (
                <Button
                  title="Request visitor checkout"
                  onPress={() => makeCheckout(visitor)}
                />
              ) : null}

              {visitor.status === 'EXITED' ? (
                <Button
                  title="DONE · Acknowledge departure"
                  kind="secondary"
                  onPress={() => {
                    updateVisitor(visitor.id, {
                      status: 'COMPLETED',
                      residentAcknowledged: true,
                    });

                    Alert.alert(
                      'Acknowledged',
                      'Visit moved to completed history.',
                    );
                  }}
                />
              ) : null}
            </Card>
          ))}
        </>
      ) : null}

      {/* SECURITY DASHBOARD */}
      {user.role === 'security' ? (
        <>
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              gap: 10,
            }}
          >
            <Stat label="Today's visitors" value={mine.length} />
            <Stat label="Awaiting approval" value={pending.length} />
            <Stat label="Currently inside" value={inside.length} />

            <Stat
              label="Exit requests"
              value={
                mine.filter((v) => v.status === 'EXIT_REQUESTED').length
              }
            />
          </View>

          <Button
            title="Verify entry token"
            onPress={() => router.push('/verify-entry')}
          />

          <Button
            title="Verify exit token"
            onPress={() => router.push('/verify-exit')}
            kind="secondary"
          />

          <Title sub="Live gate register">
            Currently inside estate
          </Title>

          {inside.length === 0 ? (
            <Card>
              <Text style={{ color: colors.muted }}>
                No visitors are currently inside.
              </Text>
            </Card>
          ) : null}

          {inside.map((visitor) => (
            <Card key={visitor.id}>
              <Text style={{ fontWeight: '800' }}>
                {visitor.fullName}
              </Text>

              <Text>
                {visitor.phone} · House {visitor.houseNumber}
              </Text>

              <Text>
                Host: {visitor.residentName} ({visitor.residentPhone})
              </Text>

              <Text>Entered: {fmt(visitor.entryAt)}</Text>
            </Card>
          ))}

          <Title>Awaiting resident approval</Title>

          {pending.length === 0 ? (
            <Card>
              <Text style={{ color: colors.muted }}>
                No pending approvals.
              </Text>
            </Card>
          ) : null}

          {pending.map((visitor) => (
            <Card key={visitor.id}>
              <Text style={{ fontWeight: '800' }}>
                {visitor.fullName}
              </Text>

              <Text>
                {visitor.phone} · {visitor.residentName} ·{' '}
                {visitor.houseNumber}
              </Text>

              <Text style={{ color: colors.muted, marginTop: 5 }}>
                Awaiting resident approval.
              </Text>
            </Card>
          ))}
        </>
      ) : null}

      {/* ADMIN DASHBOARD */}
      {user.role === 'admin' ? (
        <>
          <Title sub="Live figures from your estate database">
            Estate Overview
          </Title>

          <Button
            title={dashboardLoading ? 'Refreshing...' : 'Refresh Dashboard'}
            onPress={loadAdminDashboard}
            kind="secondary"
          />

          {dashboardLoading ? (
            <ActivityIndicator
              style={{ marginVertical: 20 }}
              color={colors.primary}
            />
          ) : null}

          {dashboardError ? (
            <Card>
              <Text style={{ color: '#B91C1C', lineHeight: 21 }}>
                {dashboardError}
              </Text>

              <Text style={{ color: colors.muted, marginTop: 8 }}>
                Check that the backend is running and your administrator
                session is valid.
              </Text>
            </Card>
          ) : null}

          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              gap: 10,
            }}
          >
            <Stat label="Total houses" value={dashboard.houses} />
            <Stat label="Residents" value={dashboard.residents} />
            <Stat
              label="Security officers"
              value={dashboard.securityOfficers}
            />
            <Stat
              label="Visitors today"
              value={dashboard.visitorsToday}
            />
            <Stat
              label="Currently inside"
              value={dashboard.currentlyInside}
            />
            <Stat
              label="Pending approvals"
              value={dashboard.pendingApprovals}
            />
            <Stat
              label="Visitors exited today"
              value={dashboard.visitorsExitedToday}
            />
          </View>

          <Title sub="Administrative control centre">
            Estate operations
          </Title>

          <Card>
            <Text style={{ fontWeight: '800', fontSize: 16 }}>
              House / unit management
            </Text>

            <Text style={{ color: colors.muted, marginTop: 5 }}>
              Create houses, edit house details, view inactive houses,
              and manage house availability.
            </Text>

            <Button
              title="Manage houses"
              onPress={() => router.push('/houses')}
            />
          </Card>

          {[
            'Resident management',
            'Security staff management',
            'Visitor register',
            'Reports and analytics',
            'Audit trail',
            'Estate settings',
          ].map((item) => (
            <Card key={item}>
              <Text style={{ fontWeight: '800' }}>
                {item}
              </Text>

              <Text
                style={{
                  color: colors.muted,
                  marginTop: 4,
                }}
              >
                This administration module has not yet been connected
                to its management screen.
              </Text>
            </Card>
          ))}
        </>
      ) : null}
    </ScrollView>
  );
}
