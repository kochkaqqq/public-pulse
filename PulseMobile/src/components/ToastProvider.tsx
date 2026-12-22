import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Animated, StyleSheet, TouchableOpacity, View, Text, Easing } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { fontFamily } from '../theme/fonts';

export type ToastType = 'success' | 'error' | 'info';

export interface ToastOptions {
  title: string;
  type?: ToastType;
  message?: string;
  duration?: number;
}

interface ToastItem extends Required<ToastOptions> {
  id: number;
}

interface ToastContextValue {
  show: (opts: ToastOptions) => void;
  success: (title: string, message?: string) => void;
  error: (title: string, message?: string) => void;
  info: (title: string, message?: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const TONE: Record<ToastType, { bg: string; icon: keyof typeof MaterialCommunityIcons.glyphMap; fg: string }> = {
  success: { bg: '#12341F', icon: 'check-circle-outline', fg: '#7FE0A0' },
  error: { bg: '#3B0A14', icon: 'alert-circle-outline', fg: '#FFB3A7' },
  info: { bg: '#10233F', icon: 'information-outline', fg: '#A8CBFF' },
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const [queue, setQueue] = useState<ToastItem[]>([]);
  const anim = useRef(new Animated.Value(0)).current;
  const nextId = useRef(1);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const current = queue[0];

  const animate = useCallback(
    (to: number, cb?: () => void) => {
      Animated.timing(anim, {
        toValue: to,
        duration: 200,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start(cb);
    },
    [anim]
  );

  const dismiss = useCallback(() => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    animate(0, () => setQueue(() => []));
  }, [animate]);

  const show = useCallback(
    ({ title, message, type, duration }: ToastOptions) => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      const item: ToastItem = {
        title,
        message: message ?? '',
        type: type ?? 'info',
        duration: duration ?? 3500,
        id: nextId.current++,
      };
      setQueue([item]);
      anim.setValue(0);
      animate(1);
      timeoutRef.current = setTimeout(() => {
        animate(0, () => setQueue(() => []));
      }, item.duration);
    },
    [anim, animate]
  );

  const api = useMemo<ToastContextValue>(
    () => ({
      show,
      success: (t, m) => show({ title: t, message: m, type: 'success' }),
      error: (t, m) => show({ title: t, message: m, type: 'error' }),
      info: (t, m) => show({ title: t, message: m, type: 'info' }),
    }),
    [show]
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      {!!current && (
        <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, styles.wrap]}>
          <Animated.View
            style={[
              styles.container,
              { top: insets.top + 4, backgroundColor: TONE[current.type].bg },
              {
                opacity: anim,
                transform: [
                  {
                    translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [-28, 0] }),
                  },
                ],
              },
            ]}
          >
            <TouchableOpacity activeOpacity={0.92} onPress={dismiss} style={styles.row}>
              <MaterialCommunityIcons
                name={TONE[current.type].icon}
                size={22}
                color={TONE[current.type].fg}
              />
              <View style={styles.body}>
                <Text style={[styles.title, { color: TONE[current.type].fg }]} numberOfLines={1}>
                  {current.title}
                </Text>
                {!!current.message && (
                  <Text style={styles.message} numberOfLines={2}>
                    {current.message}
                  </Text>
                )}
              </View>
            </TouchableOpacity>
          </Animated.View>
        </View>
      )}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within <ToastProvider>');
  return ctx;
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    zIndex: 1000,
    elevation: 10,
  },
  container: {
    maxWidth: 480,
    width: '92%',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
  },
  row: { flexDirection: 'row', alignItems: 'center' },
  body: { flex: 1, marginLeft: 12 },
  title: { fontSize: 15, fontWeight: '700', fontFamily: fontFamily.bold },
  message: { fontSize: 13, lineHeight: 18, color: 'rgba(255,255,255,0.85)', marginTop: 2 },
});