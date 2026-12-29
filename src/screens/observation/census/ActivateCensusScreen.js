import React, { useState, useEffect, useRef, useContext } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Alert,
  FlatList,
  StatusBar,
  Image,
  Animated,
  Easing,
  AccessibilityInfo,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import Geolocation from '@react-native-community/geolocation';
import * as turf from '@turf/turf';
import { ObservationContext } from '../../../context/ObservationContext';

const COLORS = {
  primary: '#387C44',
  deep: '#0B1F14',
  mint: '#DCFCE7',
  page: '#F4F8F4',
  sun: '#F2C14E',
  muted: '#6B7280',
  warn: '#D97706',
  danger: '#DC2626',
};

/* ---------- helpers ---------- */
const useReduceMotion = () => {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let mounted = true;
    // .catch: Android can reject with "current activity is null" if the Activity isn't attached yet
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => mounted && setReduce(v))
      .catch(() => {});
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
    <Pressable onPress={onPress} onPressIn={() => to(0.98)} onPressOut={() => to(1)} accessibilityRole="button" accessibilityLabel={label}>
      <Animated.View style={[style, { transform: [{ scale: s }] }]}>{children}</Animated.View>
    </Pressable>
  );
};

/* Gentle pulse used when time is running low */
const PulseRing = ({ color, active, reduce }) => {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!active || reduce) { v.setValue(0); return undefined; }
    const loop = Animated.loop(Animated.timing(v, { toValue: 1, duration: 1400, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [active, reduce, v]);
  if (!active || reduce) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.pulseRing,
        {
          borderColor: color,
          opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] }),
          transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.35] }) }],
        },
      ]}
    />
  );
};

