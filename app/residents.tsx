import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { router } from 'expo-router';
import axios from 'axios';

import { api } from '../services/api';
import { Button, Card, Stat, Title, s } from '../components/UI';
import { colors } from '../constants/colors';

type House = {
  id: string;
  houseNumber: string;
  description?: string | null;
  active: boolean;
};

type Resident = {
  id: string;
  role: string;
  fullName: string;
  username: string;
  phone: string;
  active: boolean;
  mustChangePassword?: boolean;
  houseId?: string | null;
  houseNumber?: string | null;
  staffId?: string | null;
};

type CreateResidentForm = {
  fullName: string;
  username: string;
  phone: string;
  houseId: string;
};

type CreatedCredentials = {
  fullName: string;
  username: string;
  temporaryPassword: string;
};

const emptyForm: CreateResidentForm = {
  fullName: '',
  username: '',
  phone: '',
  houseId: '',
};

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const message = error.response?.data?.message;

    return Array.isArray(message)
      ? message.join(', ')
      : message ||
          error.response?.data?.error ||
          error.message ||
          'The request could not be completed.';
  }

  return error instanceof Error
    ? error.message
    : 'An unexpected error occurred.';
}

function getArray<T>(data: unknown, key: string): T[] {
  if (Array.isArray(data)) return data as T[];

  if (
    data &&
    typeof data === 'object' &&
    Array.isArray((data as Record<string, unknown>)[key])
  ) {
    return (data as Record<string, unknown>)[key] as T[];
  }

  return [];
}

