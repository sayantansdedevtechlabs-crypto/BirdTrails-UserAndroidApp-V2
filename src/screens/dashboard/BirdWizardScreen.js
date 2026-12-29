import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  FlatList,
  StatusBar,
  ActivityIndicator,
  Animated,
  Easing,
  Modal,
  ScrollView,
  Pressable,
  AccessibilityInfo,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

// Required config/data
import { BIRD_DATA } from '../../data/birdData';
import { supabase } from '../../config/supabaseClient';

const COLORS = {
  primary: '#387C44',
  green: '#2F855A',
  deep: '#0B1F14',
  mint: '#DCFCE7',
  page: '#F4F8F4',
  sun: '#F2C14E',
  muted: '#6B7280',
};

// Streamlined 2-step wizard (size and colour)
const WIZARD_STEPS = [
  {
    title: 'How big was it?',
    subtitle: 'Compare it to familiar birds.',
    chip: 'Size',
    key: 'size_category',
    type: 'list',
    options: [
      { label: 'Sparrow Sized or Smaller', icon: 'bird', size: 22, value: 'Sparrow- sized and smaller' },
      { label: 'Myna Sized', icon: 'bird', size: 28, value: 'Myna sized and nearby' },
      { label: 'Crow Sized', icon: 'bird', size: 36, value: 'Crow sized and nearby' },
      { label: 'Kite Sized & Bigger', icon: 'bird', size: 44, value: 'Kite sized and bigger' },
    ],
  },
  {
    title: 'Main colour?',
    subtitle: 'Select the most dominant shade.',
    chip: 'Colour',
    key: 'primary_colour',
    type: 'palette',
    options: [
      { label: 'Black', colorCode: '#111827', value: 'Black' },
      { label: 'White', colorCode: '#FFFFFF', value: 'White', border: true },
      { label: 'Brown', colorCode: '#8B4513', value: 'Brown' },
      { label: 'Grey', colorCode: '#9CA3AF', value: 'Grey' },
      { label: 'Blue', colorCode: '#2563EB', value: 'Blue' },
      { label: 'Green', colorCode: '#059669', value: 'Green' },
      { label: 'Yellow', colorCode: '#F59E0B', value: 'Yellow' },
      { label: 'Red', colorCode: '#DC2626', value: 'Red' },
    ],
  },
];

/* ---------- helpers (null-safe: live data has null for empty columns) ---------- */
const str = (v) => (v === null || v === undefined ? '' : String(v));

const useReduceMotion = () => {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => mounted && setReduce(v));
    return () => { mounted = false; };
  }, []);
  return reduce;
};

const PressScale = ({ onPress, style, children, label, disabled }) => {
  const s = useRef(new Animated.Value(1)).current;
  const to = (x) => Animated.spring(s, { toValue: x, useNativeDriver: true, speed: 30, bounciness: 5 }).start();
  return (
    <Pressable onPress={onPress} disabled={disabled} onPressIn={() => to(0.97)} onPressOut={() => to(1)} accessibilityRole="button" accessibilityLabel={label}>
      <Animated.View style={[style, { transform: [{ scale: s }] }]}>{children}</Animated.View>
    </Pressable>
  );
};

const Fade = ({ height = '65%' }) => (
  <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height }}>
    {Array.from({ length: 12 }).map((_, i) => (
      <View key={i} style={{ flex: 1, backgroundColor: `rgba(11,31,20,${(((i + 1) / 12) ** 1.6 * 0.88).toFixed(3)})` }} />
    ))}
  </View>
);

const iucnStyle = (status) => {
  const t = str(status);
  if (t.includes('Least Concern')) return { bg: '#DCFCE7', text: '#166534' };
  if (t.includes('Near Threatened')) return { bg: '#FEF3C7', text: '#92400E' };
  if (/Vulnerable|Endangered/.test(t)) return { bg: '#FEE2E2', text: '#B91C1C' };
  return { bg: '#F1F5F9', text: '#475569' };
};

