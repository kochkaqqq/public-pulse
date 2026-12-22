import React from 'react';
import { ActivityIndicator, StyleSheet, TouchableOpacity, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { AppText } from './AppText';
import { colors, radius, spacing, shadow } from '../theme/tokens';
import { reportState } from '../utils/reportState';
import type { ExperienceListElementDTO } from '../api/types';

export interface ExperienceCardProps {
  experience: ExperienceListElementDTO;
  onPress?: () => void;
  onStartWork?: (experienceId: number) => void;
  onFinishWork?: (experienceId: number) => void;
  onOpenDowntime?: (experienceId: number) => void;
  onEndDowntime?: (experienceId: number, downtimeId?: number | null) => void;
  onOpenReport?: (experienceId: number, reportId?: number | null) => void;
  busyAction?: 'start' | 'finish' | 'downtime' | 'report' | null;
}

function formatTime(value: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function ExperienceCard({
  experience,
  onPress,
  onStartWork,
  onFinishWork,
  onOpenDowntime,
  onEndDowntime,
  onOpenReport,
  busyAction = null,
}: ExperienceCardProps) {
  const state = reportState(experience.ReportState);
  const start = formatTime(experience.StartTime);
  const end = formatTime(experience.TimeEnd);
  const timeRange = start && end ? `${start} — ${end}` : start || 'Без времени';

  const hasStarted = Boolean(experience.MyTimeStart);
  const hasFinished = Boolean(experience.MyTimeEnd);
  const hasActiveDowntime = Boolean(experience.HasActiveDowntime);
  const isMyExperience = experience.IsMyExperience ?? true;

  const showActions = Boolean(onStartWork || onFinishWork || onOpenDowntime || onEndDowntime || onOpenReport);

  return (
    <TouchableOpacity
      style={[styles.card, { borderLeftColor: state.accent }]}
      activeOpacity={0.7}
      onPress={onPress}
      disabled={!onPress}
    >
      <View style={styles.header}>
        <View style={styles.timeBlock}>
          <MaterialCommunityIcons name="clock-outline" size={15} color={colors.onSurfaceVariant} />
          <AppText variant="labelSm" color={colors.onSurfaceVariant} style={styles.timeText}>
            {timeRange}
          </AppText>
        </View>
        <View style={[styles.badge, { backgroundColor: state.badgeBg }]}>
          <MaterialCommunityIcons name={state.icon} size={14} color={state.badgeText} />
          <AppText variant="labelSm" color={state.badgeText}>
            {state.label}
          </AppText>
        </View>
      </View>

      <AppText variant="headlineMd" style={styles.title}>
        {experience.ClientName || 'Без имени'}
      </AppText>

      {!!experience.ReasonRequest && (
        <AppText variant="bodyMd" color={colors.onSurfaceVariant} numberOfLines={2} style={styles.reason}>
          {experience.ReasonRequest}
        </AppText>
      )}

      {!!experience.WorkerList && (
        <View style={styles.footer}>
          <MaterialCommunityIcons name="account-group-outline" size={16} color={colors.onSurfaceVariant} />
          <AppText variant="labelSm" color={colors.onSurfaceVariant} style={styles.workers} numberOfLines={1}>
            {experience.WorkerList}
          </AppText>
        </View>
      )}

      {experience.IsAnyMediaFiles && (
        <MaterialCommunityIcons
          name="paperclip"
          size={16}
          color={colors.primary}
          style={styles.clip}
        />
      )}

      {showActions && (
        <View style={styles.actionsRow}>
          {isMyExperience && (
            <>
              {!hasStarted ? (
                <TouchableOpacity
                  style={[styles.actionBtn, styles.actionPrimary]}
                  onPress={() => onStartWork?.(experience.ExperienceId)}
                  disabled={busyAction !== null}
                  activeOpacity={0.75}
                >
                  {busyAction === 'start' ? (
                    <ActivityIndicator size="small" color={colors.onPrimary} />
                  ) : (
                    <MaterialCommunityIcons name="play" size={14} color={colors.onPrimary} style={styles.btnIcon} />
                  )}
                  <AppText variant="labelSm" color={colors.onPrimary} weight="semibold" numberOfLines={1}>
                    Начать
                  </AppText>
                </TouchableOpacity>
              ) : !hasFinished ? (
                hasActiveDowntime ? (
                  <TouchableOpacity
                    style={[styles.actionBtn, styles.actionAmber]}
                    onPress={() => onEndDowntime?.(experience.ExperienceId, experience.ActiveDowntimeId)}
                    disabled={busyAction !== null}
                    activeOpacity={0.75}
                  >
                    {busyAction === 'downtime' ? (
                      <ActivityIndicator size="small" color="#ffffff" />
                    ) : (
                      <MaterialCommunityIcons name="play" size={14} color="#ffffff" style={styles.btnIcon} />
                    )}
                    <AppText variant="labelSm" color="#ffffff" weight="semibold" numberOfLines={1}>
                      Возобновить
                    </AppText>
                  </TouchableOpacity>
                ) : (
                  <>
                    <TouchableOpacity
                      style={[styles.actionBtn, styles.actionPrimary]}
                      onPress={() => onFinishWork?.(experience.ExperienceId)}
                      disabled={busyAction !== null}
                      activeOpacity={0.75}
                    >
                      {busyAction === 'finish' ? (
                        <ActivityIndicator size="small" color={colors.onPrimary} />
                      ) : (
                        <MaterialCommunityIcons name="flag-checkered" size={14} color={colors.onPrimary} style={styles.btnIcon} />
                      )}
                      <AppText variant="labelSm" color={colors.onPrimary} weight="semibold" numberOfLines={1}>
                        Завершить
                      </AppText>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.actionBtn, styles.actionAmberOutlined]}
                      onPress={() => onOpenDowntime?.(experience.ExperienceId)}
                      disabled={busyAction !== null}
                      activeOpacity={0.75}
                    >
                      <MaterialCommunityIcons name="pause-circle-outline" size={14} color={colors.pending} style={styles.btnIcon} />
                      <AppText variant="labelSm" color={colors.pending} weight="semibold" numberOfLines={1}>
                        Простой
                      </AppText>
                    </TouchableOpacity>
                  </>
                )
              ) : null}
            </>
          )}

          <TouchableOpacity
            style={[styles.actionBtn, styles.actionReport]}
            onPress={() => onOpenReport?.(experience.ExperienceId, experience.ReportId)}
            disabled={busyAction !== null}
            activeOpacity={0.75}
          >
            {busyAction === 'report' ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <MaterialCommunityIcons
                name={experience.ReportId ? 'file-document-check-outline' : 'file-document-edit-outline'}
                size={14}
                color={colors.primary}
                style={styles.btnIcon}
              />
            )}
            <AppText variant="labelSm" color={colors.primary} weight="semibold" numberOfLines={1}>
              Отчет
            </AppText>
          </TouchableOpacity>
        </View>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    borderLeftWidth: 4,
    padding: spacing.lg,
    ...shadow.card,
    position: 'relative',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
    gap: spacing.sm,
  },
  timeBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flex: 1,
  },
  timeText: { textTransform: 'uppercase', letterSpacing: 0.06 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.sm,
  },
  title: { marginBottom: spacing.xs },
  reason: { marginBottom: spacing.sm },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: spacing.xs,
  },
  workers: { flex: 1 },
  clip: { position: 'absolute', right: 12, top: 12 },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    minHeight: 36,
    paddingVertical: 6,
    paddingHorizontal: 6,
    borderRadius: radius.sm,
  },
  btnIcon: {
    flexShrink: 0,
  },
  actionPrimary: {
    backgroundColor: colors.primary,
  },
  actionAmber: {
    backgroundColor: colors.pending,
  },
  actionAmberOutlined: {
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.5)',
  },
  actionReport: {
    backgroundColor: colors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: colors.border,
  },
});