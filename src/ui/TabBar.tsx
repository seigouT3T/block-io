/**
 * 画面下のタブ。設定 / ホーム / さらに表示。
 *
 * ホームを真ん中に置いている（手書きの画面案のとおり）。
 * 対局中はタブを出さない。
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useI18n } from '../i18n';
import { COLORS, SPACING } from './theme';

export type Tab = 'settings' | 'home' | 'more';

const ORDER: Tab[] = ['settings', 'home', 'more'];

interface Props {
  active: Tab;
  onChange: (tab: Tab) => void;
}

export function TabBar({ active, onChange }: Props) {
  const { t } = useI18n();

  return (
    <View style={styles.bar}>
      {ORDER.map((tab) => {
        const selected = tab === active;
        return (
          <Pressable
            key={tab}
            onPress={() => onChange(tab)}
            style={({ pressed }) => [styles.tab, pressed && styles.tabPressed]}
          >
            <Text style={[styles.label, selected && styles.labelOn]} numberOfLines={1}>
              {t.tabs[tab]}
            </Text>
            <View style={[styles.underline, selected && styles.underlineOn]} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    paddingTop: SPACING.md,
    paddingBottom: SPACING.sm,
    gap: SPACING.xs,
  },
  tabPressed: { opacity: 0.6 },
  label: { color: COLORS.textFaint, fontSize: 13, fontWeight: '700' },
  labelOn: { color: COLORS.ok },
  underline: {
    height: 2,
    width: 22,
    borderRadius: 1,
    backgroundColor: 'transparent',
  },
  underlineOn: { backgroundColor: COLORS.ok },
});
