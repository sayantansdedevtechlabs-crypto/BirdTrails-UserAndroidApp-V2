import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  Pressable,
  ScrollView,
  StatusBar,
  FlatList,
  Animated,
  Modal,
  PanResponder,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

const TABS = ['Overview', 'Appearance', 'Distribution', 'Call'];

const COLORS = {
  primary: '#387C44',
  deep: '#0B1F14',
  mint: '#DCFCE7',
  page: '#F4F8F4',
  sun: '#F2C14E',
  muted: '#6B7280',
};

/* ---------- helpers (all null-safe: the live database returns null for empty columns) ---------- */
const str = (v) => (v === null || v === undefined ? '' : String(v));

const statusStyle = (status) => {
  const s = str(status).toLowerCase();
  if (s.includes('resident')) return { bg: '#DCFCE7', text: '#166534' };
  if (s.includes('migrat')) return { bg: '#DBEAFE', text: '#1E40AF' };
  if (s.includes('winter')) return { bg: '#EDE9FE', text: '#5B21B6' };
  return { bg: '#F1F5F9', text: '#475569' };
};

const iucnStyle = (status) => {
  const t = str(status);
  if (t.includes('Least Concern')) return { bg: '#DCFCE7', text: '#166534' };
  if (t.includes('Near Threatened')) return { bg: '#FEF3C7', text: '#92400E' };
  if (/Vulnerable|Endangered/.test(t)) return { bg: '#FEE2E2', text: '#B91C1C' };
  return { bg: '#F1F5F9', text: '#475569' };
};

/* Collects every photo the bird has, from the live or the offline data */
const getPhotos = (bird) => {
  if (Array.isArray(bird.photos) && bird.photos.length > 0) {
    const list = bird.photos.filter((p) => p && p.url).map((p) => ({ source: { uri: p.url }, gender: p.gender }));
    if (list.length > 0) return list;
  }
  if (bird.image_url) return [{ source: { uri: bird.image_url }, gender: 'Unknown' }];
  if (bird.image) {
    const isRemote = typeof bird.image === 'string' && bird.image.startsWith('http');
    return [{ source: isRemote ? { uri: bird.image } : bird.image, gender: 'Unknown' }];
  }
  return [{ source: null, gender: 'No Image' }];
};

/* A photo with a friendly placeholder when it is missing or fails to load. Tap to zoom. */
const PhotoSlide = ({ item, width, height, onOpen }) => {
  const [failed, setFailed] = useState(false);
  const showGender = item.gender && item.gender !== 'Unknown' && item.gender !== 'No Image';
  const canZoom = !!item.source && !failed;
  return (
    <Pressable
      onPress={canZoom ? onOpen : undefined}
      accessibilityRole={canZoom ? 'button' : undefined}
      accessibilityLabel={canZoom ? 'Open photo to zoom' : undefined}
      style={{ width, height, justifyContent: 'center', alignItems: 'center' }}
    >
      {item.source && !failed ? (
        <Image source={item.source} style={{ width: '100%', height: '100%' }} resizeMode="contain" onError={() => setFailed(true)} />
      ) : (
        <View style={styles.photoPlaceholder}>
          <MaterialCommunityIcons name="bird" size={72} color="rgba(255,255,255,0.4)" />
          <Text style={styles.photoPlaceholderText}>No photo yet</Text>
        </View>
      )}
      {canZoom ? (
        <View style={styles.zoomChip} pointerEvents="none">
          <MaterialCommunityIcons name="magnify-plus-outline" size={15} color="#fff" />
          <Text style={styles.zoomChipText}>Tap to zoom</Text>
        </View>
      ) : null}
      {showGender ? (
        <View style={styles.genderBadge}>
          <Text style={styles.genderBadgeText}>{item.gender}</Text>
        </View>
      ) : null}
    </Pressable>
  );
};

/* Pinch with two fingers to zoom, drag to move when zoomed, double-tap to zoom in or out.
   Built with React Native's own PanResponder, so no extra library is needed. */
const MAX_ZOOM = 5;
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

