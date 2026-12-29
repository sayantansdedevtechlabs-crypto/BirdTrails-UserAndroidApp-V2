import React, { useContext, useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Pressable,
  StatusBar,
  Image,
  ActivityIndicator,
  Modal,
  Alert,
  Animated,
  Easing,
  AccessibilityInfo,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { ObservationContext } from '../../context/ObservationContext';
import { AuthContext } from '../../context/AuthContext';

const COLORS = {
  primary: '#387C44',
  deep: '#0B1F14',
  mint: '#DCFCE7',
  page: '#F4F8F4',
  sun: '#F2C14E',
  muted: '#6B7280',
  indigo: '#4338CA',
};

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'unsynced', label: 'Not synced' },
  { key: 'review', label: 'Expert review' },
];

/* what each confirmation sheet says */
const CONFIRM = {
  delete_single: {
    icon: 'trash-can-outline', tint: '#FEE2E2', color: '#DC2626', title: 'Delete log?',
    text: () => 'Are you sure you want to remove this observation?', action: 'Delete',
  },
  delete_all: {
    icon: 'delete-alert-outline', tint: '#FEE2E2', color: '#DC2626', title: 'Delete all logs?',
    text: () => 'This will wipe all local data. This action cannot be undone.', action: 'Delete all',
  },
  ask_expert: {
    icon: 'comment-question-outline', tint: '#FEF3C7', color: '#B45309', title: 'Ask an expert?',
    text: (log) => `Do you want to submit "${log?.birdName || 'this log'}" to the wetland experts for verification?`, action: 'Submit to expert',
  },
};

/* ---------- helpers ---------- */
const useReduceMotion = () => {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => mounted && setReduce(v));
    return () => { mounted = false; };
  }, []);
  return reduce;
};

const FadeUp = ({ delay = 0, reduce, style, children }) => {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce) { v.setValue(1); return; }
    Animated.timing(v, { toValue: 1, duration: 420, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [reduce, delay, v]);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
};

const PressScale = ({ onPress, style, children, label }) => {
  const s = useRef(new Animated.Value(1)).current;
  const to = (x) => Animated.spring(s, { toValue: x, useNativeDriver: true, speed: 30, bounciness: 5 }).start();
  return (
    <Pressable onPress={onPress} onPressIn={() => to(0.98)} onPressOut={() => to(1)} accessibilityRole="button" accessibilityLabel={label}>
      <Animated.View style={[style, { transform: [{ scale: s }] }]}>{children}</Animated.View>
    </Pressable>
  );
};

const formatDate = (ts) => {
  const d = ts ? new Date(ts) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }) : 'N/A';
};

const isCensusLog = (item) => item.type === 'point_count' || item.type === 'total_count' || item.type === 'census';

/* Photo for a sighting; falls back to your placeholder image */
const LogImage = ({ item }) => {
  const [failed, setFailed] = useState(false);
  let source = null;
  if (item.imageUri) source = { uri: item.imageUri };
  else if (item.birdImage) {
    source = typeof item.birdImage === 'string' && item.birdImage.startsWith('http') ? { uri: item.birdImage } : item.birdImage;
  }
  if (!source || failed) return <Image source={require('../../assets/placeholder_bird.png')} style={styles.cardImage} resizeMode="cover" />;
  return <Image source={source} style={styles.cardImage} resizeMode="cover" onError={() => setFailed(true)} />;
};

