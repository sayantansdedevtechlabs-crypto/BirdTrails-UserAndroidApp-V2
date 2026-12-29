import React, { useState, useEffect, useMemo, useRef } from 'react';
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
  Alert,
  Animated,
  Easing,
  AccessibilityInfo,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
// Relative import: the old absolute /Users/... path only worked on one computer
import { BIRD_DATA as LOCAL_DATA } from '../../data/birdData';
import { supabase } from '../../config/supabaseClient';

const FILTERS = ['All', 'Resident', 'Migratory'];

const COLORS = {
  primary: '#387C44',
  deep: '#0B1F14',
  mint: '#DCFCE7',
  page: '#F4F8F4',
  sun: '#F2C14E',
  muted: '#6B7280',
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
    <Pressable onPress={onPress} onPressIn={() => to(0.97)} onPressOut={() => to(1)} accessibilityRole="button" accessibilityLabel={label}>
      <Animated.View style={[style, { transform: [{ scale: s }] }]}>{children}</Animated.View>
    </Pressable>
  );
};

/* Dark fade made of stacked bands (no gradient library needed) */
const Fade = ({ height = '60%' }) => (
  <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height }}>
    {Array.from({ length: 10 }).map((_, i) => (
      <View key={i} style={{ flex: 1, backgroundColor: `rgba(11,31,20,${(((i + 1) / 10) ** 1.7 * 0.85).toFixed(3)})` }} />
    ))}
  </View>
);

const statusStyle = (status) => {
  // The live database returns null for empty columns, so a default parameter is not enough
  const s = String(status || '').toLowerCase();
  if (s.includes('resident')) return { bg: '#DCFCE7', text: '#166534' };
  if (s.includes('migrat')) return { bg: '#DBEAFE', text: '#1E40AF' };
  if (s.includes('winter')) return { bg: '#EDE9FE', text: '#5B21B6' };
  return { bg: '#F1F5F9', text: '#475569' };
};

const getImageSource = (item) => {
  if (item.image_url) return { uri: item.image_url };
  if (item.thumbnail) return item.thumbnail;
  if (item.image) return item.image;
  return null;
};

/* Photo with a friendly placeholder when it is missing or fails to load */
const BirdImage = ({ item, style }) => {
  const [failed, setFailed] = useState(false);
  const source = getImageSource(item);
  if (!source || failed) {
    return (
      <View style={[style, styles.imagePlaceholder]}>
        <MaterialCommunityIcons name="bird" size={36} color="rgba(255,255,255,0.55)" />
      </View>
    );
  }
  return <Image source={source} style={style} resizeMode="cover" fadeDuration={0} onError={() => setFailed(true)} />;
};

