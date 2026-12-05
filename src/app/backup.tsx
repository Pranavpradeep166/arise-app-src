import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Panel } from '../components/ui';
import { useStore } from '../lib/store';
import { colors, space, type } from '../lib/theme';

/** Export everything as a backup, or restore one. Nothing leaves the phone unless you share it. */
export default function BackupRoute() {
  const insets = useSafeAreaInsets();
  const s = useStore();
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const days = Object.keys(s.done).length;

  const exportBackup = async () => {
    const json = s.exportData();
    await Clipboard.setStringAsync(json);
    if (Platform.OS === 'web') {
      // Also download a file, since the web has no share sheet for text.
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      a.download = `arise-backup-${s.today}.json`;
      a.click();
      setStatus({ ok: true, text: 'Backup copied and downloaded. Keep the file somewhere safe, like iCloud Drive.' });
      return;
    }
    setStatus({ ok: true, text: 'Backup copied. Save it to Notes or Files from the share sheet.' });
    await Share.share({ message: json, title: `ARISE backup ${s.today}` }).catch(() => {});
  };

  const confirm = (msg: string, onYes: () => void) => {
    if (Platform.OS === 'web') {
      if (window.confirm(msg)) onYes();
      return;
    }
    Alert.alert('Restore backup?', msg, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Restore', style: 'destructive', onPress: onYes },
    ]);
  };

  const restore = async () => {
    const text = await Clipboard.getStringAsync().catch(() => '');
    if (!text.trim()) {
      setStatus({ ok: false, text: 'The clipboard is empty. Copy your backup text first, then tap Restore.' });
      return;
    }
    confirm('This replaces everything in ARISE on this phone with the backup you copied.', () => {
      const err = s.importData(text);
      setStatus(err ? { ok: false, text: err } : { ok: true, text: 'Backup restored.' });
    });
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top || space.md }]}>
      <View style={styles.bar}>
        <Text style={styles.title} accessibilityRole="header">
          Backup
        </Text>
        <Pressable onPress={() => router.back()} hitSlop={12} style={styles.done} accessibilityRole="button">
          <Text style={styles.doneText}>Done</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 40 }]}>
        <Text style={styles.intro}>
          Your progress lives only on this phone. Export a backup once a week, and before you move ARISE to a new install.
        </Text>

        {s.recoveredFromBackup ? (
          <Text style={[styles.status, { color: colors.gold }]}>
            Your save couldn’t be read, so ARISE restored the last good copy from when you last opened the app.
          </Text>
        ) : null}

        <Panel title="Export" style={{ marginTop: space.xl }}>
          <Text style={styles.body}>
            Copies all your data ({days} day{days === 1 ? '' : 's'} logged, level {s.level.level}) as text you can save anywhere.
          </Text>
          <View style={{ marginTop: space.lg }}>
            <Button title="Export backup" onPress={exportBackup} />
          </View>
        </Panel>

        <Panel title="Restore" accent={colors.gold} style={{ marginTop: space.xl }}>
          <Text style={styles.body}>Copy the whole backup text, then tap Restore. This replaces what’s on this phone.</Text>
          <View style={{ marginTop: space.lg }}>
            <Button title="Restore from clipboard" onPress={restore} tone={colors.gold} />
          </View>
        </Panel>

        {status ? <Text style={[styles.status, { color: status.ok ? colors.success : colors.danger }]}>{status.text}</Text> : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  bar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.lg, paddingTop: space.sm },
  title: { ...type.display, fontSize: 30, color: colors.text, flex: 1 },
  done: { minHeight: 44, justifyContent: 'center' },
  doneText: { fontSize: 17, fontWeight: '600', color: colors.primary },
  scroll: { paddingHorizontal: space.lg },
  intro: { ...type.sub, fontSize: 15, lineHeight: 21, color: colors.textDim, marginTop: space.sm },
  body: { ...type.sub, fontSize: 15, lineHeight: 21, color: colors.textDim },
  status: { ...type.sub, fontSize: 15, marginTop: space.xl, textAlign: 'center' },
});
