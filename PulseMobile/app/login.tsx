import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../src/store/auth';
import { useToast } from '../src/components/ToastProvider';
import { AppText } from '../src/components/AppText';
import { LoadingOverlay } from '../src/components/Loading';
import { colors, radius, spacing, touchTargetMin, typography } from '../src/theme/tokens';
import { fontFamily } from '../src/theme/fonts';

export default function LoginScreen() {
  const { login } = useAuth();
  const toast = useToast();
  const router = useRouter();

  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const canSubmit = apiKey.trim().length > 0 && !submitting;

  const handleLogin = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      const worker = await login(apiKey.trim());
      toast.success(`Добро пожаловать, ${worker.Name}!`);
      router.replace('/(tabs)');
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Не удалось войти';
      setError(message);
      toast.error('Ошибка входа', message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.card}>
          <View style={styles.logoBadge}>
            <MaterialCommunityIcons name="pulse" size={34} color={colors.onPrimary} />
          </View>
          <AppText variant="titleMd" style={styles.title}>
            Pulse Mobile
          </AppText>
          <AppText variant="bodyMd" color={colors.onSurfaceVariant} center>
            Безопасный вход для полевого персонала
          </AppText>

          <View style={styles.fieldBlock}>
            <AppText variant="labelLg" style={styles.fieldLabel}>
              API-ключ
            </AppText>
            <View style={[styles.inputWrap, error ? styles.inputError : null]}>
              <MaterialCommunityIcons name="key-variant" size={20} color={colors.onSurfaceVariant} />
              <TextInput
                style={styles.input}
                value={apiKey}
                onChangeText={(t) => {
                  setApiKey(t);
                  if (error) setError(null);
                }}
                placeholder="Введите ваш ключ доступа"
                placeholderTextColor="#9AA3B2"
                secureTextEntry={!showKey}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="go"
                onSubmitEditing={handleLogin}
                editable={!submitting}
              />
              <TouchableOpacity
                onPress={() => setShowKey((v) => !v)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <MaterialCommunityIcons
                  name={showKey ? 'eye-off-outline' : 'eye-outline'}
                  size={20}
                  color={colors.onSurfaceVariant}
                />
              </TouchableOpacity>
            </View>
            {!!error && (
              <View style={styles.errorRow}>
                <MaterialCommunityIcons name="alert-circle" size={16} color={colors.error} />
                <AppText variant="labelSm" color={colors.error} style={styles.errorText}>
                  {error}
                </AppText>
              </View>
            )}
          </View>

          <TouchableOpacity
            style={[styles.button, !canSubmit ? styles.buttonDisabled : null]}
            onPress={handleLogin}
            disabled={!canSubmit}
            activeOpacity={0.85}
          >
            {submitting ? (
              <LoadingOverlay label="Вход…" />
            ) : (
              <>
                <AppText variant="labelLg" color={colors.onPrimary}>
                  Войти в систему
                </AppText>
                <MaterialCommunityIcons name="arrow-right" size={20} color={colors.onPrimary} />
              </>
            )}
          </TouchableOpacity>

          <TouchableOpacity style={styles.supportLink} onPress={() => {}}>
            <AppText variant="bodySm" color={colors.primary}>
              Нужна помощь? Обратитесь в IT-поддержку
            </AppText>
          </TouchableOpacity>
        </View>
        <AppText variant="caption" color={colors.onSurfaceVariant} center style={styles.footer}>
          © 2026 Pulse. Только для авторизованного персонала.
        </AppText>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  flex: { flex: 1 },
  card: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.marginMobile,
    paddingTop: spacing.xxl,
    maxWidth: 480,
    width: '100%',
    alignSelf: 'center',
  },
  logoBadge: {
    width: 72,
    height: 72,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  title: { marginBottom: spacing.xs },
  fieldBlock: {
    width: '100%',
    marginTop: spacing.xxl,
    marginBottom: spacing.md,
  },
  fieldLabel: { marginBottom: spacing.xs },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: touchTargetMin,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceCard,
    gap: spacing.sm,
  },
  inputError: { borderColor: colors.error },
  input: {
    flex: 1,
    fontSize: typography.bodyMd.fontSize,
    fontFamily: fontFamily.regular,
    color: colors.onSurface,
    paddingVertical: spacing.sm,
    minHeight: touchTargetMin,
  },
  errorRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing.sm },
  errorText: { flex: 1 },
  button: {
    width: '100%',
    minHeight: touchTargetMin,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    borderRadius: radius.sm,
    backgroundColor: colors.primary,
    marginTop: spacing.sm,
  },
  buttonDisabled: { opacity: 0.6 },
  supportLink: { minHeight: touchTargetMin, justifyContent: 'center', paddingTop: spacing.sm },
  footer: { paddingBottom: spacing.lg, paddingHorizontal: spacing.lg },
});