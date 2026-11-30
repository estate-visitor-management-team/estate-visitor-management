import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  Text,
  View,
} from 'react-native';
import axios from 'axios';

import { api } from '../services/api';
import { AdminUser } from '../types';
import { Button, Card, Field, Stat, Title, s } from '../components/UI';
import { colors } from '../constants/colors';

type SecurityForm = {
  fullName: string;
  username: string;
  phone: string;
  staffId: string;
};

type CreatedCredentials = {
  fullName: string;
  username: string;
  staffId: string;
  temporaryPassword: string;
};

const emptyForm: SecurityForm = {
  fullName: '',
  username: '',
  phone: '',
  staffId: '',
};

function errorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    return (
      error.response?.data?.error ||
      error.response?.data?.message ||
      error.message
    );
  }

  return error instanceof Error
    ? error.message
    : 'An unexpected error occurred.';
}

export default function SecurityManagement() {
  const [officers, setOfficers] = useState<AdminUser[]>([]);
  const [form, setForm] = useState<SecurityForm>(emptyForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [changingStatus, setChangingStatus] = useState(false);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [success, setSuccess] = useState('');

  const [createdCredentials, setCreatedCredentials] =
    useState<CreatedCredentials | null>(null);

  const [selectedOfficer, setSelectedOfficer] =
    useState<AdminUser | null>(null);

  const loadOfficers = useCallback(async () => {
    try {
      setLoading(true);
      setError('');

      const response = await api.get<AdminUser[]>('/admin/users');

      setOfficers(
        response.data.filter((user) => user.role === 'SECURITY'),
      );
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOfficers();
  }, [loadOfficers]);

  const updateForm = (key: keyof SecurityForm, value: string) => {
    setForm((current) => ({
      ...current,
      [key]: value,
    }));
  };

  const createOfficer = async () => {
    setFormError('');
    setSuccess('');

    if (
      !form.fullName.trim() ||
      !form.username.trim() ||
      !form.phone.trim() ||
      !form.staffId.trim()
    ) {
      setFormError('Complete all fields before creating the account.');
      return;
    }

    try {
      setSaving(true);

      const response = await api.post('/admin/users', {
        role: 'SECURITY',
        fullName: form.fullName.trim(),
        username: form.username.trim().toLowerCase(),
        phone: form.phone.trim(),
        staffId: form.staffId.trim().toUpperCase(),
      });

      const created = response.data;

      if (!created?.temporaryPassword) {
        throw new Error(
          'The account was created, but the server did not return its temporary password. Contact your system administrator before closing this screen.',
        );
      }

      setCreatedCredentials({
        fullName: created.fullName || form.fullName.trim(),
        username: created.username || form.username.trim().toLowerCase(),
        staffId: created.staffId || form.staffId.trim().toUpperCase(),
        temporaryPassword: created.temporaryPassword,
      });

      setForm(emptyForm);
      await loadOfficers();
    } catch (e) {
      setFormError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const changeStatus = async () => {
    if (!selectedOfficer) return;

    const officer = selectedOfficer;
    const nextActive = !officer.active;

    try {
      setChangingStatus(true);
      setError('');

      await api.patch(`/admin/users/${officer.id}/status`, {
        active: nextActive,
      });

      setSelectedOfficer(null);
      setSuccess(
        `${officer.fullName}'s account has been ${
          nextActive ? 'activated' : 'deactivated'
        }.`,
      );

      await loadOfficers();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setChangingStatus(false);
    }
  };

  const activeCount = officers.filter((o) => o.active).length;
  const inactiveCount = officers.length - activeCount;

  return (
    <ScrollView
      style={s.page}
      contentContainerStyle={{ paddingBottom: 40 }}
    >
      <Title sub="Create accounts and control security staff access">
        Security Management
      </Title>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <Stat label="Total officers" value={officers.length} />
        <Stat label="Active officers" value={activeCount} />
        <Stat label="Inactive officers" value={inactiveCount} />
      </View>

      <Title sub="Every officer must have a unique staff ID">
        Create security account
      </Title>

      <Card>
        <Field
          label="Full name"
          value={form.fullName}
          onChangeText={(v) => updateForm('fullName', v)}
          placeholder="Officer's full name"
        />

        <Field
          label="Username"
          value={form.username}
          onChangeText={(v) => updateForm('username', v)}
          placeholder="e.g. officer.john"
          autoCapitalize="none"
        />

        <Field
          label="Phone number"
          value={form.phone}
          onChangeText={(v) => updateForm('phone', v)}
          placeholder="Officer's phone number"
          keyboardType="phone-pad"
        />

        <Field
          label="Staff ID"
          value={form.staffId}
          onChangeText={(v) => updateForm('staffId', v.toUpperCase())}
          placeholder="e.g. SEC-001"
          autoCapitalize="characters"
        />

        <Text style={{ color: colors.muted, marginBottom: 12, lineHeight: 20 }}>
          The system automatically generates a secure temporary password.
          The officer must change it immediately after their first sign-in.
        </Text>

        {formError ? (
          <Text style={{ color: '#B91C1C', marginBottom: 12, lineHeight: 20 }}>
            {formError}
          </Text>
        ) : null}

        <Button
          title={saving ? 'Creating account...' : 'Create security account'}
          onPress={createOfficer}
          disabled={saving}
        />
      </Card>

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <Title sub="Accounts belonging to this estate">
          Security officers
        </Title>

        <Button
          title="Refresh"
          kind="secondary"
          onPress={loadOfficers}
        />
      </View>

      {success ? (
        <Card>
          <Text style={{ color: '#15803D', lineHeight: 21 }}>
            {success}
          </Text>
        </Card>
      ) : null}

      {loading ? (
        <ActivityIndicator
          color={colors.primary}
          style={{ marginVertical: 20 }}
        />
      ) : null}

      {error ? (
        <Card>
          <Text style={{ color: '#B91C1C' }}>{error}</Text>
        </Card>
      ) : null}

      {!loading && officers.length === 0 ? (
        <Card>
          <Text style={{ fontWeight: '700' }}>
            No security officers yet
          </Text>
          <Text style={{ color: colors.muted, marginTop: 5 }}>
            Create the first security account using the form above.
          </Text>
        </Card>
      ) : null}

      {officers.map((officer) => (
        <Card key={officer.id}>
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              gap: 10,
            }}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 16, fontWeight: '800' }}>
                {officer.fullName}
              </Text>

              <Text style={{ color: colors.muted, marginTop: 5 }}>
                Username: {officer.username}
              </Text>

              <Text style={{ color: colors.muted, marginTop: 3 }}>
                Staff ID: {officer.staffId || 'Missing'}
              </Text>

              <Text style={{ color: colors.muted, marginTop: 3 }}>
                Phone: {officer.phone}
              </Text>
            </View>

            <View
              style={{
                alignSelf: 'flex-start',
                backgroundColor: officer.active ? '#DCFCE7' : '#FEE2E2',
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: 20,
              }}
            >
              <Text
                style={{
                  color: officer.active ? '#166534' : '#991B1B',
                  fontWeight: '700',
                  fontSize: 12,
                }}
              >
                {officer.active ? 'ACTIVE' : 'INACTIVE'}
              </Text>
            </View>
          </View>

          {officer.mustChangePassword ? (
            <Text style={{ color: '#92400E', marginTop: 10 }}>
              Password change required at next sign-in
            </Text>
          ) : null}

          <Button
            title={officer.active ? 'Deactivate account' : 'Activate account'}
            kind={officer.active ? 'danger' : 'secondary'}
            onPress={() => setSelectedOfficer(officer)}
          />
        </Card>
      ))}

      {/* GENERATED CREDENTIALS */}
      <Modal
        visible={createdCredentials !== null}
        animationType="fade"
        transparent
        onRequestClose={() => setCreatedCredentials(null)}
      >
        <View style={modalBackdrop}>
          <View style={modalCard}>
            <Text style={{ fontSize: 20, fontWeight: '800' }}>
              Security account created
            </Text>

            <Text style={{ color: colors.muted, marginTop: 8, lineHeight: 21 }}>
              Give these sign-in details securely to the officer. This
              temporary password will not be displayed again.
            </Text>

            <Text style={fieldLabel}>Officer</Text>
            <Text selectable style={credentialValue}>
              {createdCredentials?.fullName}
            </Text>

            <Text style={fieldLabel}>Username</Text>
            <Text selectable style={credentialValue}>
              {createdCredentials?.username}
            </Text>

            <Text style={fieldLabel}>Staff ID</Text>
            <Text selectable style={credentialValue}>
              {createdCredentials?.staffId}
            </Text>

            <Text style={fieldLabel}>Temporary password</Text>
            <Text selectable style={credentialValue}>
              {createdCredentials?.temporaryPassword}
            </Text>

            <Text style={{ color: '#92400E', marginTop: 12, lineHeight: 20 }}>
              The officer must change this password immediately after
              their first successful sign-in.
            </Text>

            <View style={{ marginTop: 18 }}>
              <Button
                title="I have saved the credentials"
                onPress={() => setCreatedCredentials(null)}
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* ACTIVATE / DEACTIVATE CONFIRMATION */}
      <Modal
        visible={selectedOfficer !== null}
        animationType="fade"
        transparent
        onRequestClose={() => {
          if (!changingStatus) setSelectedOfficer(null);
        }}
      >
        <View style={modalBackdrop}>
          <View style={modalCard}>
            <Text style={{ fontSize: 18, fontWeight: '800' }}>
              {selectedOfficer?.active
                ? 'Deactivate officer account?'
                : 'Activate officer account?'}
            </Text>

            <Text style={{ color: colors.muted, marginTop: 10, lineHeight: 21 }}>
              {selectedOfficer?.active
                ? `This will prevent ${selectedOfficer?.fullName} from signing in until the account is activated again.`
                : `This will restore sign-in access for ${selectedOfficer?.fullName}.`}
            </Text>

            <View style={{ marginTop: 18, gap: 8 }}>
              <Button
                title={changingStatus ? 'Please wait...' : 'Confirm'}
                onPress={changeStatus}
                disabled={changingStatus}
              />

              <Button
                title="Cancel"
                kind="secondary"
                onPress={() => setSelectedOfficer(null)}
                disabled={changingStatus}
              />
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const fieldLabel = {
  color: '#374151',
  fontWeight: '700' as const,
  marginTop: 14,
  marginBottom: 5,
};

const credentialValue = {
  color: '#111827',
  backgroundColor: '#F3F0FA',
  borderWidth: 1,
  borderColor: '#DDD6EF',
  borderRadius: 9,
  padding: 12,
  fontSize: 15,
  fontWeight: '700' as const,
};

const modalBackdrop = {
  flex: 1,
  justifyContent: 'center' as const,
  backgroundColor: 'rgba(0,0,0,0.48)',
  padding: 20,
};

const modalCard = {
  backgroundColor: '#FFFFFF',
  borderRadius: 16,
  padding: 20,
  maxHeight: '90%' as const,
};