
import React from 'react';

import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  ViewStyle,
} from 'react-native';

import { colors } from '../constants/colors';

type ButtonProps = {
  title: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'danger';
};

export function Button({
  title,
  onPress,
  kind = 'primary',
}: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        kind === 'secondary' && s.secondary,
        kind === 'danger' && s.danger,
        pressed && s.buttonPressed,
      ]}
    >
      <Text
        style={[
          s.buttonText,
          kind === 'secondary' && s.secondaryText,
        ]}
      >
        {title}
      </Text>
    </Pressable>
  );
}

type FieldProps = {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  keyboardType?: 'default' | 'phone-pad';
  secureTextEntry?: boolean;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
};

export function Field({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType = 'default',
  secureTextEntry = false,
  autoCapitalize = 'sentences',
}: FieldProps) {
  return (
    <View style={s.fieldContainer}>
      <Text style={s.label}>
        {label}
      </Text>

      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        keyboardType={keyboardType}
        secureTextEntry={secureTextEntry}
        autoCapitalize={autoCapitalize}
        autoCorrect={false}
        style={s.input}
      />
    </View>
  );
}

type CardProps = {
  children: React.ReactNode;
  style?: ViewStyle;
};

export function Card({
  children,
  style,
}: CardProps) {
  return (
    <View style={[s.card, style]}>
      {children}
    </View>
  );
}

type TitleProps = {
  children: React.ReactNode;
  sub?: string;
};

export function Title({
  children,
  sub,
}: TitleProps) {
  return (
    <View style={s.titleContainer}>
      <Text style={s.title}>
        {children}
      </Text>

      {sub ? (
        <Text style={s.sub}>
          {sub}
        </Text>
      ) : null}
    </View>
  );
}

type StatProps = {
  label: string;
  value: number | string;
};

export function Stat({
  label,
  value,
}: StatProps) {
  return (
    <Card style={s.statCard}>
      <Text style={s.stat}>
        {value}
      </Text>

      <Text style={s.sub}>
        {label}
      </Text>
    </Card>
  );
}

export const s = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: colors.background,
    padding: 20,
    paddingTop: 56,
  },

  titleContainer: {
    marginBottom: 18,
  },

  title: {
    fontSize: 25,
    fontWeight: '800',
    color: colors.text,
  },

  sub: {
    color: colors.muted,
    marginTop: 5,
  },

  label: {
    fontWeight: '700',
    color: colors.text,
    marginBottom: 6,
  },

  fieldContainer: {
    marginBottom: 13,
  },

  input: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 11,
    padding: 13,
    fontSize: 15,
    color: colors.text,
  },

  card: {
    backgroundColor: colors.surface,
    borderRadius: 15,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },

  button: {
    backgroundColor: colors.primary,
    borderRadius: 11,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 13,
    marginTop: 8,
  },

  buttonPressed: {
    opacity: 0.8,
  },

  buttonText: {
    color: '#fff',
    fontWeight: '800',
  },

  secondary: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: colors.primary,
  },

  secondaryText: {
    color: colors.primary,
  },

  danger: {
    backgroundColor: colors.danger,
  },

  statCard: {
    flex: 1,
    minWidth: '44%',
  },

  stat: {
    fontSize: 25,
    fontWeight: '900',
    color: colors.primary,
  },
});
