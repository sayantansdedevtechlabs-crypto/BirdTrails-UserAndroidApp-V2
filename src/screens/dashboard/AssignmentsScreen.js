import React, { useState, useContext, useCallback, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Pressable,
  ActivityIndicator,
  RefreshControl,
  StatusBar,
  Animated,
  Easing,
  AccessibilityInfo,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useFocusEffect } from '@react-navigation/native';

// Database & Context (relative path: the old absolute /Users/... path only worked on one computer)
import { supabase } from '../../config/supabaseClient';
import { AuthContext } from '../../context/AuthContext';

const COLORS = {
  primary: '#387C44',
  deep: '#0B1F14',
  mint: '#DCFCE7',
  page: '#F4F8F4',
  sun: '#F2C14E',
  muted: '#6B7280',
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
    Animated.timing(v, { toValue: 1, duration: 450, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [reduce, delay, v]);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }] }]}>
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

const validDate = (v) => {
  const d = v ? new Date(v) : null;
  return d && !Number.isNaN(d.getTime()) ? d : null;
};

const formatDate = (v) => {
  const d = validDate(v);
  return d ? d.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }) : 'Unknown date';
};

const timeAgo = (v) => {
  const d = validDate(v);
  if (!d) return '';
  const s = (Date.now() - d.getTime()) / 1000;
  if (s < 3600) return 'Just now';
  const h = Math.floor(s / 3600);
  if (h < 24) return `${h} hr ago`;
  const days = Math.floor(h / 24);
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  return formatDate(v);
};

const getMethodologyLabel = (method) => {
  if (method === 'point_count') return 'Point Count (Stationary)';
  if (method === 'total_count') return 'Line Transect (Walking)';
  return 'Random Exploration';
};

const methodStyle = (method) => {
  if (method === 'point_count') return { icon: 'map-marker-radius-outline', tint: '#DBEAFE', color: '#1D4ED8' };
  if (method === 'total_count') return { icon: 'walk', tint: '#DCFCE7', color: '#15803D' };
  return { icon: 'compass-outline', tint: '#FEF3C7', color: '#B45309' };
};

