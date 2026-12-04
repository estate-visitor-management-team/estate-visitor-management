
import { useEffect } from 'react';
import {
  Image,
  ImageBackground,
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { router } from 'expo-router';

import { useApp } from '../context/AppContext';
import { colors } from '../constants/colors';

const backgroundImage = require('../assets/estate-access-background.webp');
const estateLogo = require('../assets/estate-access-logo.png');

export default function Index() {
  const { user, isReady, mustChangePassword } = useApp();
  const { height } = useWindowDimensions();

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
          backgroundColor: '#EEEAFB',
        }}
      >
        <Text style={{ color: colors.muted }}>
          Loading your account...
        </Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#EEEAFB' }}>
      <ImageBackground
        source={backgroundImage}
        resizeMode="cover"
        style={{
          height: height * 0.55,
          width: '100%',
          alignItems: 'center',
        }}
      >
        <View
          style={{
            alignItems: 'center',
            paddingTop: 18,
            width: '100%',
          }}
        >
          <View
            style={{
              width: 104,
              height: 104,
              backgroundColor: '#FFFFFF',
              borderRadius: 25,
              alignItems: 'center',
              justifyContent: 'center',
              padding: 12,
              elevation: 5,
            }}
          >
            <Image
              source={estateLogo}
              resizeMode="contain"
              style={{ width: '100%', height: '100%' }}
            />
          </View>

          <View
            style={{
              backgroundColor: '#4523AD',
              paddingHorizontal: 25,
              paddingVertical: 13,
              borderRadius: 15,
              marginTop: 28,
            }}
          >
            <Text
              style={{
                color: '#FFFFFF',
                fontSize: 34,
                fontWeight: '900',
                textAlign: 'center',
              }}
            >
              Estate Access
            </Text>
          </View>

          <View
            style={{
              backgroundColor: '#4523AD',
              paddingHorizontal: 24,
              paddingVertical: 9,
              borderRadius: 30,
              marginTop: 20,
              width: '86%',
            }}
          >
            <Text
              style={{
                color: '#FFFFFF',
                fontSize: 20,
                textAlign: 'center',
                fontWeight: '600',
              }}
            >
              Secure. Smart. Connected.
            </Text>
          </View>
        </View>
      </ImageBackground>

      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: 'center',
          alignItems: 'center',
          paddingHorizontal: 25,
          paddingVertical: 35,
        }}
      >
        <Text
          style={{
            fontSize: 35,
            lineHeight: 45,
            fontWeight: '900',
            color: '#080808',
            textAlign: 'center',
            marginBottom: 22,
          }}
        >
          Welcome to Your Estate
        </Text>

        <Text
          style={{
            fontSize: 17,
            lineHeight: 27,
            color: '#171717',
            textAlign: 'center',
            marginBottom: 55,
          }}
        >
          Manage visitors, ensure security, all in one place.
        </Text>

        <Pressable
          onPress={() => router.push('/get-started')}
          style={({ pressed }) => ({
            backgroundColor: '#4523AD',
            width: '100%',
            minHeight: 65,
            borderRadius: 13,
            justifyContent: 'center',
            alignItems: 'center',
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <Text
            style={{
              color: '#FFFFFF',
              fontSize: 20,
              fontWeight: '700',
            }}
          >
            Get Started
          </Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}
