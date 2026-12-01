
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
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

type SecurityInsideVisitor = {
  id: string;
  fullName: string;
  phone: string;
  purpose: string;
  entryAt: string | null;
  residentName: string;
  residentPhone: string;
  houseNumber: string;
};

type SecurityPendingVisitor = {
  id: string;
  fullName: string;
  phone: string;
  purpose: string;
  expectedAt: string | null;
  residentName: string;
  residentPhone: string;
  houseNumber: string;
  requestedAt: string | null;
};

type SecurityDashboard = {
  visitorsToday: number;
  currentlyInside: number;
  pendingApprovals: number;
  exitRequests: number;
  inside: SecurityInsideVisitor[];
  pending: SecurityPendingVisitor[];
};

type ExitPass = {
  visitorName: string;
  token: string;
  expiresInSeconds: number;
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

const emptySecurityDashboard: SecurityDashboard = {
  visitorsToday: 0,
  currentlyInside: 0,
  pendingApprovals: 0,
  exitRequests: 0,
  inside: [],
  pending: [],
};

function fmt(value?: string | null) {
  return value ? new Date(value).toLocaleString() : '—';
}

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    return (
      error.response?.data?.message ||
      error.response?.data?.error ||
      error.message ||
      'Unable to complete the request.'
    );
  }

  return error instanceof Error
    ? error.message
    : 'An unexpected error occurred.';
}

