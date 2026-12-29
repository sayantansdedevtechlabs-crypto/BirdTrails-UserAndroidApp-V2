import React, { useState, useEffect, useRef, useContext } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Alert,
  FlatList,
  StatusBar,
  Platform,
  Vibration,
  TextInput,
  KeyboardAvoidingView,
  Image,
  Animated,
  Easing,
  AccessibilityInfo,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import Geolocation from '@react-native-community/geolocation';
import * as turf from '@turf/turf';
import { CommonActions } from '@react-navigation/native';
// Relative imports (the old absolute /Users/... paths only worked on one computer)
import { ObservationContext } from '../../../../context/ObservationContext';
import { EKW_BOUNDARY } from '../../../../geofence_coord/ekwBoundary';

const COLORS = {
  primary: '#387C44',
  deep: '#0B1F14',
  mint: '#DCFCE7',
  page: '#F4F8F4',
  sun: '#F2C14E',
  muted: '#6B7280',
  indigo: '#4338CA',
  danger: '#DC2626',
  warn: '#D97706',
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
    Animated.timing(v, { toValue: 1, duration: 450, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [reduce, delay, v]);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
};

const PressScale = ({ onPress, style, children, label, disabled }) => {
  const s = useRef(new Animated.Value(1)).current;
  const to = (x) => Animated.spring(s, { toValue: x, useNativeDriver: true, speed: 30, bounciness: 5 }).start();
  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => to(0.98)}
      onPressOut={() => to(1)}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
    >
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

const TotalCountScreen = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();

  const TOTAL_TIME = 1800; // 30 Minutes

  const [timeLeft, setTimeLeft] = useState(TOTAL_TIME);
  const [sessionBirds, setSessionBirds] = useState([]);
  const [distanceWalked, setDistanceWalked] = useState(0);
  const [isOutside, setIsOutside] = useState(false);
  const [isSessionActive, setIsSessionActive] = useState(true);

  // State for Custom Session Name
  const [sessionName, setSessionName] = useState('');
  const [nameFocused, setNameFocused] = useState(false);

  const { addObservation } = useContext(ObservationContext);

  const timerRef = useRef(null);
  const watchRef = useRef(null);
  const lastPointRef = useRef(null);
  const routePathRef = useRef([]);
  const isOutsideRef = useRef(false); // fresh value inside the GPS callback
  const endedRef = useRef(false);

  const totalCount = sessionBirds.reduce((sum, item) => sum + (parseInt(item.count, 10) || 0), 0);
  const uniqueSpecies = sessionBirds.length;
  const minutesElapsed = Math.ceil((TOTAL_TIME - timeLeft) / 60);

  useEffect(() => {
    startSession();
    return () => stopSession();
  }, []);

  // Countdown side effects live here (not inside the state updater). This effect always sees the
  // latest birds, distance and name, so auto-submit saves the real data instead of an empty session.
  useEffect(() => {
    if (timeLeft === 60 && isSessionActive) {
      Vibration.vibrate();
      Alert.alert('1 Minute Left', 'Wrap up your transect.');
    }
    if (timeLeft <= 0 && !endedRef.current) {
      endedRef.current = true;
      handleAutoSubmit();
    }
  }, [timeLeft]);

  const startSession = () => {
    setIsSessionActive(true);
    const polyCoords = EKW_BOUNDARY.map((p) => [p.longitude, p.latitude]);
    const first = polyCoords[0];
    const last = polyCoords[polyCoords.length - 1];
    if (first[0] !== last[0] || first[1] !== last[1]) {
      polyCoords.push(first);
    }
    const ekwPoly = turf.polygon([polyCoords]);

    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => Math.max(0, prev - 1));
    }, 1000);

    watchRef.current = Geolocation.watchPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        const currentPoint = { latitude, longitude };

        const pt = turf.point([longitude, latitude]);
        const inside = turf.booleanPointInPolygon(pt, ekwPoly);

        if (!isOutsideRef.current && !inside) Vibration.vibrate();
        isOutsideRef.current = !inside;
        setIsOutside(!inside);

        if (inside) {
          if (!lastPointRef.current) {
            lastPointRef.current = currentPoint;
            routePathRef.current.push(currentPoint);
          } else {
            const from = turf.point([lastPointRef.current.longitude, lastPointRef.current.latitude]);
            const to = turf.point([longitude, latitude]);
            const distKm = turf.distance(from, to, { units: 'kilometers' });

            if (distKm > 0.01) {
              setDistanceWalked((d) => d + distKm);
              routePathRef.current.push(currentPoint);
              lastPointRef.current = currentPoint;
            }
          }
        }
      },
      (err) => console.log('GPS Error', err),
      { enableHighAccuracy: true, distanceFilter: 5 }
    );
  };

  const stopSession = () => {
    setIsSessionActive(false);
    if (timerRef.current) clearInterval(timerRef.current);
    if (watchRef.current !== null) Geolocation.clearWatch(watchRef.current);
  };

  const handleAddBird = (bird, count, location) => {
    if (!isSessionActive) return;

    setSessionBirds((prev) => {
      const existingIndex = prev.findIndex((b) => b.birdId === bird.id);
      if (existingIndex >= 0) {
        return prev.map((b, i) =>
          i === existingIndex
            ? { ...b, count: ((parseInt(b.count, 10) || 0) + (parseInt(count, 10) || 0)).toString() }
            : b
        );
      }
      const newEntry = {
        id: Date.now().toString(),
        birdId: bird.id,
        name: bird.common_name,
        scientific_name: bird.scientific_name,
        image: bird.image,
        count: count,
        location: location,
      };
      return [newEntry, ...prev];
    });
  };

  const onAddPress = () => {
    if (isOutside) {
      Alert.alert('Outside Boundary', 'Please return to the wetlands to log birds.');
      return;
    }
    if (!isSessionActive) {
      Alert.alert('Session Ended', 'You cannot add birds after the session has ended.');
      return;
    }
    navigation.navigate('CensusSelectBird', { onSelect: handleAddBird });
  };

  const handleManualSubmit = () => {
    if (sessionBirds.length === 0) {
      Alert.alert('Empty Session', 'Discard session?', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Discard', style: 'destructive', onPress: () => navigation.goBack() },
      ]);
      return;
    }

    Alert.alert('Finish Census?', `Recorded ${totalCount} birds over ${distanceWalked.toFixed(2)}km.`, [
      { text: 'Resume', style: 'cancel' },
      {
        text: 'Submit',
        onPress: () => {
          endedRef.current = true;
          stopSession();
          saveToLog('Manual');
        },
      },
    ]);
  };

  const handleAutoSubmit = () => {
    stopSession();
    if (sessionBirds.length === 0) {
      Alert.alert("Time's Up", 'No data recorded.', [{ text: 'OK', onPress: () => navigation.goBack() }]);
      return;
    }
    saveToLog('Auto');
    Alert.alert("Time's Up", 'Session saved automatically.');
  };

  const saveToLog = async (type) => {
    // Formats the location name based on user input
    const formattedLocationName = sessionName.trim()
      ? `Total Count: ${sessionName.trim()} (${distanceWalked.toFixed(2)}km)`
      : `Transect Route (${distanceWalked.toFixed(2)}km)`;

    const censusLog = {
      id: Date.now().toString(),
      type: 'total_count',
      birdName: null,
      birdSci: null,
      count: null,
      locationName: formattedLocationName,
      notes: `Total Count (${type}): Walked ${distanceWalked.toFixed(2)}km in ${minutesElapsed} mins. Total Birds: ${totalCount}. Route Data: ${JSON.stringify(routePathRef.current)}`,
      censusData: sessionBirds,
      timestamp: new Date().toISOString(),
      lat: routePathRef.current[0]?.latitude || null,
      lng: routePathRef.current[0]?.longitude || null,
      isSynced: false,
    };

    await addObservation(censusLog);

    navigation.dispatch(
      CommonActions.reset({
        index: 0,
        routes: [{ name: 'MainApp', params: { screen: 'Logs' } }],
      })
    );
  };

  const formatTime = (s) => `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, '0')}`;

  /* ---------- derived UI state ---------- */
  const progress = Math.max(0, Math.min(1, timeLeft / TOTAL_TIME));
  const lowTime = timeLeft < 60;
  const tone = timeLeft <= 10 ? COLORS.danger : lowTime ? COLORS.warn : COLORS.indigo;
  const locked = isOutside || !isSessionActive;

  const statusBadge = isOutside
    ? { text: 'Outside Boundary', icon: 'map-marker-alert', bg: '#FEE2E2', border: '#FCA5A5', fg: '#991B1B' }
    : { text: 'Recording Path', icon: 'map-marker-path', bg: '#DCFCE7', border: '#86EFAC', fg: '#166534' };

  const stats = [
    { icon: 'bird', value: uniqueSpecies, label: 'Species' },
    { icon: 'counter', value: totalCount, label: 'Total Birds' },
    { icon: 'map-marker-distance', value: distanceWalked.toFixed(2), label: 'Km Walked' },
  ];

  const renderBird = ({ item }) => (
    <FadeUp reduce={reduce}>
      <View style={styles.birdRow}>
        <View style={styles.birdAvatar}>
          {item.image ? (
            <Image source={item.image} style={styles.birdImg} resizeMode="cover" />
          ) : (
            <MaterialCommunityIcons name="bird" size={22} color={COLORS.primary} />
          )}
        </View>
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={styles.birdName} numberOfLines={1}>{item.name}</Text>
          {item.location ? (
            <Text style={styles.coordText}>
              {item.location.lat.toFixed(4)}, {item.location.lon.toFixed(4)}
            </Text>
          ) : null}
        </View>
        <View style={styles.countBubble}>
          <Text style={styles.itemCount}>×{item.count}</Text>
        </View>
      </View>
    </FadeUp>
  );

  const listHeader = (
    <View>
      {/* TIMER CARD */}
      <FadeUp reduce={reduce} delay={60}>
        <View style={styles.timerCard}>
          <View style={styles.ringArea}>
            <PulseRing color={tone} active={lowTime && isSessionActive} reduce={reduce} />
            <View style={[styles.timerRing, { borderColor: tone }]}>
              <Text
                style={[styles.timeText, { color: lowTime ? tone : COLORS.deep }]}
                accessibilityLabel={`${formatTime(timeLeft)} remaining`}
              >
                {formatTime(timeLeft)}
              </Text>
              <Text style={styles.timeLabel}>remaining</Text>
            </View>
          </View>

          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${progress * 100}%`, backgroundColor: tone }]} />
          </View>
          <Text style={styles.modeText}>{isSessionActive ? 'Active Transect • 30 minutes' : 'Session Finalized'}</Text>
        </View>
      </FadeUp>

      {/* OUTSIDE-BOUNDARY BANNER */}
      {isOutside ? (
        <FadeUp reduce={reduce}>
          <View style={styles.outsideBanner} accessibilityLiveRegion="polite">
            <MaterialCommunityIcons name="map-marker-alert" size={22} color="#991B1B" />
            <Text style={styles.outsideText}>You're outside the EKW boundary. Logging is locked and distance isn't counted until you return.</Text>
          </View>
        </FadeUp>
      ) : null}

      {/* TRAIL NAME */}
      <FadeUp reduce={reduce} delay={140}>
        <View style={[styles.nameInputContainer, nameFocused && styles.nameFocused]}>
          <MaterialCommunityIcons name="pencil-outline" size={20} color={nameFocused ? COLORS.indigo : '#9CA3AF'} />
          <TextInput
            style={styles.nameInput}
            placeholder="Trail Name (Optional)..."
            placeholderTextColor="#9CA3AF"
            value={sessionName}
            onChangeText={setSessionName}
            onFocus={() => setNameFocused(true)}
            onBlur={() => setNameFocused(false)}
            maxLength={40}
            accessibilityLabel="Trail name, optional"
          />
          {sessionName.length > 0 ? <Text style={styles.nameCount}>{sessionName.length}/40</Text> : null}
        </View>
      </FadeUp>

      {/* LOG BUTTON */}
      <FadeUp reduce={reduce} delay={200}>
        <PressScale
          label={isOutside ? 'Return to EKW to log' : 'Log sighting'}
          onPress={onAddPress}
          disabled={!isSessionActive}
          style={[styles.addButton, locked && styles.disabledBtn]}
        >
          <MaterialCommunityIcons name={isOutside ? 'lock' : 'plus-circle-outline'} size={24} color="#fff" />
          <Text style={styles.addBtnText}>{isOutside ? 'Return to EKW to Log' : 'Log Sighting'}</Text>
        </PressScale>
      </FadeUp>

      {/* STATS */}
      <FadeUp reduce={reduce} delay={260}>
        <View style={styles.statsRow}>
          {stats.map((s) => (
            <View key={s.label} style={styles.statItem}>
              <View style={styles.statIcon}>
                <MaterialCommunityIcons name={s.icon} size={18} color={COLORS.primary} />
              </View>
              <Text style={styles.statVal}>{s.value}</Text>
              <Text style={styles.statLabel}>{s.label}</Text>
            </View>
          ))}
        </View>
      </FadeUp>

      <View style={styles.listHeaderRow}>
        <Text style={styles.listHeader}>Birds Recorded</Text>
        <View style={styles.listCount}>
          <Text style={styles.listCountText}>{sessionBirds.length}</Text>
        </View>
      </View>
    </View>
  );

  const listEmpty = (
    <View style={styles.emptyState}>
      <View style={styles.emptyIcon}>
        <MaterialCommunityIcons name="walk" size={34} color={COLORS.primary} />
      </View>
      <Text style={styles.emptyTitle}>Start walking & recording…</Text>
      <Text style={styles.emptyText}>Tap “Log Sighting” as you see or hear each species along your path.</Text>
    </View>
  );

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />

      {/* HEADER */}
      <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
        <MaterialCommunityIcons name="map-marker-path" size={190} color="rgba(255,255,255,0.05)" style={styles.watermark} />
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.kicker}>Total count • live</Text>
            <Text style={styles.headerTitle} accessibilityRole="header">Total Count</Text>
          </View>
          <View
            style={[styles.badge, { backgroundColor: statusBadge.bg, borderColor: statusBadge.border }]}
            accessibilityLiveRegion="polite"
          >
            <MaterialCommunityIcons name={statusBadge.icon} size={14} color={statusBadge.fg} />
            <Text style={[styles.badgeText, { color: statusBadge.fg }]}>{statusBadge.text}</Text>
          </View>
        </View>
      </View>

      {/* CONTENT */}
      <FlatList
        data={sessionBirds}
        keyExtractor={(item) => item.id}
        renderItem={renderBird}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={listEmpty}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 120 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        overScrollMode="never"
        style={{ flex: 1 }}
      />

      {/* FOOTER */}
      <View style={[styles.footer, { paddingBottom: insets.bottom + 16 }]}>
        <PressScale label="Finish and save route" onPress={handleManualSubmit} style={styles.submitBtn}>
          <MaterialCommunityIcons name="flag-checkered" size={22} color={COLORS.primary} />
          <Text style={styles.submitText}>Finish & Save Route</Text>
        </PressScale>
      </View>
    </KeyboardAvoidingView>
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
  timerCard: { backgroundColor: '#fff', marginTop: 10, marginBottom: 14, borderRadius: 28, padding: 22, alignItems: 'center', borderWidth: 1, borderColor: '#E5EDE6', elevation: 5, shadowColor: '#06180F', shadowOpacity: 0.1, shadowRadius: 14, shadowOffset: { width: 0, height: 6 } },
  ringArea: { width: 140, height: 140, justifyContent: 'center', alignItems: 'center', marginBottom: 18 },
  pulseRing: { position: 'absolute', width: 140, height: 140, borderRadius: 70, borderWidth: 3 },
  timerRing: { width: 140, height: 140, borderRadius: 70, borderWidth: 7, justifyContent: 'center', alignItems: 'center', backgroundColor: '#FAFDFA' },
  timeText: { fontSize: 38, fontWeight: '800', letterSpacing: -1, fontVariant: ['tabular-nums'] },
  timeLabel: { fontSize: 12, color: COLORS.muted, fontWeight: '700', marginTop: -2 },
  progressTrack: { width: '100%', height: 8, backgroundColor: '#E5EDE6', borderRadius: 4, overflow: 'hidden', marginBottom: 10 },
  progressFill: { height: '100%', borderRadius: 4 },
  modeText: { fontSize: 13.5, color: COLORS.muted, fontWeight: '700' },

  /* outside banner */
  outsideBanner: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#FEE2E2', borderColor: '#FCA5A5', borderWidth: 1.5, padding: 14, borderRadius: 20, marginBottom: 14 },
  outsideText: { flex: 1, fontSize: 13.5, color: '#7F1D1D', lineHeight: 19, fontWeight: '600' },

  /* trail name */
  nameInputContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', marginBottom: 14, paddingHorizontal: 16, borderRadius: 20, height: 54, borderWidth: 1.5, borderColor: '#E5EDE6' },
  nameFocused: { borderColor: COLORS.indigo },
  nameInput: { flex: 1, marginLeft: 10, fontSize: 15, color: '#111827', paddingVertical: 0 },
  nameCount: { fontSize: 11.5, color: '#9CA3AF', fontWeight: '700', marginLeft: 8 },

  /* log button */
  addButton: { flexDirection: 'row', gap: 10, backgroundColor: COLORS.indigo, height: 58, borderRadius: 20, justifyContent: 'center', alignItems: 'center', marginBottom: 16, elevation: 4, shadowColor: COLORS.indigo, shadowOpacity: 0.3, shadowRadius: 10, shadowOffset: { width: 0, height: 5 } },
  disabledBtn: { backgroundColor: '#9CA3AF', elevation: 0, shadowOpacity: 0 },
  addBtnText: { color: '#fff', fontSize: 16, fontWeight: '800' },

  /* stats */
  statsRow: { flexDirection: 'row', gap: 10, marginBottom: 22 },
  statItem: { flex: 1, backgroundColor: '#fff', paddingVertical: 14, borderRadius: 20, alignItems: 'center', borderWidth: 1, borderColor: '#E5EDE6' },
  statIcon: { width: 34, height: 34, borderRadius: 12, backgroundColor: COLORS.mint, justifyContent: 'center', alignItems: 'center', marginBottom: 8 },
  statVal: { fontSize: 22, fontWeight: '800', color: COLORS.deep, fontVariant: ['tabular-nums'] },
  statLabel: { fontSize: 11.5, color: COLORS.muted, fontWeight: '700', marginTop: 1 },

  /* list */
  listHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  listHeader: { fontSize: 13, fontWeight: '800', color: COLORS.muted, letterSpacing: 0.6, textTransform: 'uppercase' },
  listCount: { backgroundColor: COLORS.mint, paddingHorizontal: 9, paddingVertical: 2, borderRadius: 999 },
  listCountText: { fontSize: 12, fontWeight: '800', color: '#166534' },

  birdRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', padding: 12, borderRadius: 20, marginBottom: 10, borderWidth: 1, borderColor: '#E5EDE6' },
  birdAvatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: COLORS.mint, justifyContent: 'center', alignItems: 'center', overflow: 'hidden' },
  birdImg: { width: 46, height: 46 },
  birdName: { fontSize: 15.5, fontWeight: '800', color: COLORS.deep },
  coordText: { fontSize: 11, color: '#9CA3AF', marginTop: 2, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace' },
  countBubble: { backgroundColor: '#F1F5F1', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  itemCount: { fontSize: 13, fontWeight: '800', color: '#374151' },

  emptyState: { alignItems: 'center', paddingVertical: 24, paddingHorizontal: 24 },
  emptyIcon: { width: 72, height: 72, borderRadius: 36, backgroundColor: COLORS.mint, justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: COLORS.deep },
  emptyText: { fontSize: 13.5, color: COLORS.muted, textAlign: 'center', marginTop: 4, lineHeight: 20 },

  /* footer */
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 14, backgroundColor: '#fff', borderTopLeftRadius: 26, borderTopRightRadius: 26, elevation: 12, shadowColor: '#06180F', shadowOpacity: 0.1, shadowRadius: 12, shadowOffset: { width: 0, height: -4 } },
  submitBtn: { flexDirection: 'row', gap: 10, height: 56, borderRadius: 999, borderWidth: 1.5, borderColor: COLORS.primary, backgroundColor: COLORS.mint, justifyContent: 'center', alignItems: 'center' },
  submitText: { color: COLORS.primary, fontSize: 16, fontWeight: '800' },
});

export default TotalCountScreen;