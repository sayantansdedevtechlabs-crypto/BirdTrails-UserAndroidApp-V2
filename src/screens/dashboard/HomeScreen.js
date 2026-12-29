import React, { useEffect, useState, useContext, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  StatusBar,
  ScrollView,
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
  primaryDark: '#1F4D2B',
  deep: '#0B1F14',
  mint: '#DCFCE7',
  page: '#F4F8F4',
  sun: '#F2C14E',
  muted: '#6B7280',
};

/* ---------- small helpers ---------- */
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
    Animated.timing(v, { toValue: 1, duration: 550, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [reduce, delay, v]);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [22, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
};

const PressScale = ({ onPress, style, children, label }) => {
  const s = useRef(new Animated.Value(1)).current;
  const to = (x) => Animated.spring(s, { toValue: x, useNativeDriver: true, speed: 30, bounciness: 6 }).start();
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

const getInitials = (fullName) => {
  if (!fullName) return 'B';
  const nameParts = fullName.trim().split(' ');
  let initials = nameParts[0].charAt(0).toUpperCase();
  if (nameParts.length > 1) initials += nameParts[nameParts.length - 1].charAt(0).toUpperCase();
  return initials;
};

const getGreeting = () => {
  const hour = new Date().getHours();
  if (hour < 12) return { text: 'Good Morning', icon: 'weather-sunny' };
  if (hour < 18) return { text: 'Good Afternoon', icon: 'weather-partly-cloudy' };
  return { text: 'Good Evening', icon: 'weather-night' };
};

const HomeScreen = ({ navigation }) => {
  const { logout, userData } = useContext(AuthContext);
  const { observations } = useContext(ObservationContext);
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();

  const [greeting] = useState(getGreeting);
  const tileWidth = (width - 40 - 12) / 2;

  // Stats from local/synced observations
  const stats = useMemo(() => {
    if (!observations || !Array.isArray(observations)) return { speciesToday: 0, totalLogs: 0, censusDone: 0 };

    const todayStr = new Date().toDateString();
    const uniqueSpeciesSet = new Set();
    let censusCount = 0;

    observations.forEach((log) => {
      // Handles 'Census', 'census', 'point_count', etc.
      const obsType = (log.type || log.observation_type || '').toLowerCase();
      const isCensus = obsType.includes('census') || obsType.includes('point') || obsType.includes('total');
      if (isCensus) censusCount++;

      // Safe date parsing for the Hermes engine: "2026-10-05 14:30:00" becomes valid ISO
      let rawTimestamp = log.timestamp || log.created_at;
      if (typeof rawTimestamp === 'string') rawTimestamp = rawTimestamp.replace(' ', 'T');

      const logDateObj = new Date(rawTimestamp);
      if (!isNaN(logDateObj) && logDateObj.toDateString() === todayStr) {
        if (isCensus && log.notes) {
          try {
            const sessionBirds = JSON.parse(log.notes);
            if (Array.isArray(sessionBirds)) {
              sessionBirds.forEach((b) => {
                const birdName = b.name || b.species || b.birdName || b.bird_name;
                if (birdName) uniqueSpeciesSet.add(birdName);
              });
            }
          } catch (e) {
            console.warn('Failed to parse census notes:', e);
          }
        } else {
          const singleBird = log.birdName || log.bird_name || log.species;
          if (singleBird) uniqueSpeciesSet.add(singleBird);
        }
      }
    });

    return { totalLogs: observations.length, censusDone: censusCount, speciesToday: uniqueSpeciesSet.size };
  }, [observations]);

  const handleLogout = () => {
    Alert.alert('Sign Out', 'Are you sure you want to log out?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign Out', style: 'destructive', onPress: logout },
    ]);
  };

  const goProfile = () => navigation.navigate('MainApp', { screen: 'Profile' });
  const firstName = userData?.full_name?.split(' ')[0] || 'Birder';

  const tiles = [
    { title: 'Browse Birds', sub: 'Discover 125+ wetland species', icon: 'bird', tint: '#DCFCE7', color: '#15803D', go: () => navigation.navigate('Directory') },
    { title: 'My Assignments', sub: 'View dispatched survey tasks', icon: 'clipboard-text-clock-outline', tint: '#DBEAFE', color: '#1D4ED8', go: () => navigation.navigate('Assignments') },
    { title: 'Bird Identification', sub: 'Step-by-step Wizard', icon: 'auto-fix', tint: '#FEF3C7', color: '#B45309', go: () => navigation.navigate('BirdIdWizard') },
    { title: 'My Logs', sub: 'Everything you have recorded', icon: 'file-document-outline', tint: '#EDE9FE', color: '#6D28D9', go: () => navigation.navigate('MainApp', { screen: 'Logs' }) },
  ];

  const statItems = [
    { value: stats.speciesToday, label: 'Species today', icon: 'bird' },
    { value: stats.totalLogs, label: 'Total logs', icon: 'clipboard-list-outline' },
    { value: stats.censusDone, label: 'Census done', icon: 'map-marker-check-outline' },
  ];

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 32 }} showsVerticalScrollIndicator={false} overScrollMode="never">
        {/* HEADER */}
        <View style={[styles.header, { paddingTop: insets.top + 16 }]}>
          <MaterialCommunityIcons name="bird" size={210} color="rgba(255,255,255,0.05)" style={styles.watermark} />
          <View style={styles.bubbleA} />

          <View style={styles.headerRow}>
            <Pressable onPress={goProfile} accessibilityRole="button" accessibilityLabel="Open your profile" style={styles.avatarWrap}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{getInitials(userData?.full_name)}</Text>
              </View>
            </Pressable>

            <View style={styles.headerTextBox}>
              <View style={styles.greetingRow}>
                <MaterialCommunityIcons name={greeting.icon} size={16} color={COLORS.sun} />
                <Text style={styles.greetingSmall}>{greeting.text}</Text>
              </View>
              <Text style={styles.name} numberOfLines={1}>{firstName}</Text>
            </View>

            <Pressable
              onPress={handleLogout}
              style={styles.logoutBtn}
              accessibilityRole="button"
              accessibilityLabel="Sign out"
              hitSlop={8}
              android_ripple={{ color: 'rgba(255,255,255,0.3)', borderless: true }}
            >
              <MaterialCommunityIcons name="logout" size={22} color="#fff" />
            </Pressable>
          </View>

          <View style={styles.badgeRow}>
            <View style={styles.pill}>
              <MaterialCommunityIcons name="map-marker" size={14} color={COLORS.sun} />
              <Text style={styles.pillText}>East Kolkata Wetlands</Text>
            </View>
            {userData?.role ? (
              <View style={styles.pill}>
                <MaterialCommunityIcons name="shield-check" size={14} color={COLORS.mint} />
                <Text style={styles.pillText}>Verified {userData.role}</Text>
              </View>
            ) : null}
          </View>
        </View>

        <View style={styles.body}>
          {/* STATS (overlaps the header) */}
          <FadeUp reduce={reduce} delay={100} style={styles.statsCard}>
            {statItems.map((s, i) => (
              <React.Fragment key={s.label}>
                {i > 0 && <View style={styles.statDivider} />}
                <View style={styles.statItem}>
                  <MaterialCommunityIcons name={s.icon} size={18} color={COLORS.primary} />
                  <CountUp value={s.value} reduce={reduce} style={styles.statNumber} />
                  <Text style={styles.statLabel}>{s.label}</Text>
                </View>
              </React.Fragment>
            ))}
          </FadeUp>

          {/* FEATURED ACTION */}
          <FadeUp reduce={reduce} delay={200}>
            <PressScale label="Start Observation" onPress={() => navigation.navigate('ObservationMode')} style={styles.featured}>
              <MaterialCommunityIcons name="camera-outline" size={150} color="rgba(255,255,255,0.08)" style={styles.featuredWatermark} />
              <View style={{ flex: 1 }}>
                <Text style={styles.featuredKicker}>{stats.totalLogs === 0 ? 'Ready when you are' : 'Out in the field?'}</Text>
                <Text style={styles.featuredTitle}>Start Observation</Text>
                <Text style={styles.featuredSub}>{stats.totalLogs === 0 ? 'Log your first sighting or join a census' : 'Log bird sightings or join census'}</Text>
              </View>
              <View style={styles.featuredArrow}>
                <MaterialCommunityIcons name="arrow-right" size={26} color={COLORS.deep} />
              </View>
            </PressScale>
          </FadeUp>

          {/* TILE GRID */}
          <Text style={styles.sectionTitle}>Explore</Text>
          <View style={styles.grid}>
            {tiles.map((t, i) => (
              <FadeUp key={t.title} reduce={reduce} delay={300 + i * 80} style={{ width: tileWidth }}>
                <PressScale label={`${t.title}. ${t.sub}`} onPress={t.go} style={styles.tile}>
                  <View style={[styles.tileIcon, { backgroundColor: t.tint }]}>
                    <MaterialCommunityIcons name={t.icon} size={24} color={t.color} />
                  </View>
                  <Text style={styles.tileTitle}>{t.title}</Text>
                  <Text style={styles.tileSub}>{t.sub}</Text>
                </PressScale>
              </FadeUp>
            ))}
          </View>

          {/* ACCOUNT ROW */}
          <FadeUp reduce={reduce} delay={650}>
            <PressScale label="Account" onPress={goProfile} style={styles.accountRow}>
              <View style={[styles.rowIcon, { backgroundColor: COLORS.mint }]}>
                <MaterialCommunityIcons name="account-details-outline" size={22} color={COLORS.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>Account</Text>
                <Text style={styles.rowSub}>Profile and settings</Text>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={24} color="#9CA3AF" />
            </PressScale>
          </FadeUp>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.page },

  /* header */
  header: {
    backgroundColor: COLORS.deep,
    paddingHorizontal: 20,
    paddingBottom: 70,
    borderBottomLeftRadius: 34,
    borderBottomRightRadius: 34,
    overflow: 'hidden',
  },
  watermark: { position: 'absolute', right: -40, top: 10 },
  bubbleA: { position: 'absolute', left: -60, bottom: -70, width: 190, height: 190, borderRadius: 95, backgroundColor: 'rgba(56,124,68,0.35)' },
  headerRow: { flexDirection: 'row', alignItems: 'center' },
  avatarWrap: { marginRight: 14 },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: 'rgba(183,228,199,0.9)',
  },
  avatarText: { color: '#fff', fontSize: 19, fontWeight: '800' },
  headerTextBox: { flex: 1 },
  greetingRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  greetingSmall: { color: 'rgba(255,255,255,0.8)', fontSize: 14, fontWeight: '600' },
  name: { color: '#fff', fontSize: 28, fontWeight: '800', letterSpacing: -0.6, marginTop: 1 },
  logoutBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 18 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  pillText: { color: '#fff', fontSize: 12.5, fontWeight: '700' },

  body: { paddingHorizontal: 20 },

  /* stats */
  statsCard: {
    marginTop: -40,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 24,
    paddingVertical: 18,
    borderWidth: 1,
    borderColor: '#E5EDE6',
    elevation: 6,
    shadowColor: '#06180F',
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
  },
  statItem: { flex: 1, alignItems: 'center', gap: 2 },
  statNumber: { fontSize: 26, fontWeight: '800', color: COLORS.deep, letterSpacing: -0.5 },
  statLabel: { fontSize: 11.5, color: COLORS.muted, fontWeight: '600' },
  statDivider: { width: 1, height: 48, backgroundColor: '#E5E7EB' },

  /* featured */
  featured: {
    marginTop: 18,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    borderRadius: 26,
    padding: 22,
    overflow: 'hidden',
    elevation: 6,
    shadowColor: COLORS.primary,
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
  },
  featuredWatermark: { position: 'absolute', right: 40, top: -20 },
  featuredKicker: { color: COLORS.sun, fontSize: 12.5, fontWeight: '800', letterSpacing: 0.4, marginBottom: 4 },
  featuredTitle: { color: '#fff', fontSize: 24, fontWeight: '800', letterSpacing: -0.4 },
  featuredSub: { color: 'rgba(255,255,255,0.88)', fontSize: 13.5, marginTop: 4, lineHeight: 19 },
  featuredArrow: { width: 52, height: 52, borderRadius: 26, backgroundColor: COLORS.sun, justifyContent: 'center', alignItems: 'center', marginLeft: 12 },

  /* tiles */
  sectionTitle: { fontSize: 19, fontWeight: '800', color: COLORS.deep, letterSpacing: -0.3, marginTop: 26, marginBottom: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: {
    minHeight: 148,
    backgroundColor: '#fff',
    borderRadius: 22,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E5EDE6',
    elevation: 2,
    shadowColor: '#06180F',
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  tileIcon: { width: 48, height: 48, borderRadius: 16, justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  tileTitle: { fontSize: 16, fontWeight: '800', color: COLORS.deep, marginBottom: 4 },
  tileSub: { fontSize: 12.5, color: COLORS.muted, lineHeight: 17, fontWeight: '500' },

  /* account row */
  accountRow: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E5EDE6',
  },
  rowIcon: { width: 44, height: 44, borderRadius: 14, justifyContent: 'center', alignItems: 'center' },
  rowTitle: { fontSize: 15.5, fontWeight: '800', color: COLORS.deep },
  rowSub: { fontSize: 12.5, color: COLORS.muted, marginTop: 1 },
});

export default HomeScreen;