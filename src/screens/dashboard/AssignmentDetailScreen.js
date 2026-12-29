import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  Alert,
  ActivityIndicator,
  StatusBar,
  Animated,
  Easing,
  AccessibilityInfo,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

// Database & Geofence (relative paths so the project builds on any computer)
import { supabase } from '../../config/supabaseClient';
import { useGeofence } from '../../hooks/useGeofence';

const COLORS = {
  primary: '#387C44',
  deep: '#0B1F14',
  mint: '#DCFCE7',
  page: '#F4F8F4',
  sun: '#F2C14E',
  muted: '#6B7280',
};

/* ---------- helpers (shared look with AssignmentsScreen) ---------- */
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

const PressScale = ({ onPress, style, children, label, disabled }) => {
  const s = useRef(new Animated.Value(1)).current;
  const to = (x) => Animated.spring(s, { toValue: x, useNativeDriver: true, speed: 30, bounciness: 5 }).start();
  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => to(0.98)}
      onPressOut={() => to(1)}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
    >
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

const getMethodologyLabel = (method) => {
  if (method === 'point_count') return 'Point Count (Stationary)';
  if (method === 'total_count') return 'Line Transect (Walking)';
  return 'Random Exploration';
};

const getMethodologyHint = (method) => {
  if (method === 'point_count') return 'Stay at one spot and record every bird you see or hear.';
  if (method === 'total_count') return 'Walk the assigned route and record birds as you go.';
  return 'Explore freely and log the birds you come across.';
};

const methodStyle = (method) => {
  if (method === 'point_count') return { icon: 'map-marker-radius-outline', tint: '#DBEAFE', color: '#1D4ED8' };
  if (method === 'total_count') return { icon: 'walk', tint: '#DCFCE7', color: '#15803D' };
  return { icon: 'compass-outline', tint: '#FEF3C7', color: '#B45309' };
};