const ActiveCensusScreen = ({ route, navigation }) => {
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();

  // 1. Get Mode (Point vs Total)
  const { mode } = route.params || { mode: 'point_count' };
  const isPoint = mode === 'point_count';
  const DURATION = isPoint ? 600 : 1800; // 10 mins vs 30 mins (in seconds)
  const MAX_DISTANCE = 10; // 10 meters allowed movement

  // 2. State
  const [timeLeft, setTimeLeft] = useState(DURATION);
  const [isPaused, setIsPaused] = useState(false);
  const [sessionBirds, setSessionBirds] = useState([]); // Local list for this session
  const [startLocation, setStartLocation] = useState(null);
  const [currentDistance, setCurrentDistance] = useState(0);

  const { addObservation } = useContext(ObservationContext);
  const timerRef = useRef(null);
  const watchId = useRef(null);
  const endedRef = useRef(false);
  const warnedRef = useRef(false);
  // Always-fresh copy so alerts fired from the timer show the right bird count
  const sessionBirdsRef = useRef(sessionBirds);
  useEffect(() => { sessionBirdsRef.current = sessionBirds; }, [sessionBirds]);

  // ➤ 3. TIMER LOGIC
  useEffect(() => {
    timerRef.current = setInterval(() => {
      if (!isPaused) {
        setTimeLeft((prev) => (prev <= 1 ? 0 : prev - 1));
      }
    }, 1000);

    return () => clearInterval(timerRef.current);
  }, [isPaused]);

  // Fire the "time's up" alert once, outside the state updater
  useEffect(() => {
    if (timeLeft === 0 && !endedRef.current) {
      endedRef.current = true;
      endSession("Time's up!");
    }
  }, [timeLeft]);

  // ➤ 4. GPS TRACKING (For Point Count Logic)
  useEffect(() => {
    // Get Start Point
    Geolocation.getCurrentPosition(
      (pos) => {
        const start = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        setStartLocation(start);

        // Start Watching Movement
        if (isPoint) {
          watchId.current = Geolocation.watchPosition(
            (position) => {
              const current = { lat: position.coords.latitude, lon: position.coords.longitude };

              // Calculate Distance (using Turf)
              const from = turf.point([start.lon, start.lat]);
              const to = turf.point([current.lon, current.lat]);
              const dist = turf.distance(from, to, { units: 'meters' });

              setCurrentDistance(dist);

              // ⚠️ ALERT IF MOVED TOO FAR (once per excursion, not on every GPS update)
              if (dist > MAX_DISTANCE) {
                if (!warnedRef.current) {
                  warnedRef.current = true;
                  Alert.alert('Warning!', 'You have moved more than 10m. Point Count requires you to stay stationary.');
                }
              } else {
                warnedRef.current = false;
              }
            },
            (error) => console.log(error),
            { enableHighAccuracy: true, distanceFilter: 2 }
          );
        }
      },
      (err) => console.log(err),
      { enableHighAccuracy: true }
    );

    return () => {
      if (watchId.current !== null) Geolocation.clearWatch(watchId.current);
    };
  }, []);

  // ➤ FORMAT TIME (MM:SS)
  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  // ➤ END SESSION
  const endSession = (reason) => {
    clearInterval(timerRef.current);
    Alert.alert(
      'Session Ended',
      `${reason} \nBirds Recorded: ${sessionBirdsRef.current.length}`,
      [
        { text: 'Discard', style: 'cancel', onPress: () => navigation.goBack() },
        { text: 'Save Data', onPress: saveSessionData },
      ]
    );
  };

  // ➤ SAVE DATA (Batch Upload to Context)
  const saveSessionData = () => {
    // Save each bird entry to the main log
    sessionBirdsRef.current.forEach((bird) => {
      const log = {
        id: Date.now().toString() + Math.random(),
        birdId: bird.id,
        birdName: bird.common_name,
        birdSci: bird.scientific_name,
        birdImage: bird.image,
        count: bird.count || 1,
        flora: 'Census Data',
        waterBody: 'Census Data',
        notes: `Census: ${mode}`,
        timestamp: new Date().toISOString(),
        isSynced: false,
      };
      addObservation(log);
    });
    navigation.navigate('MainApp'); // Go Home
  };

  // ➤ ADD BIRD HANDLER (Mock Navigation for now)
  // In a real app, you'd navigate to SelectSpecies, passing a callback to return data here.
  const handleAddBird = () => {
    // Real implementation: navigation.navigate('SelectSpecies', { returnData: true });
    // For MVP Test:
    navigation.navigate('RandomObservation'); // Reusing the screen, but ideally needs return logic
  };

  /* ---------- derived UI state ---------- */
  const progress = Math.max(0, Math.min(1, timeLeft / DURATION));
  const tone = timeLeft <= 10 ? COLORS.danger : timeLeft <= 60 ? COLORS.warn : COLORS.primary;
  const lowTime = timeLeft <= 60;
  const tooFar = isPoint && currentDistance > MAX_DISTANCE;
  const distPct = Math.max(0, Math.min(1, currentDistance / MAX_DISTANCE));

  const badge = isPoint
    ? tooFar
      ? { text: 'Moved > 10m!', icon: 'map-marker-alert', bg: '#FEE2E2', border: '#FCA5A5', fg: '#991B1B' }
      : { text: 'Stationary', icon: 'map-marker-check', bg: '#DCFCE7', border: '#86EFAC', fg: '#166534' }
    : { text: 'Roaming', icon: 'walk', bg: '#E0E7FF', border: '#A5B4FC', fg: '#3730A3' };

  const renderBird = ({ item, index }) => (
    <FadeUp reduce={reduce} delay={Math.min(index, 6) * 40}>
      <View style={styles.birdRow}>
        <View style={styles.birdAvatar}>
          {item.image ? (
            <Image source={item.image} style={styles.birdImg} resizeMode="cover" />
          ) : (
            <MaterialCommunityIcons name="bird" size={22} color={COLORS.primary} />
          )}
        </View>
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={styles.birdName} numberOfLines={1}>{item.common_name || item.name}</Text>
          {item.scientific_name ? <Text style={styles.birdSci} numberOfLines={1}>{item.scientific_name}</Text> : null}
        </View>
        <View style={styles.countPill}>
          <Text style={styles.countPillText}>×{item.count || 1}</Text>
        </View>
      </View>
    </FadeUp>
  );

  const listHeader = (
    <View>
      {/* TIMER CARD */}
      <FadeUp reduce={reduce} delay={60}>
        <View style={styles.timerCard} accessibilityLiveRegion="polite">
          <View style={styles.ringArea}>
            <PulseRing color={tone} active={lowTime} reduce={reduce} />
            <View style={[styles.timerRing, { borderColor: tone }]}>
              <Text
                style={[styles.timerText, { color: lowTime ? tone : COLORS.deep }]}
                accessibilityLabel={`${formatTime(timeLeft)} remaining`}
              >
                {formatTime(timeLeft)}
              </Text>
              <Text style={styles.timerLabel}>remaining</Text>
            </View>
          </View>

          <View style={styles.progressBar}>
            <View style={[styles.progressFill, { width: `${progress * 100}%`, backgroundColor: tone }]} />
          </View>
          <Text style={styles.modeLabel}>{isPoint ? 'Point Count • 10 min' : 'Total Count • 30 min'}</Text>

          {/* Distance meter (Point Count only) */}
          {isPoint ? (
            <View style={styles.distanceWrap}>
              <View style={styles.distanceRow}>
                <Text style={styles.distanceLabel}>Distance from start</Text>
                <Text style={[styles.distanceValue, tooFar && { color: '#991B1B' }]}>
                  {currentDistance.toFixed(1)} m / {MAX_DISTANCE} m
                </Text>
              </View>
              <View style={styles.distanceTrack}>
                <View style={[styles.distanceFill, { width: `${distPct * 100}%`, backgroundColor: tooFar ? COLORS.danger : distPct > 0.6 ? COLORS.warn : COLORS.primary }]} />
              </View>
            </View>
          ) : null}
        </View>
      </FadeUp>

      {/* ADD BUTTON */}
      <FadeUp reduce={reduce} delay={160}>
        <PressScale label="Add bird" onPress={handleAddBird} style={styles.addButton}>
          <MaterialCommunityIcons name="plus-circle-outline" size={24} color="#fff" />
          <Text style={styles.addButtonText}>Add Bird</Text>
        </PressScale>
      </FadeUp>

      {/* LIST HEADER */}
      <View style={styles.listHeader}>
        <Text style={styles.listTitle}>Species Recorded</Text>
        <View style={styles.listCount}>
          <Text style={styles.listCountText}>{sessionBirds.length}</Text>
        </View>
      </View>
    </View>
  );

  const listEmpty = (
    <View style={styles.emptyState}>
      <View style={styles.emptyIcon}>
        <MaterialCommunityIcons name="bird" size={34} color={COLORS.primary} />
      </View>
      <Text style={styles.emptyTitle}>No birds recorded yet</Text>
      <Text style={styles.emptyText}>Tap “Add Bird” as you see or hear each species.</Text>
    </View>
  );

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />

      {/* HEADER */}
      <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
        <MaterialCommunityIcons name="timer-outline" size={190} color="rgba(255,255,255,0.05)" style={styles.watermark} />
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.kicker}>Live session</Text>
            <Text style={styles.headerTitle} accessibilityRole="header">Census Session</Text>
          </View>
          <View style={[styles.badge, { backgroundColor: badge.bg, borderColor: badge.border }]} accessibilityLiveRegion="polite">
            <MaterialCommunityIcons name={badge.icon} size={14} color={badge.fg} />
            <Text style={[styles.badgeText, { color: badge.fg }]}>{badge.text}</Text>
          </View>
        </View>
      </View>

      {/* CONTENT */}
      <FlatList
        data={sessionBirds}
        renderItem={renderBird}
        keyExtractor={(item, index) => `${item.id ?? 'bird'}-${index}`}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={listEmpty}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 120 }}
        showsVerticalScrollIndicator={false}
        overScrollMode="never"
        style={{ flex: 1 }}
      />

      {/* FOOTER */}
      <View style={[styles.footer, { paddingBottom: insets.bottom + 16 }]}>
        <PressScale label="Submit now" onPress={() => endSession('Manual Stop')} style={styles.stopButton}>
          <MaterialCommunityIcons name="check-circle-outline" size={22} color={COLORS.primary} />
          <Text style={styles.stopButtonText}>Submit Now</Text>
        </PressScale>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.page },

  /* header */
  header: { backgroundColor: COLORS.deep, paddingHorizontal: 20, paddingBottom: 62, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, overflow: 'hidden' },
  watermark: { position: 'absolute', right: -40, top: 20 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  kicker: { color: COLORS.sun, fontSize: 12.5, fontWeight: '800', letterSpacing: 0.4 },
  headerTitle: { fontSize: 28, fontWeight: '800', color: '#fff', letterSpacing: -0.6, marginTop: 2 },
  badge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 11, paddingVertical: 7, borderRadius: 999, borderWidth: 1.5, gap: 5 },
  badgeText: { fontSize: 12.5, fontWeight: '800' },

  /* timer card */
  timerCard: { backgroundColor: '#fff', marginTop: -40, marginBottom: 16, borderRadius: 28, padding: 22, alignItems: 'center', borderWidth: 1, borderColor: '#E5EDE6', elevation: 5, shadowColor: '#06180F', shadowOpacity: 0.1, shadowRadius: 14, shadowOffset: { width: 0, height: 6 } },
  ringArea: { width: 150, height: 150, justifyContent: 'center', alignItems: 'center', marginBottom: 18 },
  pulseRing: { position: 'absolute', width: 150, height: 150, borderRadius: 75, borderWidth: 3 },
  timerRing: { width: 150, height: 150, borderRadius: 75, borderWidth: 7, justifyContent: 'center', alignItems: 'center', backgroundColor: '#FAFDFA' },
  timerText: { fontSize: 40, fontWeight: '800', letterSpacing: -1, fontVariant: ['tabular-nums'] },
  timerLabel: { fontSize: 12, color: COLORS.muted, fontWeight: '700', marginTop: -2 },
  progressBar: { width: '100%', height: 8, backgroundColor: '#E5EDE6', borderRadius: 4, overflow: 'hidden', marginBottom: 10 },
  progressFill: { height: '100%', borderRadius: 4 },
  modeLabel: { fontSize: 13.5, color: COLORS.muted, fontWeight: '700' },

  distanceWrap: { width: '100%', marginTop: 16, paddingTop: 14, borderTopWidth: 1, borderTopColor: '#EEF2EE' },
  distanceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  distanceLabel: { fontSize: 12.5, color: COLORS.muted, fontWeight: '700' },
  distanceValue: { fontSize: 13, color: COLORS.deep, fontWeight: '800', fontVariant: ['tabular-nums'] },
  distanceTrack: { height: 6, backgroundColor: '#E5EDE6', borderRadius: 3, overflow: 'hidden' },
  distanceFill: { height: '100%', borderRadius: 3 },

  /* add button */
  addButton: { flexDirection: 'row', gap: 10, backgroundColor: COLORS.primary, height: 58, borderRadius: 20, justifyContent: 'center', alignItems: 'center', marginBottom: 22, elevation: 4, shadowColor: COLORS.primary, shadowOpacity: 0.3, shadowRadius: 10, shadowOffset: { width: 0, height: 5 } },
  addButtonText: { color: '#fff', fontSize: 16, fontWeight: '800' },

  /* list */
  listHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  listTitle: { fontSize: 13, fontWeight: '800', color: COLORS.muted, letterSpacing: 0.6, textTransform: 'uppercase' },
  listCount: { backgroundColor: COLORS.mint, paddingHorizontal: 9, paddingVertical: 2, borderRadius: 999 },
  listCountText: { fontSize: 12, fontWeight: '800', color: '#166534' },

  birdRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', padding: 12, borderRadius: 20, marginBottom: 10, borderWidth: 1, borderColor: '#E5EDE6' },
  birdAvatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: COLORS.mint, justifyContent: 'center', alignItems: 'center', overflow: 'hidden' },
  birdImg: { width: 46, height: 46 },
  birdName: { fontSize: 15.5, fontWeight: '800', color: COLORS.deep },
  birdSci: { fontSize: 12, color: COLORS.muted, fontStyle: 'italic', marginTop: 1 },
  countPill: { backgroundColor: '#F1F5F1', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  countPillText: { fontSize: 13, fontWeight: '800', color: '#374151' },

  emptyState: { alignItems: 'center', paddingVertical: 28, paddingHorizontal: 24 },
  emptyIcon: { width: 72, height: 72, borderRadius: 36, backgroundColor: COLORS.mint, justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: COLORS.deep },
  emptyText: { fontSize: 13.5, color: COLORS.muted, textAlign: 'center', marginTop: 4, lineHeight: 20 },

  /* footer */
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 14, backgroundColor: '#fff', borderTopLeftRadius: 26, borderTopRightRadius: 26, elevation: 12, shadowColor: '#06180F', shadowOpacity: 0.1, shadowRadius: 12, shadowOffset: { width: 0, height: -4 } },
  stopButton: { flexDirection: 'row', gap: 10, height: 56, borderRadius: 999, borderWidth: 1.5, borderColor: COLORS.primary, backgroundColor: COLORS.mint, justifyContent: 'center', alignItems: 'center' },
  stopButtonText: { color: COLORS.primary, fontSize: 16, fontWeight: '800' },
});

export default ActiveCensusScreen;