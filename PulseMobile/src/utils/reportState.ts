import { colors } from '../theme/tokens';

export type ReportStateValue = 0 | 1 | 2 | 3;

export type ReportStateIcon = 'clock-outline' | 'check-circle' | 'cancel';

export interface ReportStateMeta {
  label: string;
  accent: string;
  badgeBg: string;
  badgeText: string;
  icon: ReportStateIcon;
}

export const REPORT_STATE_META: Record<ReportStateValue, ReportStateMeta> = {
  0: { label: 'Нет', accent: colors.outline, badgeBg: colors.surfaceContainer, badgeText: colors.onSurfaceVariant, icon: 'clock-outline' },
  1: { label: 'Не проверен', accent: colors.amber, badgeBg: '#FEF3C7', badgeText: '#92400E', icon: 'clock-outline' },
  2: { label: 'Выполнено', accent: colors.green, badgeBg: '#D1FAE5', badgeText: '#065F46', icon: 'check-circle' },
  3: { label: 'Отклонено', accent: colors.error, badgeBg: colors.errorContainer, badgeText: colors.onErrorContainer, icon: 'cancel' },
};

export function reportState(value: number | null | undefined): ReportStateMeta {
  const v = (value ?? 0) as ReportStateValue;
  return REPORT_STATE_META[v] ?? REPORT_STATE_META[0];
}