/* Small bottom message (replaces the pop-up alerts for simple results) */
const useToast = () => {
  const [toast, setToast] = useState(null);
  const v = useRef(new Animated.Value(0)).current;
  const timer = useRef(null);
  const show = (msg, type = 'success') => {
    clearTimeout(timer.current);
    setToast({ msg, type });
    Animated.timing(v, { toValue: 1, duration: 220, useNativeDriver: true }).start();
    timer.current = setTimeout(() => {
      Animated.timing(v, { toValue: 0, duration: 220, useNativeDriver: true }).start(() => setToast(null));
    }, 3200);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  return { toast, v, show };
};

const LogsScreen = ({ navigation }) => {
  const { observations, syncToDatabase, syncSingleLog, isSyncing, deleteObservation, deleteAllLogs, updateObservation } = useContext(ObservationContext);
  const { userData } = useContext(AuthContext);
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();
  const { toast, v: toastAnim, show } = useToast();

  const [confirm, setConfirm] = useState(null); // { type, log?, id? }
  const [filter, setFilter] = useState('all');

  const list = observations || [];
  const pendingCount = list.filter((o) => !o.isSynced).length;
  const reviewCount = list.filter((o) => o.needsFeedback).length;

  const shown = list.filter((o) => (filter === 'unsynced' ? !o.isSynced : filter === 'review' ? o.needsFeedback : true));

  const handleConfirmAction = async () => {
    const current = confirm;
    setConfirm(null);
    if (!current) return;

    if (current.type === 'delete_single' && current.id) {
      const result = await deleteObservation(current.id, userData?.id);
      if (result && result.success) show('Observation deleted from your device and database.');
      else show(result?.message || 'Could not delete from the database. Check your connection.', 'error');
    } else if (current.type === 'delete_all') {
      deleteAllLogs();
      show('All local logs have been deleted.');
    } else if (current.type === 'ask_expert' && current.log) {
      if (updateObservation) {
        // Flags the log and pushes it to the Feedback screen
        updateObservation(current.log.id, { needsFeedback: true, feedbackStatus: 'pending' });
        show('Submitted! Check Expert Feedback for updates.');
      } else {
        Alert.alert('Setup Required', "Please add 'updateObservation' to your ObservationContext.");
      }
    }
  };

  const handleSyncAll = () => {
    if (userData && userData.id) syncToDatabase(userData.id);
    else Alert.alert('Session Error', 'Please log in again to sync your data.');
  };

  const handleSingleSync = (logId) => {
    if (userData && userData.id) syncSingleLog(logId, userData.id);
    else Alert.alert('Session Error', 'Please log in again to sync your data.');
  };

  const handleRequestFeedback = (log) => {
    if (log.needsFeedback) {
      show('This observation is already waiting for expert review in your Feedback tab.', 'info');
      return;
    }
    setConfirm({ type: 'ask_expert', log });
  };

  /* ---------- card ---------- */
  const renderLogItem = ({ item, index }) => {
    const census = isCensusLog(item);
    const answered = item.feedbackStatus === 'answered';
    const title = census ? (item.locationName || 'Census Session') : (item.birdName || 'Unknown Species');
    const subtitle = census ? `Mode: ${String(item.type || '').replace(/_/g, ' ')}` : (item.birdSci || 'Random Sighting');
    const animate = index < 8;
    const Wrap = animate ? FadeUp : View;
    const wrapProps = animate ? { reduce, delay: index * 50 } : {};

    return (
      <Wrap {...wrapProps} style={{ marginBottom: 12 }}>
        <View style={styles.card}>
          {census ? <View style={styles.censusBar} /> : null}

          <PressScale label={`${title}. Open details`} onPress={() => navigation.navigate('LogDetail', { log: item })} style={styles.cardMain}>
            {census ? (
              <View style={[styles.cardImage, styles.censusTile]}>
                <MaterialCommunityIcons name="chart-bar" size={30} color={COLORS.indigo} />
              </View>
            ) : (
              <LogImage item={item} />
            )}

            <View style={styles.textContainer}>
              <Text style={styles.commonName} numberOfLines={1}>{title}</Text>
              <Text style={styles.sciName} numberOfLines={1}>{subtitle}</Text>
              <View style={styles.metaRow}>
                <MaterialCommunityIcons name="calendar-blank-outline" size={13} color={COLORS.muted} />
                <Text style={styles.metaText}>{formatDate(item.timestamp)}</Text>
              </View>
              <View style={styles.badgeRow}>
                <View style={[styles.badge, item.isSynced ? styles.badgeSynced : styles.badgePending]}>
                  <MaterialCommunityIcons name={item.isSynced ? 'cloud-check-outline' : 'cloud-upload-outline'} size={12} color={item.isSynced ? '#047857' : '#B45309'} />
                  <Text style={[styles.badgeText, { color: item.isSynced ? '#047857' : '#B45309' }]}>{item.isSynced ? 'Synced' : 'Pending upload'}</Text>
                </View>
                {item.needsFeedback ? (
                  <View style={[styles.badge, { backgroundColor: answered ? '#DCFCE7' : '#EDE9FE' }]}>
                    <MaterialCommunityIcons name={answered ? 'check-decagram' : 'clock-outline'} size={12} color={answered ? '#047857' : '#6D28D9'} />
                    <Text style={[styles.badgeText, { color: answered ? '#047857' : '#6D28D9' }]}>{answered ? 'Expert replied' : 'Expert reviewing'}</Text>
                  </View>
                ) : null}
              </View>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={22} color="#9CA3AF" />
          </PressScale>

          <View style={styles.actionBar}>
            {!item.isSynced ? (
              <Pressable style={[styles.actionBtn, { backgroundColor: COLORS.mint }]} onPress={() => handleSingleSync(item.id)} disabled={isSyncing}
                accessibilityRole="button" accessibilityLabel="Upload this log" android_ripple={{ color: 'rgba(56,124,68,0.2)' }}>
                {isSyncing ? <ActivityIndicator size="small" color={COLORS.primary} /> : <MaterialCommunityIcons name="cloud-upload-outline" size={18} color={COLORS.primary} />}
                <Text style={[styles.actionText, { color: COLORS.primary }]}>Upload</Text>
              </Pressable>
            ) : null}

            <Pressable style={[styles.actionBtn, { backgroundColor: item.needsFeedback ? '#DCFCE7' : '#FEF3C7' }]} onPress={() => handleRequestFeedback(item)}
              accessibilityRole="button" accessibilityLabel={item.needsFeedback ? 'Expert review requested' : 'Ask an expert'} android_ripple={{ color: 'rgba(180,83,9,0.2)' }}>
              <MaterialCommunityIcons name={item.needsFeedback ? 'comment-check-outline' : 'comment-question-outline'} size={18} color={item.needsFeedback ? '#047857' : '#B45309'} />
              <Text style={[styles.actionText, { color: item.needsFeedback ? '#047857' : '#B45309' }]}>{item.needsFeedback ? 'With expert' : 'Ask expert'}</Text>
            </Pressable>

            <Pressable style={[styles.actionBtn, { backgroundColor: '#FEE2E2' }]} onPress={() => setConfirm({ type: 'delete_single', id: item.id })}
              accessibilityRole="button" accessibilityLabel="Delete this log" android_ripple={{ color: 'rgba(220,38,38,0.2)' }}>
              <MaterialCommunityIcons name="trash-can-outline" size={18} color="#DC2626" />
              <Text style={[styles.actionText, { color: '#DC2626' }]}>Delete</Text>
            </Pressable>
          </View>
        </View>
      </Wrap>
    );
  };

  const cfg = confirm ? CONFIRM[confirm.type] : null;
  const stats = [
    { value: list.length, label: 'Total', icon: 'notebook-outline', color: COLORS.deep },
    { value: pendingCount, label: 'Not synced', icon: 'cloud-upload-outline', color: pendingCount > 0 ? '#B45309' : COLORS.deep },
    { value: reviewCount, label: 'With expert', icon: 'comment-check-outline', color: COLORS.deep },
  ];

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />

      {/* HEADER */}
      <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
        <MaterialCommunityIcons name="notebook-outline" size={180} color="rgba(255,255,255,0.05)" style={styles.watermark} />
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.headerKicker}>Your field notes</Text>
            <Text style={styles.headerTitle}>My Logs</Text>
          </View>
          <Pressable
            style={[styles.syncButton, pendingCount === 0 && styles.syncButtonDone, isSyncing && styles.syncButtonBusy]}
            onPress={handleSyncAll}
            disabled={isSyncing || pendingCount === 0}
            accessibilityRole="button"
            accessibilityLabel={pendingCount === 0 ? 'Everything is synced' : 'Sync all logs'}
          >
            {isSyncing ? (
              <ActivityIndicator size="small" color={COLORS.deep} />
            ) : (
              <>
                <MaterialCommunityIcons name={pendingCount === 0 ? 'cloud-check' : 'cloud-upload'} size={19} color={pendingCount === 0 ? '#fff' : COLORS.deep} />
                <Text style={[styles.syncText, pendingCount === 0 && { color: '#fff' }]}>{pendingCount === 0 ? 'Synced' : 'Sync all'}</Text>
              </>
            )}
          </Pressable>
        </View>
      </View>

      {/* STATS */}
      <View style={styles.statsContainer}>
        {stats.map((s, i) => (
          <React.Fragment key={s.label}>
            {i > 0 && <View style={styles.statDivider} />}
            <View style={styles.statItem}>
              <MaterialCommunityIcons name={s.icon} size={18} color={COLORS.primary} />
              <Text style={[styles.statNumber, { color: s.color }]}>{s.value}</Text>
              <Text style={styles.statLabel}>{s.label}</Text>
            </View>
          </React.Fragment>
        ))}
      </View>

      {/* FILTERS */}
      <View style={styles.filterRow}>
        {FILTERS.map((f) => {
          const active = filter === f.key;
          return (
            <Pressable key={f.key} style={[styles.filterChip, active && styles.filterChipActive]} onPress={() => setFilter(f.key)}
              accessibilityRole="button" accessibilityState={{ selected: active }}>
              <Text style={[styles.filterText, active && styles.filterTextActive]}>{f.label}</Text>
            </Pressable>
          );
        })}
      </View>

      {/* LIST */}
      <FlatList
        data={shown}
        renderItem={renderLogItem}
        keyExtractor={(item, index) => (item.id !== undefined && item.id !== null ? String(item.id) : `log-${index}`)}
        contentContainerStyle={[styles.listContent, { paddingBottom: insets.bottom + 90 }]}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <View style={styles.emptyIcon}>
              <MaterialCommunityIcons name={list.length === 0 ? 'notebook-outline' : 'filter-variant-remove'} size={36} color={COLORS.primary} />
            </View>
            <Text style={styles.emptyText}>{list.length === 0 ? 'No observations yet' : 'Nothing here'}</Text>
            <Text style={styles.emptySubText}>
              {list.length === 0 ? 'Start by adding a sighting!' : 'No logs match this filter.'}
            </Text>
            {list.length > 0 ? (
              <Pressable onPress={() => setFilter('all')} style={styles.emptyBtn} accessibilityRole="button">
                <Text style={styles.emptyBtnText}>Show all logs</Text>
              </Pressable>
            ) : null}
          </View>
        }
        ListFooterComponent={
          list.length > 0 ? (
            <Pressable style={styles.resetButton} onPress={() => setConfirm({ type: 'delete_all' })} accessibilityRole="button">
              <MaterialCommunityIcons name="delete-alert-outline" size={18} color="#DC2626" />
              <Text style={styles.resetText}>Delete all data</Text>
            </Pressable>
          ) : null
        }
      />

      {/* TOAST */}
      {toast ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.toast,
            { bottom: insets.bottom + 20, opacity: toastAnim, transform: [{ translateY: toastAnim.interpolate({ inputRange: [0, 1], outputRange: [20, 0] }) }] },
            toast.type === 'error' && { backgroundColor: '#B91C1C' },
            toast.type === 'info' && { backgroundColor: '#1E40AF' },
          ]}
        >
          <MaterialCommunityIcons name={toast.type === 'error' ? 'alert-circle-outline' : toast.type === 'info' ? 'information-outline' : 'check-circle-outline'} size={20} color="#fff" />
          <Text style={styles.toastText}>{toast.msg}</Text>
        </Animated.View>
      ) : null}

      {/* CONFIRMATION SHEET */}
      <Modal animationType="fade" transparent visible={!!confirm} onRequestClose={() => setConfirm(null)} statusBarTranslucent>
        <View style={styles.modalOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setConfirm(null)} accessibilityLabel="Dismiss" />
          {cfg ? (
            <View style={styles.modalContent}>
              <View style={[styles.modalIcon, { backgroundColor: cfg.tint }]}>
                <MaterialCommunityIcons name={cfg.icon} size={30} color={cfg.color} />
              </View>
              <Text style={styles.modalTitle}>{cfg.title}</Text>
              <Text style={styles.modalText}>{cfg.text(confirm.log)}</Text>
              <View style={styles.modalActions}>
                <Pressable style={styles.modalBtnCancel} onPress={() => setConfirm(null)} accessibilityRole="button">
                  <Text style={styles.modalBtnTextCancel}>Cancel</Text>
                </Pressable>
                <Pressable
                  style={[styles.modalBtnConfirm, { backgroundColor: confirm.type === 'ask_expert' ? COLORS.primary : '#DC2626' }]}
                  onPress={handleConfirmAction}
                  accessibilityRole="button"
                >
                  <Text style={styles.modalBtnTextConfirm}>{cfg.action}</Text>
                </Pressable>
              </View>
            </View>
          ) : null}
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.page },

  /* header */
  header: { backgroundColor: COLORS.deep, paddingHorizontal: 20, paddingBottom: 62, borderBottomLeftRadius: 30, borderBottomRightRadius: 30, overflow: 'hidden' },
  watermark: { position: 'absolute', right: -30, top: 10 },
  headerRow: { flexDirection: 'row', alignItems: 'center' },
  headerKicker: { color: COLORS.sun, fontSize: 12.5, fontWeight: '800', letterSpacing: 0.4 },
  headerTitle: { fontSize: 30, fontWeight: '800', color: '#fff', letterSpacing: -0.7, marginTop: 2 },
  syncButton: { flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: COLORS.sun, paddingHorizontal: 16, height: 44, borderRadius: 22, justifyContent: 'center', minWidth: 112 },
  syncButtonDone: { backgroundColor: 'rgba(255,255,255,0.16)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)' },
  syncButtonBusy: { opacity: 0.8 },
  syncText: { color: COLORS.deep, fontWeight: '800', fontSize: 14 },

  /* stats */
  statsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 20,
    marginTop: -38,
    backgroundColor: '#fff',
    borderRadius: 24,
    paddingVertical: 16,
    borderWidth: 1,
    borderColor: '#E5EDE6',
    elevation: 6,
    shadowColor: '#06180F',
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
  },
  statItem: { flex: 1, alignItems: 'center', gap: 2 },
  statNumber: { fontSize: 24, fontWeight: '800', letterSpacing: -0.5 },
  statLabel: { fontSize: 11.5, color: COLORS.muted, fontWeight: '600' },
  statDivider: { width: 1, height: 44, backgroundColor: '#E5E7EB' },

  /* filters */
  filterRow: { flexDirection: 'row', gap: 10, paddingHorizontal: 20, paddingVertical: 16 },
  filterChip: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999, backgroundColor: '#fff', borderWidth: 1, borderColor: '#E1EAE2' },
  filterChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  filterText: { fontSize: 13.5, fontWeight: '700', color: '#374151' },
  filterTextActive: { color: '#fff' },

  /* cards */
  listContent: { paddingHorizontal: 20, flexGrow: 1 },
  card: { backgroundColor: '#fff', borderRadius: 22, borderWidth: 1, borderColor: '#E5EDE6', overflow: 'hidden', elevation: 2, shadowColor: '#06180F', shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  censusBar: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 5, backgroundColor: COLORS.indigo },
  cardMain: { flexDirection: 'row', alignItems: 'center', padding: 12 },
  cardImage: { width: 72, height: 72, borderRadius: 18, backgroundColor: '#E5E7EB' },
  censusTile: { justifyContent: 'center', alignItems: 'center', backgroundColor: '#E0E7FF' },
  textContainer: { flex: 1, marginLeft: 14, marginRight: 4 },
  commonName: { fontSize: 16.5, fontWeight: '800', color: COLORS.deep, textTransform: 'capitalize', letterSpacing: -0.2 },
  sciName: { fontSize: 12.5, color: COLORS.muted, fontStyle: 'italic', marginTop: 1, textTransform: 'capitalize' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 5 },
  metaText: { fontSize: 12, color: COLORS.muted },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  badgePending: { backgroundColor: '#FEF3C7' },
  badgeSynced: { backgroundColor: '#D1FAE5' },
  badgeText: { fontSize: 10.5, fontWeight: '800' },

  actionBar: { flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingBottom: 12 },
  actionBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 40, borderRadius: 14 },
  actionText: { fontSize: 12.5, fontWeight: '800' },

  /* empty */
  emptyState: { alignItems: 'center', paddingTop: 40, paddingHorizontal: 30 },
  emptyIcon: { width: 76, height: 76, borderRadius: 38, backgroundColor: COLORS.mint, justifyContent: 'center', alignItems: 'center', marginBottom: 16 },
  emptyText: { fontSize: 19, fontWeight: '800', color: COLORS.deep },
  emptySubText: { fontSize: 14, color: COLORS.muted, marginTop: 6, textAlign: 'center' },
  emptyBtn: { marginTop: 18, paddingHorizontal: 22, paddingVertical: 11, borderRadius: 999, backgroundColor: COLORS.primary },
  emptyBtnText: { color: '#fff', fontWeight: '800', fontSize: 14 },

  resetButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 14, paddingVertical: 14, borderRadius: 16, borderWidth: 1, borderColor: '#FECACA', backgroundColor: '#FEF2F2' },
  resetText: { color: '#DC2626', fontWeight: '800', fontSize: 14 },

  /* toast */
  toast: { position: 'absolute', left: 20, right: 20, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: COLORS.deep, paddingHorizontal: 16, paddingVertical: 14, borderRadius: 16, elevation: 8 },
  toastText: { flex: 1, color: '#fff', fontSize: 14, fontWeight: '600', lineHeight: 19 },

  /* modal */
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  modalContent: { width: '100%', backgroundColor: '#fff', borderRadius: 28, padding: 24, alignItems: 'center', elevation: 8 },
  modalIcon: { width: 64, height: 64, borderRadius: 32, justifyContent: 'center', alignItems: 'center', marginBottom: 16 },
  modalTitle: { fontSize: 21, fontWeight: '800', color: COLORS.deep, marginBottom: 8, letterSpacing: -0.3 },
  modalText: { fontSize: 14.5, color: COLORS.muted, textAlign: 'center', lineHeight: 21, marginBottom: 24 },
  modalActions: { flexDirection: 'row', width: '100%', gap: 12 },
  modalBtnCancel: { flex: 1, height: 50, borderRadius: 25, backgroundColor: '#F3F4F6', justifyContent: 'center', alignItems: 'center' },
  modalBtnConfirm: { flex: 1.2, height: 50, borderRadius: 25, justifyContent: 'center', alignItems: 'center' },
  modalBtnTextCancel: { color: '#374151', fontWeight: '800', fontSize: 15 },
  modalBtnTextConfirm: { color: '#fff', fontWeight: '800', fontSize: 15 },
});

export default LogsScreen;