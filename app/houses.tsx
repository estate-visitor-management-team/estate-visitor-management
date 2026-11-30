
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import axios from 'axios';

import { Button, Card, Title, s } from '../components/UI';
import { api } from '../services/api';
import { colors } from '../constants/colors';

type House = {
  id: string;
  estateId: string;
  houseNumber: string;
  description: string | null;
  active: boolean;
};

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    return (
      error.response?.data?.message ||
      error.response?.data?.error ||
      error.message ||
      'The operation could not be completed.'
    );
  }

  return error instanceof Error
    ? error.message
    : 'An unexpected error occurred.';
}

export default function HousesScreen() {
  const [houses, setHouses] = useState<House[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [modalVisible, setModalVisible] = useState(false);
  const [editingHouse, setEditingHouse] = useState<House | null>(null);

  const [houseNumber, setHouseNumber] = useState('');
  const [description, setDescription] = useState('');

  const [confirmHouse, setConfirmHouse] = useState<House | null>(null);
  const [statusSaving, setStatusSaving] = useState(false);
  const [statusError, setStatusError] = useState('');

  const loadHouses = useCallback(async () => {
    try {
      setLoading(true);
      setError('');

      const response = await api.get<House[]>(
        '/admin/houses?includeInactive=true',
      );

      setHouses(response.data);
    } catch (err) {
      console.error('Load houses error:', err);
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadHouses();
    }, [loadHouses]),
  );

  const openCreateForm = () => {
    setEditingHouse(null);
    setHouseNumber('');
    setDescription('');
    setError('');
    setModalVisible(true);
  };

  const openEditForm = (house: House) => {
    setEditingHouse(house);
    setHouseNumber(house.houseNumber);
    setDescription(house.description || '');
    setError('');
    setModalVisible(true);
  };

  const closeForm = () => {
    if (saving) return;

    setModalVisible(false);
    setEditingHouse(null);
  };

  const saveHouse = async () => {
    const cleanHouseNumber = houseNumber.trim();
    const cleanDescription = description.trim();

    if (!cleanHouseNumber) {
      setError('Enter a house or unit number.');
      return;
    }

    if (cleanHouseNumber.length > 80) {
      setError('House number cannot exceed 80 characters.');
      return;
    }

    if (cleanDescription.length > 500) {
      setError('Description cannot exceed 500 characters.');
      return;
    }

    try {
      setSaving(true);
      setError('');

      if (editingHouse) {
        await api.patch(
          `/admin/houses/${editingHouse.id}`,
          {
            houseNumber: cleanHouseNumber,
            description: cleanDescription || null,
          },
        );
      } else {
        await api.post('/admin/houses', {
          houseNumber: cleanHouseNumber,
          description: cleanDescription || undefined,
        });
      }

      setModalVisible(false);
      setEditingHouse(null);

      await loadHouses();

      setError(
        editingHouse
          ? 'House details updated successfully.'
          : 'House created successfully.',
      );
    } catch (err) {
      const message = getErrorMessage(err);
      console.error('Save house error:', err);
      setError(message);
    } finally {
      setSaving(false);
    }
  };

  const openStatusConfirmation = (house: House) => {
    setStatusError('');
    setConfirmHouse(house);
  };

  const closeStatusConfirmation = () => {
    if (statusSaving) return;

    setConfirmHouse(null);
    setStatusError('');
  };

  const confirmStatusChange = async () => {
    if (!confirmHouse || statusSaving) return;

    const house = confirmHouse;
    const nextActive = !house.active;

    try {
      setStatusSaving(true);
      setStatusError('');

      await api.patch(
        `/admin/houses/${house.id}/status`,
        { active: nextActive },
      );

      setConfirmHouse(null);

      await loadHouses();

      setError(
        `${house.houseNumber} has been ${
          nextActive ? 'activated' : 'deactivated'
        } successfully.`,
      );
    } catch (err) {
      const message = getErrorMessage(err);

      console.error('House status error:', err);

      // Keep the confirmation open and display the actual server error.
      setStatusError(message);
    } finally {
      setStatusSaving(false);
    }
  };

  const activeHouses = houses.filter((house) => house.active);
  const inactiveHouses = houses.filter((house) => !house.active);

  return (
    <View style={s.page}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 35 }}
        keyboardShouldPersistTaps="handled"
      >
        <Title sub="Create and maintain the houses and units in your estate">
          House Management
        </Title>

        <Button
          title="＋ Add new house"
          onPress={openCreateForm}
        />

        <Button
          title={loading ? 'Refreshing...' : 'Refresh house list'}
          kind="secondary"
          onPress={loadHouses}
        />

        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: 10,
            marginTop: 12,
            marginBottom: 12,
          }}
        >
          <Card>
            <Text style={{ color: colors.muted }}>Total houses</Text>
            <Text style={{ fontSize: 24, fontWeight: '800', marginTop: 5 }}>
              {houses.length}
            </Text>
          </Card>

          <Card>
            <Text style={{ color: colors.muted }}>Active</Text>
            <Text style={{ fontSize: 24, fontWeight: '800', marginTop: 5 }}>
              {activeHouses.length}
            </Text>
          </Card>

          <Card>
            <Text style={{ color: colors.muted }}>Inactive</Text>
            <Text style={{ fontSize: 24, fontWeight: '800', marginTop: 5 }}>
              {inactiveHouses.length}
            </Text>
          </Card>
        </View>

        {error ? (
          <Card>
            <Text
              style={{
                color: error.toLowerCase().includes('successfully')
                  ? '#15803D'
                  : '#B91C1C',
                lineHeight: 22,
              }}
            >
              {error}
            </Text>
          </Card>
        ) : null}

        {loading ? (
          <ActivityIndicator
            size="large"
            color={colors.primary}
            style={{ marginVertical: 25 }}
          />
        ) : null}

        {!loading && !error && houses.length === 0 ? (
          <Card>
            <Text style={{ fontWeight: '800', fontSize: 16 }}>
              No houses registered yet
            </Text>
            <Text style={{ color: colors.muted, marginTop: 6 }}>
              Add your estate's first house or unit to get started.
            </Text>
          </Card>
        ) : null}

        {activeHouses.length > 0 ? (
          <>
            <Title sub="Available houses and units">
              Active houses
            </Title>

            {activeHouses.map((house) => (
              <Card key={house.id}>
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10,
                  }}
                >
                  <Text style={{ fontWeight: '800', fontSize: 17, flex: 1 }}>
                    {house.houseNumber}
                  </Text>

                  <Text style={{ color: '#15803D', fontWeight: '700' }}>
                    ACTIVE
                  </Text>
                </View>

                <Text style={{ color: colors.muted, marginTop: 6 }}>
                  {house.description || 'No description provided.'}
                </Text>

                <Button
                  title="Edit house"
                  kind="secondary"
                  onPress={() => openEditForm(house)}
                />

                <Button
                  title="Deactivate house"
                  kind="secondary"
                  onPress={() => openStatusConfirmation(house)}
                />
              </Card>
            ))}
          </>
        ) : null}

        {inactiveHouses.length > 0 ? (
          <>
            <Title sub="These houses are not currently available for new resident assignments">
              Inactive houses
            </Title>

            {inactiveHouses.map((house) => (
              <Card key={house.id}>
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10,
                  }}
                >
                  <Text style={{ fontWeight: '800', fontSize: 17, flex: 1 }}>
                    {house.houseNumber}
                  </Text>

                  <Text style={{ color: '#B91C1C', fontWeight: '700' }}>
                    INACTIVE
                  </Text>
                </View>

                <Text style={{ color: colors.muted, marginTop: 6 }}>
                  {house.description || 'No description provided.'}
                </Text>

                <Button
                  title="Edit house"
                  kind="secondary"
                  onPress={() => openEditForm(house)}
                />

                <Button
                  title="Activate house"
                  onPress={() => openStatusConfirmation(house)}
                />
              </Card>
            ))}
          </>
        ) : null}

        <Button
          title="Back to dashboard"
          kind="secondary"
          onPress={() => router.replace('/(tabs)/home')}
        />
      </ScrollView>

      {/* CREATE / EDIT HOUSE MODAL */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent
        onRequestClose={closeForm}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{
            flex: 1,
            justifyContent: 'center',
            backgroundColor: 'rgba(0,0,0,0.45)',
            padding: 18,
          }}
        >
          <View
            style={{
              backgroundColor: colors.background,
              borderRadius: 16,
              padding: 20,
              maxHeight: '90%',
            }}
          >
            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={{ fontSize: 21, fontWeight: '800', marginBottom: 6 }}>
                {editingHouse ? 'Edit house' : 'Add new house'}
              </Text>

              <Text style={{ color: colors.muted, marginBottom: 18 }}>
                {editingHouse
                  ? 'Update the house number or description.'
                  : 'Enter the details of the new house or unit.'}
              </Text>

              <Text style={{ fontWeight: '700', marginBottom: 7 }}>
                House / unit number *
              </Text>

              <TextInput
                value={houseNumber}
                onChangeText={setHouseNumber}
                placeholder="e.g. A12, Block B-04"
                autoCapitalize="characters"
                maxLength={80}
                editable={!saving}
                style={{
                  borderWidth: 1,
                  borderColor: '#CBD5E1',
                  borderRadius: 10,
                  padding: 13,
                  backgroundColor: '#FFFFFF',
                  color: '#111827',
                  marginBottom: 16,
                }}
              />

              <Text style={{ fontWeight: '700', marginBottom: 7 }}>
                Description (optional)
              </Text>

              <TextInput
                value={description}
                onChangeText={setDescription}
                placeholder="e.g. Three-bedroom detached house"
                multiline
                maxLength={500}
                editable={!saving}
                textAlignVertical="top"
                style={{
                  borderWidth: 1,
                  borderColor: '#CBD5E1',
                  borderRadius: 10,
                  padding: 13,
                  minHeight: 100,
                  backgroundColor: '#FFFFFF',
                  color: '#111827',
                  marginBottom: 18,
                }}
              />

              <Button
                title={
                  saving
                    ? 'Saving...'
                    : editingHouse
                      ? 'Save changes'
                      : 'Create house'
                }
                onPress={saveHouse}
              />

              <Button
                title="Cancel"
                kind="secondary"
                onPress={closeForm}
              />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* CROSS-PLATFORM STATUS CONFIRMATION MODAL */}
      <Modal
        visible={confirmHouse !== null}
        animationType="fade"
        transparent
        onRequestClose={closeStatusConfirmation}
      >
        <View
          style={{
            flex: 1,
            justifyContent: 'center',
            backgroundColor: 'rgba(0,0,0,0.5)',
            padding: 20,
          }}
        >
          <View
            style={{
              backgroundColor: colors.background,
              borderRadius: 16,
              padding: 22,
            }}
          >
            <Text style={{ fontSize: 21, fontWeight: '800', marginBottom: 10 }}>
              {confirmHouse?.active ? 'Deactivate house?' : 'Activate house?'}
            </Text>

            <Text style={{ color: colors.muted, lineHeight: 22 }}>
              {confirmHouse?.active
                ? `Are you sure you want to deactivate ${confirmHouse.houseNumber}? It will no longer be available for new resident assignments. Houses with active residents assigned cannot be deactivated.`
                : `Are you sure you want to activate ${confirmHouse?.houseNumber}? It will become available for resident assignments again.`}
            </Text>

            {statusError ? (
              <View
                style={{
                  backgroundColor: '#FEE2E2',
                  padding: 12,
                  borderRadius: 9,
                  marginTop: 15,
                }}
              >
                <Text style={{ color: '#991B1B', lineHeight: 21 }}>
                  {statusError}
                </Text>
              </View>
            ) : null}

            <View style={{ marginTop: 18 }}>
              <Button
                title={
                  statusSaving
                    ? 'Updating...'
                    : confirmHouse?.active
                      ? 'Confirm deactivation'
                      : 'Confirm activation'
                }
                onPress={confirmStatusChange}
              />

              <Button
                title="Cancel"
                kind="secondary"
                onPress={closeStatusConfirmation}
              />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}
