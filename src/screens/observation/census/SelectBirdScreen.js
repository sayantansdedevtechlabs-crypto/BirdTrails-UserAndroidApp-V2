import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  FlatList,
  Pressable,
  Image,
  ActivityIndicator,
  Keyboard,
  Alert,
  StatusBar,
  KeyboardAvoidingView,
  Platform,
  Animated,
  Easing,
  AccessibilityInfo,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import Geolocation from '@react-native-community/geolocation';
import { BIRD_DATA } from '../../../data/birdData';
import { supabase } from '../../../config/supabaseClient';

const COLORS = {
  primary: '#387C44',
  deep: '#0B1F14',
  mint: '#DCFCE7',
  page: '#F4F8F4',
  sun: '#F2C14E',
  muted: '#6B7280',
  indigo: '#4338CA',
  indigoTint: '#EEF2FF',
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

const CensusSelectBirdScreen = ({ route, navigation }) => {
  const { onSelect } = route.params;
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();

  const [search, setSearch] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [selectedBird, setSelectedBird] = useState(null);
  const [count, setCount] = useState('1');
  const [isLocating, setIsLocating] = useState(false);

  const [masterBirdList, setMasterBirdList] = useState(BIRD_DATA || []);
  const [isFetchingOnline, setIsFetchingOnline] = useState(false);

  useEffect(() => {
    const fetchAndMergeOnlineBirds = async () => {
      setIsFetchingOnline(true);
      try {
        const { data: onlineBirds, error } = await supabase
          .from('birds')
          .select('id, common_name, scientific_name, image_url');

        if (error) throw error;

        if (onlineBirds && onlineBirds.length > 0) {
          const localNames = new Set(BIRD_DATA.map((b) => b.common_name?.toLowerCase().trim()));

          const newBirds = onlineBirds
            .filter((b) => !localNames.has(b.common_name?.toLowerCase().trim()))
            .map((b) => ({
              id: b.id,
              common_name: b.common_name,
              scientific_name: b.scientific_name,
              image: b.image_url ? { uri: b.image_url } : require('../../../assets/placeholder_bird.png'),
            }));

          if (newBirds.length > 0) {
            setMasterBirdList((prev) => [...prev, ...newBirds]);
          }
        }
      } catch (err) {
        console.log('Offline mode active. Could not fetch online birds:', err.message);
      } finally {
        setIsFetchingOnline(false);
      }
    };

    fetchAndMergeOnlineBirds();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return masterBirdList;
    return masterBirdList.filter(
      (b) => b.common_name?.toLowerCase().includes(q) || b.scientific_name?.toLowerCase().includes(q)
    );
  }, [masterBirdList, search]);

  /* ---------- count helpers (always a valid whole number >= 1) ---------- */
  const countNum = () => Math.max(1, parseInt(count, 10) || 1);
  const bumpCount = (delta) => setCount(String(Math.max(1, countNum() + delta)));
  const onCountChange = (t) => setCount(t.replace(/[^0-9]/g, ''));
  const normalizeCount = () => setCount(String(countNum()));

  const handleConfirm = () => {
    if (!selectedBird) return;

    const finalCount = String(countNum());
    setIsLocating(true);

    Geolocation.getCurrentPosition(
      (pos) => {
        const loc = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        console.log('Captured Sighting Location:', loc);

        onSelect(selectedBird, finalCount, loc);

        setIsLocating(false);
        navigation.goBack();
      },
      (err) => {
        console.log('GPS Error:', err);
        setIsLocating(false);
        Alert.alert('GPS Error', 'Could not fetch location. Check permissions or signal.');
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  // ➤ RAPID-ADD HANDLER
  const handleSelectCustomBird = () => {
    const customBird = {
      id: `custom-${Date.now()}`,
      common_name: search.trim(),
      scientific_name: 'Unidentified',
      isCustom: true,
      image: { uri: 'https://ui-avatars.com/api/?name=?&background=F3F4F6&color=9CA3AF&size=100' },
    };
    setSelectedBird(customBird);
    Keyboard.dismiss();
  };

  const trimmed = search.trim();
  const customSelected = !!(selectedBird?.isCustom && selectedBird?.common_name === trimmed);

  /* ---------- list pieces ---------- */
  const renderItem = ({ item, index }) => {
    const selected = selectedBird?.id === item.id;
    return (
      <FadeUp reduce={reduce} delay={Math.min(index, 8) * 35}>
        <PressScale
          label={`${item.common_name}${selected ? ', selected' : ''}`}
          onPress={() => {
            setSelectedBird(item);
            Keyboard.dismiss();
          }}
          style={[styles.item, selected && styles.itemSelected]}
        >
          <View style={[styles.thumbRing, selected && { borderColor: COLORS.indigo }]}>
            <Image source={item.image || require('../../../assets/placeholder_bird.png')} style={styles.thumb} />
          </View>
          <View style={{ flex: 1, marginLeft: 14 }}>
            <Text style={styles.name} numberOfLines={1}>{item.common_name}</Text>
            {item.scientific_name ? <Text style={styles.sci} numberOfLines={1}>{item.scientific_name}</Text> : null}
          </View>
          {selected ? (
            <MaterialCommunityIcons name="check-circle" size={26} color={COLORS.indigo} />
          ) : (
            <MaterialCommunityIcons name="circle-outline" size={26} color="#D1D5DB" />
          )}
        </PressScale>
      </FadeUp>
    );
  };

  const listHeader = (
    <View>
      {/* ➤ RAPID ADD CUSTOM BIRD (shows only when typing) */}
      {trimmed.length > 0 ? (
        <FadeUp reduce={reduce}>
          <PressScale
            label={`Quick add ${trimmed} as unlisted species`}
            onPress={handleSelectCustomBird}
            style={[styles.customAddCard, customSelected && styles.customSelected]}
          >
            <View style={styles.customIconBox}>
              <MaterialCommunityIcons name="pencil-plus" size={22} color="#B45309" />
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={styles.customAddTitle} numberOfLines={1}>Quick Add "{trimmed}"</Text>
              <Text style={styles.customAddSub}>Log as unlisted species</Text>
            </View>
            {customSelected ? (
              <MaterialCommunityIcons name="check-circle" size={26} color={COLORS.indigo} />
            ) : (
              <MaterialCommunityIcons name="chevron-right" size={24} color="#D97706" />
            )}
          </PressScale>
        </FadeUp>
      ) : null}

      <View style={styles.listLabelRow}>
        <Text style={styles.listLabel}>Species</Text>
        <View style={styles.countPill}>
          <Text style={styles.countPillText}>{filtered.length}</Text>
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
      <Text style={styles.emptySub}>Check the spelling, or use Quick Add to log it as an unlisted species.</Text>
    </View>
  );

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />

      {/* HEADER */}
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <MaterialCommunityIcons name="binoculars" size={180} color="rgba(255,255,255,0.05)" style={styles.watermark} />
        <View style={styles.navBar}>
          <Pressable
            onPress={() => navigation.goBack()}
            style={styles.closeBtn}
            accessibilityRole="button"
            accessibilityLabel="Close"
            hitSlop={8}
            android_ripple={{ color: 'rgba(255,255,255,0.3)', borderless: true }}
          >
            <MaterialCommunityIcons name="close" size={24} color="#fff" />
          </Pressable>
          <View style={{ width: 44 }} />
        </View>
        <Text style={styles.kicker}>Census entry</Text>
        <Text style={styles.headerTitle} accessibilityRole="header">Log Sighting</Text>
        <Text style={styles.headerSub}>Pick a species, set the count, then capture your location.</Text>
      </View>

      {/* SEARCH (overlaps header) */}
      <View style={styles.searchWrap}>
        <View style={[styles.searchBox, searchFocused && styles.searchFocused]}>
          <MaterialCommunityIcons name="magnify" size={24} color={searchFocused ? COLORS.indigo : '#9CA3AF'} />
          <TextInput
            style={styles.input}
            placeholder="Search species..."
            placeholderTextColor="#9CA3AF"
            value={search}
            onChangeText={setSearch}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setSearchFocused(false)}
            autoFocus={false}
            autoCorrect={false}
            accessibilityLabel="Search species"
          />
          {isFetchingOnline ? <ActivityIndicator size="small" color={COLORS.indigo} style={{ marginRight: 6 }} /> : null}
          {search.length > 0 ? (
            <Pressable onPress={() => setSearch('')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Clear search">
              <MaterialCommunityIcons name="close-circle" size={20} color="#9CA3AF" />
            </Pressable>
          ) : null}
        </View>
      </View>

      {/* LIST */}
      <FlatList
        data={filtered}
        keyExtractor={(item, index) => `${item?.id || 'bird'}-${index}`}
        keyboardShouldPersistTaps="always"
        renderItem={renderItem}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={listEmpty}
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 24 }}
        showsVerticalScrollIndicator={false}
        initialNumToRender={10}
        windowSize={9}
        overScrollMode="never"
        style={{ flex: 1 }}
      />

      {/* FOOTER (appears once a species is selected) */}
      {selectedBird ? (
        <View style={[styles.footer, { paddingBottom: insets.bottom + 16 }]}>
          <View style={styles.selectedRow}>
            <View style={styles.selectedAvatar}>
              <Image source={selectedBird.image || require('../../../assets/placeholder_bird.png')} style={styles.selectedImg} />
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={styles.footerLabel}>Selected species</Text>
              <Text style={styles.footerName} numberOfLines={1}>{selectedBird.common_name}</Text>
            </View>
            <Pressable
              onPress={() => setSelectedBird(null)}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Clear selected species"
              style={styles.clearSel}
            >
              <MaterialCommunityIcons name="close" size={18} color="#6B7280" />
            </Pressable>
          </View>

          <View style={styles.counter}>
            <Pressable
              onPress={() => bumpCount(-1)}
              style={styles.stepBtn}
              accessibilityRole="button"
              accessibilityLabel="Decrease count"
              android_ripple={{ color: 'rgba(67,56,202,0.2)', borderless: true }}
            >
              <MaterialCommunityIcons name="minus" size={26} color={COLORS.indigo} />
            </Pressable>
            <TextInput
              style={styles.countInput}
              value={count}
              onChangeText={onCountChange}
              onBlur={normalizeCount}
              keyboardType="numeric"
              selectTextOnFocus
              maxLength={4}
              accessibilityLabel="Count"
            />
            <Pressable
              onPress={() => bumpCount(1)}
              style={styles.stepBtn}
              accessibilityRole="button"
              accessibilityLabel="Increase count"
              android_ripple={{ color: 'rgba(67,56,202,0.2)', borderless: true }}
            >
              <MaterialCommunityIcons name="plus" size={26} color={COLORS.indigo} />
            </Pressable>
          </View>

          <View style={styles.quickRow}>
            {[5, 10].map((n) => (
              <Pressable key={n} onPress={() => bumpCount(n)} style={styles.quickChip} accessibilityRole="button" accessibilityLabel={`Add ${n}`}>
                <Text style={styles.quickChipText}>+{n}</Text>
              </Pressable>
            ))}
            <Pressable onPress={() => setCount('1')} style={styles.quickChip} accessibilityRole="button" accessibilityLabel="Reset count to 1">
              <Text style={styles.quickChipText}>Reset</Text>
            </Pressable>
          </View>

          <PressScale
            label="Add entry and capture GPS"
            onPress={handleConfirm}
            disabled={isLocating}
            style={[styles.addBtn, isLocating && styles.addBtnDisabled]}
          >
            {isLocating ? (
              <>
                <ActivityIndicator color="#fff" />
                <Text style={styles.addBtnText}>Getting location…</Text>
              </>
            ) : (
              <>
                <MaterialCommunityIcons name="crosshairs-gps" size={22} color="#fff" />
                <Text style={styles.addBtnText}>Add Entry & Capture GPS</Text>
              </>
            )}
          </PressScale>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.page },

  /* header */
  header: { backgroundColor: COLORS.deep, paddingHorizontal: 20, paddingBottom: 56, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, overflow: 'hidden' },
  watermark: { position: 'absolute', right: -36, top: 24 },
  navBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  closeBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)', justifyContent: 'center', alignItems: 'center' },
  kicker: { color: COLORS.sun, fontSize: 12.5, fontWeight: '800', letterSpacing: 0.4 },
  headerTitle: { fontSize: 30, fontWeight: '800', color: '#fff', letterSpacing: -0.7, marginTop: 2 },
  headerSub: { fontSize: 14.5, color: 'rgba(255,255,255,0.78)', marginTop: 5, lineHeight: 21 },

  /* search */
  searchWrap: { paddingHorizontal: 20, marginTop: -30, marginBottom: 14 },
  searchBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', paddingHorizontal: 16, borderRadius: 20, height: 56, borderWidth: 1.5, borderColor: '#E5EDE6', elevation: 5, shadowColor: '#06180F', shadowOpacity: 0.1, shadowRadius: 14, shadowOffset: { width: 0, height: 6 } },
  searchFocused: { borderColor: COLORS.indigo },
  input: { flex: 1, marginLeft: 10, fontSize: 16, color: '#111827', paddingVertical: 0 },

  /* quick add */
  customAddCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFBEB', padding: 14, borderRadius: 20, marginBottom: 6, borderWidth: 1.5, borderColor: '#FDE68A', borderStyle: 'dashed' },
  customSelected: { backgroundColor: COLORS.indigoTint, borderColor: COLORS.indigo, borderStyle: 'solid' },
  customIconBox: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#FEF3C7', justifyContent: 'center', alignItems: 'center' },
  customAddTitle: { fontSize: 15, fontWeight: '800', color: '#92400E' },
  customAddSub: { fontSize: 12.5, color: '#B45309', marginTop: 1 },

  listLabelRow: { flexDirection: 'row', alignItems: 'center', marginTop: 14, marginBottom: 12, gap: 8 },
  listLabel: { fontSize: 13, fontWeight: '800', color: COLORS.muted, letterSpacing: 0.6, textTransform: 'uppercase' },
  countPill: { backgroundColor: COLORS.mint, paddingHorizontal: 9, paddingVertical: 2, borderRadius: 999 },
  countPillText: { fontSize: 12, fontWeight: '800', color: '#166534' },

  /* items */
  item: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', padding: 12, borderRadius: 22, marginBottom: 10, borderWidth: 1.5, borderColor: '#E5EDE6' },
  itemSelected: { backgroundColor: COLORS.indigoTint, borderColor: COLORS.indigo },
  thumbRing: { width: 54, height: 54, borderRadius: 27, borderWidth: 2, borderColor: COLORS.mint, justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff' },
  thumb: { width: 46, height: 46, borderRadius: 23, backgroundColor: '#F3F4F6' },
  name: { fontSize: 16, fontWeight: '800', color: COLORS.deep, letterSpacing: -0.2 },
  sci: { fontSize: 12, color: COLORS.muted, fontStyle: 'italic', marginTop: 2 },

  emptyWrap: { alignItems: 'center', paddingVertical: 36, paddingHorizontal: 24 },
  emptyIcon: { width: 72, height: 72, borderRadius: 36, backgroundColor: COLORS.mint, justifyContent: 'center', alignItems: 'center', marginBottom: 14 },
  emptyTitle: { fontSize: 17, fontWeight: '800', color: COLORS.deep },
  emptySub: { fontSize: 14, color: COLORS.muted, textAlign: 'center', marginTop: 6, lineHeight: 20 },

  /* footer */
  footer: { paddingHorizontal: 20, paddingTop: 16, backgroundColor: '#fff', borderTopLeftRadius: 28, borderTopRightRadius: 28, elevation: 14, shadowColor: '#06180F', shadowOpacity: 0.12, shadowRadius: 14, shadowOffset: { width: 0, height: -5 } },
  selectedRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  selectedAvatar: { width: 46, height: 46, borderRadius: 23, overflow: 'hidden', backgroundColor: '#F3F4F6', borderWidth: 2, borderColor: COLORS.indigoTint },
  selectedImg: { width: '100%', height: '100%' },
  footerLabel: { fontSize: 11.5, color: COLORS.muted, fontWeight: '700', letterSpacing: 0.3 },
  footerName: { fontSize: 16.5, fontWeight: '800', color: COLORS.deep, marginTop: 1 },
  clearSel: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#F3F4F6', justifyContent: 'center', alignItems: 'center' },

  counter: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 24, marginBottom: 12 },
  stepBtn: { width: 52, height: 52, borderRadius: 26, backgroundColor: COLORS.indigoTint, justifyContent: 'center', alignItems: 'center' },
  countInput: { fontSize: 34, fontWeight: '800', textAlign: 'center', minWidth: 84, borderBottomWidth: 3, borderColor: COLORS.indigo, paddingVertical: 2, color: COLORS.deep, fontVariant: ['tabular-nums'] },

  quickRow: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 16 },
  quickChip: { backgroundColor: '#F1F5F1', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999 },
  quickChipText: { fontSize: 13, fontWeight: '800', color: '#374151' },

  addBtn: { flexDirection: 'row', gap: 10, backgroundColor: COLORS.indigo, height: 58, borderRadius: 20, alignItems: 'center', justifyContent: 'center', elevation: 4, shadowColor: COLORS.indigo, shadowOpacity: 0.3, shadowRadius: 10, shadowOffset: { width: 0, height: 5 } },
  addBtnDisabled: { backgroundColor: '#9CA3AF', elevation: 0, shadowOpacity: 0 },
  addBtnText: { color: '#fff', fontWeight: '800', fontSize: 16 },
});

export default CensusSelectBirdScreen;