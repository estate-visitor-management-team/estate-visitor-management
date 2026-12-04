
import {
  Image,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';

import { Button, Card, Title, s } from '../components/UI';
import { colors } from '../constants/colors';

const estateLogo = require('../assets/estate-access-logo.png');

const accountTypes = [
  {
    role: 'admin',
    title: 'Administrator',
    description: 'Manage estate operations, residents, houses and security.',
  },
  {
    role: 'resident',
    title: 'Resident',
    description: 'Register visitors and manage visitor approvals.',
  },
  {
    role: 'security',
    title: 'Security Officer',
    description: 'Verify visitor access and manage gate entry and exit.',
  },
] as const;

export default function SignInSelection() {
  return (
    <ScrollView
      style={s.page}
      contentContainerStyle={{
        flexGrow: 1,
        justifyContent: 'center',
        paddingBottom: 40,
      }}
    >
      <View
        style={{
          alignItems: 'center',
          marginBottom: 18,
        }}
      >
        <Image
          source={estateLogo}
          resizeMode="contain"
          style={{ width: 95, height: 75 }}
        />
      </View>

      <Title sub="Administrator · Resident · Security Officer">
        Welcome to Your Estate
      </Title>

      <Text
        style={{
          color: colors.text,
          fontSize: 19,
          fontWeight: '800',
          marginBottom: 16,
        }}
      >
        Choose your account
      </Text>

      {accountTypes.map((account) => (
        <Card key={account.role}>
          <Text
            style={{
              color: colors.primary,
              fontSize: 19,
              fontWeight: '800',
              marginBottom: 7,
            }}
          >
            {account.title}
          </Text>

          <Text
            style={{
              color: colors.muted,
              lineHeight: 22,
              marginBottom: 10,
            }}
          >
            {account.description}
          </Text>

          <Button
            title="Sign In"
            onPress={() =>
              router.push({
                pathname: '/login',
                params: { role: account.role },
              })
            }
          />
        </Card>
      ))}

      <View style={{ marginTop: 10 }}>
        <Button
          title="Back to Estate Access"
          kind="secondary"
          onPress={() => router.replace('/')}
        />
      </View>
    </ScrollView>
  );
}
