
import { ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import {
  Button,
  Card,
  Title,
  s,
} from '../components/UI';

import { useApp } from '../context/AppContext';
import { colors } from '../constants/colors';

export default function AccountProfileScreen() {
  const { user } = useApp();

  function ProfileRow({
    label,
    value,
  }: {
    label: string;
    value?: string | null;
  }) {
    return (
      <View
        style={{
          paddingVertical: 12,
          borderBottomWidth: 1,
          borderBottomColor: '#E5E7EB',
        }}
      >
        <Text
          style={{
            fontSize: 12,
            color: colors.muted,
            marginBottom: 5,
          }}
        >
          {label}
        </Text>

        <Text
          style={{
            fontSize: 15,
            fontWeight: '700',
            color: '#1F2937',
          }}
        >
          {value || 'Not available'}
        </Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={s.page}
      contentContainerStyle={{
        paddingBottom: 35,
      }}
    >
      <Title sub="Your personal account information">
        My Profile
      </Title>

      <Card>
        <View
          style={{
            alignItems: 'center',
            paddingVertical: 12,
          }}
        >
          <View
            style={{
              width: 76,
              height: 76,
              borderRadius: 38,
              backgroundColor: '#EDE9FE',
              justifyContent: 'center',
              alignItems: 'center',
              marginBottom: 12,
            }}
          >
            <Ionicons
              name="person"
              size={38}
              color={colors.primary}
            />
          </View>

          <Text
            style={{
              fontSize: 20,
              fontWeight: '900',
              color: '#1F2937',
            }}
          >
            {user?.name || 'Account holder'}
          </Text>

          <Text
            style={{
              color: colors.primary,
              fontWeight: '800',
              marginTop: 5,
              textTransform: 'capitalize',
            }}
          >
            {user?.role || 'User'}
          </Text>
        </View>

        <ProfileRow
          label="Full Name"
          value={user?.name}
        />

        <ProfileRow
          label="Username"
          value={user?.username}
        />

        <ProfileRow
          label="Phone Number"
          value={user?.phone}
        />

        <ProfileRow
          label="Account Role"
          value={user?.role}
        />

        {user?.role === 'resident' && (
          <ProfileRow
            label="Assigned House"
            value={user?.houseNumber}
          />
        )}

        {user?.role === 'security' && (
          <ProfileRow
            label="Staff ID"
            value={user?.staffId}
          />
        )}
      </Card>

      <Button
        title="Change Password"
        kind="secondary"
        onPress={() => router.push('/change-password')}
      />

      <View style={{ height: 12 }} />

      <Button
        title="Back to More"
        kind="secondary"
        onPress={() => router.back()}
      />
    </ScrollView>
  );
}