/* Every photo a bird has, as image sources */
const getBirdPhotos = (bird) => {
  if (!bird) return [];
  const out = [];
  if (Array.isArray(bird.photos)) {
    bird.photos.forEach((p) => {
      const url = typeof p === 'string' ? p : p && p.url;
      if (url) out.push({ uri: url });
    });
  }
  if (out.length === 0 && bird.image_url) out.push({ uri: bird.image_url });
  if (out.length === 0 && bird.image) {
    out.push(typeof bird.image === 'string' && bird.image.startsWith('http') ? { uri: bird.image } : bird.image);
  }
  return out;
};
const firstPhoto = (bird) => getBirdPhotos(bird)[0] || null;

/* Photo with a placeholder (replaces the old placeholder-image web link) */
const BirdImage = ({ source, style, iconSize = 30, resizeMode = 'cover' }) => {
  const [failed, setFailed] = useState(false);
  if (!source || failed) {
    return (
      <View style={[style, styles.imagePlaceholder]}>
        <MaterialCommunityIcons name="bird" size={iconSize} color="rgba(255,255,255,0.7)" />
      </View>
    );
  }
  return <Image source={source} style={style} resizeMode={resizeMode} onError={() => setFailed(true)} />;
};

const BirdIdWizardScreen = ({ navigation }) => {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();

  const [currentStep, setCurrentStep] = useState(0);
  const [answers, setAnswers] = useState({ size_category: null, primary_colour: null });
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);

  // Preview sheet
  const [previewBird, setPreviewBird] = useState(null);
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [activeImageIndex, setActiveImageIndex] = useState(0);

  // Animations
  const fadeAnim = useRef(new Animated.Value(1)).current;
  const slideAnim = useRef(new Animated.Value(0)).current;
  const busy = useRef(false); // ignores extra taps while a step is changing

  const modalPad = 24;
  const sheetImageWidth = width - modalPad * 2;
  const onResults = currentStep >= WIZARD_STEPS.length;

  const animateTransition = (nextStepCallback) => {
    if (reduce) { nextStepCallback(); return; }
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 0, duration: 150, useNativeDriver: true }),
      Animated.timing(slideAnim, { toValue: -20, duration: 150, useNativeDriver: true }),
    ]).start(() => {
      nextStepCallback();
      slideAnim.setValue(20);
      Animated.parallel([
        Animated.timing(fadeAnim, { toValue: 1, duration: 250, useNativeDriver: true }),
        Animated.spring(slideAnim, { toValue: 0, friction: 8, tension: 50, useNativeDriver: true }),
      ]).start();
    });
  };

  const handleSelect = async (key, value) => {
    if (busy.current) return;
    busy.current = true;
    const updatedAnswers = { ...answers, [key]: value };
    setAnswers(updatedAnswers);

    if (currentStep < WIZARD_STEPS.length - 1) {
      setTimeout(() => animateTransition(() => { setCurrentStep((prev) => prev + 1); busy.current = false; }), 300);
    } else {
      // Last step reached: search and show the results
      setIsSearching(true);
      setTimeout(() => animateTransition(() => { setCurrentStep((prev) => prev + 1); busy.current = false; }), 300);
      await executeQuery(updatedAnswers);
    }
  };

  // Cross-table query: filter the wizard directory, then fetch full profiles from `birds`
  const executeQuery = async (currentAnswers) => {
    try {
      let wizardQuery = supabase.from('bird_wizard_directory').select('common_name');
      if (currentAnswers.size_category) wizardQuery = wizardQuery.eq('size_category', currentAnswers.size_category);
      if (currentAnswers.primary_colour) wizardQuery = wizardQuery.eq('primary_colour', currentAnswers.primary_colour);

      const { data: wizardData, error: wizardError } = await wizardQuery;
      if (wizardError) throw wizardError;

      if (!wizardData || wizardData.length === 0) {
        setSearchResults([]);
        setIsSearching(false);
        return;
      }

      const matchedNames = wizardData.map((item) => item.common_name);
      const { data: fullBirdsData, error: birdsError } = await supabase.from('birds').select('*').in('common_name', matchedNames);
      if (birdsError) throw birdsError;

      setSearchResults(fullBirdsData || []);
    } catch (err) {
      console.warn('Cross-table query failed, falling back to local data:', err);
      const filtered = BIRD_DATA.filter((b) => !currentAnswers.size_category || b.size_approx?.includes(currentAnswers.size_category));
      setSearchResults(filtered);
    } finally {
      setIsSearching(false);
    }
  };

  const handleBack = () => {
    if (currentStep === 0) navigation.goBack();
    else animateTransition(() => setCurrentStep((prev) => prev - 1));
  };

  const handleRestart = () => {
    busy.current = false;
    setAnswers({ size_category: null, primary_colour: null });
    setSearchResults([]);
    animateTransition(() => setCurrentStep(0));
  };

  const goToStep = (index) => {
    busy.current = false;
    animateTransition(() => setCurrentStep(index));
  };

  const openPreviewModal = (bird) => {
    setPreviewBird(bird);
    setActiveImageIndex(0);
    setIsModalVisible(true);
  };

  const logBird = (bird) => navigation.navigate('AddDetails', { bird });

  /* ---------- header ---------- */
  const answerLabel = (key) => {
    const step = WIZARD_STEPS.find((s) => s.key === key);
    const opt = step && step.options.find((o) => o.value === answers[key]);
    return opt ? opt.label : null;
  };

  const renderHeader = () => (
    <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
      <MaterialCommunityIcons name="auto-fix" size={190} color="rgba(255,255,255,0.05)" style={styles.watermark} />

      <View style={styles.headerTop}>
        <Pressable onPress={handleBack} style={styles.headerBtn} accessibilityRole="button" accessibilityLabel="Go back" hitSlop={8}
          android_ripple={{ color: 'rgba(255,255,255,0.3)', borderless: true }}>
          <MaterialCommunityIcons name="arrow-left" size={24} color="#fff" />
        </Pressable>

        <View style={styles.progressRow} accessibilityLabel={`Step ${Math.min(currentStep + 1, WIZARD_STEPS.length + 1)} of ${WIZARD_STEPS.length + 1}`}>
          {Array.from({ length: WIZARD_STEPS.length + 1 }).map((_, idx) => (
            <View key={idx} style={[styles.segment, idx <= currentStep && styles.segmentOn, idx === currentStep && styles.segmentCurrent]} />
          ))}
        </View>

        {currentStep > 0 ? (
          <Pressable onPress={handleRestart} style={styles.headerBtn} accessibilityRole="button" accessibilityLabel="Start over" hitSlop={8}
            android_ripple={{ color: 'rgba(255,255,255,0.3)', borderless: true }}>
            <MaterialCommunityIcons name="refresh" size={24} color="#fff" />
          </Pressable>
        ) : (
          <View style={{ width: 44 }} />
        )}
      </View>

      {!onResults ? (
        <View style={styles.headerText}>
          <Text style={styles.kicker}>Step {currentStep + 1} of {WIZARD_STEPS.length}</Text>
          <Text style={styles.mainQuestion}>{WIZARD_STEPS[currentStep].title}</Text>
          <Text style={styles.subQuestion}>{WIZARD_STEPS[currentStep].subtitle}</Text>
        </View>
      ) : (
        <View style={styles.headerText}>
          <Text style={styles.kicker}>Wizard results</Text>
          <Text style={styles.mainQuestion}>{isSearching ? 'Searching…' : searchResults.length === 0 ? 'No matches' : `${searchResults.length} possible ${searchResults.length === 1 ? 'match' : 'matches'}`}</Text>
          <View style={styles.answerChips}>
            {WIZARD_STEPS.map((s, i) => (
              <Pressable key={s.key} style={styles.answerChip} onPress={() => goToStep(i)} accessibilityRole="button" accessibilityLabel={`Change ${s.chip}`}>
                <Text style={styles.answerChipText}>{s.chip}: {answerLabel(s.key) || 'Any'}</Text>
                <MaterialCommunityIcons name="pencil" size={12} color={COLORS.sun} />
              </Pressable>
            ))}
          </View>
        </View>
      )}
    </View>
  );

  /* ---------- steps ---------- */
  const renderOptions = () => {
    const stepData = WIZARD_STEPS[currentStep];

    if (stepData.type === 'list') {
      return (
        <View style={styles.listContainer}>
          {stepData.options.map((opt) => {
            const isSelected = answers[stepData.key] === opt.value;
            return (
              <PressScale key={opt.value} label={opt.label} onPress={() => handleSelect(stepData.key, opt.value)} style={[styles.rowCard, isSelected && styles.cardSelected]}>
                <View style={[styles.rowIconBox, isSelected && styles.iconBoxSelected]}>
                  <MaterialCommunityIcons name={opt.icon} size={opt.size} color={isSelected ? '#fff' : COLORS.green} />
                </View>
                <Text style={[styles.rowCardLabel, isSelected && styles.cardLabelSelected]}>{opt.label}</Text>
                {isSelected ? <MaterialCommunityIcons name="check-circle" size={24} color={COLORS.green} /> : <MaterialCommunityIcons name="chevron-right" size={22} color="#9CA3AF" />}
              </PressScale>
            );
          })}
        </View>
      );
    }

    const swatchBox = (width - 40 - 3 * 12) / 4;
    return (
      <View style={styles.paletteContainer}>
        {stepData.options.map((opt) => {
          const isSelected = answers[stepData.key] === opt.value;
          const isWhite = opt.colorCode === '#FFFFFF';
          return (
            <PressScale key={opt.value} label={opt.label} onPress={() => handleSelect(stepData.key, opt.value)} style={{ width: swatchBox, alignItems: 'center' }}>
              <View style={[styles.colorRing, { borderColor: isSelected ? (isWhite ? '#D1D5DB' : opt.colorCode) : 'transparent' }]}>
                <View style={[styles.colorFill, { backgroundColor: opt.colorCode, borderWidth: isWhite ? 1 : 0, borderColor: '#E5E7EB' }]}>
                  {isSelected ? <MaterialCommunityIcons name="check" size={28} color={isWhite ? '#111827' : '#fff'} /> : null}
                </View>
              </View>
              <Text style={[styles.swatchLabel, isSelected && { color: COLORS.deep, fontWeight: '800' }]}>{opt.label}</Text>
            </PressScale>
          );
        })}
      </View>
    );
  };

  /* ---------- results ---------- */
  const renderResults = () => {
    if (isSearching) {
      return (
        <View style={styles.loader}>
          <ActivityIndicator size="large" color={COLORS.green} />
          <Text style={styles.loaderText}>Searching the database…</Text>
        </View>
      );
    }

    if (searchResults.length === 0) {
      return (
        <View style={styles.emptyState}>
          <View style={styles.emptyIcon}>
            <MaterialCommunityIcons name="telescope" size={40} color={COLORS.primary} />
          </View>
          <Text style={styles.emptyTitle}>No exact matches</Text>
          <Text style={styles.emptySub}>No birds matched this exact size and colour combination. Try changing one of your answers.</Text>
          <Pressable style={styles.restartBtnLarge} onPress={handleRestart} accessibilityRole="button">
            <MaterialCommunityIcons name="refresh" size={18} color="#fff" />
            <Text style={styles.restartBtnText}>Try again</Text>
          </Pressable>
        </View>
      );
    }

    const topMatch = searchResults[0];
    const runnersUp = searchResults.slice(1);
    const topPhoto = firstPhoto(topMatch);

    return (
      <FlatList
        data={runnersUp}
        keyExtractor={(item, index) => (item.id !== undefined && item.id !== null ? String(item.id) : `bird-${index}`)}
        contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 40 }}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View style={{ marginBottom: 12 }}>
            <Text style={styles.resultsHeaderTitle}>Best match</Text>

            <View style={styles.heroCardContainer}>
              <Pressable onPress={() => logBird(topMatch)} accessibilityRole="button" accessibilityLabel={`${topMatch.common_name}. Log this species`}>
                <BirdImage source={topPhoto} style={styles.heroImage} iconSize={56} />
                <Fade height="70%" />
                <View style={styles.heroOverlay}>
                  <View style={styles.heroBadge}>
                    <MaterialCommunityIcons name="star-shooting" size={14} color="#B45309" />
                    <Text style={styles.heroBadgeText}>Best match</Text>
                  </View>
                  <Text style={styles.heroTitle}>{topMatch.common_name}</Text>
                  <Text style={styles.heroSub}>{topMatch.scientific_name}</Text>
                  {topMatch.bengali_name ? <Text style={styles.heroBengali}>{topMatch.bengali_name}</Text> : null}
                </View>
              </Pressable>

              <Pressable style={styles.heroInfoBtn} onPress={() => openPreviewModal(topMatch)} accessibilityRole="button" accessibilityLabel="More about this bird" hitSlop={6}>
                <MaterialCommunityIcons name="information-outline" size={24} color="#fff" />
              </Pressable>
            </View>

            <Pressable style={styles.logBtn} onPress={() => logBird(topMatch)} accessibilityRole="button">
              <MaterialCommunityIcons name="pencil-plus-outline" size={20} color="#fff" />
              <Text style={styles.logBtnText}>Log this species</Text>
            </Pressable>

            {runnersUp.length > 0 ? <Text style={[styles.resultsHeaderTitle, { marginTop: 24 }]}>Runners up</Text> : null}
          </View>
        }
        renderItem={({ item }) => (
          <View style={styles.listCard}>
            <Pressable style={styles.listCardTouchable} onPress={() => logBird(item)} accessibilityRole="button" accessibilityLabel={`${item.common_name}. Log this species`}
              android_ripple={{ color: 'rgba(56,124,68,0.1)' }}>
              <BirdImage source={firstPhoto(item)} style={styles.listImage} iconSize={26} />
              <View style={{ flex: 1, marginLeft: 14 }}>
                <Text style={styles.listTitle} numberOfLines={1}>{item.common_name}</Text>
                <Text style={styles.listSub} numberOfLines={1}>{item.scientific_name}</Text>
                {item.bengali_name ? <Text style={styles.bengaliText} numberOfLines={1}>{item.bengali_name}</Text> : null}
              </View>
            </Pressable>
            <Pressable style={styles.listInfoBtn} onPress={() => openPreviewModal(item)} accessibilityRole="button" accessibilityLabel={`More about ${item.common_name}`} hitSlop={6}>
              <MaterialCommunityIcons name="information-outline" size={24} color={COLORS.green} />
            </Pressable>
          </View>
        )}
      />
    );
  };

  /* ---------- preview sheet ---------- */
  const previewPhotos = getBirdPhotos(previewBird);
  const iucn = iucnStyle(previewBird && previewBird.iucn_status);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
      {renderHeader()}

      <Animated.View style={{ flex: 1, opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>
        {!onResults ? (
          <ScrollView contentContainerStyle={[styles.questionSection, { paddingBottom: insets.bottom + 30 }]} showsVerticalScrollIndicator={false}>
            {renderOptions()}
          </ScrollView>
        ) : (
          <View style={{ flex: 1 }}>{renderResults()}</View>
        )}
      </Animated.View>

      {/* DETAIL PREVIEW SHEET */}
      <Modal visible={isModalVisible} transparent animationType="slide" onRequestClose={() => setIsModalVisible(false)} statusBarTranslucent>
        <View style={styles.modalOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setIsModalVisible(false)} accessibilityLabel="Close" />
          <View style={[styles.modalContent, { height: height * 0.85, paddingBottom: insets.bottom + 14 }]}>
            <View style={styles.modalDragHandle} />
            <Pressable style={styles.closeModalBtn} onPress={() => setIsModalVisible(false)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
              <MaterialCommunityIcons name="close-circle" size={30} color="#9CA3AF" />
            </Pressable>

            {previewBird ? (
              <>
                <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
                  <View style={[styles.imageGalleryContainer, { width: sheetImageWidth }]}>
                    {previewPhotos.length > 0 ? (
                      <FlatList
                        data={previewPhotos}
                        horizontal
                        pagingEnabled
                        showsHorizontalScrollIndicator={false}
                        keyExtractor={(_, i) => `p-${i}`}
                        onMomentumScrollEnd={(e) => setActiveImageIndex(Math.round(e.nativeEvent.contentOffset.x / sheetImageWidth))}
                        getItemLayout={(_, index) => ({ length: sheetImageWidth, offset: sheetImageWidth * index, index })}
                        renderItem={({ item }) => (
                          <View style={{ width: sheetImageWidth, height: 230 }}>
                            <BirdImage source={item} style={{ width: '100%', height: '100%' }} resizeMode="contain" iconSize={56} />
                          </View>
                        )}
                      />
                    ) : (
                      <BirdImage source={null} style={{ width: '100%', height: '100%' }} iconSize={56} />
                    )}
                    {previewPhotos.length > 1 ? (
                      <View style={styles.dotsRow} pointerEvents="none">
                        {previewPhotos.map((_, i) => <View key={i} style={[styles.photoDot, activeImageIndex === i && styles.photoDotActive]} />)}
                      </View>
                    ) : null}
                  </View>

                  <Text style={styles.previewCommonName}>{previewBird.common_name}</Text>
                  {previewBird.bengali_name ? <Text style={styles.previewBengaliName}>{previewBird.bengali_name}</Text> : null}
                  <Text style={styles.previewSciName}>{previewBird.scientific_name}</Text>

                  <View style={styles.badgeRow}>
                    <View style={[styles.badge, { backgroundColor: iucn.bg }]}><Text style={[styles.badgeText, { color: iucn.text }]}>{previewBird.iucn_status || 'Status unknown'}</Text></View>
                    <View style={[styles.badge, { backgroundColor: '#FEF2F2' }]}><Text style={[styles.badgeText, { color: '#991B1B' }]}>{previewBird.wpa_schedule || 'WPA: N/A'}</Text></View>
                  </View>

                  <View style={styles.statsGrid}>
                    {[
                      ['family-tree', 'Family', previewBird.family],
                      ['tag-outline', 'Category', previewBird.category],
                      ['ruler', 'Size', previewBird.size_approx],
                      ['airplane', 'Status', previewBird.status],
                    ].map(([icon, label, value]) => (
                      <View key={label} style={styles.statItem}>
                        <MaterialCommunityIcons name={icon} size={18} color={COLORS.primary} />
                        <Text style={styles.statLabel}>{label}</Text>
                        <Text style={styles.statValue} numberOfLines={2}>{value || 'N/A'}</Text>
                      </View>
                    ))}
                  </View>

                  <Text style={styles.sectionTitle}>About</Text>
                  <Text style={styles.descriptionText}>{previewBird.description || 'No description available.'}</Text>
                  <View style={{ height: 20 }} />
                </ScrollView>

                <View style={styles.fixedFooter}>
                  <Pressable style={styles.selectButton} onPress={() => { setIsModalVisible(false); logBird(previewBird); }} accessibilityRole="button">
                    <MaterialCommunityIcons name="pencil-plus-outline" size={20} color="#fff" />
                    <Text style={styles.selectButtonText}>Log this species</Text>
                  </Pressable>
                </View>
              </>
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.page },

  /* header */
  header: { backgroundColor: COLORS.deep, paddingHorizontal: 20, paddingBottom: 26, borderBottomLeftRadius: 30, borderBottomRightRadius: 30, overflow: 'hidden' },
  watermark: { position: 'absolute', right: -30, top: 30 },
  headerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)', justifyContent: 'center', alignItems: 'center' },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  segment: { width: 26, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.22)' },
  segmentOn: { backgroundColor: 'rgba(183,228,199,0.9)' },
  segmentCurrent: { width: 38, backgroundColor: COLORS.sun },
  headerText: { marginTop: 22 },
  kicker: { color: COLORS.sun, fontSize: 12.5, fontWeight: '800', letterSpacing: 0.4, marginBottom: 6 },
  mainQuestion: { fontSize: 30, fontWeight: '800', color: '#fff', letterSpacing: -0.7, lineHeight: 35 },
  subQuestion: { fontSize: 15, color: 'rgba(255,255,255,0.78)', marginTop: 6, lineHeight: 21 },
  answerChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  answerChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)' },
  answerChipText: { color: '#fff', fontSize: 12.5, fontWeight: '700' },

  /* questions */
  questionSection: { padding: 20, paddingTop: 24 },
  listContainer: { gap: 12 },
  rowCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', padding: 14, borderRadius: 22, borderWidth: 1.5, borderColor: '#E5EDE6', elevation: 1 },
  cardSelected: { borderColor: COLORS.green, backgroundColor: '#F0FDF4' },
  rowIconBox: { width: 58, height: 58, borderRadius: 20, backgroundColor: COLORS.mint, justifyContent: 'center', alignItems: 'center', marginRight: 16 },
  iconBoxSelected: { backgroundColor: COLORS.green },
  rowCardLabel: { flex: 1, fontSize: 16.5, fontWeight: '800', color: COLORS.deep },
  cardLabelSelected: { color: '#166534' },
  paletteContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, rowGap: 22, justifyContent: 'flex-start' },
  colorRing: { width: 68, height: 68, borderRadius: 34, borderWidth: 3, justifyContent: 'center', alignItems: 'center' },
  colorFill: { width: 56, height: 56, borderRadius: 28, justifyContent: 'center', alignItems: 'center' },
  swatchLabel: { fontSize: 13, color: COLORS.muted, fontWeight: '600', marginTop: 8 },

  /* results */
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loaderText: { marginTop: 12, color: '#4B5563', fontSize: 14.5, fontWeight: '600' },
  resultsHeaderTitle: { fontSize: 18, fontWeight: '800', color: COLORS.deep, letterSpacing: -0.3, marginBottom: 12 },
  heroCardContainer: { borderRadius: 26, overflow: 'hidden', backgroundColor: COLORS.deep, elevation: 4, shadowColor: '#06180F', shadowOpacity: 0.15, shadowRadius: 14, shadowOffset: { width: 0, height: 8 } },
  heroImage: { width: '100%', height: 250 },
  heroOverlay: { position: 'absolute', bottom: 0, left: 0, right: 0, padding: 18 },
  heroBadge: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', backgroundColor: COLORS.sun, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, marginBottom: 8, gap: 5 },
  heroBadgeText: { fontSize: 11.5, fontWeight: '800', color: '#78350F' },
  heroTitle: { fontSize: 24, fontWeight: '800', color: '#fff', letterSpacing: -0.5 },
  heroSub: { fontSize: 14, fontStyle: 'italic', color: 'rgba(255,255,255,0.85)', marginTop: 2 },
  heroBengali: { fontSize: 15, color: '#B7E4C7', fontWeight: '700', marginTop: 3 },
  heroInfoBtn: { position: 'absolute', top: 14, right: 14, width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(11,31,20,0.6)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)', justifyContent: 'center', alignItems: 'center' },
  logBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 54, borderRadius: 27, backgroundColor: COLORS.primary, marginTop: 14, elevation: 4 },
  logBtnText: { color: '#fff', fontSize: 16, fontWeight: '800' },

  listCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 22, marginBottom: 10, borderWidth: 1, borderColor: '#E5EDE6', overflow: 'hidden' },
  listCardTouchable: { flex: 1, flexDirection: 'row', alignItems: 'center', padding: 12 },
  listImage: { width: 66, height: 66, borderRadius: 18, backgroundColor: '#E5E7EB' },
  listTitle: { fontSize: 16, fontWeight: '800', color: COLORS.deep, letterSpacing: -0.2 },
  listSub: { fontSize: 12.5, fontStyle: 'italic', color: COLORS.muted, marginTop: 2 },
  bengaliText: { fontSize: 13, color: COLORS.green, marginTop: 2, fontWeight: '700' },
  listInfoBtn: { paddingHorizontal: 14, alignSelf: 'stretch', justifyContent: 'center', alignItems: 'center' },

  emptyState: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 36 },
  emptyIcon: { width: 84, height: 84, borderRadius: 42, backgroundColor: COLORS.mint, justifyContent: 'center', alignItems: 'center', marginBottom: 16 },
  emptyTitle: { fontSize: 21, fontWeight: '800', color: COLORS.deep },
  emptySub: { fontSize: 14.5, color: COLORS.muted, textAlign: 'center', marginTop: 8, marginBottom: 22, lineHeight: 21 },
  restartBtnLarge: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: COLORS.primary, paddingHorizontal: 26, height: 50, borderRadius: 25 },
  restartBtnText: { color: '#fff', fontWeight: '800', fontSize: 15.5 },

  imagePlaceholder: { backgroundColor: COLORS.primary, justifyContent: 'center', alignItems: 'center' },

  /* preview sheet */
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#fff', borderTopLeftRadius: 30, borderTopRightRadius: 30, paddingHorizontal: 24, paddingTop: 14 },
  modalDragHandle: { width: 44, height: 5, backgroundColor: '#E5E7EB', borderRadius: 3, alignSelf: 'center', marginBottom: 14 },
  closeModalBtn: { position: 'absolute', top: 16, right: 16, zIndex: 10 },
  imageGalleryContainer: { height: 230, backgroundColor: '#F3F4F6', borderRadius: 22, overflow: 'hidden', marginBottom: 18 },
  dotsRow: { position: 'absolute', bottom: 10, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 5 },
  photoDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(11,31,20,0.25)' },
  photoDotActive: { width: 18, backgroundColor: COLORS.green },
  previewCommonName: { fontSize: 25, fontWeight: '800', color: COLORS.deep, letterSpacing: -0.5 },
  previewBengaliName: { fontSize: 16, color: COLORS.green, fontWeight: '700', marginTop: 2 },
  previewSciName: { fontSize: 14.5, fontStyle: 'italic', color: COLORS.muted, marginTop: 2, marginBottom: 14 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 18 },
  badge: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999 },
  badgeText: { fontSize: 12.5, fontWeight: '800' },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 18 },
  statItem: { width: '48%', backgroundColor: COLORS.page, padding: 14, borderRadius: 18, borderWidth: 1, borderColor: '#E5EDE6', gap: 3 },
  statLabel: { fontSize: 12, color: COLORS.muted, fontWeight: '600', marginTop: 4 },
  statValue: { fontSize: 14.5, color: COLORS.deep, fontWeight: '800' },
  sectionTitle: { fontSize: 18, fontWeight: '800', color: COLORS.deep, marginBottom: 8, letterSpacing: -0.3 },
  descriptionText: { fontSize: 14.5, color: '#4B5563', lineHeight: 23 },
  fixedFooter: { paddingTop: 14, borderTopWidth: 1, borderTopColor: '#EEF2EE' },
  selectButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: COLORS.primary, borderRadius: 27, height: 54 },
  selectButtonText: { color: '#fff', fontSize: 16.5, fontWeight: '800' },
});

export default BirdIdWizardScreen;