const ZoomableImage = ({ source, width, height, onZoomChange }) => {
  const scale = useRef(new Animated.Value(1)).current;
  const tx = useRef(new Animated.Value(0)).current;
  const ty = useRef(new Animated.Value(0)).current;
  const g = useRef({ scale: 1, x: 0, y: 0, startX: 0, startY: 0, startDist: 0, startScale: 1, pinching: false, lastTap: 0 }).current;
  const zoomedRef = useRef(false);
  const dims = useRef({ width, height });
  dims.current = { width, height }; // keeps limits correct if the phone rotates

  const report = (z) => {
    if (z !== zoomedRef.current) {
      zoomedRef.current = z;
      if (onZoomChange) onZoomChange(z);
    }
  };

  const animateTo = (s, x, y) => {
    g.scale = s; g.x = x; g.y = y;
    Animated.parallel([
      Animated.spring(scale, { toValue: s, useNativeDriver: true, bounciness: 0 }),
      Animated.spring(tx, { toValue: x, useNativeDriver: true, bounciness: 0 }),
      Animated.spring(ty, { toValue: y, useNativeDriver: true, bounciness: 0 }),
    ]).start();
    report(s > 1.05);
  };

  const finish = (gs, allowTap) => {
    const moved = Math.abs(gs.dx) > 8 || Math.abs(gs.dy) > 8;
    const wasPinch = g.pinching;
    g.pinching = false;
    if (allowTap && !moved && !wasPinch) {
      const now = Date.now();
      if (now - g.lastTap < 300) {
        g.lastTap = 0;
        if (g.scale > 1.05) animateTo(1, 0, 0); else animateTo(2.5, 0, 0);
        return;
      }
      g.lastTap = now;
    }
    if (g.scale < 1.05) animateTo(1, 0, 0); else report(true);
  };

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => { g.startX = g.x; g.startY = g.y; g.pinching = false; },
      onPanResponderMove: (evt, gs) => {
        const t = evt.nativeEvent.touches;
        if (t.length >= 2) {
          const d = Math.hypot(t[0].pageX - t[1].pageX, t[0].pageY - t[1].pageY);
          if (!g.pinching) {
            g.pinching = true; g.startDist = d; g.startScale = g.scale;
          } else if (g.startDist > 0) {
            g.scale = clamp(g.startScale * (d / g.startDist), 1, MAX_ZOOM);
            scale.setValue(g.scale);
          }
        }
        if (g.scale > 1) {
          const mx = (dims.current.width * (g.scale - 1)) / 2;
          const my = (dims.current.height * (g.scale - 1)) / 2;
          g.x = clamp(g.startX + gs.dx, -mx, mx);
          g.y = clamp(g.startY + gs.dy, -my, my);
          tx.setValue(g.x); ty.setValue(g.y);
        }
      },
      onPanResponderRelease: (evt, gs) => finish(gs, true),
      onPanResponderTerminate: (evt, gs) => finish(gs, false),
    })
  ).current;

  return (
    <View {...pan.panHandlers} style={{ width, height, justifyContent: 'center', alignItems: 'center', overflow: 'hidden' }}>
      <Animated.Image source={source} resizeMode="contain" style={{ width, height, transform: [{ translateX: tx }, { translateY: ty }, { scale }] }} />
    </View>
  );
};

const Chip = ({ label, colors, icon }) => (
  <View style={[styles.chip, { backgroundColor: colors.bg }]}>
    {icon ? <MaterialCommunityIcons name={icon} size={14} color={colors.text} /> : null}
    <Text style={[styles.chipText, { color: colors.text }]}>{label}</Text>
  </View>
);

const InfoCard = ({ icon, label, value, color }) => (
  <View style={styles.infoCard}>
    <MaterialCommunityIcons name={icon} size={20} color={color || COLORS.primary} />
    <Text style={styles.infoLabel}>{label}</Text>
    <Text style={[styles.infoValue, color ? { color } : null]} numberOfLines={2}>{value}</Text>
  </View>
);

const Panel = ({ icon, iconColor, title, titleColor, bg, border, children }) => (
  <View style={[styles.panel, bg ? { backgroundColor: bg } : null, border ? { borderColor: border } : null]}>
    <View style={styles.panelHeader}>
      <MaterialCommunityIcons name={icon} size={22} color={iconColor} />
      <Text style={[styles.panelTitle, titleColor ? { color: titleColor } : null]}>{title}</Text>
    </View>
    {children}
  </View>
);