export default function Home() {
  const { user } = useApp();

  const [dashboard, setDashboard] =
    useState<AdminDashboard>(emptyDashboard);

  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [dashboardError, setDashboardError] = useState('');

  const [securityDashboard, setSecurityDashboard] =
    useState<SecurityDashboard>(emptySecurityDashboard);

  const [securityLoading, setSecurityLoading] = useState(false);
  const [securityError, setSecurityError] = useState('');

  // Resident dashboard state
  const [residentVisitors, setResidentVisitors] = useState<Visitor[]>([]);
  const [residentLoading, setResidentLoading] = useState(false);
  const [residentError, setResidentError] = useState('');
  const [exitPass, setExitPass] = useState<ExitPass | null>(null);

  // Prevent multiple acknowledgement requests.
  const [acknowledgingVisitorId, setAcknowledgingVisitorId] =
    useState<string | null>(null);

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

  const loadSecurityDashboard = useCallback(async () => {
    if (user?.role !== 'security') return;

    try {
      setSecurityLoading(true);
      setSecurityError('');

      const response = await api.get<SecurityDashboard>(
        '/visitors/gate/dashboard',
      );

      setSecurityDashboard({
        ...emptySecurityDashboard,
        ...response.data,
        inside: response.data.inside || [],
        pending: response.data.pending || [],
      });
    } catch (error) {
      console.error('Security dashboard error:', error);
      setSecurityError(getErrorMessage(error));
    } finally {
      setSecurityLoading(false);
    }
  }, [user?.role]);

  const loadResidentVisitors = useCallback(async () => {
    if (user?.role !== 'resident') return;

    try {
      setResidentLoading(true);
      setResidentError('');

      const response = await api.get<Visitor[]>('/visitors/mine');

      setResidentVisitors(
        Array.isArray(response.data) ? response.data : [],
      );
    } catch (error) {
      console.error('Resident visitors error:', error);
      setResidentError(getErrorMessage(error));
    } finally {
      setResidentLoading(false);
    }
  }, [user?.role]);

  // Resident requests visitor checkout.
  const requestCheckout = async (visitor: Visitor) => {
    try {
      setResidentError('');

      const response = await api.post<{
        exitToken: string;
        expiresInSeconds: number;
      }>(`/visitors/${visitor.id}/checkout`);

      setExitPass({
        visitorName: visitor.fullName,
        token: response.data.exitToken,
        expiresInSeconds: response.data.expiresInSeconds,
      });

      await loadResidentVisitors();
    } catch (error) {
      console.error('Visitor checkout request error:', error);
      setResidentError(getErrorMessage(error));
    }
  };

  // Resident acknowledges that security has confirmed departure.
  const acknowledgeDeparture = async (visitor: Visitor) => {
    // Only EXITED visitors can be acknowledged.
    // Prevent another acknowledgement while any acknowledgement is running.
    if (
      visitor.status !== 'EXITED' ||
      acknowledgingVisitorId !== null
    ) {
      return;
    }

    try {
      setAcknowledgingVisitorId(visitor.id);
      setResidentError('');

      const response = await api.post<{
        ok: boolean;
        status: 'COMPLETED';
      }>(`/visitors/${visitor.id}/acknowledge`);

      if (response.data.status !== 'COMPLETED') {
        throw new Error(
          'The server did not confirm visit completion.',
        );
      }

      // Update the visitor immediately after server confirmation.
      setResidentVisitors((current) =>
        current.map((item) =>
          item.id === visitor.id
            ? { ...item, status: 'COMPLETED' }
            : item,
        ),
      );

      setExitPass(null);

      // Reload the authoritative status from the database.
      await loadResidentVisitors();
    } catch (error) {
      console.error('Visitor acknowledgement error:', error);

      // Refresh from the database in case the update succeeded
      // but the response was interrupted.
      await loadResidentVisitors();

      setResidentError(getErrorMessage(error));
    } finally {
      setAcknowledgingVisitorId(null);
    }
  };

  // Resident approves or rejects visitor entry.
  const decideVisitor = async (
    visitor: Visitor,
    decision: 'ACCEPTED' | 'REJECTED',
  ) => {
    try {
      setResidentError('');

      await api.post(`/visitors/${visitor.id}/decision`, {
        decision,
      });

      await loadResidentVisitors();
    } catch (error) {
      console.error('Visitor approval decision error:', error);
      setResidentError(getErrorMessage(error));
    }
  };

  useEffect(() => {
    if (user?.role === 'admin') {
      void loadAdminDashboard();
    }
  }, [user?.role, loadAdminDashboard]);

  useEffect(() => {
    if (user?.role === 'security') {
      void loadSecurityDashboard();
    }
  }, [user?.role, loadSecurityDashboard]);

  // Reload resident records whenever the resident dashboard is opened.
  useFocusEffect(
    useCallback(() => {
      if (user?.role === 'resident') {
        void loadResidentVisitors();
      }
    }, [user?.role, loadResidentVisitors]),
  );

  if (!user) {
    return (
      <View style={s.page}>
        <Text>Please sign in.</Text>
      </View>
    );
  }

  const residentInside = residentVisitors.filter(
    (visitor) => visitor.status === 'INSIDE',
  );

  const residentPending = residentVisitors.filter(
    (visitor) => visitor.status === 'AWAITING_APPROVAL',
  );

  const expected = residentVisitors.filter(
    (visitor) => visitor.status === 'EXPECTED',
  );

  // A visit is completed only after resident acknowledgement.
  const completed = residentVisitors.filter(
    (visitor) => visitor.status === 'COMPLETED',
  );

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
          <Title sub="Your visitor records and approvals">
            Resident operations
          </Title>

          <Button
            title={residentLoading ? 'Refreshing...' : 'Refresh Visitors'}
            onPress={loadResidentVisitors}
            kind="secondary"
            disabled={
              residentLoading ||
              acknowledgingVisitorId !== null
            }
          />

          {residentLoading ? (
            <ActivityIndicator
              style={{ marginVertical: 20 }}
              color={colors.primary}
            />
          ) : null}

          {residentError ? (
            <Card>
              <Text style={{ color: '#B91C1C', lineHeight: 21 }}>
                {residentError}
              </Text>

              <Button
                title="Try again"
                onPress={loadResidentVisitors}
                kind="secondary"
                disabled={residentLoading}
              />
            </Card>
          ) : null}

          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              gap: 10,
            }}
          >
            <Stat
              label="Total visitors"
              value={residentVisitors.length}
            />

            <Stat label="Expected" value={expected.length} />

            <Stat
              label="Currently visiting"
              value={residentInside.length}
            />

            <Stat
              label="Pending approvals"
              value={residentPending.length}
            />

            <Stat
              label="Completed visits"
              value={completed.length}
            />
          </View>

          <Button
            title="＋ Register new visitor"
            onPress={() => router.push('/register-visitor')}
          />

          {/* One-time exit pass */}
          {exitPass ? (
            <Card>
              <Text style={{ fontWeight: '900', fontSize: 17 }}>
                Visitor exit pass
              </Text>

              <Text style={{ color: colors.muted, marginTop: 6 }}>
                Show this pass to the security officer for{' '}
                {exitPass.visitorName}.
              </Text>

              <Text
                selectable
                style={{
                  fontWeight: '900',
                  fontSize: 18,
                  letterSpacing: 1,
                  marginTop: 14,
                  padding: 12,
                  backgroundColor: '#F3E8FF',
                  borderRadius: 8,
                  color: colors.primary,
                }}
              >
                {exitPass.token}
              </Text>

              <Text style={{ color: colors.muted, marginTop: 8 }}>
                This pass expires in approximately{' '}
                {Math.ceil(exitPass.expiresInSeconds / 60)} minutes.
              </Text>

              <Text style={{ color: colors.muted, marginTop: 5 }}>
                Keep this token available for the security officer.
                It is displayed here only after the checkout request.
              </Text>
            </Card>
          ) : null}

          <Title sub="Visitors registered under your resident account">
            My visitors
          </Title>

          {!residentLoading && residentVisitors.length === 0 ? (
            <Card>
              <Text style={{ color: colors.muted }}>
                You have no visitor records yet. Register a visitor
                to get started.
              </Text>
            </Card>
          ) : null}

          {residentVisitors.map((visitor) => (
            <Card key={visitor.id}>
              <Text style={{ fontWeight: '800', fontSize: 16 }}>
                {visitor.fullName}
              </Text>

              <Text style={{ color: colors.muted, marginTop: 5 }}>
                {visitor.phone}
              </Text>

              <Text style={{ marginTop: 5 }}>
                Purpose: {visitor.purpose}
              </Text>

              <Text style={{ marginTop: 5 }}>
                House: {visitor.houseNumber}
              </Text>

              <Text style={{ marginTop: 5 }}>
                Expected: {fmt(visitor.expectedAt)}
              </Text>

              <Text
                style={{
                  marginTop: 8,
                  fontWeight: '800',
                  color:
                    visitor.status === 'REJECTED'
                      ? '#B91C1C'
                      : visitor.status === 'APPROVED' ||
                          visitor.status === 'INSIDE' ||
                          visitor.status === 'COMPLETED'
                        ? '#15803D'
                        : colors.primary,
                }}
              >
                Status: {visitor.status.replaceAll('_', ' ')}
              </Text>

              {visitor.status === 'AWAITING_APPROVAL' ? (
                <>
                  <Text style={{ color: colors.muted, marginTop: 8 }}>
                    Security has requested your permission for this
                    visitor to enter.
                  </Text>

                  <Button
                    title="Approve visitor"
                    onPress={() =>
                      decideVisitor(visitor, 'ACCEPTED')
                    }
                  />

                  <Button
                    title="Reject visitor"
                    kind="danger"
                    onPress={() =>
                      decideVisitor(visitor, 'REJECTED')
                    }
                  />
                </>
              ) : null}

              {visitor.status === 'APPROVED' ? (
                <Text style={{ color: colors.muted, marginTop: 8 }}>
                  Entry approved. The visitor is waiting for security
                  to confirm entry.
                </Text>
              ) : null}

              {visitor.status === 'INSIDE' ? (
                <>
                  <Text style={{ color: colors.muted, marginTop: 8 }}>
                    This visitor is currently inside the estate.
                  </Text>

                  <Button
                    title="Request visitor checkout"
                    onPress={() => requestCheckout(visitor)}
                  />
                </>
              ) : null}

              {visitor.status === 'EXIT_REQUESTED' ? (
                <Text style={{ color: colors.muted, marginTop: 8 }}>
                  Checkout has been requested. The security officer
                  must verify the exit pass and confirm departure.
                </Text>
              ) : null}

              {visitor.status === 'EXITED' ? (
                <>
                  <Text style={{ color: colors.muted, marginTop: 8 }}>
                    Security has confirmed this visitor's departure.
                    Please acknowledge the departure to complete the visit.
                  </Text>

                  <Button
                    title={
                      acknowledgingVisitorId === visitor.id
                        ? 'ACKNOWLEDGING...'
                        : 'Acknowledge departure'
                    }
                    kind="secondary"
                    onPress={() => acknowledgeDeparture(visitor)}
                    disabled={
                      acknowledgingVisitorId !== null ||
                      residentLoading
                    }
                  />
                </>
              ) : null}

              {visitor.status === 'COMPLETED' ? (
                <Text style={{ color: '#15803D', marginTop: 8 }}>
                  This visit has been completed and acknowledged.
                </Text>
              ) : null}

              {visitor.status === 'REJECTED' ? (
                <Text style={{ color: '#B91C1C', marginTop: 8 }}>
                  Entry was rejected.
                </Text>
              ) : null}
            </Card>
          ))}
        </>
      ) : null}

      {/* SECURITY DASHBOARD */}
      {user.role === 'security' ? (
        <>
          <Title sub="Live gate activity from your estate database">
            Security operations
          </Title>

          <Button
            title={
              securityLoading
                ? 'Refreshing...'
                : 'Refresh Security Dashboard'
            }
            onPress={loadSecurityDashboard}
            kind="secondary"
            disabled={securityLoading}
          />

          {securityLoading ? (
            <ActivityIndicator
              style={{ marginVertical: 20 }}
              color={colors.primary}
            />
          ) : null}

          {securityError ? (
            <Card>
              <Text style={{ color: '#B91C1C', lineHeight: 21 }}>
                {securityError}
              </Text>

              <Text style={{ color: colors.muted, marginTop: 8 }}>
                Confirm that the backend is running and your security
                account is active.
              </Text>

              <Button
                title="Try again"
                onPress={loadSecurityDashboard}
                kind="secondary"
              />
            </Card>
          ) : null}

          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              gap: 10,
            }}
          >
            <Stat
              label="Visitors today"
              value={securityDashboard.visitorsToday}
            />

            <Stat
              label="Awaiting approval"
              value={securityDashboard.pendingApprovals}
            />

            <Stat
              label="Currently inside"
              value={securityDashboard.currentlyInside}
            />

            <Stat
              label="Exit requests"
              value={securityDashboard.exitRequests}
            />
          </View>

          <Button
            title="Verify entry pass"
            onPress={() => router.push('/verify-entry')}
          />

          <Button
            title="Verify exit pass"
            onPress={() => router.push('/verify-exit')}
            kind="secondary"
          />

          <Title sub="Visitors whose entry has been confirmed">
            Currently inside estate
          </Title>

          {securityDashboard.inside.length === 0 ? (
            <Card>
              <Text style={{ color: colors.muted }}>
                No visitors are currently inside.
              </Text>
            </Card>
          ) : null}

          {securityDashboard.inside.map((visitor) => (
            <Card key={visitor.id}>
              <Text style={{ fontWeight: '800', fontSize: 16 }}>
                {visitor.fullName}
              </Text>

              <Text style={{ color: colors.muted, marginTop: 5 }}>
                {visitor.phone} · House {visitor.houseNumber}
              </Text>

              <Text style={{ marginTop: 5 }}>
                Purpose: {visitor.purpose}
              </Text>

              <Text style={{ marginTop: 5 }}>
                Host: {visitor.residentName} ({visitor.residentPhone})
              </Text>

              <Text style={{ marginTop: 5 }}>
                Entered: {fmt(visitor.entryAt)}
              </Text>
            </Card>
          ))}

          <Title sub="Visitors waiting for the resident to approve entry">
            Awaiting resident approval
          </Title>

          {securityDashboard.pending.length === 0 ? (
            <Card>
              <Text style={{ color: colors.muted }}>
                No pending approvals.
              </Text>
            </Card>
          ) : null}

          {securityDashboard.pending.map((visitor) => (
            <Card key={visitor.id}>
              <Text style={{ fontWeight: '800', fontSize: 16 }}>
                {visitor.fullName}
              </Text>

              <Text style={{ color: colors.muted, marginTop: 5 }}>
                {visitor.phone} · House {visitor.houseNumber}
              </Text>

              <Text style={{ marginTop: 5 }}>
                Host: {visitor.residentName} ({visitor.residentPhone})
              </Text>

              <Text style={{ marginTop: 5 }}>
                Purpose: {visitor.purpose}
              </Text>

              <Text style={{ marginTop: 5 }}>
                Expected: {fmt(visitor.expectedAt)}
              </Text>

              <Text style={{ color: colors.muted, marginTop: 5 }}>
                Approval requested: {fmt(visitor.requestedAt)}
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
            disabled={dashboardLoading}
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

              <Button
                title="Try again"
                onPress={loadAdminDashboard}
                kind="secondary"
              />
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

          <Card>
            <Text style={{ fontWeight: '800', fontSize: 16 }}>
              Resident management
            </Text>

            <Text style={{ color: colors.muted, marginTop: 5 }}>
              Create resident accounts, assign residents to houses,
              view resident details, and manage account access.
            </Text>

            <Button
              title="Manage residents"
              onPress={() => router.push('/residents')}
            />
          </Card>

          <Card>
            <Text style={{ fontWeight: '800', fontSize: 16 }}>
              Security staff management
            </Text>

            <Text style={{ color: colors.muted, marginTop: 5 }}>
              Create security accounts, assign unique staff IDs,
              and manage officer access.
            </Text>

            <Button
              title="Manage security officers"
              onPress={() => router.push('/security')}
            />
          </Card>

          {[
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
