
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

export default function GetStarted() {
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
          marginBottom: 20,
        }}
      >
        <Image
          source={estateLogo}
          resizeMode="contain"
          style={{
            width: 105,
            height: 85,
          }}
        />
      </View>

      <Title sub="A secure and convenient way to manage visitors, residents and estate access.">
        ESTATE VISITOR MANAGEMENT
      </Title>

      <Card>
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
          marginTop: 18,
          lineHeight: 21,
        }}
      >
        Residents and security personnel should obtain their login
        credentials from their estate administrator.
      </Text>

      <View style={{ marginTop: 20 }}>
        <Button
          title="Back"
          kind="secondary"
          onPress={() => router.replace('/')}
        />
      </View>
    </ScrollView>
  );
}
