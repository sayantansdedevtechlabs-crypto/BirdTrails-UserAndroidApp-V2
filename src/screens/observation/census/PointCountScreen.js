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
  BackHandler,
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
import { ObservationContext } from '../../../context/ObservationContext';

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

const PointCountScreen = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();

  const TOTAL_TIME = 600; // 10 Minutes
  const MAX_DRIFT = 15; // Meters allowed

  const [timeLeft, setTimeLeft] = useState(TOTAL_TIME);
  const [sessionBirds, setSessionBirds] = useState([]);
  const [startLocation, setStartLocation] = useState(null);

  // State for Custom Session Name
  const [sessionName, setSessionName] = useState('');
  const [nameFocused, setNameFocused] = useState(false);

  const sessionBirdsRef = useRef([]);

  const [currentDrift, setCurrentDrift] = useState(0);
  const [isDrifting, setIsDrifting] = useState(false);
  const isDriftingRef = useRef(false); // fresh value inside the GPS callback
  const endedRef = useRef(false);

  const { addObservation } = useContext(ObservationContext);
  const timerRef = useRef(null);
  const watchRef = useRef(null);

  const totalCount = sessionBirds.reduce((sum, item) => sum + (parseInt(item.count, 10) || 0), 0);
  const uniqueSpecies = sessionBirds.length;
  const minutesElapsed = Math.ceil((TOTAL_TIME - timeLeft) / 60);

  useEffect(() => {
    const backAction = () => {
      Alert.alert('Exit Session?', 'Are you sure you want to discard this session?', [
        { text: 'Cancel', onPress: () => null, style: 'cancel' },
        { text: 'YES', onPress: () => navigation.goBack() },
      ]);
      return true;
    };
    const backHandler = BackHandler.addEventListener('hardwareBackPress', backAction);
    return () => backHandler.remove();
  }, []);

  useEffect(() => {
    sessionBirdsRef.current = sessionBirds;
  }, [sessionBirds]);

  useEffect(() => {
    startSession();
    return () => stopSession();
  }, []);

  // Side effects of the countdown live here (not inside the state updater), and this effect
  // always sees the latest state, so auto-submit saves the real name, location and minutes.
  useEffect(() => {
    if (timeLeft === 60) {
      Vibration.vibrate();
      Alert.alert('1 Minute Remaining', 'Prepare to finalize your count.');
    }
    if (timeLeft <= 0 && !endedRef.current) {
      endedRef.current = true;
      clearInterval(timerRef.current);
      handleAutoSubmit();
    }
  }, [timeLeft]);

  const startSession = () => {
    Geolocation.getCurrentPosition(
      (pos) => {
        const start = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        setStartLocation(start);

        timerRef.current = setInterval(() => {
          setTimeLeft((prev) => Math.max(0, prev - 1));
        }, 1000);

        watchRef.current = Geolocation.watchPosition(
          (position) => {
            const curr = { lat: position.coords.latitude, lon: position.coords.longitude };
            const from = turf.point([start.lon, start.lat]);
            const to = turf.point([curr.lon, curr.lat]);
            const dist = turf.distance(from, to, { units: 'meters' });

            setCurrentDrift(dist);

            if (dist > MAX_DRIFT) {
              if (!isDriftingRef.current) Vibration.vibrate();
              isDriftingRef.current = true;
              setIsDrifting(true);
            } else {
              isDriftingRef.current = false;
              setIsDrifting(false);
            }
          },
          (err) => console.log(err),
          { enableHighAccuracy: true, distanceFilter: 2 }
        );
      },
      (err) => Alert.alert('GPS Error', 'Ensure location is on.'),
      { enableHighAccuracy: true }
    );
  };

  const stopSession = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (watchRef.current !== null) Geolocation.clearWatch(watchRef.current);
  };

  const handleAddBird = (bird, count, location) => {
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
    if (isDrifting) {
      Alert.alert('Out of Bounds', 'Return to station to log birds.');
      return;
    }
    navigation.navigate('CensusSelectBird', { onSelect: handleAddBird });
  };

  const handleAutoSubmit = () => {
    stopSession();
    const finalBirds = sessionBirdsRef.current;
    const finalTotal = finalBirds.reduce((sum, item) => sum + (parseInt(item.count, 10) || 0), 0);

    if (finalBirds.length === 0) {
      Alert.alert("Time's Up", 'No birds recorded. Session discarded.', [
        { text: 'OK', onPress: () => navigation.goBack() },
      ]);
      return;
    }

    saveToLog(finalBirds, finalTotal);
    Alert.alert('Session Complete', 'Time is up. Data saved.');
  };

  const handleManualSubmit = () => {
    if (sessionBirds.length === 0) {
      Alert.alert('Empty Session', 'Discard session?', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Discard', style: 'destructive', onPress: () => navigation.goBack() },
      ]);
      return;
    }

    Alert.alert('Finish Session?', `Recorded ${totalCount} birds.`, [
      { text: 'Resume', style: 'cancel' },
      {
        text: 'Submit Now',
        onPress: () => {
          endedRef.current = true;
          stopSession();
          saveToLog(sessionBirds, totalCount);
        },
      },
    ]);
  };

  const saveToLog = async (birdsToSave, totalToSave) => {
    const censusLog = {
      id: Date.now().toString(),
      type: 'point_count',
      birdName: null,
      birdSci: null,
      count: null,
      // Saves the custom name, or defaults to "Point Count Station"
      locationName: sessionName.trim() ? `Point Count: ${sessionName.trim()}` : `Point Count Station`,
      notes: `Duration: ${minutesElapsed} minutes. Total Birds: ${totalToSave}. Unique Species: ${birdsToSave.length}`,
      censusData: birdsToSave,
      timestamp: new Date().toISOString(),
      lat: startLocation?.lat,
      lng: startLocation?.lon,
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
  const getDriftText = () => (isDrifting ? `Off Station (${currentDrift.toFixed(1)}m)` : 'On Station');

  /* ---------- derived UI state ---------- */
  const progress = Math.max(0, Math.min(1, timeLeft / TOTAL_TIME));
  const lowTime = timeLeft < 60;
  const tone = timeLeft <= 10 ? COLORS.danger : lowTime ? COLORS.warn : COLORS.indigo;
  const driftPct = Math.max(0, Math.min(1, currentDrift / MAX_DRIFT));
  const driftColor = isDrifting ? COLORS.danger : driftPct > 0.6 ? COLORS.warn : COLORS.primary;

  const statusBadge = isDrifting
    ? { icon: 'map-marker-alert', bg: '#FEE2E2', border: '#FCA5A5', fg: '#991B1B' }
    : { icon: 'map-marker-check', bg: '#DCFCE7', border: '#86EFAC', fg: '#166534' };

  const stats = [
    { icon: 'bird', value: uniqueSpecies, label: 'Species' },
    { icon: 'counter', value: totalCount, label: 'Total Birds' },
    { icon: 'timer-outline', value: minutesElapsed, label: 'Minutes' },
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
          {item.scientific_name ? <Text style={styles.birdSci} numberOfLines={1}>{item.scientific_name}</Text> : null}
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
            <PulseRing color={tone} active={lowTime} reduce={reduce} />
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
          <Text style={styles.modeText}>Point Count Census • 10 minutes</Text>

          {/* Drift meter */}
          <View style={styles.driftWrap}>
            <View style={styles.driftRow}>
              <Text style={styles.driftLabel}>Drift from station</Text>
              <Text style={[styles.driftValue, isDrifting && { color: '#991B1B' }]}>
                {currentDrift.toFixed(1)} m / {MAX_DRIFT} m
              </Text>
            </View>
            <View style={styles.driftTrack}>
              <View style={[styles.driftFill, { width: `${driftPct * 100}%`, backgroundColor: driftColor }]} />
            </View>
          </View>
        </View>
      </FadeUp>

      {/* SESSION NAME */}
      <FadeUp reduce={reduce} delay={140}>
        <View style={[styles.nameInputContainer, nameFocused && styles.nameFocused]}>
          <MaterialCommunityIcons name="pencil-outline" size={20} color={nameFocused ? COLORS.indigo : '#9CA3AF'} />
          <TextInput
            style={styles.nameInput}
            placeholder="Session Name (Optional)..."
            placeholderTextColor="#9CA3AF"
            value={sessionName}
            onChangeText={setSessionName}
            onFocus={() => setNameFocused(true)}
            onBlur={() => setNameFocused(false)}
            maxLength={40}
            accessibilityLabel="Session name, optional"
          />
          {sessionName.length > 0 ? <Text style={styles.nameCount}>{sessionName.length}/40</Text> : null}
        </View>
      </FadeUp>

      {/* LOG BUTTON */}
      <FadeUp reduce={reduce} delay={200}>
        <PressScale
          label={isDrifting ? 'Return to station to log' : 'Log sighting'}
          onPress={onAddPress}
          style={[styles.addButton, isDrifting && styles.disabledBtn]}
        >
          <MaterialCommunityIcons name={isDrifting ? 'lock' : 'plus-circle-outline'} size={24} color="#fff" />
          <Text style={styles.addBtnText}>{isDrifting ? 'Return to Station to Log' : 'Log Sighting'}</Text>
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
        <Text style={styles.listHeader}>Species Recorded</Text>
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
      <Text style={styles.emptyTitle}>Waiting for observations…</Text>
      <Text style={styles.emptyText}>Tap “Log Sighting” as you see or hear each species.</Text>
    </View>
  );

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />

      {/* HEADER */}
      <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
        <MaterialCommunityIcons name="target" size={190} color="rgba(255,255,255,0.05)" style={styles.watermark} />
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.kicker}>Point count • live</Text>
            <Text style={styles.headerTitle} accessibilityRole="header">Census Session</Text>
          </View>
          <View
            style={[styles.badge, { backgroundColor: statusBadge.bg, borderColor: statusBadge.border }]}
            accessibilityLiveRegion="polite"
          >
            <MaterialCommunityIcons name={statusBadge.icon} size={14} color={statusBadge.fg} />
            <Text style={[styles.badgeText, { color: statusBadge.fg }]}>{getDriftText()}</Text>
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
        <PressScale label="End session and submit" onPress={handleManualSubmit} style={styles.submitBtn}>
          <MaterialCommunityIcons name="check-circle-outline" size={22} color={COLORS.primary} />
          <Text style={styles.submitText}>End Session & Submit</Text>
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

  driftWrap: { width: '100%', marginTop: 16, paddingTop: 14, borderTopWidth: 1, borderTopColor: '#EEF2EE' },
  driftRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  driftLabel: { fontSize: 12.5, color: COLORS.muted, fontWeight: '700' },
  driftValue: { fontSize: 13, color: COLORS.deep, fontWeight: '800', fontVariant: ['tabular-nums'] },
  driftTrack: { height: 6, backgroundColor: '#E5EDE6', borderRadius: 3, overflow: 'hidden' },
  driftFill: { height: '100%', borderRadius: 3 },

  /* session name */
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
  birdSci: { fontSize: 12, color: COLORS.muted, fontStyle: 'italic', marginTop: 1 },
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

export default PointCountScreen;