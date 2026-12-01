
import { useState } from 'react';
import {
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { Card, Title, s } from '../../components/UI';
import { colors } from '../../constants/colors';
import { useApp } from '../../context/AppContext';

type MenuItem = {
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
  action: 'profile' | 'password' | 'logout' | 'pending';
};

export default function MoreScreen() {
  const { user, logout } = useApp();
  const [showLogoutConfirmation, setShowLogoutConfirmation] =
    useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const role = user?.role;

  const adminItems: MenuItem[] = [
    {
      title: 'Profile',
      subtitle: 'View your administrator account details',
      icon: 'person-outline',
      action: 'profile',
    },
    {
      title: 'Reports and Analytics',
      subtitle: 'Visitor reports and estate statistics',
      icon: 'bar-chart-outline',
      action: 'pending',
    },
    {
      title: 'Estate-wide Audit Trail',
      subtitle: 'Review activities across your estate',
      icon: 'shield-checkmark-outline',
      action: 'pending',
    },
    {
      title: 'Estate Settings',
      subtitle: 'Manage estate information and preferences',
      icon: 'settings-outline',
      action: 'pending',
    },
    {
      title: 'Change Password',
      subtitle: 'Update your account password',
      icon: 'lock-closed-outline',
      action: 'password',
    },
    {
      title: 'Sign Out',
      subtitle: 'Securely sign out of your account',
      icon: 'log-out-outline',
      action: 'logout',
    },
  ];

  const residentItems: MenuItem[] = [
    {
      title: 'My Profile',
      subtitle: 'View your personal account information',
      icon: 'person-outline',
      action: 'profile',
    },
    {
      title: 'My House Details',
      subtitle: 'View your assigned house information',
      icon: 'home-outline',
      action: 'pending',
    },
    {
      title: 'My Household',
      subtitle: 'Household member information',
      icon: 'people-outline',
      action: 'pending',
    },
    {
      title: 'Notifications',
      subtitle: 'View important estate notifications',
      icon: 'notifications-outline',
      action: 'pending',
    },
    {
      title: 'Change Password',
      subtitle: 'Update your account password',
      icon: 'lock-closed-outline',
      action: 'password',
    },
    {
      title: 'Sign Out',
      subtitle: 'Securely sign out of your account',
      icon: 'log-out-outline',
      action: 'logout',
    },
  ];

  const securityItems: MenuItem[] = [
    {
      title: 'My Profile',
      subtitle: 'View your personal account information',
      icon: 'person-outline',
      action: 'profile',
    },
    {
      title: 'Staff Information',
      subtitle: 'View your security staff details',
      icon: 'id-card-outline',
      action: 'pending',
    },
    {
      title: 'My Duty Activity',
      subtitle: 'View your personal gate operations',
      icon: 'clipboard-outline',
      action: 'pending',
    },
    {
      title: 'Notifications',
      subtitle: 'View important estate notifications',
      icon: 'notifications-outline',
      action: 'pending',
    },
    {
      title: 'Change Password',
      subtitle: 'Update your account password',
      icon: 'lock-closed-outline',
      action: 'password',
    },
    {
      title: 'Sign Out',
      subtitle: 'Securely sign out of your account',
      icon: 'log-out-outline',
      action: 'logout',
    },
  ];

  const menuItems =
    role === 'admin'
      ? adminItems
      : role === 'security'
        ? securityItems
        : residentItems;

  async function handleLogout() {
    if (loggingOut) return;

    setLoggingOut(true);

    try {
      await logout();
    } catch (error) {
      console.error('Sign out cleanup error:', error);
    } finally {
      setShowLogoutConfirmation(false);
      router.replace('/login');
      setLoggingOut(false);
    }
  }

  function handleItem(item: MenuItem) {
    switch (item.action) {
      case 'profile':
        router.push('/account-profile');
        break;

      case 'password':
        router.push('/change-password');
        break;

      case 'logout':
        setShowLogoutConfirmation(true);
        break;

      case 'pending':
        // This feature is not connected yet.
        break;
    }
  }

  return (
    <ScrollView
      style={s.page}
      contentContainerStyle={{
        paddingBottom: 40,
      }}
    >
      <Title sub="Account, information and settings">
        More
      </Title>

      <Card>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 14,
          }}
        >
          <View
            style={{
              width: 54,
              height: 54,
              borderRadius: 27,
              backgroundColor: '#EDE9FE',
              justifyContent: 'center',
              alignItems: 'center',
            }}
          >
            <Ionicons
              name="person"
              size={27}
              color={colors.primary}
            />
          </View>

          <View style={{ flex: 1 }}>
            <Text
              style={{
                fontSize: 17,
                fontWeight: '900',
                color: '#1F2937',
              }}
            >
              {user?.name || 'Account holder'}
            </Text>

            <Text
              style={{
                color: colors.muted,
                marginTop: 4,
              }}
            >
              {user?.username || ''}
            </Text>

            <Text
              style={{
                color: colors.primary,
                fontWeight: '800',
                marginTop: 4,
                textTransform: 'capitalize',
              }}
            >
              {role || 'User'}
            </Text>
          </View>
        </View>
      </Card>

      <Text
        style={{
          fontSize: 13,
          fontWeight: '900',
          color: colors.muted,
          marginTop: 22,
          marginBottom: 10,
          letterSpacing: 1,
        }}
      >
        ACCOUNT AND SETTINGS
      </Text>

      <Card>
        {menuItems.map((item, index) => (
          <View key={item.title}>
            <Pressable
              disabled={loggingOut}
              onPress={() => handleItem(item)}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                paddingVertical: 15,
                opacity: pressed ? 0.65 : 1,
              })}
            >
              <View
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: 12,
                  backgroundColor:
                    item.action === 'logout'
                      ? '#FEE2E2'
                      : '#EDE9FE',
                  justifyContent: 'center',
                  alignItems: 'center',
                  marginRight: 13,
                }}
              >
                <Ionicons
                  name={item.icon}
                  size={21}
                  color={
                    item.action === 'logout'
                      ? '#DC2626'
                      : colors.primary
                  }
                />
              </View>

              <View style={{ flex: 1 }}>
                <Text
                  style={{
                    fontSize: 15,
                    fontWeight: '800',
                    color:
                      item.action === 'logout'
                        ? '#DC2626'
                        : '#1F2937',
                  }}
                >
                  {item.title}
                </Text>

                <Text
                  style={{
                    fontSize: 12,
                    color: colors.muted,
                    marginTop: 4,
                  }}
                >
                  {item.subtitle}
                </Text>
              </View>

              <Ionicons
                name="chevron-forward"
                size={19}
                color={colors.muted}
              />
            </Pressable>

            {index < menuItems.length - 1 && (
              <View
                style={{
                  height: 1,
                  backgroundColor: '#E5E7EB',
                }}
              />
            )}
          </View>
        ))}
      </Card>

      {showLogoutConfirmation && (
        <Card>
          <Text
            style={{
              fontSize: 17,
              fontWeight: '900',
              color: '#1F2937',
              marginBottom: 8,
            }}
          >
            Confirm Sign Out
          </Text>

          <Text
            style={{
              color: colors.muted,
              lineHeight: 22,
              marginBottom: 18,
            }}
          >
            Are you sure you want to sign out of your account?
          </Text>

          <Pressable
            disabled={loggingOut}
            onPress={handleLogout}
            style={{
              backgroundColor: '#DC2626',
              padding: 15,
              borderRadius: 12,
              alignItems: 'center',
              marginBottom: 10,
              opacity: loggingOut ? 0.6 : 1,
            }}
          >
            <Text
              style={{
                color: '#FFFFFF',
                fontWeight: '900',
              }}
            >
              {loggingOut ? 'Signing Out...' : 'Yes, Sign Out'}
            </Text>
          </Pressable>

          <Pressable
            disabled={loggingOut}
            onPress={() => setShowLogoutConfirmation(false)}
            style={{
              backgroundColor: '#F3F4F6',
              padding: 15,
              borderRadius: 12,
              alignItems: 'center',
            }}
          >
            <Text
              style={{
                color: '#374151',
                fontWeight: '800',
              }}
            >
              Cancel
            </Text>
          </Pressable>
        </Card>
      )}
    </ScrollView>
  );
}