const BirdDetailScreen = ({ route, navigation }) => {
  const { bird } = route.params;
  const { width, height: screenHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const [activeTab, setActiveTab] = useState('Overview');
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [viewerIndex, setViewerIndex] = useState(null); // null = zoom viewer closed
  const [isZoomed, setIsZoomed] = useState(false);
  const galleryRef = useRef(null);

  const slidesRef = useRef(null);
  const scrollX = useRef(new Animated.Value(0)).current;

  const photos = getPhotos(bird);
  const heroHeight = 380;
  const tabsWidth = width - 48;
  const tabWidth = tabsWidth / TABS.length;

  const commonName = bird.common_name || bird.name || 'Unknown bird';
  const bengaliName = bird.bengali_name || bird.bengaliName;
  const sciName = bird.scientific_name || bird.scientificName;
  const iucnShort = str(bird.iucn_status).split('(')[0].trim();

  const onImageScrollEnd = (event) => {
    const index = Math.round(event.nativeEvent.contentOffset.x / width);
    if (index >= 0 && index < photos.length) setActiveImageIndex(index);
  };

  const onTabPress = (index) => {
    setActiveTab(TABS[index]);
    slidesRef.current?.scrollToIndex({ index, animated: true });
  };

  const onContentScrollEnd = (event) => {
    const index = Math.round(event.nativeEvent.contentOffset.x / width);
    if (index >= 0 && index < TABS.length) setActiveTab(TABS[index]);
  };

  const viewerOpen = viewerIndex !== null;
  const closeViewer = () => {
    if (viewerIndex !== null) {
      setActiveImageIndex(viewerIndex);
      galleryRef.current?.scrollToIndex({ index: viewerIndex, animated: false });
    }
    setViewerIndex(null);
    setIsZoomed(false);
  };
  const stepViewer = (d) => {
    setIsZoomed(false);
    setViewerIndex((i) => (i + d + photos.length) % photos.length);
  };

  const hasAppearance = bird.male_description || bird.female_description;

  const renderSlide = ({ item }) => (
    <View style={[styles.slideContainer, { width }]}>
      {item === 'Overview' && (
        <View style={styles.tabContent}>
          <Text style={styles.sectionTitle}>About</Text>
          <Text style={styles.descriptionText}>{bird.description || 'No description available.'}</Text>

          {bird.note ? (
            <View style={styles.noteBox}>
              <MaterialCommunityIcons name="information" size={18} color="#B45309" />
              <Text style={styles.noteText}>{bird.note}</Text>
            </View>
          ) : null}

          <Text style={[styles.sectionTitle, { marginTop: 8 }]}>Quick facts</Text>
          <View style={styles.infoGrid}>
            <InfoCard icon="ruler" label="Size" value={bird.size_approx || 'N/A'} />
            <InfoCard icon="family-tree" label="Family" value={bird.family || 'N/A'} />
            <InfoCard icon="tag-outline" label="Category" value={bird.category || 'N/A'} />
            <InfoCard icon="airplane" label="Migratory" value={bird.status || 'N/A'} />
            <InfoCard icon="shield-outline" label="WPA schedule" value={bird.wpa_schedule || 'N/A'} />
            <InfoCard icon="alert-circle-outline" label="IUCN" value={iucnShort || 'N/A'} color={iucnShort ? iucnStyle(bird.iucn_status).text : undefined} />
          </View>
        </View>
      )}

      {item === 'Appearance' && (
        <View style={styles.tabContent}>
          <Text style={styles.sectionTitle}>Identification</Text>

          <Panel icon="gender-male" iconColor="#1E40AF" title="Male" titleColor="#1E3A8A" bg="#EFF6FF" border="#DBEAFE">
            <Text style={styles.panelText}>{bird.male_description || 'Description not available.'}</Text>
          </Panel>

          <Panel icon="gender-female" iconColor="#BE185D" title="Female" titleColor="#9D174D" bg="#FDF2F8" border="#FBCFE8">
            <Text style={styles.panelText}>{bird.female_description || 'Description not available.'}</Text>
          </Panel>

          {bird.similar_species ? (
            <Panel icon="compare" iconColor="#D97706" title="Similar species" titleColor="#92400E" bg="#FFFBEB" border="#FDE68A">
              <Text style={[styles.panelText, { color: '#92400E' }]}>{bird.similar_species}</Text>
            </Panel>
          ) : null}

          {bird.subspecies ? (
            <View style={{ marginTop: 8 }}>
              <Text style={styles.subTitle}>Known subspecies</Text>
              <Text style={styles.descriptionText}>{bird.subspecies}</Text>
            </View>
          ) : null}

          {!hasAppearance && !bird.similar_species && !bird.subspecies ? (
            <Text style={styles.emptyHint}>Identification details have not been added for this bird yet.</Text>
          ) : null}
        </View>
      )}

      {item === 'Distribution' && (
        <View style={styles.tabContent}>
          <Text style={styles.sectionTitle}>Range & distribution</Text>
          <View style={styles.rangeCard}>
            <View style={styles.rangeIcon}>
              <MaterialCommunityIcons name="map-marker-radius" size={30} color={COLORS.primary} />
            </View>
            <Text style={styles.rangeText}>{bird.distribution || 'Distribution data not available.'}</Text>
          </View>
        </View>
      )}

      {item === 'Call' && (
        <View style={styles.tabContent}>
          <Text style={styles.sectionTitle}>Voice & calls</Text>
          <View style={styles.voiceBox}>
            <View style={styles.rangeIcon}>
              <MaterialCommunityIcons name="waveform" size={30} color={COLORS.primary} />
            </View>
            <Text style={styles.voiceText}>{bird.voice_info || 'Audio description not available.'}</Text>
          </View>
        </View>
      )}
    </View>
  );

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + 60 }} nestedScrollEnabled bounces={false} overScrollMode="never">
        {/* HERO GALLERY */}
        <View style={[styles.gallery, { height: heroHeight }]}>
          <FlatList
            ref={galleryRef}
            data={photos}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            keyExtractor={(item, index) => `photo-${index}`}
            renderItem={({ item, index }) => <PhotoSlide item={item} width={width} height={heroHeight} onOpen={() => setViewerIndex(index)} />}
            onMomentumScrollEnd={onImageScrollEnd}
            getItemLayout={(data, index) => ({ length: width, offset: width * index, index })}
            bounces={false}
          />

          <Pressable
            style={[styles.backButton, { top: insets.top + 12 }]}
            onPress={() => navigation.goBack()}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            hitSlop={8}
            android_ripple={{ color: 'rgba(255,255,255,0.3)', borderless: true }}
          >
            <MaterialCommunityIcons name="arrow-left" size={24} color="#fff" />
          </Pressable>

          {photos.length > 1 ? (
            <>
              <View style={[styles.counter, { top: insets.top + 18 }]}>
                <MaterialCommunityIcons name="image-multiple-outline" size={14} color="#fff" />
                <Text style={styles.counterText}>{activeImageIndex + 1}/{photos.length}</Text>
              </View>
              <View style={styles.paginationContainer} pointerEvents="none">
                {photos.map((_, index) => (
                  <View key={index} style={[styles.dot, activeImageIndex === index ? styles.activeDot : null]} />
                ))}
              </View>
            </>
          ) : null}
        </View>

        {/* CONTENT SHEET */}
        <View style={styles.sheetContainer}>
          <View style={styles.headerBlock}>
            <Text style={styles.commonName}>{commonName}</Text>
            {bengaliName ? <Text style={styles.bengaliName}>{bengaliName}</Text> : null}
            {sciName ? <Text style={styles.sciName}>{sciName}</Text> : null}

            <View style={styles.chipRow}>
              <Chip label={bird.status || 'Unknown'} colors={statusStyle(bird.status)} icon="airplane" />
              {iucnShort ? <Chip label={iucnShort} colors={iucnStyle(bird.iucn_status)} icon="shield-half-full" /> : null}
            </View>
          </View>

          {/* Tabs with a sliding indicator that follows your swipe */}
          <View style={[styles.tabBar, { width: tabsWidth }]}>
            <Animated.View
              style={[
                styles.tabIndicator,
                {
                  width: tabWidth - 8,
                  transform: [{ translateX: scrollX.interpolate({ inputRange: [0, width * (TABS.length - 1)], outputRange: [4, tabWidth * (TABS.length - 1) + 4], extrapolate: 'clamp' }) }],
                },
              ]}
            />
            {TABS.map((tab, index) => {
              const active = activeTab === tab;
              return (
                <Pressable key={tab} style={[styles.tabItem, { width: tabWidth }]} onPress={() => onTabPress(index)} accessibilityRole="tab" accessibilityState={{ selected: active }}>
                  <Text style={[styles.tabText, active && styles.activeTabText]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{tab}</Text>
                </Pressable>
              );
            })}
          </View>

          <Animated.FlatList
            ref={slidesRef}
            data={TABS}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            keyExtractor={(item) => item}
            renderItem={renderSlide}
            onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], { useNativeDriver: true })}
            scrollEventThrottle={16}
            onMomentumScrollEnd={onContentScrollEnd}
            getItemLayout={(data, index) => ({ length: width, offset: width * index, index })}
            nestedScrollEnabled
          />
        </View>
      </ScrollView>

      {/* FULL-SCREEN ZOOM VIEWER */}
      <Modal visible={viewerOpen} animationType="fade" statusBarTranslucent onRequestClose={closeViewer}>
        <View style={styles.viewer}>
          {viewerOpen && photos[viewerIndex] && photos[viewerIndex].source ? (
            <ZoomableImage
              key={viewerIndex}
              source={photos[viewerIndex].source}
              width={width}
              height={screenHeight}
              onZoomChange={setIsZoomed}
            />
          ) : null}

          <Pressable
            style={[styles.viewerClose, { top: insets.top + 12 }]}
            onPress={closeViewer}
            accessibilityRole="button"
            accessibilityLabel="Close photo viewer"
            hitSlop={8}
          >
            <MaterialCommunityIcons name="close" size={24} color="#fff" />
          </Pressable>

          {viewerOpen && photos.length > 1 ? (
            <>
              <View style={[styles.counter, { top: insets.top + 18 }]} pointerEvents="none">
                <Text style={styles.counterText}>{viewerIndex + 1}/{photos.length}</Text>
              </View>
              <Pressable style={[styles.viewerArrow, { left: 14 }]} onPress={() => stepViewer(-1)} accessibilityRole="button" accessibilityLabel="Previous photo" hitSlop={8}>
                <MaterialCommunityIcons name="chevron-left" size={30} color="#fff" />
              </Pressable>
              <Pressable style={[styles.viewerArrow, { right: 14 }]} onPress={() => stepViewer(1)} accessibilityRole="button" accessibilityLabel="Next photo" hitSlop={8}>
                <MaterialCommunityIcons name="chevron-right" size={30} color="#fff" />
              </Pressable>
            </>
          ) : null}

          {viewerOpen && photos[viewerIndex] && photos[viewerIndex].gender && photos[viewerIndex].gender !== 'Unknown' && photos[viewerIndex].gender !== 'No Image' ? (
            <View style={[styles.viewerGender, { bottom: insets.bottom + 64 }]} pointerEvents="none">
              <Text style={styles.genderBadgeText}>{photos[viewerIndex].gender}</Text>
            </View>
          ) : null}

          {!isZoomed ? (
            <View style={[styles.viewerHint, { bottom: insets.bottom + 20 }]} pointerEvents="none">
              <MaterialCommunityIcons name="gesture-pinch" size={18} color="#fff" />
              <Text style={styles.viewerHintText}>Pinch or double-tap to zoom</Text>
            </View>
          ) : null}
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.deep },

  /* gallery */
  gallery: { width: '100%', backgroundColor: COLORS.deep },
  photoPlaceholder: { flex: 1, width: '100%', backgroundColor: COLORS.primary, justifyContent: 'center', alignItems: 'center', gap: 8 },
  photoPlaceholderText: { color: 'rgba(255,255,255,0.75)', fontWeight: '700', fontSize: 14 },
  genderBadge: { position: 'absolute', bottom: 48, right: 18, backgroundColor: 'rgba(11,31,20,0.78)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12 },
  genderBadgeText: { color: '#fff', fontWeight: '800', fontSize: 12 },
  paginationContainer: { position: 'absolute', bottom: 50, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.45)', marginHorizontal: 3 },
  activeDot: { backgroundColor: '#fff', width: 20, borderRadius: 3 },
  backButton: {
    position: 'absolute',
    left: 20,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(11,31,20,0.55)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 3,
  },
  counter: {
    position: 'absolute',
    right: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(11,31,20,0.55)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  counterText: { color: '#fff', fontSize: 12.5, fontWeight: '800' },

  zoomChip: {
    position: 'absolute',
    bottom: 48,
    left: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(11,31,20,0.65)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  zoomChipText: { color: '#fff', fontSize: 12, fontWeight: '800' },

  /* zoom viewer */
  viewer: { flex: 1, backgroundColor: '#000', justifyContent: 'center' },
  viewerClose: {
    position: 'absolute',
    left: 20,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  viewerArrow: {
    position: 'absolute',
    top: '50%',
    marginTop: -24,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.16)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  viewerGender: { position: 'absolute', alignSelf: 'center', backgroundColor: 'rgba(255,255,255,0.18)', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 12 },
  viewerHint: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  viewerHintText: { color: '#fff', fontSize: 13, fontWeight: '700' },

  /* sheet */
  sheetContainer: { marginTop: -32, backgroundColor: '#fff', borderTopLeftRadius: 32, borderTopRightRadius: 32, paddingTop: 26, minHeight: 620 },
  headerBlock: { paddingHorizontal: 24, marginBottom: 20 },
  commonName: { fontSize: 29, fontWeight: '800', color: COLORS.deep, letterSpacing: -0.6, lineHeight: 34 },
  bengaliName: { fontSize: 18, color: COLORS.primary, marginTop: 4, fontWeight: '700' },
  sciName: { fontSize: 14.5, color: COLORS.muted, fontStyle: 'italic', marginTop: 2 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  chipText: { fontSize: 12.5, fontWeight: '800' },

  /* tabs */
  tabBar: { flexDirection: 'row', alignSelf: 'center', backgroundColor: '#EEF3EE', borderRadius: 16, padding: 0, marginBottom: 14, height: 46, alignItems: 'center' },
  tabIndicator: { position: 'absolute', top: 4, bottom: 4, left: 0, backgroundColor: '#fff', borderRadius: 12, elevation: 2, shadowColor: '#06180F', shadowOpacity: 0.12, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } },
  tabItem: { height: 46, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 4 },
  tabText: { fontSize: 13.5, color: COLORS.muted, fontWeight: '700' },
  activeTabText: { color: COLORS.primary, fontWeight: '800' },

  /* tab content */
  slideContainer: { paddingHorizontal: 24 },
  tabContent: { marginTop: 8, paddingBottom: 40 },
  sectionTitle: { fontSize: 19, fontWeight: '800', color: COLORS.deep, letterSpacing: -0.3, marginBottom: 10 },
  subTitle: { fontSize: 16, fontWeight: '800', color: '#374151', marginBottom: 6 },
  descriptionText: { fontSize: 15, color: '#4B5563', lineHeight: 24, marginBottom: 14 },
  emptyHint: { fontSize: 14, color: COLORS.muted, fontStyle: 'italic', marginTop: 8 },

  noteBox: { flexDirection: 'row', backgroundColor: '#FEF3C7', padding: 14, borderRadius: 16, marginBottom: 20, alignItems: 'flex-start', gap: 10 },
  noteText: { fontSize: 13.5, color: '#92400E', fontStyle: 'italic', flex: 1, lineHeight: 20 },

  infoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  infoCard: { width: '31.5%', backgroundColor: COLORS.page, borderRadius: 18, padding: 12, borderWidth: 1, borderColor: '#E5EDE6', gap: 3 },
  infoLabel: { fontSize: 11.5, color: COLORS.muted, fontWeight: '600', marginTop: 4 },
  infoValue: { fontSize: 13.5, fontWeight: '800', color: COLORS.deep },

  panel: { backgroundColor: '#F9FAFB', padding: 16, borderRadius: 20, borderWidth: 1, borderColor: '#F3F4F6', marginBottom: 14 },
  panelHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  panelTitle: { fontSize: 16, fontWeight: '800', color: '#374151' },
  panelText: { fontSize: 14.5, color: '#4B5563', lineHeight: 22 },

  rangeCard: { backgroundColor: COLORS.page, borderRadius: 22, padding: 20, borderWidth: 1, borderColor: '#E5EDE6', alignItems: 'center', gap: 14 },
  rangeIcon: { width: 60, height: 60, borderRadius: 30, backgroundColor: COLORS.mint, justifyContent: 'center', alignItems: 'center' },
  rangeText: { fontSize: 15, color: '#374151', lineHeight: 24, textAlign: 'left', alignSelf: 'stretch' },

  voiceBox: { backgroundColor: COLORS.page, padding: 22, borderRadius: 22, alignItems: 'center', borderWidth: 1, borderColor: '#E5EDE6', gap: 14 },
  voiceText: { textAlign: 'center', color: '#4B5563', fontStyle: 'italic', fontSize: 15, lineHeight: 23 },
});

export default BirdDetailScreen;