const AssignmentsScreen = ({ navigation }) => {
  const { userData } = useContext(AuthContext);
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();

  const [pendingAssignments, setPendingAssignments] = useState([]);
  const [completedAssignments, setCompletedAssignments] = useState([]);
  const [activeTab, setActiveTab] = useState('pending');
  const [loading, setLoading] = useState(true); // only for the very first load
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const fetchAssignments = async () => {
    if (!userData?.id) return;
    try {
      setError('');
      // Fetching directly from the dedicated survey_assignments table
      const { data, error: fetchError } = await supabase
        .from('survey_assignments')
        .select('*')
        .eq('user_id', userData.id)
        .neq('status', 'cancelled') // hide cancelled tasks
        .order('created_at', { ascending: false });

      if (fetchError) throw fetchError;

      setPendingAssignments((data || []).filter((item) => item.status === 'pending'));
      setCompletedAssignments((data || []).filter((item) => item.status === 'completed'));
    } catch (e) {
      console.error('Error fetching assignments:', e.message);
      setError('Could not load your tasks. Check your connection and try again.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // Re-fetch whenever this screen comes into focus (quietly, so the list doesn't flash)
  useFocusEffect(
    useCallback(() => {
      fetchAssignments();
    }, [userData?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  );

  const onRefresh = () => {
    setRefreshing(true);
    fetchAssignments();
  };

  const retry = () => {
    setLoading(true);
    fetchAssignments();
  };

  const displayData = activeTab === 'pending' ? pendingAssignments : completedAssignments;

  const tabs = [
    { key: 'pending', label: 'Pending', count: pendingAssignments.length },
    { key: 'completed', label: 'Completed', count: completedAssignments.length },
  ];

  /* ---------- card ---------- */
  const renderAssignmentCard = ({ item, index }) => {
    const isPending = activeTab === 'pending';
    const ms = methodStyle(item.methodology);
    const animate = index < 8;
    const Wrap = animate ? FadeUp : View;
    const wrapProps = animate ? { reduce, delay: index * 60 } : {};
    const whenRaw = isPending ? item.created_at : (item.completed_at || item.created_at);

    return (
      <Wrap {...wrapProps} style={{ marginBottom: 14 }}>
        <PressScale
          label={`${item.title || 'Unnamed assignment'}. ${isPending ? 'Pending' : 'Completed'}. Open details`}
          onPress={() => navigation.navigate('AssignmentDetail', { assignment: item })}
          style={[styles.card, isPending && styles.cardPending]}
        >
          {isPending ? <View style={styles.pendingBar} /> : null}

          <View style={styles.cardHeader}>
            <View style={[styles.methodIcon, { backgroundColor: ms.tint }]}>
              <MaterialCommunityIcons name={ms.icon} size={26} color={ms.color} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle} numberOfLines={2}>{item.title || 'Unnamed Assignment'}</Text>
              <Text style={styles.methodText}>{getMethodologyLabel(item.methodology)}</Text>
            </View>
            <View style={[styles.badge, isPending ? styles.badgePending : styles.badgeCompleted]}>
              <MaterialCommunityIcons name={isPending ? 'clock-outline' : 'check-circle'} size={12} color={isPending ? '#B45309' : '#166534'} />
              <Text style={[styles.badgeText, isPending ? styles.badgeTextPending : styles.badgeTextCompleted]}>{isPending ? 'Pending' : 'Completed'}</Text>
            </View>
          </View>

          {item.instructions ? (
            <View style={styles.notesContainer}>
              <View style={styles.notesHead}>
                <MaterialCommunityIcons name="message-text-outline" size={14} color={COLORS.muted} />
                <Text style={styles.notesTitle}>Dispatch notes</Text>
              </View>
              <Text style={styles.notesText} numberOfLines={4}>{item.instructions}</Text>
            </View>
          ) : null}

          <View style={styles.actionRow}>
            <View style={styles.dateWrap}>
              <MaterialCommunityIcons name="calendar-blank-outline" size={14} color="#94A3B8" />
              <Text style={styles.dateText}>
                {isPending ? 'Dispatched ' : 'Completed '}
                {isPending ? timeAgo(whenRaw) : formatDate(whenRaw)}
              </Text>
            </View>
            <View style={[styles.cta, !isPending && styles.ctaQuiet]}>
              <Text style={[styles.ctaText, !isPending && { color: COLORS.primary }]}>{isPending ? 'Open task' : 'View'}</Text>
              <MaterialCommunityIcons name="arrow-right" size={16} color={isPending ? COLORS.deep : COLORS.primary} />
            </View>
          </View>
        </PressScale>
      </Wrap>
    );
  };

  /* ---------- empty / error ---------- */
  const renderEmpty = () => {
    if (loading) {
      return (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.loadingText}>Fetching tasks from dispatch…</Text>
        </View>
      );
    }
    if (error) {
      return (
        <View style={styles.centerContainer}>
          <View style={[styles.emptyIcon, { backgroundColor: '#FEE2E2' }]}>
            <MaterialCommunityIcons name="cloud-off-outline" size={38} color="#DC2626" />
          </View>
          <Text style={styles.emptyTitle}>Couldn't load tasks</Text>
          <Text style={styles.emptySub}>{error}</Text>
          <Pressable style={styles.retryBtn} onPress={retry} accessibilityRole="button">
            <MaterialCommunityIcons name="refresh" size={18} color="#fff" />
            <Text style={styles.retryText}>Try again</Text>
          </Pressable>
        </View>
      );
    }
    const isPending = activeTab === 'pending';
    return (
      <View style={styles.centerContainer}>
        <View style={styles.emptyIcon}>
          <MaterialCommunityIcons name={isPending ? 'clipboard-check-outline' : 'clipboard-text-off-outline'} size={38} color={COLORS.primary} />
        </View>
        <Text style={styles.emptyTitle}>{isPending ? "You're all caught up!" : 'No completed tasks yet.'}</Text>
        <Text style={styles.emptySub}>
          {isPending ? 'New survey tasks from your coordinator will appear here. Pull down to refresh.' : 'Tasks you finish will be listed here.'}
        </Text>
      </View>
    );
  };

  const pendingCount = pendingAssignments.length;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />

      {/* HEADER */}
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <MaterialCommunityIcons name="clipboard-text-clock-outline" size={190} color="rgba(255,255,255,0.05)" style={styles.watermark} />

        <View style={styles.navBar}>
          <Pressable onPress={() => navigation.goBack()} style={styles.backBtn} accessibilityRole="button" accessibilityLabel="Go back" hitSlop={8}
            android_ripple={{ color: 'rgba(255,255,255,0.3)', borderless: true }}>
            <MaterialCommunityIcons name="arrow-left" size={24} color="#fff" />
          </Pressable>
          <View style={{ width: 44 }} />
        </View>

        <Text style={styles.headerKicker}>Survey tasks</Text>
        <Text style={styles.headerTitle}>My Assignments</Text>
        <Text style={styles.headerSub}>
          {loading ? 'Checking for new tasks…' : pendingCount === 0 ? 'Nothing waiting for you right now.' : `${pendingCount} ${pendingCount === 1 ? 'task is' : 'tasks are'} waiting for you.`}
        </Text>

        <View style={styles.segment} accessibilityRole="tablist">
          {tabs.map((t) => {
            const active = activeTab === t.key;
            return (
              <Pressable key={t.key} style={[styles.segmentItem, active && styles.segmentActive]} onPress={() => setActiveTab(t.key)}
                accessibilityRole="tab" accessibilityState={{ selected: active }}>
                <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{t.label}</Text>
                <View style={[styles.countBadge, active && styles.countBadgeActive]}>
                  <Text style={[styles.countText, active && styles.countTextActive]}>{t.count}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* LIST */}
      <FlatList
        data={loading ? [] : displayData}
        keyExtractor={(item, index) => (item.id !== undefined && item.id !== null ? String(item.id) : `task-${index}`)}
        renderItem={renderAssignmentCard}
        ListEmptyComponent={renderEmpty}
        ListHeaderComponent={
          error && displayData.length > 0 ? (
            <View style={styles.banner}>
              <MaterialCommunityIcons name="alert-circle-outline" size={18} color="#B45309" />
              <Text style={styles.bannerText}>Could not refresh. Pull down to try again.</Text>
            </View>
          ) : null
        }
        contentContainerStyle={[styles.listContent, { paddingBottom: insets.bottom + 40 }]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} tintColor={COLORS.primary} />}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.page },

  /* header */
  header: { backgroundColor: COLORS.deep, paddingHorizontal: 20, paddingBottom: 20, borderBottomLeftRadius: 30, borderBottomRightRadius: 30, overflow: 'hidden' },
  watermark: { position: 'absolute', right: -30, top: 20 },
  navBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  backBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)', justifyContent: 'center', alignItems: 'center' },
  headerKicker: { color: COLORS.sun, fontSize: 12.5, fontWeight: '800', letterSpacing: 0.4 },
  headerTitle: { fontSize: 30, fontWeight: '800', color: '#fff', letterSpacing: -0.7, marginTop: 2 },
  headerSub: { fontSize: 14.5, color: 'rgba(255,255,255,0.78)', marginTop: 4, marginBottom: 18 },

  segment: { flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 999, padding: 4 },
  segmentItem: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 42, borderRadius: 999 },
  segmentActive: { backgroundColor: '#fff' },
  segmentText: { fontSize: 14, fontWeight: '700', color: 'rgba(255,255,255,0.85)' },
  segmentTextActive: { color: COLORS.deep },
  countBadge: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: 'rgba(255,255,255,0.2)', justifyContent: 'center', alignItems: 'center' },
  countBadgeActive: { backgroundColor: COLORS.mint },
  countText: { fontSize: 12, fontWeight: '800', color: '#fff' },
  countTextActive: { color: COLORS.primary },

  /* list */
  listContent: { padding: 20, flexGrow: 1 },
  card: { backgroundColor: '#fff', borderRadius: 24, padding: 18, borderWidth: 1, borderColor: '#E5EDE6', overflow: 'hidden', elevation: 2, shadowColor: '#06180F', shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  cardPending: { borderColor: '#FDE9A8' },
  pendingBar: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 5, backgroundColor: COLORS.sun },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  methodIcon: { width: 52, height: 52, borderRadius: 18, justifyContent: 'center', alignItems: 'center' },
  cardTitle: { fontSize: 17.5, fontWeight: '800', color: COLORS.deep, letterSpacing: -0.3 },
  methodText: { fontSize: 13, color: COLORS.muted, fontWeight: '600', marginTop: 3 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  badgePending: { backgroundColor: '#FEF3C7' },
  badgeCompleted: { backgroundColor: '#DCFCE7' },
  badgeText: { fontSize: 11, fontWeight: '800' },
  badgeTextPending: { color: '#B45309' },
  badgeTextCompleted: { color: '#166534' },

  notesContainer: { backgroundColor: '#F7FAF7', padding: 14, borderRadius: 16, marginTop: 14, borderWidth: 1, borderColor: '#E8F0E9' },
  notesHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  notesTitle: { fontSize: 12, fontWeight: '800', color: COLORS.muted },
  notesText: { fontSize: 14, color: '#334155', fontStyle: 'italic', lineHeight: 20 },

  actionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 16 },
  dateWrap: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 },
  dateText: { fontSize: 12.5, color: '#94A3B8', fontWeight: '600' },
  cta: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: COLORS.sun, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999 },
  ctaQuiet: { backgroundColor: COLORS.mint },
  ctaText: { fontSize: 13, fontWeight: '800', color: COLORS.deep },

  /* states */
  centerContainer: { alignItems: 'center', paddingTop: 70, paddingHorizontal: 30 },
  loadingText: { marginTop: 14, color: COLORS.muted, fontWeight: '600' },
  emptyIcon: { width: 84, height: 84, borderRadius: 42, backgroundColor: COLORS.mint, justifyContent: 'center', alignItems: 'center', marginBottom: 16 },
  emptyTitle: { fontSize: 21, fontWeight: '800', color: COLORS.deep, textAlign: 'center' },
  emptySub: { fontSize: 14.5, color: COLORS.muted, textAlign: 'center', marginTop: 8, lineHeight: 21 },
  retryBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 20, paddingHorizontal: 24, height: 48, borderRadius: 24, backgroundColor: COLORS.primary },
  retryText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FEF3C7', padding: 12, borderRadius: 14, marginBottom: 14 },
  bannerText: { flex: 1, color: '#92400E', fontSize: 13.5, fontWeight: '600' },
});

export default AssignmentsScreen;