export default function ResidentsScreen() {
  const [residents, setResidents] = useState<Resident[]>([]);
  const [houses, setHouses] = useState<House[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [changingStatus, setChangingStatus] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [formVisible, setFormVisible] = useState(false);
  const [form, setForm] = useState<CreateResidentForm>(emptyForm);
  const [formError, setFormError] = useState('');

  const [createdCredentials, setCreatedCredentials] =
    useState<CreatedCredentials | null>(null);

  const [selectedResident, setSelectedResident] =
    useState<Resident | null>(null);

  const [statusError, setStatusError] = useState('');

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError('');

      const [usersResponse, housesResponse] = await Promise.all([
        api.get('/admin/users'),
        api.get('/admin/houses'),
      ]);

      const allUsers = getArray<Resident>(
        usersResponse.data,
        'users',
      );

      const activeHouses = getArray<House>(
        housesResponse.data,
        'houses',
      );

      setResidents(
        allUsers.filter(
          (item) => String(item.role).toUpperCase() === 'RESIDENT',
        ),
      );

      setHouses(
        activeHouses.filter((house) => house.active !== false),
      );
    } catch (requestError) {
      console.error('Resident management load error:', requestError);
      setError(getErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeCount = useMemo(
    () => residents.filter((resident) => resident.active).length,
    [residents],
  );

  const inactiveCount = residents.length - activeCount;

  const updateForm = (
    field: keyof CreateResidentForm,
    value: string,
  ) => {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  };

  const closeForm = () => {
    if (saving) return;

    setFormVisible(false);
    setForm(emptyForm);
    setFormError('');
  };

  const createResident = async () => {
    setFormError('');
    setSuccess('');

    const fullName = form.fullName.trim();
    const username = form.username.trim().toLowerCase();
    const phone = form.phone.trim();

    if (!fullName || !username || !phone || !form.houseId) {
      setFormError('Complete all fields and select a house.');
      return;
    }

    try {
      setSaving(true);

      const response = await api.post('/admin/users', {
        role: 'RESIDENT',
        fullName,
        username,
        phone,
        houseId: form.houseId,
      });

      const created = response.data;

      if (!created?.temporaryPassword) {
        throw new Error(
          'The account was created, but the server did not return its temporary password. Contact your system administrator before closing this screen.',
        );
      }

      setCreatedCredentials({
        fullName: created.fullName || fullName,
        username: created.username || username,
        temporaryPassword: created.temporaryPassword,
      });

      setFormVisible(false);
      setForm(emptyForm);

      await loadData();
    } catch (requestError) {
      console.error('Create resident error:', requestError);
      setFormError(getErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  };

  const changeResidentStatus = async () => {
    if (!selectedResident) return;

    const resident = selectedResident;
    const nextActiveState = !resident.active;

    try {
      setChangingStatus(true);
      setStatusError('');
      setSuccess('');

      await api.patch(`/admin/users/${resident.id}/status`, {
        active: nextActiveState,
      });

      setSelectedResident(null);
      setSuccess(
        `${resident.fullName}'s account has been ${
          nextActiveState ? 'activated' : 'deactivated'
        }.`,
      );

      await loadData();
    } catch (requestError) {
      console.error('Resident status update error:', requestError);
      setStatusError(getErrorMessage(requestError));
    } finally {
      setChangingStatus(false);
    }
  };

  return (
    <View style={s.page}>
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        <Title sub="Create and manage resident accounts in your estate">
          Resident Management
        </Title>

        <Button
          title="＋ Create resident account"
          onPress={() => {
            setFormError('');
            setForm(emptyForm);
            setFormVisible(true);
          }}
        />

        <Button
          title={loading ? 'Refreshing...' : 'Refresh residents'}
          kind="secondary"
          onPress={loadData}
        />

        {loading ? (
          <ActivityIndicator
            color={colors.primary}
            size="large"
            style={{ marginVertical: 22 }}
          />
        ) : null}

        {error ? (
          <Card>
            <Text style={{ color: '#B91C1C', lineHeight: 21 }}>
              {error}
            </Text>
          </Card>
        ) : null}

        {success ? (
          <Card>
            <Text style={{ color: '#15803D', lineHeight: 21 }}>
              {success}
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
          <Stat label="Total residents" value={residents.length} />
          <Stat label="Active accounts" value={activeCount} />
          <Stat label="Inactive accounts" value={inactiveCount} />
        </View>

        <Title sub="Resident accounts registered under this estate">
          All residents
        </Title>

        {!loading && !error && residents.length === 0 ? (
          <Card>
            <Text style={{ fontWeight: '700', fontSize: 15 }}>
              No resident accounts yet
            </Text>
            <Text style={{ color: colors.muted, marginTop: 6 }}>
              Create the first resident account and assign the resident
              to one of your active houses.
            </Text>
          </Card>
        ) : null}

        {residents.map((resident) => (
          <Card key={resident.id}>
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                gap: 10,
              }}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: '800', fontSize: 16 }}>
                  {resident.fullName}
                </Text>

                <Text style={{ color: colors.muted, marginTop: 4 }}>
                  @{resident.username}
                </Text>
              </View>

              <View
                style={{
                  backgroundColor: resident.active ? '#DCFCE7' : '#FEE2E2',
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderRadius: 20,
                }}
              >
                <Text
                  style={{
                    color: resident.active ? '#166534' : '#991B1B',
                    fontSize: 12,
                    fontWeight: '800',
                  }}
                >
                  {resident.active ? 'ACTIVE' : 'INACTIVE'}
                </Text>
              </View>
            </View>

            <Text style={{ marginTop: 10 }}>
              Phone: {resident.phone || 'Not provided'}
            </Text>

            <Text style={{ marginTop: 4 }}>
              House: {resident.houseNumber || 'No active house assigned'}
            </Text>

            {resident.mustChangePassword ? (
              <Text
                style={{
                  color: '#B45309',
                  marginTop: 6,
                  fontSize: 12,
                }}
              >
                Password change required at next sign-in
              </Text>
            ) : null}

            <Button
              title={
                resident.active
                  ? 'Deactivate account'
                  : 'Activate account'
              }
              kind="secondary"
              onPress={() => {
                setStatusError('');
                setSelectedResident(resident);
              }}
            />
          </Card>
        ))}

        <Button
          title="Back to dashboard"
          kind="secondary"
          onPress={() => router.replace('/(tabs)/home')}
        />
      </ScrollView>

      {/* CREATE RESIDENT MODAL */}
      <Modal
        visible={formVisible}
        animationType="slide"
        transparent
        onRequestClose={closeForm}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{
            flex: 1,
            justifyContent: 'center',
            backgroundColor: 'rgba(0,0,0,0.48)',
            padding: 16,
          }}
        >
          <View
            style={{
              backgroundColor: '#FFFFFF',
              borderRadius: 16,
              padding: 20,
              maxHeight: '90%',
            }}
          >
            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={{ fontSize: 20, fontWeight: '800' }}>
                Create resident account
              </Text>

              <Text style={{ color: colors.muted, marginTop: 5 }}>
                Enter the resident's details and assign a house. The
                system will generate a temporary password automatically.
              </Text>

              <Text style={fieldLabel}>Full name</Text>
              <TextInput
                value={form.fullName}
                onChangeText={(value) => updateForm('fullName', value)}
                placeholder="Resident's full name"
                autoCapitalize="words"
                style={inputStyle}
              />

              <Text style={fieldLabel}>Username</Text>
              <TextInput
                value={form.username}
                onChangeText={(value) => updateForm('username', value)}
                placeholder="Choose a unique username"
                autoCapitalize="none"
                autoCorrect={false}
                style={inputStyle}
              />

              <Text style={fieldLabel}>Phone number</Text>
              <TextInput
                value={form.phone}
                onChangeText={(value) => updateForm('phone', value)}
                placeholder="Resident's phone number"
                keyboardType="phone-pad"
                style={inputStyle}
              />

              <Text style={fieldLabel}>Assign house</Text>

              {houses.length === 0 ? (
                <View
                  style={{
                    backgroundColor: '#FEF3C7',
                    padding: 12,
                    borderRadius: 8,
                    marginTop: 6,
                  }}
                >
                  <Text style={{ color: '#92400E', lineHeight: 20 }}>
                    There are no active houses available. Create or
                    activate a house before registering a resident.
                  </Text>
                </View>
              ) : (
                <View style={{ gap: 8, marginTop: 6 }}>
                  {houses.map((house) => {
                    const selected = form.houseId === house.id;

                    return (
                      <TouchableOpacity
                        key={house.id}
                        onPress={() => updateForm('houseId', house.id)}
                        style={{
                          borderWidth: 1,
                          borderColor: selected
                            ? colors.primary
                            : '#D1D5DB',
                          backgroundColor: selected
                            ? '#F3EFFF'
                            : '#FFFFFF',
                          borderRadius: 9,
                          padding: 12,
                        }}
                      >
                        <Text
                          style={{
                            fontWeight: '700',
                            color: selected
                              ? colors.primary
                              : '#111827',
                          }}
                        >
                          {selected ? '✓ ' : ''}
                          {house.houseNumber}
                        </Text>

                        {house.description ? (
                          <Text
                            style={{
                              color: colors.muted,
                              marginTop: 3,
                            }}
                          >
                            {house.description}
                          </Text>
                        ) : null}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}

              <View style={{ marginTop: 14 }}>
                <Text style={{ color: colors.muted, fontSize: 12 }}>
                  A secure temporary password will be generated automatically
                  after the account is created.
                </Text>
              </View>

              {formError ? (
                <Text
                  style={{
                    color: '#B91C1C',
                    marginTop: 12,
                    lineHeight: 20,
                  }}
                >
                  {formError}
                </Text>
              ) : null}

              <View style={{ marginTop: 18, gap: 8 }}>
                <Button
                  title={saving ? 'Creating account...' : 'Create resident'}
                  onPress={createResident}
                  disabled={saving || houses.length === 0}
                />

                <Button
                  title="Cancel"
                  kind="secondary"
                  onPress={closeForm}
                />
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* SHOW GENERATED CREDENTIALS ONCE */}
      <Modal
        visible={createdCredentials !== null}
        animationType="fade"
        transparent
        onRequestClose={() => setCreatedCredentials(null)}
      >
        <View style={modalBackdrop}>
          <View style={modalCard}>
            <Text style={{ fontSize: 20, fontWeight: '800' }}>
              Resident account created
            </Text>

            <Text style={{ color: colors.muted, marginTop: 8, lineHeight: 21 }}>
              Give these sign-in details securely to the resident. This
              temporary password will not be displayed again.
            </Text>

            <Text style={fieldLabel}>Resident</Text>
            <Text style={credentialValue}>
              {createdCredentials?.fullName}
            </Text>

            <Text style={fieldLabel}>Username</Text>
            <Text selectable style={credentialValue}>
              {createdCredentials?.username}
            </Text>

            <Text style={fieldLabel}>Temporary password</Text>
            <Text selectable style={credentialValue}>
              {createdCredentials?.temporaryPassword}
            </Text>

            <Text style={{ color: '#92400E', marginTop: 12, lineHeight: 20 }}>
              The resident must change this password immediately after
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
        visible={selectedResident !== null}
        animationType="fade"
        transparent
        onRequestClose={() => {
          if (!changingStatus) setSelectedResident(null);
        }}
      >
        <View style={modalBackdrop}>
          <View style={modalCard}>
            <Text style={{ fontSize: 18, fontWeight: '800' }}>
              {selectedResident?.active
                ? 'Deactivate resident account?'
                : 'Activate resident account?'}
            </Text>

            <Text style={{ color: colors.muted, marginTop: 10, lineHeight: 21 }}>
              {selectedResident?.active
                ? `This will prevent ${selectedResident?.fullName} from signing in until the account is activated again.`
                : `This will restore sign-in access for ${selectedResident?.fullName}.`}
            </Text>

            {statusError ? (
              <Text style={{ color: '#B91C1C', marginTop: 12 }}>
                {statusError}
              </Text>
            ) : null}

            <View style={{ marginTop: 18, gap: 8 }}>
              <Button
                title={changingStatus ? 'Please wait...' : 'Confirm'}
                onPress={changeResidentStatus}
                disabled={changingStatus}
              />

              <Button
                title="Cancel"
                kind="secondary"
                onPress={() => setSelectedResident(null)}
                disabled={changingStatus}
              />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const fieldLabel = {
  color: '#374151',
  fontWeight: '700' as const,
  marginTop: 14,
  marginBottom: 5,
};

const inputStyle = {
  borderWidth: 1,
  borderColor: '#D1D5DB',
  borderRadius: 9,
  paddingHorizontal: 12,
  paddingVertical: 12,
  fontSize: 15,
  color: '#111827',
  backgroundColor: '#FFFFFF',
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