const AssignmentDetailScreen = ({ route, navigation }) => {
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();
  const assignment = route?.params?.assignment || {};

  // 1. READ DIRECTLY FROM DB COLUMNS
  const title = assignment.title || 'Unnamed Area';
  const methodology = assignment.methodology || 'unknown';
  const instructions = assignment.instructions || '';
  const status = assignment.status || 'pending';
  const isCompleted = status === 'completed';
  const ms = methodStyle(methodology);

  // 2. CHECK GEOFENCE
  const { isWithinBoundary, loading: geoLoading } = useGeofence();

  // DEV OVERRIDE: set to true if you are testing on an emulator outside EKW
  const DEV_IGNORE_GPS = false;

  const isRestricted = !DEV_IGNORE_GPS && !isWithinBoundary;
  const showLoading = !DEV_IGNORE_GPS && geoLoading;

  // 3. STATE FOR FETCHING COMPLETED RESULTS
  const [surveyResults, setSurveyResults] = useState([]);
  const [fetchingResults, setFetchingResults] = useState(false);

  useEffect(() => {
    // Only fetch the bird logs if this specific assignment is marked as completed
    if (isCompleted && assignment.id) {
      fetchCompletedData();
    }
  }, [isCompleted, assignment.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const fetchCompletedData = async () => {
    setFetchingResults(true);
    try {
      const tableToQuery =
        methodology === 'point_count' ? 'point_count_logs' :
        methodology === 'total_count' ? 'total_count_logs' : null;

      if (!tableToQuery) {
        setFetchingResults(false);
        return;
      }

      const { data, error } = await supabase
        .from(tableToQuery)
        .select('bird_data')
        .eq('assignment_id', assignment.id)
        .single();

      if (error && error.code !== 'PGRST116') throw error; // ignore 'no rows' error

      if (data && data.bird_data) {
        setSurveyResults(data.bird_data);
      }
    } catch (error) {
      console.warn('Could not fetch survey results', error);
    } finally {
      setFetchingResults(false);
    }
  };

  // Most-seen species first, plus totals for the summary tiles
  const sortedResults = useMemo(
    () => [...surveyResults].sort((a, b) => (Number(b.count) || 0) - (Number(a.count) || 0)),
    [surveyResults]
  );
  const totalBirds = useMemo(
    () => surveyResults.reduce((sum, b) => sum + (Number(b.count) || 0), 0),
    [surveyResults]
  );

  // 4. ROUTE EXTRACTION
  const routePoints = useMemo(() => {
    const points = [];
    try {
      if (assignment.target_route) {
        const rawRoute = typeof assignment.target_route === 'string' ? JSON.parse(assignment.target_route) : assignment.target_route;
        if (Array.isArray(rawRoute)) {
          rawRoute.forEach((pt) => {
            if (pt && typeof pt === 'object') {
              const rawLat = pt.lat !== undefined ? pt.lat : pt.latitude;
              const rawLng = pt.lng !== undefined ? pt.lng : pt.longitude;
              if (rawLat != null && rawLng != null && !isNaN(parseFloat(rawLat)) && !isNaN(parseFloat(rawLng))) {
                points.push({ latitude: parseFloat(rawLat), longitude: parseFloat(rawLng) });
              }
            }
          });
        }
      }
    } catch (e) {
      console.warn('Error parsing target_route', e);
    }
    return points;
  }, [assignment.target_route]);
  const hasRoute = routePoints.length >= 2;

  // 5. START SURVEY LOGIC
  const handleStartSurvey = () => {
    if (!assignment.id) return Alert.alert('Error', 'Assignment ID is missing.');
    if (showLoading) return Alert.alert('Verifying Location', 'Please wait while we check your GPS coordinates.');
    if (isRestricted) return Alert.alert('Restricted Zone', 'You must be physically inside the East Kolkata Wetlands to start.');

    let targetScreen = '';
    switch (methodology) {
      case 'random': targetScreen = 'RandomObservation'; break;
      case 'point_count': targetScreen = 'PointCountMode'; break;
      case 'total_count': targetScreen = 'TotalCountMode'; break;
      default: return Alert.alert('Error', 'Unknown survey methodology assigned by dispatch.');
    }

    navigation.navigate(targetScreen, {
      assignmentId: assignment.id,
      assignedRoute: routePoints,
      endTargetLat: hasRoute ? routePoints[routePoints.length - 1].latitude : null,
      endTargetLng: hasRoute ? routePoints[routePoints.length - 1].longitude : null,
    });
  };

  /* ---------- location status (pending tasks only) ---------- */
  const geo = showLoading
    ? { icon: 'crosshairs-gps', bg: '#F1F5F9', border: '#E2E8F0', ring: '#E2E8F0', color: '#475569', title: 'Verifying location…', sub: 'Checking your GPS position.' }
    : isRestricted
      ? { icon: 'map-marker-off-outline', bg: '#FEF2F2', border: '#FECACA', ring: '#FEE2E2', color: '#B91C1C', title: 'Outside survey zone', sub: 'Head into the East Kolkata Wetlands to unlock this task.' }
      : { icon: 'map-marker-check-outline', bg: '#F0FDF4', border: '#BBF7D0', ring: COLORS.mint, color: '#166534', title: "You're inside the EKW zone", sub: 'Ready to begin this assignment.' };

  const buttonDisabled = showLoading || isRestricted;
  const buttonLabel = showLoading ? 'Verifying GPS…' : isRestricted ? 'Outside survey zone' : 'Acknowledge & Start';
  const buttonIcon = showLoading ? null : isRestricted ? 'lock-outline' : 'play-circle-outline';

  const dateLine = isCompleted
    ? `Completed ${formatDate(assignment.completed_at || assignment.created_at)}`
    : `Dispatched ${formatDate(assignment.created_at)}`;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />

      {/* HEADER */}
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <MaterialCommunityIcons name={ms.icon} size={190} color="rgba(255,255,255,0.05)" style={styles.watermark} />

        <View style={styles.navBar}>
          <Pressable
            onPress={() => navigation.goBack()}
            style={styles.backBtn}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            hitSlop={8}
            android_ripple={{ color: 'rgba(255,255,255,0.3)', borderless: true }}
          >
            <MaterialCommunityIcons name="arrow-left" size={24} color="#fff" />
          </Pressable>
          <View style={[styles.headerBadge, isCompleted ? styles.headerBadgeDone : styles.headerBadgePending]}>
            <MaterialCommunityIcons
              name={isCompleted ? 'check-circle' : 'clock-outline'}
              size={13}
              color={isCompleted ? '#166534' : '#B45309'}
            />
            <Text style={[styles.headerBadgeText, { color: isCompleted ? '#166534' : '#B45309' }]}>
              {isCompleted ? 'Completed' : 'Pending'}
            </Text>
          </View>
        </View>

        <Text style={styles.headerKicker}>Task briefing</Text>
        <Text style={styles.headerTitle} numberOfLines={3}>{title}</Text>
        <View style={styles.headerMeta}>
          <MaterialCommunityIcons name="calendar-blank-outline" size={14} color="rgba(255,255,255,0.7)" />
          <Text style={styles.headerSub}>{dateLine}</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 130 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* LOCATION STATUS (pending only) */}
        {!isCompleted && (
          <FadeUp reduce={reduce} delay={0} style={styles.block}>
            <View style={[styles.statusCard, { backgroundColor: geo.bg, borderColor: geo.border }]}>
              <View style={[styles.statusIcon, { backgroundColor: geo.ring }]}>
                {showLoading
                  ? <ActivityIndicator size="small" color={geo.color} />
                  : <MaterialCommunityIcons name={geo.icon} size={26} color={geo.color} />}
              </View>
              <View style={styles.statusTextWrap}>
                <Text style={[styles.statusTitle, { color: geo.color }]}>{geo.title}</Text>
                <Text style={styles.statusSub}>{geo.sub}</Text>
              </View>
            </View>
          </FadeUp>
        )}

        {/* METHODOLOGY */}
        <FadeUp reduce={reduce} delay={60} style={styles.block}>
          <Text style={styles.sectionLabel}>Survey method</Text>
          <View style={styles.card}>
            <View style={styles.methodRow}>
              <View style={[styles.methodIcon, { backgroundColor: ms.tint }]}>
                <MaterialCommunityIcons name={ms.icon} size={26} color={ms.color} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.methodTitle}>{getMethodologyLabel(methodology)}</Text>
                <Text style={styles.methodHint}>{getMethodologyHint(methodology)}</Text>
              </View>
            </View>

            {hasRoute ? (
              <View style={styles.routeChip}>
                <MaterialCommunityIcons name="map-marker-path" size={16} color={COLORS.primary} />
                <Text style={styles.routeChipText}>Assigned route · {routePoints.length} waypoints</Text>
              </View>
            ) : null}
          </View>
        </FadeUp>

        {/* DISPATCH NOTES */}
        <FadeUp reduce={reduce} delay={120} style={styles.block}>
          <Text style={styles.sectionLabel}>Dispatch notes</Text>
          {instructions ? (
            <View style={styles.notesCard}>
              <View style={styles.notesBar} />
              <View style={styles.notesHead}>
                <MaterialCommunityIcons name="message-text-outline" size={16} color="#B45309" />
                <Text style={styles.notesTitle}>From your coordinator</Text>
              </View>
              <Text style={styles.notesText}>{instructions}</Text>
            </View>
          ) : (
            <View style={styles.emptyNotes}>
              <MaterialCommunityIcons name="text-box-outline" size={20} color="#94A3B8" />
              <Text style={styles.emptyNotesText}>No special instructions for this task.</Text>
            </View>
          )}
        </FadeUp>

        {/* RESULTS (completed only) */}
        {isCompleted && (
          <FadeUp reduce={reduce} delay={180} style={styles.block}>
            <Text style={styles.sectionLabel}>Birds logged this session</Text>

            {fetchingResults ? (
              <View style={[styles.card, styles.resultsLoading]}>
                <ActivityIndicator size="small" color={COLORS.primary} />
                <Text style={styles.loadingText}>Loading your results…</Text>
              </View>
            ) : sortedResults.length === 0 ? (
              <View style={[styles.card, styles.resultsEmpty]}>
                <View style={styles.emptyIcon}>
                  <MaterialCommunityIcons name="bird" size={30} color={COLORS.primary} />
                </View>
                <Text style={styles.emptyTitle}>No birds logged</Text>
                <Text style={styles.emptySub}>No sightings were recorded during this session.</Text>
              </View>
            ) : (
              <>
                <View style={styles.statsRow}>
                  <View style={styles.statTile}>
                    <Text style={styles.statValue}>{sortedResults.length}</Text>
                    <Text style={styles.statLabel}>Species</Text>
                  </View>
                  <View style={[styles.statTile, styles.statTileAlt]}>
                    <Text style={[styles.statValue, { color: COLORS.deep }]}>{totalBirds}</Text>
                    <Text style={[styles.statLabel, { color: '#7C5E10' }]}>Individuals</Text>
                  </View>
                </View>

                <View style={[styles.card, styles.listCard]}>
                  {sortedResults.map((bird, index) => (
                    <View
                      key={`${bird.species || bird.name || 'bird'}-${index}`}
                      style={[styles.birdRow, index === sortedResults.length - 1 && styles.birdRowLast]}
                    >
                      <View style={styles.birdIcon}>
                        <MaterialCommunityIcons name="bird" size={18} color={COLORS.primary} />
                      </View>
                      <Text style={styles.birdName} numberOfLines={2}>{bird.species || bird.name || 'Unknown'}</Text>
                      <View style={styles.countBadge}>
                        <Text style={styles.countText}>{bird.count}</Text>
                      </View>
                    </View>
                  ))}
                </View>
              </>
            )}
          </FadeUp>
        )}
      </ScrollView>

      {/* STICKY FOOTER */}
      <View style={[styles.footer, { paddingBottom: insets.bottom + 14 }]}>
        {isCompleted ? (
          <View style={[styles.cta, styles.ctaDone]}>
            <MaterialCommunityIcons name="check-circle" size={22} color="#166534" />
            <Text style={styles.ctaDoneText}>Task completed</Text>
          </View>
        ) : (
          <PressScale
            onPress={handleStartSurvey}
            label={buttonLabel}
            disabled={buttonDisabled}
            style={[styles.cta, buttonDisabled && styles.ctaDisabled]}
          >
            {showLoading
              ? <ActivityIndicator size="small" color="#64748B" />
              : <MaterialCommunityIcons name={buttonIcon} size={22} color={buttonDisabled ? '#64748B' : COLORS.deep} />}
            <Text style={[styles.ctaText, buttonDisabled && styles.ctaTextDisabled]}>{buttonLabel}</Text>
          </PressScale>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.page },

  /* header */
  header: { backgroundColor: COLORS.deep, paddingHorizontal: 20, paddingBottom: 26, borderBottomLeftRadius: 30, borderBottomRightRadius: 30, overflow: 'hidden' },
  watermark: { position: 'absolute', right: -30, top: 20 },
  navBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  backBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)', justifyContent: 'center', alignItems: 'center' },
  headerBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 11, paddingVertical: 6, borderRadius: 999 },
  headerBadgePending: { backgroundColor: '#FEF3C7' },
  headerBadgeDone: { backgroundColor: COLORS.mint },
  headerBadgeText: { fontSize: 12, fontWeight: '800' },
  headerKicker: { color: COLORS.sun, fontSize: 12.5, fontWeight: '800', letterSpacing: 0.4 },
  headerTitle: { fontSize: 28, fontWeight: '800', color: '#fff', letterSpacing: -0.7, marginTop: 2 },
  headerMeta: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  headerSub: { fontSize: 14, color: 'rgba(255,255,255,0.78)' },

  /* body */
  scrollContent: { padding: 20 },
  block: { marginBottom: 22 },
  sectionLabel: { fontSize: 12.5, fontWeight: '800', color: COLORS.muted, letterSpacing: 0.4, textTransform: 'uppercase', marginBottom: 10, marginLeft: 4 },
  card: { backgroundColor: '#fff', borderRadius: 24, padding: 18, borderWidth: 1, borderColor: '#E5EDE6', elevation: 2, shadowColor: '#06180F', shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },

  /* location status */
  statusCard: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 22, borderWidth: 1 },
  statusIcon: { width: 48, height: 48, borderRadius: 24, justifyContent: 'center', alignItems: 'center' },
  statusTextWrap: { flex: 1 },
  statusTitle: { fontSize: 15.5, fontWeight: '800', letterSpacing: -0.2 },
  statusSub: { fontSize: 13, color: '#4B5563', marginTop: 2, lineHeight: 18 },

  /* method */
  methodRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  methodIcon: { width: 52, height: 52, borderRadius: 18, justifyContent: 'center', alignItems: 'center' },
  methodTitle: { fontSize: 17, fontWeight: '800', color: COLORS.deep, letterSpacing: -0.3 },
  methodHint: { fontSize: 13.5, color: COLORS.muted, marginTop: 3, lineHeight: 19 },
  routeChip: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', marginTop: 14, backgroundColor: COLORS.mint, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999 },
  routeChipText: { fontSize: 12.5, fontWeight: '800', color: COLORS.primary },

  /* notes */
  notesCard: { backgroundColor: '#FFFBEB', borderRadius: 24, padding: 18, paddingLeft: 22, borderWidth: 1, borderColor: '#FDE9A8', overflow: 'hidden' },
  notesBar: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 5, backgroundColor: COLORS.sun },
  notesHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  notesTitle: { fontSize: 12.5, fontWeight: '800', color: '#B45309' },
  notesText: { fontSize: 15, color: '#78350F', lineHeight: 23 },
  emptyNotes: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 18, borderRadius: 20, borderWidth: 1, borderColor: '#DDE6DE', borderStyle: 'dashed', backgroundColor: '#F7FAF7' },
  emptyNotesText: { fontSize: 14, color: '#64748B', fontWeight: '600' },

  /* results */
  statsRow: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  statTile: { flex: 1, backgroundColor: COLORS.mint, borderRadius: 20, paddingVertical: 16, paddingHorizontal: 18 },
  statTileAlt: { backgroundColor: '#FEF3C7' },
  statValue: { fontSize: 28, fontWeight: '800', color: COLORS.primary, letterSpacing: -0.5 },
  statLabel: { fontSize: 12.5, fontWeight: '800', color: '#166534', marginTop: 2 },
  listCard: { padding: 0, overflow: 'hidden' },
  birdRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: '#EEF3EE' },
  birdRowLast: { borderBottomWidth: 0 },
  birdIcon: { width: 34, height: 34, borderRadius: 12, backgroundColor: COLORS.mint, justifyContent: 'center', alignItems: 'center' },
  birdName: { flex: 1, fontSize: 15.5, fontWeight: '700', color: COLORS.deep },
  countBadge: { minWidth: 36, height: 30, borderRadius: 15, paddingHorizontal: 10, backgroundColor: COLORS.mint, justifyContent: 'center', alignItems: 'center' },
  countText: { fontSize: 14, fontWeight: '800', color: COLORS.primary },
  resultsLoading: { alignItems: 'center', paddingVertical: 34 },
  loadingText: { marginTop: 12, color: COLORS.muted, fontWeight: '600' },
  resultsEmpty: { alignItems: 'center', paddingVertical: 30 },
  emptyIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: COLORS.mint, justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: COLORS.deep },
  emptySub: { fontSize: 14, color: COLORS.muted, textAlign: 'center', marginTop: 6, lineHeight: 20 },

  /* footer + CTA */
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(244,248,244,0.96)', paddingHorizontal: 20, paddingTop: 14, borderTopWidth: 1, borderTopColor: '#E5EDE6' },
  cta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, height: 56, borderRadius: 28, backgroundColor: COLORS.sun, elevation: 3, shadowColor: '#8A6A12', shadowOpacity: 0.25, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  ctaText: { fontSize: 17, fontWeight: '800', color: COLORS.deep },
  ctaDisabled: { backgroundColor: '#E2E8F0', elevation: 0, shadowOpacity: 0 },
  ctaTextDisabled: { color: '#64748B' },
  ctaDone: { backgroundColor: COLORS.mint, elevation: 0, shadowOpacity: 0 },
  ctaDoneText: { fontSize: 17, fontWeight: '800', color: '#166534' },
});

export default AssignmentDetailScreen;