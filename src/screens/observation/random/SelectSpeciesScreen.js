import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  FlatList,
  Image,
  Pressable,
  StatusBar,
  ActivityIndicator,
  Modal,
  ScrollView,
  Dimensions,
  Animated,
  Easing,
  AccessibilityInfo,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

// Relative imports (same fix as ObservationModeScreen: no machine-specific absolute paths)
import { BIRD_DATA } from '/Users/sayantan_banerjee/Documents/EKW-Bird_Trail_App/BOTH/BirdTrailsApp/src/data/birdData.js';
import { supabase } from '/Users/sayantan_banerjee/Documents/EKW-Bird_Trail_App/BOTH/BirdTrailsApp/src/config/supabaseClient.js';

const { height: SCREEN_HEIGHT, width: SCREEN_WIDTH } = Dimensions.get('window');
const MODAL_PADDING = 24;
const IMAGE_WIDTH = SCREEN_WIDTH - MODAL_PADDING * 2; // exact width of the image inside the modal
const GALLERY_HEIGHT = 250;

const COLORS = {
  primary: '#387C44',
  deep: '#0B1F14',
  mint: '#DCFCE7',
  page: '#F4F8F4',
  sun: '#F2C14E',
  muted: '#6B7280',
  ink: '#111827',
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
    Animated.timing(v, { toValue: 1, duration: 420, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [reduce, delay, v]);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
};

const PressScale = ({ onPress, style, children, label, scaleTo = 0.98 }) => {
  const s = useRef(new Animated.Value(1)).current;
  const to = (x) => Animated.spring(s, { toValue: x, useNativeDriver: true, speed: 30, bounciness: 5 }).start();
  return (
    <Pressable onPress={onPress} onPressIn={() => to(scaleTo)} onPressOut={() => to(1)} accessibilityRole="button" accessibilityLabel={label}>
      <Animated.View style={[style, { transform: [{ scale: s }] }]}>{children}</Animated.View>
    </Pressable>
  );
};

// Card row: the main area and the info button are SIBLINGS (not nested),
// so the info button always receives its own taps.
const SpeciesCard = ({ item, onSelect, onInfo }) => {
  const s = useRef(new Animated.Value(1)).current;
  const to = (x) => Animated.spring(s, { toValue: x, useNativeDriver: true, speed: 30, bounciness: 5 }).start();
  return (
    <Animated.View style={[styles.card, { transform: [{ scale: s }] }]}>
      <Pressable
        style={styles.cardMain}
        onPress={onSelect}
        onPressIn={() => to(0.98)}
        onPressOut={() => to(1)}
        accessibilityRole="button"
        accessibilityLabel={`${item.common_name}. Tap to log this species.`}
      >
        <View style={styles.avatarRing}>
          <Image source={item.thumbnail || item.image} style={styles.birdImage} resizeMode="cover" />
        </View>
        <View style={styles.textContainer}>
          <Text style={styles.commonName} numberOfLines={1}>{item.common_name}</Text>
          {item.bengali_name ? <Text style={styles.bengaliName} numberOfLines={1}>{item.bengali_name}</Text> : null}
          {item.scientific_name ? <Text style={styles.sciName} numberOfLines={1}>{item.scientific_name}</Text> : null}
        </View>
      </Pressable>
      <Pressable
        style={styles.infoButton}
        onPress={onInfo}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={`View details for ${item.common_name}`}
        android_ripple={{ color: 'rgba(56,124,68,0.2)', borderless: true }}
      >
        <MaterialCommunityIcons name="information-outline" size={22} color={COLORS.primary} />
      </Pressable>
    </Animated.View>
  );
};

// Colour-code the IUCN status so conservation concern reads at a glance
const getIucnTheme = (raw) => {
  const text = (raw || '').toUpperCase();
  const code = (text.match(/\(([A-Z]{2})\)/) || [])[1] || (text.length === 2 ? text : '');
  if (code === 'CR' || text.includes('CRITICALLY')) return { bg: '#FEE2E2', fg: '#991B1B' };
  if (code === 'EN' || text.startsWith('ENDANGERED')) return { bg: '#FFEDD5', fg: '#9A3412' };
  if (code === 'VU' || text.includes('VULNERABLE')) return { bg: '#FEF3C7', fg: '#92400E' };
  if (code === 'NT' || text.includes('NEAR')) return { bg: '#ECFCCB', fg: '#3F6212' };
  if (code === 'LC' || text.includes('LEAST')) return { bg: '#DCFCE7', fg: '#166534' };
  return { bg: '#F1F5F9', fg: '#475569' };
};

const SelectSpeciesScreen = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();

  const [searchQuery, setSearchQuery] = useState('');
  const [masterBirdList, setMasterBirdList] = useState(BIRD_DATA || []);
  const [isFetchingOnline, setIsFetchingOnline] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);

  // Modal state
  const [previewBird, setPreviewBird] = useState(null);
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [activeImageIndex, setActiveImageIndex] = useState(0);

  // 1. Fetch & merge logic (online priority)
  useEffect(() => {
    const fetchAndMergeOnlineBirds = async () => {
      setIsFetchingOnline(true);
      try {
        const { data: onlineBirds, error } = await supabase
          .from('birds')
          .select('*')
          .limit(1000);

        if (error) throw error;

        if (onlineBirds && onlineBirds.length > 0) {
          const formattedOnlineBirds = onlineBirds.map((b) => ({
            id: b.id.toString(),
            common_name: b.common_name,
            bengali_name: b.bengali_name || '',
            scientific_name: b.scientific_name || '',
            description: b.description || 'No description available.',
            family: b.family || 'N/A',
            category: b.category || 'N/A',
            iucn_status: b.iucn_status || 'N/A',
            wpa_schedule: b.wpa_schedule || 'N/A',
            status: b.status || 'N/A',
            size_approx: b.size_approx || b.size || 'N/A',
            subspecies: b.subspecies || '',
            similar_species: b.similar_species || '',
            note: b.note || '',
            male_description: b.male_description || '',
            female_description: b.female_description || '',
            distribution: b.distribution || '',
            image_url: b.image_url || null,
            photos: b.photos || [],
            image: b.image_url ? { uri: b.image_url } : require('../../../assets/placeholder_bird.png'),
            thumbnail: b.image_url ? { uri: b.image_url } : require('../../../assets/placeholder_bird.png'),
          }));

          const onlineNames = new Set(formattedOnlineBirds.map((b) => b.common_name?.toLowerCase().trim()));
          const fallbackLocalBirds = BIRD_DATA.filter((b) => !onlineNames.has(b.common_name?.toLowerCase().trim()));

          setMasterBirdList([...formattedOnlineBirds, ...fallbackLocalBirds]);
        }
      } catch (err) {
        console.warn('Using Local Data: Online fetch failed.');
      } finally {
        setIsFetchingOnline(false);
      }
    };

    fetchAndMergeOnlineBirds();
  }, []);

  // 2. Search logic (English, Bengali, and scientific name)
  const filteredBirds = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return masterBirdList;
    return masterBirdList.filter((bird) => {
      const name = (bird.common_name || '').toLowerCase();
      const benName = bird.bengali_name || '';
      const sci = (bird.scientific_name || '').toLowerCase();
      return name.includes(query) || benName.includes(query) || sci.includes(query);
    });
  }, [masterBirdList, searchQuery]);

  // 3. Handlers
  const openPreviewModal = useCallback((bird) => {
    setPreviewBird(bird);
    setActiveImageIndex(0);
    setIsModalVisible(true);
  }, []);

  const handleLogUnknownBird = () => {
    const customBird = {
      id: `custom-${Date.now()}`,
      common_name: searchQuery.trim() || 'Unknown Species',
      scientific_name: 'Unidentified',
      isCustom: true,
      image: { uri: 'https://ui-avatars.com/api/?name=Add+Photo&background=F3F4F6&color=9CA3AF&size=400' },
    };
    navigation.navigate('AddDetails', { bird: customBird });
  };

  // 4. Intelligent photo extraction (handles offline / local birds)
  const getPhotos = (bird) => {
    if (!bird) return [];
    if (bird.photos && bird.photos.length > 0) {
      return bird.photos.map((p) => ({ source: { uri: p.url }, gender: p.gender }));
    }
    if (bird.image_url) {
      return [{ source: { uri: bird.image_url }, gender: 'Unknown' }];
    }
    if (bird.image) {
      const isRemote = typeof bird.image === 'string' && bird.image.startsWith('http');
      return [{ source: isRemote ? { uri: bird.image } : bird.image, gender: 'Unknown' }];
    }
    return [{ source: { uri: 'https://via.placeholder.com/400?text=No+Image' }, gender: 'No Image' }];
  };

  // Computed once per opened bird instead of on every render
  const previewPhotos = useMemo(() => getPhotos(previewBird), [previewBird]);

  const onImageScrollEnd = (event) => {
    const index = Math.round(event.nativeEvent.contentOffset.x / IMAGE_WIDTH);
    if (index >= 0) setActiveImageIndex(index);
  };

  /* ---------- list pieces ---------- */
  const renderItem = ({ item, index }) => (
    <FadeUp reduce={reduce} delay={Math.min(index, 8) * 45}>
      <SpeciesCard
        item={item}
        onSelect={() => navigation.navigate('AddDetails', { bird: item })}
        onInfo={() => openPreviewModal(item)}
      />
    </FadeUp>
  );

  const listHeader = (
    <View>
      {/* Permanent unknown-species button */}
      <FadeUp reduce={reduce} delay={60}>
        <PressScale
          label={searchQuery.trim().length > 0 ? `Log ${searchQuery} manually` : 'Log an unknown bird manually'}
          onPress={handleLogUnknownBird}
          style={styles.unknownBtn}
        >
          <View style={styles.unknownIconBox}>
            <MaterialCommunityIcons name="camera-plus" size={22} color="#B45309" />
          </View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={styles.unknownTitle} numberOfLines={1}>
              {searchQuery.trim().length > 0 ? `Log "${searchQuery.trim()}"` : 'Log an Unknown Bird'}
            </Text>
            <Text style={styles.unknownSub}>Add it manually with a photo</Text>
          </View>
          <MaterialCommunityIcons name="chevron-right" size={24} color="#D97706" />
        </PressScale>
      </FadeUp>

      <View style={styles.listLabelRow}>
        <Text style={styles.listLabel}>Species</Text>
        <View style={styles.countPill}>
          <Text style={styles.countText}>{filteredBirds.length}</Text>
        </View>
      </View>
    </View>
  );

  const listEmpty = (
    <View style={styles.emptyWrap}>
      <View style={styles.emptyIcon}>
        <MaterialCommunityIcons name="bird" size={34} color={COLORS.primary} />
      </View>
      <Text style={styles.emptyTitle}>No species found</Text>
      <Text style={styles.emptySub}>Check the spelling, or log it manually using the button above.</Text>
    </View>
  );

  /* ---------- modal detail sections (only shown when data exists) ---------- */
  const detailSections = previewBird
    ? [
        { key: 'male', title: 'Male Appearance', icon: 'gender-male', text: previewBird.male_description },
        { key: 'female', title: 'Female Appearance', icon: 'gender-female', text: previewBird.female_description },
        { key: 'sub', title: 'Subspecies', icon: 'source-branch', text: previewBird.subspecies },
        { key: 'similar', title: 'Similar Species', icon: 'swap-horizontal', text: previewBird.similar_species },
        { key: 'dist', title: 'Distribution', icon: 'map-outline', text: previewBird.distribution },
      ].filter((s) => !!s.text)
    : [];

  const iucnTheme = previewBird ? getIucnTheme(previewBird.iucn_status) : null;
  const iucnLabel = previewBird && previewBird.iucn_status ? previewBird.iucn_status.split('(')[0].trim() : 'N/A';

  const stats = previewBird
    ? [
        { label: 'Family', value: previewBird.family, icon: 'sitemap' },
        { label: 'Category', value: previewBird.category, icon: 'shape-outline' },
        { label: 'Size approx', value: previewBird.size_approx, icon: 'ruler' },
        { label: 'WPA schedule', value: previewBird.wpa_schedule, icon: 'shield-check-outline' },
      ]
    : [];

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />

      {/* HEADER */}
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <MaterialCommunityIcons name="bird" size={190} color="rgba(255,255,255,0.05)" style={styles.watermark} />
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
          <View style={styles.stepPill}>
            <Text style={styles.stepPillText}>Step 1</Text>
          </View>
        </View>
        <Text style={styles.kicker}>Random observation</Text>
        <Text style={styles.headerTitle}>Select Species</Text>
        <Text style={styles.headerSub}>Search by English, Bengali or scientific name.</Text>
      </View>

      {/* SEARCH (overlaps the header) */}
      <View style={styles.searchWrap}>
        <View style={[styles.searchContainer, searchFocused && styles.searchFocused]}>
          <MaterialCommunityIcons name="magnify" size={24} color={searchFocused ? COLORS.primary : '#9CA3AF'} />
          <TextInput
            style={styles.input}
            placeholder="Search species…"
            placeholderTextColor="#9CA3AF"
            value={searchQuery}
            onChangeText={setSearchQuery}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setSearchFocused(false)}
            autoCorrect={false}
            returnKeyType="search"
            accessibilityLabel="Search species"
          />
          {isFetchingOnline ? <ActivityIndicator size="small" color={COLORS.primary} style={{ marginRight: 6 }} /> : null}
          {searchQuery.length > 0 ? (
            <Pressable onPress={() => setSearchQuery('')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Clear search">
              <MaterialCommunityIcons name="close-circle" size={20} color="#9CA3AF" />
            </Pressable>
          ) : null}
        </View>
      </View>

      {/* BIRD LIST */}
      <FlatList
        data={filteredBirds}
        renderItem={renderItem}
        keyExtractor={(item, index) => `${item.id}-${index}`}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={listEmpty}
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 6, paddingBottom: insets.bottom + 30 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        initialNumToRender={10}
        windowSize={9}
        overScrollMode="never"
      />

      {/* DETAIL PREVIEW MODAL */}
      <Modal visible={isModalVisible} transparent animationType="slide" onRequestClose={() => setIsModalVisible(false)} statusBarTranslucent>
        <View style={styles.modalOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setIsModalVisible(false)} accessibilityLabel="Close details" />
          <View style={styles.modalContent}>
            <View style={styles.modalDragHandle} />
            <Pressable
              style={styles.closeBtn}
              onPress={() => setIsModalVisible(false)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Close"
            >
              <MaterialCommunityIcons name="close" size={20} color="#374151" />
            </Pressable>

            {previewBird && (
              <>
                <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 12 }}>
                  {/* SWIPEABLE HERO GALLERY */}
                  <View style={styles.imageGalleryContainer}>
                    <FlatList
                      data={previewPhotos}
                      horizontal
                      pagingEnabled
                      showsHorizontalScrollIndicator={false}
                      keyExtractor={(item, index) => index.toString()}
                      onMomentumScrollEnd={onImageScrollEnd}
                      getItemLayout={(data, index) => ({ length: IMAGE_WIDTH, offset: IMAGE_WIDTH * index, index })}
                      bounces={false}
                      renderItem={({ item }) => (
                        <View style={styles.imageSlide}>
                          <Image source={item.source} style={styles.previewImage} resizeMode="contain" />
                          {item.gender && item.gender !== 'Unknown' && item.gender !== 'No Image' && (
                            <View style={styles.genderBadge}>
                              <Text style={styles.genderBadgeText}>{item.gender}</Text>
                            </View>
                          )}
                        </View>
                      )}
                    />

                    {previewPhotos.length > 1 && (
                      <>
                        <View style={styles.counterPill}>
                          <MaterialCommunityIcons name="image-multiple-outline" size={13} color="#fff" />
                          <Text style={styles.counterText}>{activeImageIndex + 1}/{previewPhotos.length}</Text>
                        </View>
                        <View style={styles.paginationContainer}>
                          {previewPhotos.map((_, index) => (
                            <View key={index} style={[styles.dot, activeImageIndex === index ? styles.activeDot : null]} />
                          ))}
                        </View>
                      </>
                    )}
                  </View>

                  {/* NAMES */}
                  <Text style={styles.previewCommonName}>{previewBird.common_name}</Text>
                  {previewBird.bengali_name ? <Text style={styles.previewBengaliName}>{previewBird.bengali_name}</Text> : null}
                  {previewBird.scientific_name ? <Text style={styles.previewSciName}>{previewBird.scientific_name}</Text> : null}

                  {/* STATUS CHIPS */}
                  <View style={styles.chipRow}>
                    {previewBird.status ? (
                      <View style={[styles.chip, { backgroundColor: '#DCFCE7' }]}>
                        <MaterialCommunityIcons name="map-marker-check-outline" size={13} color="#166534" />
                        <Text style={[styles.chipText, { color: '#166534' }]}>{previewBird.status}</Text>
                      </View>
                    ) : null}
                    <View style={[styles.chip, { backgroundColor: iucnTheme.bg }]}>
                      <MaterialCommunityIcons name="shield-alert-outline" size={13} color={iucnTheme.fg} />
                      <Text style={[styles.chipText, { color: iucnTheme.fg }]}>IUCN: {iucnLabel}</Text>
                    </View>
                  </View>

                  {/* SCIENTIFIC DATA GRID */}
                  <View style={styles.statsGrid}>
                    {stats.map((s) => (
                      <View key={s.label} style={styles.statBox}>
                        <View style={styles.statIcon}>
                          <MaterialCommunityIcons name={s.icon} size={16} color={COLORS.primary} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.statLabel}>{s.label}</Text>
                          <Text style={styles.statValue} numberOfLines={2}>{s.value}</Text>
                        </View>
                      </View>
                    ))}
                  </View>

                  {/* ABOUT */}
                  <View style={styles.sectionHeader}>
                    <MaterialCommunityIcons name="text-box-outline" size={18} color={COLORS.primary} />
                    <Text style={styles.sectionTitle}>About</Text>
                  </View>
                  <Text style={styles.descriptionText}>{previewBird.description}</Text>

                  {/* DYNAMIC SECTIONS */}
                  {detailSections.map((s) => (
                    <View key={s.key} style={styles.detailBlock}>
                      <View style={styles.sectionHeader}>
                        <MaterialCommunityIcons name={s.icon} size={18} color={COLORS.primary} />
                        <Text style={styles.sectionTitle}>{s.title}</Text>
                      </View>
                      <Text style={styles.descriptionText}>{s.text}</Text>
                    </View>
                  ))}

                  {previewBird.note ? (
                    <View style={styles.noteBlock}>
                      <View style={styles.sectionHeader}>
                        <MaterialCommunityIcons name="notebook-outline" size={18} color="#B45309" />
                        <Text style={[styles.sectionTitle, { color: '#B45309' }]}>Field Notes</Text>
                      </View>
                      <Text style={[styles.descriptionText, { marginBottom: 0 }]}>{previewBird.note}</Text>
                    </View>
                  ) : null}
                </ScrollView>

                {/* STICKY FOOTER */}
                <View style={[styles.fixedFooter, { paddingBottom: Math.max(insets.bottom, 12) }]}>
                  <PressScale
                    label="Log this species"
                    scaleTo={0.97}
                    onPress={() => {
                      setIsModalVisible(false);
                      navigation.navigate('AddDetails', { bird: previewBird });
                    }}
                    style={styles.selectBtn}
                  >
                    <MaterialCommunityIcons name="plus-circle-outline" size={22} color="#fff" />
                    <Text style={styles.selectBtnText}>Log this Species</Text>
                  </PressScale>
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.page },

  /* header */
  header: { backgroundColor: COLORS.deep, paddingHorizontal: 20, paddingBottom: 56, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, overflow: 'hidden' },
  watermark: { position: 'absolute', right: -36, top: 24 },
  navBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  backBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)', justifyContent: 'center', alignItems: 'center' },
  stepPill: { backgroundColor: 'rgba(242,193,78,0.16)', borderWidth: 1, borderColor: 'rgba(242,193,78,0.45)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  stepPillText: { color: COLORS.sun, fontSize: 12, fontWeight: '800', letterSpacing: 0.3 },
  kicker: { color: COLORS.sun, fontSize: 12.5, fontWeight: '800', letterSpacing: 0.4 },
  headerTitle: { fontSize: 30, fontWeight: '800', color: '#fff', letterSpacing: -0.7, marginTop: 2 },
  headerSub: { fontSize: 14.5, color: 'rgba(255,255,255,0.78)', marginTop: 5 },

  /* search */
  searchWrap: { paddingHorizontal: 20, marginTop: -30, marginBottom: 14 },
  searchContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', paddingHorizontal: 16, borderRadius: 20, height: 56, borderWidth: 1.5, borderColor: '#E5EDE6', elevation: 5, shadowColor: '#06180F', shadowOpacity: 0.1, shadowRadius: 14, shadowOffset: { width: 0, height: 6 } },
  searchFocused: { borderColor: COLORS.primary },
  input: { flex: 1, marginLeft: 10, fontSize: 16, color: '#111827', paddingVertical: 0 },

  /* unknown species */
  unknownBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFBEB', padding: 14, borderRadius: 20, borderWidth: 1.5, borderColor: '#FDE68A', borderStyle: 'dashed' },
  unknownIconBox: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#FEF3C7', justifyContent: 'center', alignItems: 'center' },
  unknownTitle: { fontSize: 15, fontWeight: '800', color: '#92400E' },
  unknownSub: { fontSize: 12.5, color: '#B45309', marginTop: 1 },

  listLabelRow: { flexDirection: 'row', alignItems: 'center', marginTop: 20, marginBottom: 12, gap: 8 },
  listLabel: { fontSize: 13, fontWeight: '800', color: COLORS.muted, letterSpacing: 0.6, textTransform: 'uppercase' },
  countPill: { backgroundColor: COLORS.mint, paddingHorizontal: 9, paddingVertical: 2, borderRadius: 999 },
  countText: { fontSize: 12, fontWeight: '800', color: '#166534' },

  /* list cards */
  card: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', padding: 12, borderRadius: 22, marginBottom: 12, borderWidth: 1, borderColor: '#E5EDE6', elevation: 2, shadowColor: '#06180F', shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  cardMain: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  avatarRing: { width: 58, height: 58, borderRadius: 29, borderWidth: 2, borderColor: COLORS.mint, justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff' },
  birdImage: { width: 50, height: 50, borderRadius: 25, backgroundColor: '#F3F4F6' },
  textContainer: { flex: 1, marginLeft: 14 },
  commonName: { fontSize: 16, fontWeight: '800', color: COLORS.ink, letterSpacing: -0.2 },
  bengaliName: { fontSize: 14, color: COLORS.primary, fontWeight: '600', marginTop: 1 },
  sciName: { fontSize: 12, color: COLORS.muted, fontStyle: 'italic', marginTop: 2 },
  infoButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#F0FDF4', justifyContent: 'center', alignItems: 'center', marginLeft: 8 },

  /* empty state */
  emptyWrap: { alignItems: 'center', paddingVertical: 40, paddingHorizontal: 24 },
  emptyIcon: { width: 72, height: 72, borderRadius: 36, backgroundColor: COLORS.mint, justifyContent: 'center', alignItems: 'center', marginBottom: 14 },
  emptyTitle: { fontSize: 17, fontWeight: '800', color: COLORS.ink },
  emptySub: { fontSize: 14, color: COLORS.muted, textAlign: 'center', marginTop: 6, lineHeight: 20 },

  /* modal */
  modalOverlay: { flex: 1, backgroundColor: 'rgba(6,24,15,0.62)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#fff', borderTopLeftRadius: 32, borderTopRightRadius: 32, padding: MODAL_PADDING, paddingTop: 12, height: SCREEN_HEIGHT * 0.88 },
  modalDragHandle: { width: 44, height: 5, backgroundColor: '#E5E7EB', borderRadius: 3, alignSelf: 'center', marginBottom: 14 },
  closeBtn: { position: 'absolute', top: 16, right: 18, zIndex: 10, width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.92)', justifyContent: 'center', alignItems: 'center', elevation: 3 },

  /* gallery */
  imageGalleryContainer: { width: IMAGE_WIDTH, height: GALLERY_HEIGHT, marginBottom: 18, borderRadius: 24, overflow: 'hidden', backgroundColor: COLORS.deep },
  imageSlide: { width: IMAGE_WIDTH, height: GALLERY_HEIGHT, justifyContent: 'center', alignItems: 'center' },
  previewImage: { width: '100%', height: '100%' },
  genderBadge: { position: 'absolute', bottom: 12, right: 12, backgroundColor: 'rgba(0,0,0,0.7)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  genderBadgeText: { color: '#fff', fontWeight: '800', fontSize: 10.5 },
  counterPill: { position: 'absolute', top: 12, left: 12, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  counterText: { color: '#fff', fontSize: 11.5, fontWeight: '800' },
  paginationContainer: { position: 'absolute', bottom: 12, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.4)', marginHorizontal: 3 },
  activeDot: { backgroundColor: '#fff', width: 18, height: 6, borderRadius: 3 },

  /* modal body */
  previewCommonName: { fontSize: 26, fontWeight: '800', color: COLORS.ink, letterSpacing: -0.5 },
  previewBengaliName: { fontSize: 18, color: COLORS.primary, fontWeight: '700', marginTop: 2 },
  previewSciName: { fontSize: 14, color: COLORS.muted, fontStyle: 'italic', marginTop: 2 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14, marginBottom: 18 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 11, paddingVertical: 6, borderRadius: 999 },
  chipText: { fontSize: 11.5, fontWeight: '800' },

  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', backgroundColor: '#F4F8F4', borderRadius: 20, padding: 14, paddingBottom: 2, marginBottom: 22, borderWidth: 1, borderColor: '#E5EDE6' },
  statBox: { width: '50%', flexDirection: 'row', alignItems: 'center', marginBottom: 14, paddingRight: 8 },
  statIcon: { width: 32, height: 32, borderRadius: 11, backgroundColor: COLORS.mint, justifyContent: 'center', alignItems: 'center', marginRight: 10 },
  statLabel: { fontSize: 11, color: COLORS.muted, fontWeight: '600', marginBottom: 1 },
  statValue: { fontSize: 13, fontWeight: '800', color: '#1F2937' },

  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  sectionTitle: { fontSize: 17, fontWeight: '800', color: COLORS.ink, letterSpacing: -0.2 },
  descriptionText: { fontSize: 14.5, color: '#4B5563', lineHeight: 23, marginBottom: 16 },
  detailBlock: { marginBottom: 4 },
  noteBlock: { backgroundColor: '#FFFBEB', padding: 16, borderRadius: 18, borderWidth: 1, borderColor: '#FDE68A', marginTop: 4 },

  fixedFooter: { paddingTop: 14, borderTopWidth: 1, borderTopColor: '#EEF2EE' },
  selectBtn: { flexDirection: 'row', gap: 10, backgroundColor: COLORS.primary, borderRadius: 18, height: 58, alignItems: 'center', justifyContent: 'center', elevation: 4, shadowColor: COLORS.primary, shadowOpacity: 0.3, shadowRadius: 10, shadowOffset: { width: 0, height: 5 } },
  selectBtnText: { color: '#fff', fontSize: 16, fontWeight: '800' },
});

export default SelectSpeciesScreen;