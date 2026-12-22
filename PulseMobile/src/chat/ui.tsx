import React from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { AppText } from '../components/AppText';
import { colors } from '../theme/tokens';
import { ApiError } from '../api/client';
import { fontFamily } from '../theme/fonts';
export function ChatButton({ title,onPress,disabled,style }: { title:string; onPress:()=>void; disabled?:boolean; style?:StyleProp<ViewStyle> }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={[styles.button,disabled && { opacity:.5 },style]}><AppText color={colors.primary} weight="semibold">{title}</AppText></Pressable>;
}
export function ChatError({ error,retry }: { error:unknown; retry:()=>void }) {
  const text = error instanceof ApiError && error.status === 503 ? 'Чаты временно отключены' : error instanceof Error ? error.message : 'Не удалось загрузить чат';
  return <View style={styles.notice}><AppText color={colors.error}>{text}</AppText><ChatButton title="Повторить" onPress={retry} /></View>;
}
export const time = (value:string) => new Date(value).toLocaleTimeString('ru-RU',{ hour:'2-digit',minute:'2-digit' });
export const day = (value:string) => new Date(value).toLocaleDateString('ru-RU',{ day:'numeric',month:'long',year:'numeric' });
export const styles = StyleSheet.create({
  screen: { flex:1,backgroundColor:colors.background },
  header: { flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:12,paddingVertical:8,borderBottomWidth:1,borderBottomColor:colors.border,backgroundColor:colors.surfaceCard },
  button: { minHeight:48,paddingHorizontal:12,justifyContent:'center',alignItems:'center' },
  row: { minHeight:76,padding:16,gap:4,borderBottomWidth:1,borderBottomColor:colors.border,backgroundColor:colors.surfaceCard },
  horizontal: { flexDirection:'row',alignItems:'center',gap:8 },
  input: { fontFamily:fontFamily.regular,fontSize:16,lineHeight:22,padding:12,borderWidth:1,borderColor:colors.border,borderRadius:12,color:colors.onSurface,backgroundColor:colors.surfaceCard },
  notice: { padding:16,gap:8,alignItems:'center' },
  badge: { borderRadius:20,backgroundColor:colors.primary,paddingHorizontal:8,minWidth:24,alignItems:'center' },
});
