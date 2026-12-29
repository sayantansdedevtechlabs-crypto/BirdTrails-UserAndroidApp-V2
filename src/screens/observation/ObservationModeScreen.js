import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  StatusBar,
  Platform,
  PermissionsAndroid,
  Alert,
  ActivityIndicator,
  Linking,
  Animated,
  Easing,
  AccessibilityInfo,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
// Relative import: the old absolute /Users/... path only worked on one computer
import { useGeofence } from '../../hooks/useGeofence';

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
    <Pressable onPress={onPress} onPressIn={() => to(0.98)} onPressOut={() => to(1)} accessibilityRole="button" accessibilityLabel={label}>
      <Animated.View style={[style, { transform: [{ scale: s }] }]}>{children}</Animated.View>
    </Pressable>
  );
};

/* A soft pulsing dot for the "inside the zone" state */
const PulseDot = ({ color, reduce }) => {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce) return undefined;
    const loop = Animated.loop(Animated.timing(v, { toValue: 1, duration: 1600, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [reduce, v]);
  return (
    <View style={{ width: 14, height: 14, justifyContent: 'center', alignItems: 'center' }}>
      <Animated.View style={{ position: 'absolute', width: 14, height: 14, borderRadius: 7, backgroundColor: color, opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 2.6] }) }] }} />
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color }} />
    </View>
  );
};

