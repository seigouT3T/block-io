/**
 * アイコンを描く画面。プロフィール画面でアイコンを押すと、全画面で開く。
 *
 * 9×9 のマスに指でブロックを置いて描く（AvatarEditor）。右上の「保存」で保存して閉じ、
 * 左上の「キャンセル」で閉じる（描きかけがあれば、捨ててよいかを聞く）。
 * 下から引っぱって閉じる形（pageSheet）にすると、描く指の動きで閉じてしまうので、全画面にしている。
 */
import React, { useEffect, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError } from '../account/api';
import { useProfile } from '../hooks/useProfile';
import { useI18n } from '../i18n';
import { Avatar } from '../ui/Avatar';
import { AvatarEditor } from '../ui/AvatarEditor';
import { COLORS, SPACING } from '../ui/theme';

interface Props {
  visible: boolean;
  /** 開いたときのアイコン */
  initial: string;
  onClose: () => void;
}

export function AvatarDesignScreen({ visible, initial, onClose }: Props) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const { save } = useProfile();
  const { width } = useWindowDimensions();
  const [avatar, setAvatar] = useState(initial);
  const [painting, setPainting] = useState(false);
  const [busy, setBusy] = useState(false);

  // 開くたびに、今のアイコンから描き始める
  useEffect(() => {
    if (visible) setAvatar(initial);
  }, [visible, initial]);

  const changed = avatar !== initial;
  const canvasSize = Math.min(width - SPACING.lg * 2, 360);

  const handleSave = async () => {
    if (!changed || busy) { if (!changed) onClose(); return; }
    setBusy(true);
    try {
      await save({ avatar });
      onClose();
    } catch (e) {
      Alert.alert(t.account.error(e instanceof ApiError ? e.code : 'server'));
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = () => {
    if (!changed) { onClose(); return; }
    Alert.alert(t.account.discardTitle, undefined, [
      { text: t.account.keepDrawing, style: 'cancel' },
      { text: t.account.discard, style: 'destructive', onPress: onClose },
    ]);
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={handleCancel}>
      <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <View style={styles.bar}>
          <Pressable onPress={handleCancel} hitSlop={12} accessibilityRole="button" style={styles.barButton}>
            <Text style={styles.cancelText}>{t.common.cancel}</Text>
          </Pressable>
          <Text style={styles.title}>{t.account.avatarDesignTitle}</Text>
          <Pressable
            onPress={() => void handleSave()}
            disabled={busy}
            hitSlop={12}
            accessibilityRole="button"
            style={[styles.barButton, styles.barRight]}
          >
            <Text style={[styles.saveText, (!changed || busy) && styles.saveTextOff]}>{t.account.save}</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.content} scrollEnabled={!painting}>
          <View style={styles.preview}>
            <Avatar avatar={avatar} size={64} />
            <Text style={styles.hint}>{t.account.avatarHint}</Text>
          </View>
          <AvatarEditor value={avatar} onChange={setAvatar} onPaintingChange={setPainting} size={canvasSize} />
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  bar: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.border,
  },
  barButton: { minWidth: 72, minHeight: 44, justifyContent: 'center' },
  barRight: { alignItems: 'flex-end' },
  title: { flex: 1, textAlign: 'center', color: COLORS.text, fontSize: 17, fontWeight: '800' },
  cancelText: { color: COLORS.textMuted, fontSize: 16, fontWeight: '700' },
  saveText: { color: COLORS.okText, fontSize: 16, fontWeight: '800' },
  saveTextOff: { opacity: 0.4 },
  content: { padding: SPACING.lg, gap: SPACING.lg, alignItems: 'center' },
  preview: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  hint: { flex: 1, color: COLORS.textMuted, fontSize: 13 },
});
