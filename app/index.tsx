
import { useEffect } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';

import { Button, Card, Title, s } from '../components/UI';
import { useApp } from '../context/AppContext';
import { colors } from '../constants/colors';

export default function Index() {
  const { user, isReady, mustChangePassword } = useApp();

  useEffect(() => {
    if (!isReady || !user) return;

    if (mustChangePassword) {
      router.replace('/change-password');
      return;
    }

    router.replace('/(tabs)/home');
  }, [user, isReady, mustChangePassword]);

  if (!isReady || user) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: 'center',
          alignItems: 'center',
          backgroundColor: colors.background,
        }}
      >
        <Text style={{ color: colors.muted }}>
          Loading your account...
        </Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={s.page}
      contentContainerStyle={{
        flexGrow: 1,
        justifyContent: 'center',
        paddingBottom: 40,
      }}
    >
      <Title sub="A secure and convenient way to manage visitors, residents and estate access.">
        ESTATE VISITOR MANAGEMENT
      </Title>

      <Card>
        <Text
          style={{
            fontSize: 22,
            fontWeight: '900',
            color: colors.text,
            marginBottom: 10,
          }}
        >
          Welcome
        </Text>

        <Text
          style={{
            color: colors.muted,
            lineHeight: 23,
            marginBottom: 20,
          }}
        >
          Register your estate to create its administrator account, or sign
          in if your estate is already registered.
        </Text>

        <Button
          title="Register a New Estate"
          onPress={() => router.push('/register-estate')}
        />

        <View style={{ height: 12 }} />

        <Button
          title="Sign In"
          kind="secondary"
          onPress={() => router.push('/sign-in')}
        />
      </Card>

      <Text
        style={{
          textAlign: 'center',
          color: colors.muted,
          marginTop: 24,
          lineHeight: 21,
        }}
      >
        Residents and security personnel should obtain their login
        credentials from their estate administrator.
      </Text>
    </ScrollView>
  );
}