const DirectoryScreen = ({ navigation }) => {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();

  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('All');
  const [isGridView, setIsGridView] = useState(false);

  // Data source
  const [isOnlineMode, setIsOnlineMode] = useState(false);
  const [remoteBirds, setRemoteBirds] = useState([]);
  const [loading, setLoading] = useState(false);

  const gridWidth = (width - 40 - 12) / 2;

  const fetchRemoteBirds = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase.from('birds').select('*').order('common_name', { ascending: true });
      if (error) throw error;
      if (data) {
        setRemoteBirds(data);
        setIsOnlineMode(true);
      }
    } catch (error) {
      Alert.alert('Connection Error', 'Could not fetch live data. Switching to offline.');
      setIsOnlineMode(false);
    } finally {
      setLoading(false);
    }
  };

  const selectSource = (live) => {
    if (loading) return;
    if (live && !isOnlineMode) fetchRemoteBirds();
    if (!live) setIsOnlineMode(false);
  };

  const currentData = isOnlineMode ? remoteBirds : LOCAL_DATA;

  const filteredBirds = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return currentData.filter((bird) => {
      const name = bird.common_name || bird.name || '';
      const benName = bird.bengali_name || bird.bengaliName || '';
      const sciName = bird.scientific_name || bird.scientificName || '';
      const status = bird.status || '';
      const matchesSearch = name.toLowerCase().includes(q) || sciName.toLowerCase().includes(q) || benName.includes(searchQuery.trim());
      const matchesFilter = activeFilter === 'All' || status.includes(activeFilter);
      return matchesSearch && matchesFilter;
    });
  }, [currentData, searchQuery, activeFilter]);

  const clearAll = () => { setSearchQuery(''); setActiveFilter('All'); };
  const open = (item) => navigation.navigate('BirdDetail', { bird: item });

  /* ---------- cards ---------- */
  const renderBirdCard = ({ item, index }) => {
    const commonName = item.common_name || item.name;
    const bengaliName = item.bengali_name || item.bengaliName;
    const ss = statusStyle(item.status);
    const animate = index < 8;
    const Wrap = animate ? FadeUp : View;
    const wrapProps = animate ? { reduce, delay: index * 50 } : {};

    if (isGridView) {
      return (
        <Wrap {...wrapProps} style={{ width: gridWidth, marginBottom: 12 }}>
          <PressScale label={`${commonName}. Open details`} onPress={() => open(item)} style={styles.gridCard}>
            <BirdImage item={item} style={[styles.gridImage, { height: gridWidth * 1.2 }]} />
            <Fade height="55%" />
            {item.status ? (
              <View style={[styles.gridStatus, { backgroundColor: ss.bg }]}>
                <Text style={[styles.statusText, { color: ss.text }]}>{item.status}</Text>
              </View>
            ) : null}
            <View style={styles.gridText}>
              <Text style={styles.gridName} numberOfLines={1}>{commonName}</Text>
              {bengaliName ? <Text style={styles.gridBengali} numberOfLines={1}>{bengaliName}</Text> : null}
            </View>
          </PressScale>
        </Wrap>
      );
    }

    return (
      <Wrap {...wrapProps} style={styles.listWrap}>
        <PressScale label={`${commonName}. Open details`} onPress={() => open(item)} style={styles.listCard}>
          <BirdImage item={item} style={styles.listImage} />
          <View style={styles.listContent}>
            <Text style={styles.birdName} numberOfLines={1}>{commonName}</Text>
            {bengaliName ? <Text style={styles.bengaliName} numberOfLines={1}>{bengaliName}</Text> : null}
            {item.status ? (
              <View style={[styles.statusBadge, { backgroundColor: ss.bg }]}>
                <Text style={[styles.statusText, { color: ss.text }]}>{item.status}</Text>
              </View>
            ) : null}
            {item.description ? <Text style={styles.description} numberOfLines={2}>{item.description}</Text> : null}
          </View>
          <MaterialCommunityIcons name="chevron-right" size={22} color="#9CA3AF" />
        </PressScale>
      </Wrap>
    );
  };

  const renderListHeader = () => (
    <View style={styles.resultHeader}>
      <Text style={styles.resultCount}>
        <Text style={styles.resultNumber}>{filteredBirds.length}</Text> species found
      </Text>
      <Pressable
        style={styles.viewToggle}
        onPress={() => setIsGridView((g) => !g)}
        accessibilityRole="button"
        accessibilityLabel={isGridView ? 'Switch to list view' : 'Switch to grid view'}
        hitSlop={8}
      >
        <MaterialCommunityIcons name={isGridView ? 'view-agenda-outline' : 'view-grid-outline'} size={20} color={COLORS.primary} />
        <Text style={styles.viewToggleText}>{isGridView ? 'List' : 'Grid'}</Text>
      </Pressable>
    </View>
  );

  const renderEmpty = () => (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <MaterialCommunityIcons name="binoculars" size={34} color={COLORS.primary} />
      </View>
      <Text style={styles.emptyTitle}>No birds found</Text>
      <Text style={styles.emptyText}>Try a different name or clear the filters.</Text>
      <Pressable onPress={clearAll} style={styles.emptyBtn} accessibilityRole="button">
        <Text style={styles.emptyBtnText}>Clear search</Text>
      </Pressable>
    </View>
  );

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />

      {/* HEADER (stays pinned, so the search box never loses focus) */}
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <MaterialCommunityIcons name="bird" size={170} color="rgba(255,255,255,0.05)" style={styles.watermark} />

        <View style={styles.navBar}>
          <Pressable onPress={() => navigation.goBack()} style={styles.backBtn} accessibilityRole="button" accessibilityLabel="Go back" hitSlop={8}
            android_ripple={{ color: 'rgba(255,255,255,0.3)', borderless: true }}>
            <MaterialCommunityIcons name="arrow-left" size={24} color="#fff" />
          </Pressable>
          <Text style={styles.headerTitle}>Bird Directory</Text>
          <View style={{ width: 44 }} />
        </View>

        {/* Offline / Live switch */}
        <View style={styles.segment} accessibilityRole="tablist">
          {[
            { live: false, label: 'Offline', icon: 'cloud-off-outline' },
            { live: true, label: 'Live database', icon: 'cloud-check-outline' },
          ].map((opt) => {
            const active = opt.live === isOnlineMode;
            return (
              <Pressable key={opt.label} style={[styles.segmentItem, active && styles.segmentActive]} onPress={() => selectSource(opt.live)}
                accessibilityRole="tab" accessibilityState={{ selected: active }} accessibilityLabel={opt.label}>
                {opt.live && loading ? (
                  <ActivityIndicator size="small" color={COLORS.deep} />
                ) : (
                  <MaterialCommunityIcons name={opt.icon} size={17} color={active ? COLORS.primary : 'rgba(255,255,255,0.8)'} />
                )}
                <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{opt.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.searchContainer}>
          <MaterialCommunityIcons name="magnify" size={22} color="#9CA3AF" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search by name or scientific name"
            placeholderTextColor="#9CA3AF"
            value={searchQuery}
            onChangeText={setSearchQuery}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            accessibilityLabel="Search birds"
          />
          {searchQuery.length > 0 && (
            <Pressable onPress={() => setSearchQuery('')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Clear search">
              <MaterialCommunityIcons name="close-circle" size={20} color="#9CA3AF" />
            </Pressable>
          )}
        </View>
      </View>

      {/* FILTER CHIPS */}
      <View style={styles.filterSection}>
        <FlatList
          horizontal
          data={FILTERS}
          showsHorizontalScrollIndicator={false}
          keyExtractor={(item) => item}
          contentContainerStyle={{ paddingHorizontal: 20, gap: 10 }}
          renderItem={({ item }) => {
            const active = activeFilter === item;
            return (
              <Pressable style={[styles.filterChip, active && styles.activeFilterChip]} onPress={() => setActiveFilter(item)}
                accessibilityRole="button" accessibilityState={{ selected: active }}>
                <Text style={[styles.filterText, active && styles.activeFilterText]}>{item}</Text>
              </Pressable>
            );
          }}
        />
      </View>

      {/* LIST */}
      <FlatList
        key={isGridView ? 'grid' : 'list'}
        data={filteredBirds}
        renderItem={renderBirdCard}
        ListHeaderComponent={renderListHeader}
        ListEmptyComponent={renderEmpty}
        keyExtractor={(item, index) => (item.id !== undefined && item.id !== null ? String(item.id) : `bird-${index}`)}
        numColumns={isGridView ? 2 : 1}
        columnWrapperStyle={isGridView ? styles.columnWrapper : undefined}
        contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        initialNumToRender={8}
        windowSize={7}
        style={loading ? { opacity: 0.6 } : undefined}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.page },

  /* header */
  header: {
    backgroundColor: COLORS.deep,
    paddingHorizontal: 20,
    paddingBottom: 20,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
    overflow: 'hidden',
  },
  watermark: { position: 'absolute', right: -30, top: 20 },
  navBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: { fontSize: 22, fontWeight: '800', color: '#fff', letterSpacing: -0.4 },

  segment: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 999,
    padding: 4,
    marginBottom: 14,
  },
  segmentItem: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 38, borderRadius: 999 },
  segmentActive: { backgroundColor: '#fff' },
  segmentText: { fontSize: 13.5, fontWeight: '700', color: 'rgba(255,255,255,0.85)' },
  segmentTextActive: { color: COLORS.deep },

  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#fff',
    borderRadius: 16,
    paddingHorizontal: 14,
    height: 52,
  },
  searchInput: { flex: 1, fontSize: 15.5, color: '#111827', paddingVertical: 0 },

  /* chips */
  filterSection: { paddingVertical: 14 },
  filterChip: { paddingHorizontal: 18, paddingVertical: 9, borderRadius: 999, backgroundColor: '#fff', borderWidth: 1, borderColor: '#E1EAE2' },
  activeFilterChip: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  filterText: { color: '#374151', fontSize: 14, fontWeight: '700' },
  activeFilterText: { color: '#fff' },

  resultHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, marginBottom: 12 },
  resultCount: { fontSize: 14, color: COLORS.muted, fontWeight: '500' },
  resultNumber: { fontWeight: '800', color: COLORS.deep },
  viewToggle: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999, backgroundColor: COLORS.mint },
  viewToggleText: { fontSize: 13, fontWeight: '800', color: COLORS.primary },

  /* list card */
  listWrap: { marginHorizontal: 20, marginBottom: 12 },
  listCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 22,
    padding: 10,
    paddingRight: 12,
    borderWidth: 1,
    borderColor: '#E5EDE6',
    elevation: 2,
    shadowColor: '#06180F',
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  listImage: { width: 98, height: 98, borderRadius: 16, backgroundColor: '#E5E7EB' },
  listContent: { flex: 1, marginLeft: 14, marginRight: 6 },
  birdName: { fontSize: 16.5, fontWeight: '800', color: COLORS.deep, letterSpacing: -0.2 },
  bengaliName: { fontSize: 13.5, color: COLORS.primary, fontWeight: '600', marginTop: 1 },
  statusBadge: { alignSelf: 'flex-start', paddingHorizontal: 9, paddingVertical: 3, borderRadius: 8, marginTop: 7 },
  statusText: { fontSize: 11, fontWeight: '800' },
  description: { fontSize: 12.5, color: '#4B5563', lineHeight: 17, marginTop: 6 },

  /* grid card */
  columnWrapper: { paddingHorizontal: 20, gap: 12 },
  gridCard: {
    borderRadius: 22,
    overflow: 'hidden',
    backgroundColor: COLORS.deep,
    elevation: 3,
    shadowColor: '#06180F',
    shadowOpacity: 0.12,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
  },
  gridImage: { width: '100%' },
  gridStatus: { position: 'absolute', top: 10, left: 10, paddingHorizontal: 9, paddingVertical: 3, borderRadius: 8 },
  gridText: { position: 'absolute', left: 12, right: 12, bottom: 12 },
  gridName: { color: '#fff', fontSize: 16, fontWeight: '800', letterSpacing: -0.2 },
  gridBengali: { color: '#B7E4C7', fontSize: 13, fontWeight: '600', marginTop: 1 },

  imagePlaceholder: { backgroundColor: COLORS.primary, justifyContent: 'center', alignItems: 'center' },

  /* empty */
  empty: { alignItems: 'center', paddingHorizontal: 40, paddingTop: 50 },
  emptyIcon: { width: 72, height: 72, borderRadius: 36, backgroundColor: COLORS.mint, justifyContent: 'center', alignItems: 'center', marginBottom: 16 },
  emptyTitle: { fontSize: 19, fontWeight: '800', color: COLORS.deep },
  emptyText: { fontSize: 14, color: COLORS.muted, textAlign: 'center', marginTop: 6, lineHeight: 20 },
  emptyBtn: { marginTop: 18, paddingHorizontal: 22, paddingVertical: 11, borderRadius: 999, backgroundColor: COLORS.primary },
  emptyBtnText: { color: '#fff', fontWeight: '800', fontSize: 14 },
});

export default DirectoryScreen;