const ObservationModeScreen = ({ navigation }) => {
  // 1. Location status
  const { isWithinBoundary, loading } = useGeofence();

  // ⚠️ TEMPORARY DEV OVERRIDE (uncomment the line below to bypass GPS checks on an emulator)
  // const isWithinBoundary = true;

  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();

  const [permissionGranted, setPermissionGranted] = useState(false);
  const [permissionChecked, setPermissionChecked] = useState(false);

  // Message at the bottom + shake of the status card when a locked option is tapped
  const [toast, setToast] = useState(null);
  const toastAnim = useRef(new Animated.Value(0)).current;
  const toastTimer = useRef(null);
  const shake = useRef(new Animated.Value(0)).current;

  const showToast = (msg) => {
    clearTimeout(toastTimer.current);
    setToast(msg);
    Animated.timing(toastAnim, { toValue: 1, duration: 220, useNativeDriver: true }).start();
    toastTimer.current = setTimeout(() => {
      Animated.timing(toastAnim, { toValue: 0, duration: 220, useNativeDriver: true }).start(() => setToast(null));
    }, 3400);
  };
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const shakeStatus = () => {
    if (reduce) return;
    Animated.sequence([
      Animated.timing(shake, { toValue: 8, duration: 60, useNativeDriver: true }),
      Animated.timing(shake, { toValue: -8, duration: 60, useNativeDriver: true }),
      Animated.timing(shake, { toValue: 5, duration: 60, useNativeDriver: true }),
      Animated.timing(shake, { toValue: 0, duration: 60, useNativeDriver: true }),
    ]).start();
  };

  // 2. Request permission on load (Android 12+)
  useEffect(() => {
    const requestLocationPermission = async () => {
      if (Platform.OS === 'android') {
        try {
          const granted = await PermissionsAndroid.requestMultiple([
            PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
            PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
          ]);

          if (
            granted['android.permission.ACCESS_FINE_LOCATION'] === PermissionsAndroid.RESULTS.GRANTED ||
            granted['android.permission.ACCESS_COARSE_LOCATION'] === PermissionsAndroid.RESULTS.GRANTED
          ) {
            setPermissionGranted(true);
          } else {
            // Give the user feedback if it gets denied silently
            Alert.alert('Permission Required', 'GPS permission is required to verify the wetlands boundary. Please enable it in your phone settings.');
            setPermissionGranted(false);
          }
        } catch (err) {
          console.warn(err);
        }
      } else {
        // On iOS, permissions are handled through the Geolocation library
        setPermissionGranted(true);
      }
      setPermissionChecked(true);
    };

    // Slight delay so the screen is fully mounted before the native alert appears
    const timer = setTimeout(requestLocationPermission, 500);
    return () => clearTimeout(timer);
  }, []);

  const isRestricted = !isWithinBoundary;
  const locked = !loading && isRestricted;
  const needsPermission = permissionChecked && !permissionGranted;

  const handleModePress = (screen) => {
    if (loading) { showToast('Still checking your location. One moment…'); return; }
    if (isRestricted) {
      showToast('You must be within the East Kolkata Wetlands to log observations.');
      shakeStatus();
      return;
    }
    navigation.navigate(screen);
  };

  /* ---------- status card ---------- */
  let status;
  if (loading) {
    status = { tint: '#F1F5F9', border: '#E2E8F0', iconBg: '#E2E8F0', icon: 'compass-outline', iconColor: '#475569', title: 'Verifying location…', sub: 'Checking GPS…', titleColor: '#334155' };
  } else if (needsPermission) {
    status = { tint: '#FEF3C7', border: '#FDE68A', iconBg: '#FDE68A', icon: 'crosshairs-off', iconColor: '#B45309', title: 'Location permission needed', sub: 'Allow location access so we can confirm you are inside the wetlands.', titleColor: '#92400E', action: true };
  } else if (isRestricted) {
    status = { tint: '#FEE2E2', border: '#FCA5A5', iconBg: '#FECACA', icon: 'map-marker-remove', iconColor: '#991B1B', title: 'Outside boundary', sub: 'Logging disabled.', titleColor: '#991B1B' };
  } else {
    status = { tint: '#DCFCE7', border: '#86EFAC', iconBg: '#BBF7D0', icon: 'map-marker-check', iconColor: '#166534', title: 'Inside EKW zone', sub: 'You can start logging.', titleColor: '#166534', pulse: true };
  }

  const modes = [
    {
      key: 'RandomObservation',
      title: 'Random Observation',
      desc: 'Log individual bird sightings with photos and notes. Perfect for casual birdwatching.',
      icon: 'camera-outline',
      tint: '#DCFCE7',
      color: '#166534',
      accent: COLORS.primary,
      time: '2-5 minutes',
      timeIcon: 'clock-outline',
    },
    {
      key: 'CensusSetup',
      title: 'Census Mode',
      desc: 'Scientific bird counting sessions (Point or Total Count). Requires strict adherence to protocol.',
      icon: 'chart-bar',
      tint: '#E0E7FF',
      color: '#3730A3',
      accent: COLORS.indigo,
      time: '10 or 30 minutes',
      timeIcon: 'timer-sand',
    },
  ];

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />

      <ScrollView contentContainerStyle={{ paddingBottom: 24 }} showsVerticalScrollIndicator={false} overScrollMode="never" style={{ flex: 1 }}>
        {/* HEADER */}
        <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
          <MaterialCommunityIcons name="binoculars" size={200} color="rgba(255,255,255,0.05)" style={styles.watermark} />
          <View style={styles.navBar}>
            <Pressable onPress={() => navigation.goBack()} style={styles.backBtn} accessibilityRole="button" accessibilityLabel="Go back" hitSlop={8}
              android_ripple={{ color: 'rgba(255,255,255,0.3)', borderless: true }}>
              <MaterialCommunityIcons name="arrow-left" size={24} color="#fff" />
            </Pressable>
            <View style={{ width: 44 }} />
          </View>
          <Text style={styles.kicker}>Field mode</Text>
          <Text style={styles.headerTitle}>Start Observation</Text>
          <Text style={styles.headerSub}>Choose how you want to record birds today.</Text>
        </View>

        <View style={styles.body}>
          {/* LOCATION STATUS */}
          <FadeUp reduce={reduce} delay={80}>
            <Animated.View
              style={[styles.statusCard, { backgroundColor: status.tint, borderColor: status.border, transform: [{ translateX: shake }] }]}
              accessibilityLiveRegion="polite"
            >
              <View style={[styles.statusIcon, { backgroundColor: status.iconBg }]}>
                {loading ? <ActivityIndicator size="small" color={status.iconColor} /> : <MaterialCommunityIcons name={status.icon} size={26} color={status.iconColor} />}
              </View>
              <View style={styles.statusTextContainer}>
                <View style={styles.statusTitleRow}>
                  <Text style={[styles.statusTitle, { color: status.titleColor }]}>{status.title}</Text>
                  {status.pulse ? <PulseDot color="#16A34A" reduce={reduce} /> : null}
                </View>
                <Text style={styles.statusSubtitle}>{status.sub}</Text>
                {status.action ? (
                  <Pressable onPress={() => Linking.openSettings()} style={styles.settingsBtn} accessibilityRole="button" accessibilityLabel="Open phone settings">
                    <MaterialCommunityIcons name="cog-outline" size={16} color="#92400E" />
                    <Text style={styles.settingsBtnText}>Open settings</Text>
                  </Pressable>
                ) : null}
              </View>
            </Animated.View>
          </FadeUp>

          {/* MODE CARDS */}
          {modes.map((m, i) => (
            <FadeUp key={m.key} reduce={reduce} delay={180 + i * 100}>
              <PressScale
                label={`${m.title}. ${locked ? 'Locked, outside the wetlands.' : m.desc}`}
                onPress={() => handleModePress(m.key)}
                style={[styles.card, locked && styles.cardDisabled]}
              >
                <MaterialCommunityIcons name={m.icon} size={150} color={locked ? 'rgba(0,0,0,0.03)' : `${m.accent}12`} style={styles.cardWatermark} />

                <View style={styles.cardHeader}>
                  <View style={[styles.iconCircle, { backgroundColor: locked ? '#E5E7EB' : m.tint }]}>
                    <MaterialCommunityIcons name={m.icon} size={28} color={locked ? '#9CA3AF' : m.color} />
                  </View>
                  <Text style={[styles.cardTitle, locked && { color: '#6B7280' }]}>{m.title}</Text>
                </View>

                <Text style={styles.cardDescription}>{m.desc}</Text>

                <View style={styles.cardFooter}>
                  <View style={styles.timeTag}>
                    <MaterialCommunityIcons name={m.timeIcon} size={14} color="#4B5563" />
                    <Text style={styles.timeText}>{m.time}</Text>
                  </View>
                  {locked ? (
                    <View style={styles.lockPill}>
                      <MaterialCommunityIcons name="lock" size={14} color="#6B7280" />
                      <Text style={styles.lockText}>Locked</Text>
                    </View>
                  ) : (
                    <View style={[styles.goBtn, { backgroundColor: m.accent }]}>
                      <Text style={styles.goText}>Start</Text>
                      <MaterialCommunityIcons name="arrow-right" size={16} color="#fff" />
                    </View>
                  )}
                </View>
              </PressScale>
            </FadeUp>
          ))}
        </View>
      </ScrollView>

      {/* TOAST */}
      {toast ? (
        <Animated.View
          pointerEvents="none"
          style={[styles.toast, { bottom: insets.bottom + 90, opacity: toastAnim, transform: [{ translateY: toastAnim.interpolate({ inputRange: [0, 1], outputRange: [20, 0] }) }] }]}
        >
          <MaterialCommunityIcons name="information-outline" size={20} color="#fff" />
          <Text style={styles.toastText}>{toast}</Text>
        </Animated.View>
      ) : null}

      {/* EXPERT REVIEW FOOTER (same as before: no action attached yet) */}
      <Pressable style={[styles.footerLink, { paddingBottom: insets.bottom + 16 }]} accessibilityRole="button" accessibilityLabel="Can't identify? Submit for expert review"
        android_ripple={{ color: 'rgba(56,124,68,0.1)' }}>
        <View style={styles.footerContent}>
          <View style={styles.footerIcon}>
            <MaterialCommunityIcons name="help-circle-outline" size={22} color={COLORS.primary} />
          </View>
          <Text style={styles.footerText}>Can't identify? Submit for expert review</Text>
        </View>
        <MaterialCommunityIcons name="chevron-right" size={22} color={COLORS.primary} />
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.page },

  /* header */
  header: { backgroundColor: COLORS.deep, paddingHorizontal: 20, paddingBottom: 66, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, overflow: 'hidden' },
  watermark: { position: 'absolute', right: -40, top: 30 },
  navBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  backBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)', justifyContent: 'center', alignItems: 'center' },
  kicker: { color: COLORS.sun, fontSize: 12.5, fontWeight: '800', letterSpacing: 0.4 },
  headerTitle: { fontSize: 30, fontWeight: '800', color: '#fff', letterSpacing: -0.7, marginTop: 2 },
  headerSub: { fontSize: 15, color: 'rgba(255,255,255,0.78)', marginTop: 5 },

  body: { paddingHorizontal: 20 },

  /* status */
  statusCard: { flexDirection: 'row', alignItems: 'center', padding: 16, borderRadius: 24, marginTop: -40, marginBottom: 18, borderWidth: 1.5, elevation: 5, shadowColor: '#06180F', shadowOpacity: 0.1, shadowRadius: 14, shadowOffset: { width: 0, height: 6 } },
  statusIcon: { width: 50, height: 50, borderRadius: 25, justifyContent: 'center', alignItems: 'center' },
  statusTextContainer: { marginLeft: 14, flex: 1 },
  statusTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  statusTitle: { fontSize: 16.5, fontWeight: '800' },
  statusSubtitle: { fontSize: 13.5, color: '#4B5563', marginTop: 2, lineHeight: 19 },
  settingsBtn: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, marginTop: 10, backgroundColor: '#FDE68A', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999 },
  settingsBtnText: { color: '#92400E', fontSize: 13, fontWeight: '800' },

  /* mode cards */
  card: { backgroundColor: '#fff', borderRadius: 28, padding: 22, marginBottom: 16, borderWidth: 1, borderColor: '#E5EDE6', overflow: 'hidden', elevation: 3, shadowColor: '#06180F', shadowOpacity: 0.07, shadowRadius: 12, shadowOffset: { width: 0, height: 5 } },
  cardDisabled: { backgroundColor: '#F3F4F6', borderColor: '#E5E7EB', elevation: 0, shadowOpacity: 0 },
  cardWatermark: { position: 'absolute', right: -20, top: -10 },
  cardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 14, gap: 14 },
  iconCircle: { width: 54, height: 54, borderRadius: 19, justifyContent: 'center', alignItems: 'center' },
  cardTitle: { flex: 1, fontSize: 21, fontWeight: '800', color: COLORS.deep, letterSpacing: -0.4 },
  cardDescription: { fontSize: 14.5, color: COLORS.muted, lineHeight: 22, marginBottom: 18 },
  cardFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderTopColor: '#EEF2EE', paddingTop: 14 },
  timeTag: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F1F5F1', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  timeText: { fontSize: 12.5, color: '#4B5563', marginLeft: 6, fontWeight: '700' },
  goBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingVertical: 9, borderRadius: 999 },
  goText: { color: '#fff', fontSize: 14, fontWeight: '800' },
  lockPill: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#E5E7EB', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999 },
  lockText: { fontSize: 13, fontWeight: '800', color: '#6B7280' },

  /* toast */
  toast: { position: 'absolute', left: 20, right: 20, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: COLORS.deep, paddingHorizontal: 16, paddingVertical: 14, borderRadius: 16, elevation: 8 },
  toastText: { flex: 1, color: '#fff', fontSize: 14, fontWeight: '600', lineHeight: 19 },

  /* footer */
  footerLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 16, backgroundColor: '#fff', borderTopLeftRadius: 26, borderTopRightRadius: 26, elevation: 12, shadowColor: '#06180F', shadowOpacity: 0.1, shadowRadius: 12, shadowOffset: { width: 0, height: -4 } },
  footerContent: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  footerIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: COLORS.mint, justifyContent: 'center', alignItems: 'center' },
  footerText: { marginLeft: 12, fontSize: 14.5, color: COLORS.primary, fontWeight: '800', flex: 1 },
});

export default ObservationModeScreen;