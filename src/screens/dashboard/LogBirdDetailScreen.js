import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  ScrollView,
  StatusBar,
  Pressable,
  Linking,
  Platform,
  TextInput,
  KeyboardAvoidingView,
  ActivityIndicator,
  Animated,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { WebView } from 'react-native-webview';

// Database Client (relative path: the old absolute /Users/... path only worked on one computer)
import { supabase } from '../../config/supabaseClient';

const COLORS = {
  primary: '#387C44',
  green: '#2F855A',
  deep: '#0B1F14',
  mint: '#DCFCE7',
  page: '#F4F8F4',
  sun: '#F2C14E',
  muted: '#6B7280',
  indigo: '#4338CA',
};

/* ---------- helpers ---------- */
const getParsedData = (jsonString) => {
  if (!jsonString) return [];
  try { return JSON.parse(jsonString); } catch (e) { return []; }
};

// Census data may arrive as a real list or as a JSON string
const toList = (v) => {
  if (Array.isArray(v)) return v;
  if (typeof v === 'string') { const p = getParsedData(v); return Array.isArray(p) ? p : []; }
  return [];
};

const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };

const formatStamp = (ts) => {
  const d = ts ? new Date(ts) : null;
  if (!d || Number.isNaN(d.getTime())) return '';
  return `${d.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })}, ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
};

const Fade = ({ height = '65%' }) => (
  <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height }}>
    {Array.from({ length: 12 }).map((_, i) => (
      <View key={i} style={{ flex: 1, backgroundColor: `rgba(11,31,20,${(((i + 1) / 12) ** 1.6 * 0.9).toFixed(3)})` }} />
    ))}
  </View>
);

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
    }, 3400);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  return { toast, v, show };
};

const DetailRow = ({ icon, label, value, tint, color }) => (
  <View style={styles.detailRow}>
    <View style={[styles.detailIconBox, { backgroundColor: tint }]}>
      <MaterialCommunityIcons name={icon} size={21} color={color} />
    </View>
    <View style={{ flex: 1 }}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value || 'Not recorded'}</Text>
    </View>
  </View>
);

const LogbirdDetailScreen = ({ route, navigation }) => {
  const { log } = route.params;
  const insets = useSafeAreaInsets();
  const { toast, v: toastAnim, show } = useToast();

  // Modes
  const isCensus = log.type === 'point_count' || log.type === 'total_count' || log.type === 'census';
  const isTotalCount = log.type === 'total_count';

  // Species list (editable)
  const rawCensusList = isCensus ? toList(log.censusData || log.census_data || log.bird_data) : [];
  const buildList = (list) =>
    list.map((item) => {
      const birdName = String(item.name || item.species || item.common_name || '');
      return { ...item, name: birdName, isUnknown: birdName.toLowerCase().includes('unknown') };
    });

  const [editableCensus, setEditableCensus] = useState(() => buildList(rawCensusList));

  // Route path lives inside the notes text for total-count logs
  let routePath = [];
  let routeRaw = '';
  if (isTotalCount && log.notes) {
    const match = String(log.notes).match(/\[.*\]/);
    if (match) {
      const parsed = getParsedData(match[0]);
      if (Array.isArray(parsed) && parsed.length > 0) { routePath = parsed; routeRaw = match[0]; }
    }
  }

  // Show only the human notes; the route data is kept aside and re-attached when saving
  const initialNotes = routeRaw ? String(log.notes).replace(routeRaw, '').trim() : String(log.notes || '');
  const [additionalNotes, setAdditionalNotes] = useState(initialNotes);
  const [hasChanges, setHasChanges] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const initialCensusRef = useRef(buildList(rawCensusList));

  // Coordinates
  let lat = 0; let lon = 0; let hasLocation = false;
  const pLat = num(log.lat ?? log.latitude);
  const pLon = num(log.lng ?? log.longitude);
  if (pLat !== null && pLon !== null) { lat = pLat; lon = pLon; hasLocation = true; }
  else if (isCensus && editableCensus.length > 0 && editableCensus[0].location) {
    const l = editableCensus[0].location;
    const cLat = num(l.lat ?? l.latitude);
    const cLon = num(l.lon ?? l.longitude);
    if (cLat !== null && cLon !== null) { lat = cLat; lon = cLon; hasLocation = true; }
  }

  const openMapsApp = async () => {
    const scheme = Platform.select({ ios: 'maps:0,0?q=', android: 'geo:0,0?q=' });
    const latLng = `${lat},${lon}`;
    const label = isCensus ? 'Census Location' : 'Bird Sighting';
    const url = Platform.select({ ios: `${scheme}${label}@${latLng}`, android: `${scheme}${latLng}(${label})` });
    try { await Linking.openURL(url); } catch (e) { show('Could not open a maps app on this phone.', 'error'); }
  };

  const routeCoords = routePath
    .map((p) => [num(p.latitude ?? p.lat), num(p.longitude ?? p.lon)])
    .filter((c) => c[0] !== null && c[1] !== null);
  const routeCoordsJS = JSON.stringify(routeCoords);
  const pinLabel = String((isCensus ? (log.locationName || log.location_name) : (log.birdName || log.bird_name)) || 'Sighting');
  const pinLabelJS = JSON.stringify(pinLabel).replace(/</g, '\\u003c'); // safe to place inside the page script

  const mapHTML = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
      <link rel="stylesheet" href="https://unpkg.com/leaflet@1.7.1/dist/leaflet.css" />
      <script src="https://unpkg.com/leaflet@1.7.1/dist/leaflet.js"></script>
      <style>
        html, body { margin: 0; padding: 0; height: 100%; width: 100%; background-color: #E5E7EB; }
        #map { position: absolute; top: 0; bottom: 0; left: 0; right: 0; }
        .leaflet-popup-content-wrapper { border-radius: 8px; font-family: sans-serif; }
        .leaflet-popup-content { margin: 8px 12px; font-weight: bold; color: #111827; font-size: 14px; text-align: center; }
      </style>
    </head>
    <body>
      <div id="map"></div>
      <script>
        var map = L.map('map', { zoomControl: true }).setView([${lat}, ${lon}], 15);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors' }).addTo(map);
        var route = ${routeCoordsJS};
        if (route.length > 1) {
          var polyline = L.polyline(route, {color: '#387C44', weight: 4}).addTo(map);
          map.fitBounds(polyline.getBounds());
          L.circleMarker(route[0], {color: '#059669', radius: 6}).addTo(map).bindPopup("Start").openPopup();
          L.circleMarker(route[route.length-1], {color: '#DC2626', radius: 6}).addTo(map).bindPopup("End");
        } else {
          var icon = L.icon({
            iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
            shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
            iconSize: [25, 41], iconAnchor: [12, 41], popupAnchor: [1, -34]
          });
          var marker = L.marker([${lat}, ${lon}], {icon: icon}).addTo(map);
          marker.bindPopup(${pinLabelJS}).openPopup();
        }
      </script>
    </body>
    </html>
  `;

  // Image resolver (unchanged behaviour)
  const getImageSource = () => {
    const img = log.birdImage || log.image_uri || log.image_url || log.image || log.photo_url;
    if (!img) return require('../../assets/placeholder_bird.png');
    try {
      if (typeof img === 'string' && img.includes('"uri"')) {
        const parsed = JSON.parse(img);
        if (parsed && parsed.uri) return { uri: parsed.uri };
      }
      if (typeof img === 'number') return img;
      if (typeof img === 'object' && img !== null) {
        if (typeof img.uri === 'number') return img.uri;
        if (typeof img.uri === 'string') return { uri: img.uri };
      }
      if (typeof img === 'string') {
        if (img.startsWith('http') || img.startsWith('file://') || img.startsWith('content://') || img.startsWith('data:')) return { uri: img };
        if (img.startsWith('/')) return { uri: `file://${img}` };
      }
      return require('../../assets/placeholder_bird.png');
    } catch (e) {
      console.warn('Image Parse Error: ', e);
      return require('../../assets/placeholder_bird.png');
    }
  };
  const [imgFailed, setImgFailed] = useState(false);

  // Edit handlers
  const handleSpeciesRename = (text, index) => {
    setEditableCensus((list) => list.map((it, i) => (i === index ? { ...it, name: text } : it)));
    setHasChanges(true);
  };
  const handleNotesChange = (text) => { setAdditionalNotes(text); setHasChanges(true); };
  const discardChanges = () => {
    setEditableCensus(initialCensusRef.current);
    setAdditionalNotes(initialNotes);
    setHasChanges(false);
  };

  const saveUpdates = async () => {
    if (!log.id) {
      show('Missing observation ID. Is this log synced to the cloud?', 'error');
      return;
    }
    setIsSaving(true);
    try {
      const cleanData = editableCensus.map((item) => {
        const { isUnknown, ...rest } = item;
        rest.species = item.name;
        rest.common_name = item.name;
        return rest;
      });
      // Put the route data back so it is never lost
      const notesToSave = routeRaw ? [additionalNotes.trim(), routeRaw].filter(Boolean).join('\n') : additionalNotes;

      const { data, error } = await supabase.from('observations').update({ census_data: cleanData, notes: notesToSave }).eq('id', log.id).select();
      if (error) throw error;

      if (!data || data.length === 0) {
        show('Could not find this record online. Make sure the log is synced first.', 'error');
        setIsSaving(false);
        return;
      }

      const lockedList = editableCensus.map((item) => ({ ...item, isUnknown: item.name.toLowerCase().includes('unknown') || item.name.trim() === '' }));
      setEditableCensus(lockedList);
      initialCensusRef.current = lockedList;
      setHasChanges(false);
      show('Updates saved securely.');

      navigation.setParams({ log: { ...log, census_data: cleanData, notes: notesToSave } });
    } catch (error) {
      console.error(error);
      show('Could not save updates. Please check your connection.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const isSynced = log.isSynced || log.is_verified || log.status === 'completed';
  const heroTitle = isCensus ? (log.locationName || log.location_name || 'Census Event') : (log.birdName || log.bird_name || 'Unknown Species');
  const heroSub = isCensus ? `Mode: ${String(log.type || 'Observation').replace(/_/g, ' ')}` : log.birdSci;
  const stamp = formatStamp(log.timestamp);
  const totalBirds = editableCensus.reduce((sum, it) => sum + (parseInt(it.count, 10) || 0), 0);
  const heroHeight = isCensus ? 250 : 320;

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />

      <ScrollView
        contentContainerStyle={{ paddingBottom: (hasChanges ? 130 : 40) + insets.bottom }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        overScrollMode="never"
      >
        {/* HERO */}
        <View style={[styles.hero, { height: heroHeight }]}>
          {isCensus ? (
            <>
              <MaterialCommunityIcons name="clipboard-list-outline" size={230} color="rgba(255,255,255,0.07)" style={styles.heroWatermark} />
              <View style={styles.heroBubble} />
            </>
          ) : (
            <>
              <Image source={imgFailed ? require('../../assets/placeholder_bird.png') : getImageSource()} style={StyleSheet.absoluteFill} resizeMode="cover" onError={() => setImgFailed(true)} />
              <View pointerEvents="none" style={styles.heroTint} />
              <Fade />
            </>
          )}

          <Pressable
            style={[styles.backBtn, { top: insets.top + 12 }]}
            onPress={() => navigation.goBack()}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            hitSlop={8}
            android_ripple={{ color: 'rgba(255,255,255,0.3)', borderless: true }}
          >
            <MaterialCommunityIcons name="arrow-left" size={24} color="#fff" />
          </Pressable>

          <View style={styles.heroText}>
            <View style={styles.heroChips}>
              <View style={styles.heroChip}>
                <MaterialCommunityIcons name={isCensus ? 'chart-bar' : 'camera-outline'} size={14} color={COLORS.sun} />
                <Text style={styles.heroChipText}>{isCensus ? 'Census session' : 'Sighting'}</Text>
              </View>
              <View style={[styles.heroChip, { backgroundColor: isSynced ? 'rgba(220,252,231,0.95)' : 'rgba(254,243,199,0.95)', borderColor: 'transparent' }]}>
                <MaterialCommunityIcons name={isSynced ? 'check-circle' : 'clock-outline'} size={14} color={isSynced ? '#065F46' : '#92400E'} />
                <Text style={[styles.heroChipText, { color: isSynced ? '#065F46' : '#92400E' }]}>{isSynced ? 'Synced' : 'Pending upload'}</Text>
              </View>
            </View>
            <Text style={styles.heroTitle} numberOfLines={2}>{heroTitle}</Text>
            {heroSub ? <Text style={styles.heroSubtitle} numberOfLines={1}>{heroSub}</Text> : null}
            {stamp ? <Text style={styles.heroStamp}>{stamp}</Text> : null}
          </View>
        </View>

        {/* CONTENT */}
        <View style={styles.sheet}>
          {isCensus ? (
            <View style={styles.sectionCard}>
              <View style={styles.sectionTop}>
                <Text style={styles.sectionHeader}>Session data</Text>
                <View style={styles.summaryPill}>
                  <Text style={styles.summaryText}>{editableCensus.length} species | {totalBirds} birds</Text>
                </View>
              </View>

              {editableCensus.length === 0 ? (
                <Text style={styles.emptyHint}>No species were recorded in this session.</Text>
              ) : (
                editableCensus.map((item, index) => (
                  <View key={`bird-${index}`} style={[styles.speciesRow, item.isUnknown && styles.speciesRowUnknown]}>
                    <View style={[styles.speciesIcon, item.isUnknown && { backgroundColor: '#DBEAFE' }]}>
                      <MaterialCommunityIcons name={item.isUnknown ? 'help' : 'bird'} size={20} color={item.isUnknown ? '#1D4ED8' : COLORS.primary} />
                    </View>
                    <View style={{ flex: 1, paddingRight: 10 }}>
                      {item.isUnknown ? (
                        <>
                          <View style={styles.editInputContainer}>
                            <MaterialCommunityIcons name="pencil" size={15} color="#3B82F6" style={{ marginRight: 6 }} />
                            <TextInput
                              style={styles.editInput}
                              value={item.name}
                              onChangeText={(text) => handleSpeciesRename(text, index)}
                              placeholder="Identify species..."
                              placeholderTextColor="#9CA3AF"
                              autoCapitalize="words"
                              accessibilityLabel={`Identify species, row ${index + 1}`}
                            />
                          </View>
                          <Text style={styles.identifyHint}>Needs identification. Type the species name.</Text>
                        </>
                      ) : (
                        <Text style={styles.rowBirdName}>{item.name}</Text>
                      )}
                    </View>
                    <View style={styles.countBadge}>
                      <Text style={styles.countText}>{item.count ?? '-'}</Text>
                    </View>
                  </View>
                ))
              )}
            </View>
          ) : (
            <View style={styles.sectionCard}>
              <Text style={styles.sectionHeader}>Observation details</Text>
              <DetailRow icon="counter" label="Count" value={`${log.count || 1} observed`} tint="#DCFCE7" color="#15803D" />
              <View style={styles.divider} />
              <DetailRow icon="flower" label="Nearby plants" value={log.flora} tint="#FCE7F3" color="#BE185D" />
              <View style={styles.divider} />
              <DetailRow icon="water" label="Water habitat description" value={log.waterBody || log.water_body} tint="#DBEAFE" color="#1D4ED8" />
            </View>
          )}

          {/* FIELD NOTES */}
          <View style={styles.sectionCard}>
            <Text style={styles.sectionHeader}>Field notes</Text>
            <TextInput
              style={styles.notesInput}
              multiline
              numberOfLines={4}
              placeholder="Tap to add post-observation analysis or notes..."
              placeholderTextColor="#9CA3AF"
              value={additionalNotes}
              onChangeText={handleNotesChange}
              accessibilityLabel="Field notes"
            />
            {routeRaw ? <Text style={styles.routeHint}>The walking route for this session is saved separately and is not shown here.</Text> : null}
          </View>

          {/* MAP */}
          <View style={styles.sectionCard}>
            <View style={styles.mapHeaderRow}>
              <Text style={[styles.sectionHeader, { marginBottom: 0 }]}>{routeCoords.length > 1 ? 'Transect route' : 'Sighting location'}</Text>
              {hasLocation ? (
                <Pressable onPress={openMapsApp} style={styles.openMapBtn} accessibilityRole="button" accessibilityLabel="Open in Maps app">
                  <Text style={styles.openMapText}>Open in Maps</Text>
                  <MaterialCommunityIcons name="open-in-new" size={14} color={COLORS.green} />
                </Pressable>
              ) : null}
            </View>

            <View style={styles.mapContainer}>
              {hasLocation ? (
                <WebView
                  originWhitelist={['*']}
                  source={{ html: mapHTML, baseUrl: 'https://google.com' }}
                  style={styles.map}
                  nestedScrollEnabled
                  javaScriptEnabled
                  domStorageEnabled
                  mixedContentMode="always"
                />
              ) : (
                <View style={styles.noGpsBox}>
                  <MaterialCommunityIcons name="map-marker-off" size={34} color="#9CA3AF" />
                  <Text style={styles.noGpsText}>No GPS data available</Text>
                </View>
              )}
            </View>

            {hasLocation && routeCoords.length < 2 ? (
              <View style={styles.coordChip}>
                <MaterialCommunityIcons name="crosshairs-gps" size={16} color={COLORS.primary} />
                <Text style={styles.coordValue}>{lat.toFixed(5)}, {lon.toFixed(5)}</Text>
              </View>
            ) : null}
          </View>
        </View>
      </ScrollView>

      {/* SAVE BAR */}
      {hasChanges ? (
        <View style={[styles.stickyFooter, { paddingBottom: insets.bottom + 14 }]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.footerTitle}>Unsaved changes</Text>
            <Pressable onPress={discardChanges} disabled={isSaving} hitSlop={8} accessibilityRole="button">
              <Text style={styles.discardText}>Discard</Text>
            </Pressable>
          </View>
          <Pressable style={[styles.saveBtn, isSaving && { opacity: 0.8 }]} onPress={saveUpdates} disabled={isSaving} accessibilityRole="button" accessibilityLabel="Save updates">
            {isSaving ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <MaterialCommunityIcons name="cloud-upload" size={20} color="#fff" />
                <Text style={styles.saveBtnText}>Save updates</Text>
              </>
            )}
          </Pressable>
        </View>
      ) : null}

      {/* TOAST */}
      {toast ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.toast,
            { bottom: insets.bottom + (hasChanges ? 100 : 20), opacity: toastAnim, transform: [{ translateY: toastAnim.interpolate({ inputRange: [0, 1], outputRange: [20, 0] }) }] },
            toast.type === 'error' && { backgroundColor: '#B91C1C' },
          ]}
        >
          <MaterialCommunityIcons name={toast.type === 'error' ? 'alert-circle-outline' : 'check-circle-outline'} size={20} color="#fff" />
          <Text style={styles.toastText}>{toast.msg}</Text>
        </Animated.View>
      ) : null}
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.page },

  /* hero */
  hero: { width: '100%', backgroundColor: COLORS.deep, overflow: 'hidden', justifyContent: 'flex-end' },
  heroTint: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(11,31,20,0.2)' },
  heroWatermark: { position: 'absolute', right: -30, top: 30 },
  heroBubble: { position: 'absolute', left: -60, bottom: -80, width: 220, height: 220, borderRadius: 110, backgroundColor: 'rgba(56,124,68,0.4)' },
  backBtn: { position: 'absolute', left: 20, width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(11,31,20,0.55)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)', justifyContent: 'center', alignItems: 'center', zIndex: 3 },
  heroText: { paddingHorizontal: 22, paddingBottom: 54 },
  heroChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  heroChip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 11, paddingVertical: 5, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.16)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)' },
  heroChipText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  heroTitle: { fontSize: 30, fontWeight: '800', color: '#fff', letterSpacing: -0.7, lineHeight: 35, textTransform: 'capitalize' },
  heroSubtitle: { fontSize: 15, color: 'rgba(255,255,255,0.85)', fontStyle: 'italic', marginTop: 3, textTransform: 'capitalize' },
  heroStamp: { fontSize: 12.5, color: 'rgba(255,255,255,0.7)', marginTop: 6, fontWeight: '600' },

  /* sheet */
  sheet: { marginTop: -30, backgroundColor: COLORS.page, borderTopLeftRadius: 30, borderTopRightRadius: 30, paddingHorizontal: 20, paddingTop: 22 },
  sectionCard: { backgroundColor: '#fff', borderRadius: 24, padding: 18, marginBottom: 16, borderWidth: 1, borderColor: '#E5EDE6' },
  sectionTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, gap: 8 },
  sectionHeader: { fontSize: 18, fontWeight: '800', color: COLORS.deep, letterSpacing: -0.3, marginBottom: 12 },
  summaryPill: { backgroundColor: COLORS.mint, paddingHorizontal: 11, paddingVertical: 5, borderRadius: 999, marginBottom: 12 },
  summaryText: { fontSize: 12, fontWeight: '800', color: '#166534' },
  emptyHint: { fontSize: 14, color: COLORS.muted, fontStyle: 'italic' },

  /* species rows */
  speciesRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 10, borderRadius: 18, marginBottom: 8, backgroundColor: '#F7FAF7' },
  speciesRowUnknown: { backgroundColor: '#F0F6FF', borderWidth: 1, borderColor: '#BFDBFE' },
  speciesIcon: { width: 40, height: 40, borderRadius: 14, backgroundColor: COLORS.mint, justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  rowBirdName: { fontSize: 15.5, color: COLORS.deep, fontWeight: '700' },
  editInputContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderWidth: 1, borderColor: '#93C5FD', borderRadius: 12, paddingHorizontal: 10, minHeight: 42 },
  editInput: { flex: 1, fontSize: 14.5, color: '#1E3A8A', paddingVertical: 8 },
  identifyHint: { fontSize: 11.5, color: '#1D4ED8', marginTop: 5, fontWeight: '600' },
  countBadge: { backgroundColor: COLORS.mint, minWidth: 44, height: 34, paddingHorizontal: 10, borderRadius: 17, justifyContent: 'center', alignItems: 'center' },
  countText: { fontSize: 14.5, fontWeight: '800', color: '#166534' },

  /* detail rows */
  detailRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4 },
  detailIconBox: { width: 44, height: 44, borderRadius: 15, justifyContent: 'center', alignItems: 'center', marginRight: 14 },
  detailLabel: { fontSize: 12.5, color: COLORS.muted, fontWeight: '600' },
  detailValue: { fontSize: 15, color: COLORS.deep, fontWeight: '700', marginTop: 1 },
  divider: { height: 1, backgroundColor: '#EEF2EE', marginVertical: 10 },

  /* notes */
  notesInput: { backgroundColor: '#F7FAF7', borderWidth: 1, borderColor: '#E1EAE2', borderRadius: 16, padding: 14, fontSize: 14.5, color: '#111827', textAlignVertical: 'top', minHeight: 110, lineHeight: 21 },
  routeHint: { fontSize: 12, color: COLORS.muted, marginTop: 8, fontStyle: 'italic' },

  /* map */
  mapHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  openMapBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: COLORS.mint, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999 },
  openMapText: { fontSize: 13, fontWeight: '800', color: COLORS.green },
  mapContainer: { height: 230, borderRadius: 18, overflow: 'hidden', backgroundColor: '#E5E7EB' },
  map: { flex: 1 },
  noGpsBox: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  noGpsText: { fontSize: 13.5, color: COLORS.muted, marginTop: 6, fontWeight: '600' },
  coordChip: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, marginTop: 12, backgroundColor: '#F7FAF7', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999 },
  coordValue: { fontSize: 12.5, color: '#374151', fontWeight: '700' },

  /* save bar */
  stickyFooter: { position: 'absolute', bottom: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: '#fff', paddingHorizontal: 20, paddingTop: 14, borderTopLeftRadius: 24, borderTopRightRadius: 24, elevation: 14, shadowColor: '#06180F', shadowOpacity: 0.15, shadowRadius: 14, shadowOffset: { width: 0, height: -4 } },
  footerTitle: { fontSize: 14.5, fontWeight: '800', color: COLORS.deep },
  discardText: { fontSize: 13, fontWeight: '800', color: '#DC2626', marginTop: 3 },
  saveBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: COLORS.green, borderRadius: 26, height: 52, paddingHorizontal: 24, minWidth: 160, elevation: 4 },
  saveBtnText: { color: '#fff', fontSize: 16, fontWeight: '800' },

  /* toast */
  toast: { position: 'absolute', left: 20, right: 20, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: COLORS.deep, paddingHorizontal: 16, paddingVertical: 14, borderRadius: 16, elevation: 16 },
  toastText: { flex: 1, color: '#fff', fontSize: 14, fontWeight: '600', lineHeight: 19 },
});

export default LogbirdDetailScreen;