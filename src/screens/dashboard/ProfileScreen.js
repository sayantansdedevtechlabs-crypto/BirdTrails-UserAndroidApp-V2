import React, { useContext, useMemo, useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  StatusBar,
  Alert,
  Animated,
  Easing,
  AccessibilityInfo,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

// Contexts
import { AuthContext } from '../../context/AuthContext';
import { ObservationContext } from '../../context/ObservationContext';

const COLORS = {
  primary: '#387C44',
  deep: '#0B1F14',
  mint: '#DCFCE7',
  page: '#F4F8F4',
  sun: '#F2C14E',
  muted: '#6B7280',
  indigo: '#4338CA',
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
    Animated.timing(v, { toValue: 1, duration: 500, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [reduce, delay, v]);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [20, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
};

const PressScale = ({ onPress, style, children, label }) => {
  const s = useRef(new Animated.Value(1)).current;
  const to = (x) => Animated.spring(s, { toValue: x, useNativeDriver: true, speed: 30, bounciness: 5 }).start();
  return (
    <Pressable onPress={onPress} onPressIn={() => to(0.97)} onPressOut={() => to(1)} accessibilityRole="button" accessibilityLabel={label}>
      <Animated.View style={[style, { transform: [{ scale: s }] }]}>{children}</Animated.View>
    </Pressable>
  );
};

const CountUp = ({ value, reduce, style }) => {
  const anim = useRef(new Animated.Value(0)).current;
  const [shown, setShown] = useState(reduce ? value : 0);
  useEffect(() => {
    if (reduce) { setShown(value); return undefined; }
    const id = anim.addListener(({ value: v }) => setShown(Math.round(v)));
    Animated.timing(anim, { toValue: value, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    return () => anim.removeListener(id);
  }, [value, reduce, anim]);
  return <Text style={style}>{shown}</Text>;
};

const getInitials = (name) => {
  if (!name) return 'B';
  const nameParts = name.trim().split(' ');
  let initials = nameParts[0].charAt(0).toUpperCase();
  if (nameParts.length > 1) initials += nameParts[nameParts.length - 1].charAt(0).toUpperCase();
  return initials;
};

// Same date handling as the Home screen (works with "2026-10-05 14:30:00" on Hermes)
const parseDate = (raw) => {
  if (!raw) return null;
  const v = typeof raw === 'string' ? raw.replace(' ', 'T') : raw;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};

const isCensusLog = (o) => o.type === 'point_count' || o.type === 'total_count' || o.type === 'census';

const toList = (v) => {
  if (Array.isArray(v)) return v;
  if (typeof v === 'string') { try { const p = JSON.parse(v); return Array.isArray(p) ? p : []; } catch (e) { return []; } }
  return [];
};

const dayKey = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

const friendlyDate = (raw) => {
  const d = parseDate(raw);
  if (!d) return 'Unknown date';
  const now = new Date();
  const y = new Date(); y.setDate(now.getDate() - 1);
  if (d.toDateString() === now.toDateString()) return 'Today';
  if (d.toDateString() === y.toDateString()) return 'Yesterday';
  return d.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
};

const ProfileScreen = ({ navigation }) => {
  const { userData, logout } = useContext(AuthContext);
  const { observations } = useContext(ObservationContext);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const reduce = useReduceMotion();

  const list = Array.isArray(observations) ? observations : [];
  const cardWidth = (width - 40 - 12) / 2;

  const stats = useMemo(() => {
    const totalObs = list.length;
    const censusCount = list.filter(isCensusLog).length;

    // Unique species across sightings and census sessions
    const names = new Set();
    const add = (n) => {
      const clean = String(n || '').trim().toLowerCase();
      if (clean && !clean.includes('unknown')) names.add(clean);
    };
    list.forEach((o) => {
      if (isCensusLog(o)) {
        [...toList(o.censusData || o.census_data || o.bird_data), ...toList(o.notes)].forEach((b) => {
          if (b && typeof b === 'object') add(b.name || b.species || b.birdName || b.bird_name || b.common_name);
        });
      } else {
        add(o.birdName || o.bird_name);
      }
    });

    // Day streak: consecutive days with at least one log, counting back from today (or yesterday)
    const days = new Set();
    list.forEach((o) => { const d = parseDate(o.timestamp || o.created_at); if (d) days.add(dayKey(d)); });
    const cursor = new Date();
    if (!days.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
    let streak = 0;
    while (days.has(dayKey(cursor))) { streak += 1; cursor.setDate(cursor.getDate() - 1); }

    return { totalObs, censusCount, uniqueSpecies: names.size, streak };
  }, [list]);

  const handleLogout = () => {
    Alert.alert('Sign Out', 'Are you sure you want to log out?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Logout', style: 'destructive', onPress: logout },
    ]);
  };

  const statCards = [
    { value: stats.totalObs, label: 'Observations', icon: 'camera-outline', tint: '#DCFCE7', color: '#15803D' },
    { value: stats.uniqueSpecies, label: 'Species', icon: 'bird', tint: '#DBEAFE', color: '#1D4ED8' },
    { value: stats.censusCount, label: 'Census', icon: 'chart-bar', tint: '#EDE9FE', color: '#6D28D9' },
    { value: stats.streak, label: 'Day streak', icon: 'fire', tint: '#FFEDD5', color: '#EA580C' },
  ];

  const badges = [
    { label: 'First sighting', icon: 'feather', unlocked: stats.totalObs >= 1 },
    { label: '25 logs', icon: 'notebook-check-outline', unlocked: stats.totalObs >= 25 },
    { label: '10 species', icon: 'bird', unlocked: stats.uniqueSpecies >= 10 },
    { label: 'Census taker', icon: 'chart-bar', unlocked: stats.censusCount >= 1 },
    { label: '3-day streak', icon: 'fire', unlocked: stats.streak >= 3 },
  ];
  const unlockedCount = badges.filter((b) => b.unlocked).length;

  const recent = list.slice(0, 3);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />

      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 40 }} showsVerticalScrollIndicator={false} overScrollMode="never">
        {/* HEADER */}
        <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
          <MaterialCommunityIcons name="bird" size={210} color="rgba(255,255,255,0.05)" style={styles.watermark} />
          <View style={styles.bubble} />

          <View style={styles.topRow}>
            <Text style={styles.headerTitle}>Profile</Text>
            <View style={styles.headerActions}>
              <Pressable onPress={() => navigation.navigate('Settings')} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel="Settings" hitSlop={6}
                android_ripple={{ color: 'rgba(255,255,255,0.3)', borderless: true }}>
                <MaterialCommunityIcons name="cog-outline" size={24} color="#fff" />
              </Pressable>
              <Pressable onPress={handleLogout} style={[styles.iconBtn, styles.iconBtnDanger]} accessibilityRole="button" accessibilityLabel="Sign out" hitSlop={6}
                android_ripple={{ color: 'rgba(255,255,255,0.3)', borderless: true }}>
                <MaterialCommunityIcons name="logout" size={22} color="#FCA5A5" />
              </Pressable>
            </View>
          </View>

          <FadeUp reduce={reduce} delay={80} style={styles.profileRow}>
            <View style={styles.avatarRing}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{getInitials(userData?.full_name)}</Text>
              </View>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.name} numberOfLines={1}>{userData?.full_name || 'Birder'}</Text>
              <Text style={styles.username} numberOfLines={1}>@{userData?.username || 'user'}</Text>
              <View style={styles.rolePill}>
                <MaterialCommunityIcons name="shield-check-outline" size={14} color={COLORS.mint} />
                <Text style={styles.roleText}>{userData?.role || 'Bird Enthusiast'}</Text>
              </View>
            </View>
          </FadeUp>
        </View>

        <View style={styles.body}>
          {/* STATS */}
          <View style={styles.statsGrid}>
            {statCards.map((s, i) => (
              <FadeUp key={s.label} reduce={reduce} delay={150 + i * 70} style={{ width: cardWidth }}>
                <View style={styles.statCard}>
                  <View style={[styles.iconBox, { backgroundColor: s.tint }]}>
                    <MaterialCommunityIcons name={s.icon} size={22} color={s.color} />
                  </View>
                  <CountUp value={s.value} reduce={reduce} style={styles.statNumber} />
                  <Text style={styles.statLabel}>{s.label}</Text>
                </View>
              </FadeUp>
            ))}
          </View>

          {/* ACHIEVEMENTS */}
          <FadeUp reduce={reduce} delay={450}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>Achievements</Text>
              <Text style={styles.sectionMeta}>{unlockedCount} of {badges.length} unlocked</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.badgeRow} style={{ marginHorizontal: -20 }}>
              {badges.map((b) => (
                <View key={b.label} style={[styles.badgeCard, !b.unlocked && styles.badgeLocked]}>
                  <View style={[styles.badgeIcon, { backgroundColor: b.unlocked ? COLORS.sun : '#E5E7EB' }]}>
                    <MaterialCommunityIcons name={b.unlocked ? b.icon : 'lock-outline'} size={22} color={b.unlocked ? COLORS.deep : '#9CA3AF'} />
                  </View>
                  <Text style={[styles.badgeLabel, !b.unlocked && { color: '#9CA3AF' }]} numberOfLines={2}>{b.label}</Text>
                </View>
              ))}
            </ScrollView>
          </FadeUp>

          {/* RECENT ACTIVITY */}
          <FadeUp reduce={reduce} delay={550}>
            <View style={[styles.sectionHeaderRow, { marginTop: 26 }]}>
              <Text style={styles.sectionTitle}>Recent activity</Text>
              <Pressable onPress={() => navigation.navigate('MainApp', { screen: 'Logs' })} style={styles.viewAllBtn} accessibilityRole="button" accessibilityLabel="View all logs" hitSlop={8}>
                <Text style={styles.viewAllText}>View all</Text>
                <MaterialCommunityIcons name="chevron-right" size={16} color={COLORS.primary} />
              </Pressable>
            </View>

            {recent.length > 0 ? (
              recent.map((item, index) => {
                const census = isCensusLog(item);
                return (
                  <PressScale key={item.id !== undefined && item.id !== null ? String(item.id) : `act-${index}`} label={`${census ? 'Census session' : item.birdName || 'Sighting'}. Open logs`}
                    onPress={() => navigation.navigate('MainApp', { screen: 'Logs' })} style={styles.activityItem}>
                    <View style={[styles.activityIcon, { backgroundColor: census ? '#E0E7FF' : COLORS.mint }]}>
                      <MaterialCommunityIcons name={census ? 'chart-bar' : 'bird'} size={22} color={census ? COLORS.indigo : COLORS.primary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.activityTitle} numberOfLines={1}>{item.birdName || (census ? 'Census Session' : 'Unknown Species')}</Text>
                      <Text style={styles.activityTime}>{friendlyDate(item.timestamp || item.created_at)}</Text>
                    </View>
                    <MaterialCommunityIcons name={item.isSynced ? 'cloud-check-outline' : 'cloud-upload-outline'} size={20} color={item.isSynced ? '#059669' : '#D97706'} />
                  </PressScale>
                );
              })
            ) : (
              <View style={styles.emptyCard}>
                <View style={styles.emptyIcon}>
                  <MaterialCommunityIcons name="binoculars" size={30} color={COLORS.primary} />
                </View>
                <Text style={styles.emptyTitle}>No sightings logged yet</Text>
                <Text style={styles.emptyText}>Your latest observations will show up here.</Text>
              </View>
            )}
          </FadeUp>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.page },

  /* header */
  header: { backgroundColor: COLORS.deep, paddingHorizontal: 20, paddingBottom: 78, borderBottomLeftRadius: 34, borderBottomRightRadius: 34, overflow: 'hidden' },
  watermark: { position: 'absolute', right: -40, top: 40 },
  bubble: { position: 'absolute', left: -60, bottom: -80, width: 210, height: 210, borderRadius: 105, backgroundColor: 'rgba(56,124,68,0.35)' },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 22 },
  headerTitle: { fontSize: 26, fontWeight: '800', color: '#fff', letterSpacing: -0.6 },
  headerActions: { flexDirection: 'row', gap: 10 },
  iconBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)', justifyContent: 'center', alignItems: 'center' },
  iconBtnDanger: { backgroundColor: 'rgba(239,68,68,0.16)', borderColor: 'rgba(252,165,165,0.4)' },

  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  avatarRing: { width: 94, height: 94, borderRadius: 47, borderWidth: 3, borderColor: 'rgba(183,228,199,0.9)', justifyContent: 'center', alignItems: 'center' },
  avatar: { width: 80, height: 80, borderRadius: 40, backgroundColor: COLORS.primary, justifyContent: 'center', alignItems: 'center' },
  avatarText: { color: '#fff', fontSize: 30, fontWeight: '800' },
  name: { fontSize: 24, fontWeight: '800', color: '#fff', letterSpacing: -0.5 },
  username: { fontSize: 14.5, color: 'rgba(255,255,255,0.75)', marginTop: 2, fontWeight: '500' },
  rolePill: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, marginTop: 10, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)' },
  roleText: { color: '#fff', fontSize: 12.5, fontWeight: '700', textTransform: 'capitalize' },

  body: { paddingHorizontal: 20 },

  /* stats */
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: -46 },
  statCard: { backgroundColor: '#fff', borderRadius: 22, padding: 16, borderWidth: 1, borderColor: '#E5EDE6', elevation: 4, shadowColor: '#06180F', shadowOpacity: 0.1, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } },
  iconBox: { width: 42, height: 42, borderRadius: 14, justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  statNumber: { fontSize: 28, fontWeight: '800', color: COLORS.deep, letterSpacing: -0.6 },
  statLabel: { fontSize: 12.5, color: COLORS.muted, marginTop: 2, fontWeight: '600' },

  /* sections */
  sectionHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 28, marginBottom: 14 },
  sectionTitle: { fontSize: 19, fontWeight: '800', color: COLORS.deep, letterSpacing: -0.3 },
  sectionMeta: { fontSize: 12.5, color: COLORS.muted, fontWeight: '700' },
  viewAllBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.mint, paddingLeft: 12, paddingRight: 6, paddingVertical: 6, borderRadius: 999 },
  viewAllText: { color: COLORS.primary, fontWeight: '800', fontSize: 13 },

  /* achievements */
  badgeRow: { paddingHorizontal: 20, gap: 12 },
  badgeCard: { width: 104, alignItems: 'center', backgroundColor: '#fff', borderRadius: 20, paddingVertical: 16, paddingHorizontal: 8, borderWidth: 1, borderColor: '#E5EDE6' },
  badgeLocked: { backgroundColor: '#F7F8F7' },
  badgeIcon: { width: 48, height: 48, borderRadius: 24, justifyContent: 'center', alignItems: 'center', marginBottom: 10 },
  badgeLabel: { fontSize: 12.5, fontWeight: '800', color: COLORS.deep, textAlign: 'center' },

  /* activity */
  activityItem: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 10, backgroundColor: '#fff', padding: 12, borderRadius: 20, borderWidth: 1, borderColor: '#E5EDE6' },
  activityIcon: { width: 46, height: 46, borderRadius: 16, justifyContent: 'center', alignItems: 'center' },
  activityTitle: { fontSize: 16, fontWeight: '800', color: COLORS.deep, textTransform: 'capitalize' },
  activityTime: { fontSize: 12.5, color: COLORS.muted, marginTop: 2 },

  emptyCard: { alignItems: 'center', backgroundColor: '#fff', borderRadius: 22, paddingVertical: 28, paddingHorizontal: 20, borderWidth: 1, borderColor: '#E5EDE6' },
  emptyIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: COLORS.mint, justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  emptyTitle: { fontSize: 16.5, fontWeight: '800', color: COLORS.deep },
  emptyText: { fontSize: 13.5, color: COLORS.muted, marginTop: 4, textAlign: 'center' },
});

export default ProfileScreen;