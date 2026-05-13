export const colors = {
  bg: '#F8FAFC',
  surface: '#FFFFFF',
  surfaceMuted: '#F1F5F9',
  primary: '#2563EB',
  primaryHover: '#1D4ED8',
  primaryLight: '#DBEAFE',
  textPrimary: '#0F172A',
  textSecondary: '#475569',
  textTertiary: '#94A3B8',
  textInverse: '#FFFFFF',
  border: '#E2E8F0',
  successBg: '#D1FAE5',
  successText: '#065F46',
  warningBg: '#FEF3C7',
  warningText: '#92400E',
  dangerBg: '#FEE2E2',
  dangerText: '#991B1B',
};

export const radius = { sm: 8, md: 12, lg: 16, full: 999 };

export const statusColor: Record<string, { bg: string; fg: string }> = {
  pending: { bg: colors.warningBg, fg: colors.warningText },
  approved: { bg: colors.successBg, fg: colors.successText },
  rejected: { bg: colors.dangerBg, fg: colors.dangerText },
  checked_in: { bg: colors.primaryLight, fg: colors.primary },
  completed: { bg: colors.surfaceMuted, fg: colors.textSecondary },
  cancelled: { bg: colors.surfaceMuted, fg: colors.textTertiary },
};
