import React, { useState, useEffect, useRef } from 'react';
import { 
  View, Text, StyleSheet, TouchableOpacity, Image, FlatList, StatusBar, ActivityIndicator, Animated, Modal, ScrollView, Dimensions
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

// ➤ Required Config/Data
import { BIRD_DATA } from '../../data/birdData'; 
import { supabase } from '../../config/supabaseClient'; 

const { height: SCREEN_HEIGHT, width: SCREEN_WIDTH } = Dimensions.get('window');
const MODAL_PADDING = 24;
const IMAGE_WIDTH = SCREEN_WIDTH - (MODAL_PADDING * 2);

// ➤ Advanced Synonyms Engine
const DICTIONARY = {
  sparrow: ['sparrow', 'small', 'tiny', 'tit', 'finch', 'sunbird', 'warbler', 'munia'],
  sparrow_pigeon: ['bulbul', 'myna', 'starling', 'kingfisher', 'medium-small'],
  pigeon_crow: ['pigeon', 'dove', 'waterhen', 'medium-large', 'koel', 'medium'],
  crow_kite: ['crow', 'duck', 'teal', 'cormorant', 'egret', 'heron', 'moorhen'],
  kite_plus: ['kite', 'eagle', 'stork', 'pelican', 'vulture', 'owl', 'huge', 'large'],
  black: ['black', 'dark', 'glossy', 'slate', 'coal', 'cormorant'],
  white: ['white', 'pale', 'snow', 'alb', 'egret'],
  brown: ['brown', 'rufous', 'chestnut', 'tawny', 'buff', 'chocolate'],
  grey: ['grey', 'gray', 'ash', 'lead'],
  blue: ['blue', 'azure', 'cyan', 'indigo', 'kingfisher'],
  green: ['green', 'olive', 'emerald', 'bee-eater'],
  yellow: ['yellow', 'golden', 'lemon'],
  red: ['red', 'crimson', 'scarlet', 'ruby', 'orange', 'rust', 'pink', 'rufous'],
  water: ['water', 'pond', 'lake', 'wetland', 'marsh', 'swamp', 'river', 'aquatic', 'reed', 'mud', 'duck', 'heron'],
  tree: ['tree', 'forest', 'wood', 'bush', 'shrub', 'canopy', 'branch', 'leaves', 'orchard'],
  ground: ['ground', 'grass', 'field', 'terrestrial', 'meadow', 'walk', 'hop', 'mud', 'shore'],
  flying: ['sky', 'flying', 'aerial', 'soaring', 'flight', 'overhead', 'hover']
};

const WIZARD_STEPS = [
  {
    title: "How big was it?",
    subtitle: "Compare it to familiar birds.",
    key: "size",
    type: "list", // Changed to list layout to fit long labels
    options: [
      { label: "Sparrow or smaller", icon: "bird", size: 22, keyword: "sparrow" },
      { label: "Between Sparrow & Pigeon", icon: "bird", size: 28, keyword: "sparrow_pigeon" },
      { label: "Between Pigeon & Crow", icon: "bird", size: 36, keyword: "pigeon_crow" },
      { label: "Between Crow & Kite", icon: "bird", size: 44, keyword: "crow_kite" },
      { label: "Bigger than Kite", icon: "bird", size: 54, keyword: "kite_plus" }
    ]
  },
  {
    title: "Main Color?",
    subtitle: "Select the most dominant shade.",
    key: "color",
    type: "palette",
    options: [
      { colorCode: "#111827", keyword: "black" },
      { colorCode: "#FFFFFF", keyword: "white" },
      { colorCode: "#8B4513", keyword: "brown" },
      { colorCode: "#9CA3AF", keyword: "grey" },
      { colorCode: "#2563EB", keyword: "blue" },
      { colorCode: "#059669", keyword: "green" },
      { colorCode: "#F59E0B", keyword: "yellow" },
      { colorCode: "#DC2626", keyword: "red" }
    ]
  },
  {
    title: "Where was it?",
    subtitle: "Habitat is a massive clue.",
    key: "habitat",
    type: "cards",
    options: [
      { label: "Water", icon: "water", size: 40, keyword: "water" },
      { label: "Trees", icon: "pine-tree", size: 40, keyword: "tree" },
      { label: "Ground", icon: "grass", size: 40, keyword: "ground" },
      { label: "Sky", icon: "cloud", size: 40, keyword: "flying" }
    ]
  }
];

const BirdIdWizardScreen = ({ navigation }) => {
  const [currentStep, setCurrentStep] = useState(0);
  const [answers, setAnswers] = useState({ size: null, color: null, habitat: null });
  const [masterBirdList, setMasterBirdList] = useState([]);
  const [isFetching, setIsFetching] = useState(true);

  // ➤ Modal State
  const [previewBird, setPreviewBird] = useState(null);
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [activeImageIndex, setActiveImageIndex] = useState(0);

  // ➤ Animations
  const fadeAnim = useRef(new Animated.Value(1)).current;
  const slideAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const fetchBirds = async () => {
      try {
        const { data: onlineBirds, error } = await supabase.from('birds').select('*').limit(1000);
        if (error) throw error; 

        const onlineNames = new Set((onlineBirds || []).map(b => b.common_name?.toLowerCase().trim()));
        const fallbackLocalBirds = BIRD_DATA.filter(b => !onlineNames.has(b.common_name?.toLowerCase().trim()));
        
        const combined = [...(onlineBirds || []), ...fallbackLocalBirds].map(b => ({
          ...b,
          searchString: Object.values(b || {}).join(' ').toLowerCase()
        }));
        setMasterBirdList(combined);
      } catch (err) {
        console.warn("Using offline local bird data for wizard.");
        const offlineData = BIRD_DATA.map(b => ({
            ...b,
            searchString: Object.values(b || {}).join(' ').toLowerCase()
        }));
        setMasterBirdList(offlineData);
      } finally {
        setIsFetching(false);
      }
    };
    fetchBirds();
  }, []);

  const animateTransition = (nextStepCallback) => {
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 0, duration: 150, useNativeDriver: true }),
      Animated.timing(slideAnim, { toValue: -20, duration: 150, useNativeDriver: true })
    ]).start(() => {
      nextStepCallback();
      slideAnim.setValue(20);
      Animated.parallel([
        Animated.timing(fadeAnim, { toValue: 1, duration: 250, useNativeDriver: true }),
        Animated.spring(slideAnim, { toValue: 0, friction: 8, tension: 50, useNativeDriver: true })
      ]).start();
    });
  };

  const handleSelect = (key, keyword) => {
    setAnswers(prev => ({ ...prev, [key]: keyword }));
    if (currentStep < WIZARD_STEPS.length) {
      setTimeout(() => animateTransition(() => setCurrentStep(prev => prev + 1)), 300);
    }
  };

  const handleBack = () => {
    if (currentStep === 0) {
        navigation.goBack();
    } else {
        animateTransition(() => setCurrentStep(prev => prev - 1));
    }
  };

  const handleRestart = () => {
    setAnswers({ size: null, color: null, habitat: null });
    animateTransition(() => setCurrentStep(0));
  };

  // ➤ INTELLIGENT PHOTO EXTRACTION (Fixes Offline Crash)
  const getPhotos = (bird) => {
    if (!bird) return [];
    if (bird.photos && bird.photos.length > 0) {
        return bird.photos.map(p => ({ source: { uri: p.url }, gender: p.gender }));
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

  const openPreviewModal = (bird) => {
    setPreviewBird(bird);
    setActiveImageIndex(0);
    setIsModalVisible(true);
  };

  const onImageScrollEnd = (event) => {
    const index = Math.round(event.nativeEvent.contentOffset.x / IMAGE_WIDTH);
    if (index >= 0) setActiveImageIndex(index);
  };

  const getResults = () => {
    const scoredBirds = masterBirdList.map(bird => {
      let score = 0;
      let cluesMatched = 0;
      const str = bird.searchString;

      // 1. INTELLIGENT NUMERICAL SIZE MATCHING
      if (answers.size) {
        let sizeMatched = false;
        const sizeStr = bird.size_approx || bird.size || '';
        const numbers = sizeStr.match(/\d+/g); // Extract numbers (e.g. "14-16" -> [14, 16])
        
        if (numbers && numbers.length > 0) {
           // Get average size if it's a range
           const avgSize = numbers.reduce((a, b) => parseInt(a) + parseInt(b), 0) / numbers.length;
           
           if (answers.size === 'sparrow' && avgSize <= 16) sizeMatched = true;
           else if (answers.size === 'sparrow_pigeon' && avgSize > 16 && avgSize <= 25) sizeMatched = true;
           else if (answers.size === 'pigeon_crow' && avgSize > 25 && avgSize <= 42) sizeMatched = true;
           else if (answers.size === 'crow_kite' && avgSize > 42 && avgSize <= 60) sizeMatched = true;
           else if (answers.size === 'kite_plus' && avgSize > 60) sizeMatched = true;
        }

        // Fallback to keyword matching if numerical parsing fails
        if (!sizeMatched) {
            const terms = DICTIONARY[answers.size] || [];
            sizeMatched = terms.some(t => str.includes(t));
        }

        if (sizeMatched) { score += 10; cluesMatched += 1; }
      }

      // 2. STANDARD KEYWORD MATCHING
      const checkTerm = (answerKey) => {
        if (!answers[answerKey]) return false;
        const terms = DICTIONARY[answers[answerKey]] || [answers[answerKey]];
        return terms.some(t => str.includes(t));
      };

      if (checkTerm('color')) { score += 15; cluesMatched += 1; } 
      if (checkTerm('habitat')) { score += 10; cluesMatched += 1; }
      
      return { ...bird, matchScore: score, cluesMatched };
    });

    return scoredBirds
      .filter(b => b.matchScore > 0)
      .sort((a, b) => b.matchScore - a.matchScore)
      .slice(0, 15);
  };

  const renderProgressDots = () => (
    <View style={styles.progressRow}>
      {WIZARD_STEPS.map((_, idx) => (
        <View key={idx} style={[styles.dot, currentStep === idx && styles.activeDot, currentStep > idx && styles.completedDot]} />
      ))}
      <View style={[styles.dot, currentStep === WIZARD_STEPS.length && styles.activeDot]} />
    </View>
  );

  const renderOptions = () => {
    const stepData = WIZARD_STEPS[currentStep];

    // ➤ LIST VIEW FOR SIZE (Allows long text without wrapping weirdly)
    if (stepData.type === "list") {
       return (
         <View style={styles.listContainer}>
            {stepData.options.map((opt, index) => {
              const isSelected = answers[stepData.key] === opt.keyword;
              return (
                <TouchableOpacity key={index} activeOpacity={0.8} style={[styles.rowCard, isSelected && styles.cardSelected]} onPress={() => handleSelect(stepData.key, opt.keyword)}>
                  <View style={[styles.rowIconBox, isSelected && styles.iconBoxSelected]}>
                    <MaterialCommunityIcons name={opt.icon} size={opt.size} color={isSelected ? "#fff" : "#2F855A"} />
                  </View>
                  <Text style={[styles.rowCardLabel, isSelected && styles.cardLabelSelected]}>{opt.label}</Text>
                </TouchableOpacity>
              )
            })}
         </View>
       );
    }

    if (stepData.type === "cards") {
      return (
        <View style={styles.cardsContainer}>
          {stepData.options.map((opt, index) => {
            const isSelected = answers[stepData.key] === opt.keyword;
            return (
              <TouchableOpacity key={index} activeOpacity={0.8} style={[styles.card, isSelected && styles.cardSelected]} onPress={() => handleSelect(stepData.key, opt.keyword)}>
                <View style={[styles.iconBox, isSelected && styles.iconBoxSelected]}>
                  <MaterialCommunityIcons name={opt.icon} size={opt.size} color={isSelected ? "#fff" : "#2F855A"} />
                </View>
                <Text style={[styles.cardLabel, isSelected && styles.cardLabelSelected]}>{opt.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      );
    }

    if (stepData.type === "palette") {
      return (
        <View style={styles.paletteContainer}>
          {stepData.options.map((opt, index) => {
            const isSelected = answers[stepData.key] === opt.keyword;
            const isWhite = opt.colorCode === "#FFFFFF";
            return (
              <TouchableOpacity key={index} activeOpacity={0.9} style={[styles.colorRing, isSelected ? { borderColor: opt.colorCode } : { borderColor: 'transparent' }, isWhite && isSelected && { borderColor: '#D1D5DB' }]} onPress={() => handleSelect(stepData.key, opt.keyword)}>
                <View style={[styles.colorFill, { backgroundColor: opt.colorCode, borderWidth: isWhite ? 1 : 0, borderColor: '#E5E7EB' }]}>
                  {isSelected && <MaterialCommunityIcons name="check" size={28} color={isWhite ? "#111827" : "#fff"} />}
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      );
    }
  };

  const renderResults = () => {
    const results = getResults();

    if (results.length === 0) {
      return (
        <View style={styles.emptyState}>
          <MaterialCommunityIcons name="telescope" size={80} color="#D1D5DB" />
          <Text style={styles.emptyTitle}>Elusive Bird</Text>
          <Text style={styles.emptySub}>We couldn't find a perfect match. Try broadening your criteria or checking your connection.</Text>
          <TouchableOpacity style={styles.restartBtnLarge} onPress={handleRestart}>
            <Text style={styles.restartBtnText}>Try Again</Text>
          </TouchableOpacity>
        </View>
      );
    }

    const topMatch = results[0];
    const runnersUp = results.slice(1);

    return (
      <FlatList
        data={runnersUp}
        keyExtractor={item => item.id.toString()}
        contentContainerStyle={{ padding: 20, paddingBottom: 100 }}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View style={{ marginBottom: 25 }}>
            <Text style={styles.resultsHeaderTitle}>#1 Best Match</Text>
            
            <TouchableOpacity activeOpacity={0.9} style={styles.heroCard} onPress={() => navigation.navigate('AddDetails', { bird: topMatch })}>
              <Image source={topMatch.image_url ? { uri: topMatch.image_url } : { uri: 'https://ui-avatars.com/api/?name=No+Image&background=F3F4F6&color=9CA3AF&size=400' }} style={styles.heroImage} />
              
              <TouchableOpacity style={styles.heroInfoBtn} onPress={() => openPreviewModal(topMatch)}>
                  <MaterialCommunityIcons name="information-outline" size={26} color="#fff" />
              </TouchableOpacity>

              <View style={styles.heroOverlay}>
                <View style={styles.heroBadge}>
                  <MaterialCommunityIcons name="star-shooting" size={14} color="#D97706" />
                  <Text style={styles.heroBadgeText}>{topMatch.cluesMatched === 3 ? "Perfect Match (3/3)" : `High Confidence (${topMatch.cluesMatched}/3)`}</Text>
                </View>
                <Text style={styles.heroTitle}>{topMatch.common_name}</Text>
                <Text style={styles.heroSub}>{topMatch.scientific_name}</Text>
              </View>
            </TouchableOpacity>

            {runnersUp.length > 0 && <Text style={styles.resultsHeaderTitle}>Runners Up</Text>}
          </View>
        }
        renderItem={({ item }) => {
          let badgeColor = "#6B7280";
          let badgeText = "Possible Match";
          let badgeIcon = "star-outline";

          if (item.cluesMatched === 3) { badgeColor = "#059669"; badgeText = "Perfect Match"; badgeIcon = "star-check"; }
          else if (item.cluesMatched === 2) { badgeColor = "#D97706"; badgeText = "Strong Match"; badgeIcon = "star-half-full"; }

          return (
            <TouchableOpacity activeOpacity={0.8} style={styles.listCard} onPress={() => navigation.navigate('AddDetails', { bird: item })}>
              <Image source={item.image_url ? { uri: item.image_url } : { uri: 'https://ui-avatars.com/api/?name=?&background=F3F4F6&color=9CA3AF&size=100' }} style={styles.listImage} />
              <View style={{ flex: 1, marginLeft: 16 }}>
                <Text style={styles.listTitle}>{item.common_name}</Text>
                <Text style={styles.listSub}>{item.scientific_name}</Text>
                <View style={[styles.smallBadge, { backgroundColor: `${badgeColor}15` }]}>
                  <MaterialCommunityIcons name={badgeIcon} size={12} color={badgeColor} />
                  <Text style={[styles.smallBadgeText, { color: badgeColor }]}>{badgeText}</Text>
                </View>
              </View>
              
              <TouchableOpacity style={styles.listInfoBtn} onPress={() => openPreviewModal(item)}>
                  <MaterialCommunityIcons name="information-outline" size={24} color="#2F855A" />
              </TouchableOpacity>
            </TouchableOpacity>
          );
        }}
      />
    );
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FAFAFA" />
      <View style={styles.header}>
        <TouchableOpacity onPress={handleBack} style={styles.headerBtn}><MaterialCommunityIcons name="arrow-left" size={24} color="#111827" /></TouchableOpacity>
        {renderProgressDots()}
        <TouchableOpacity onPress={handleRestart} style={styles.headerBtn}>{currentStep > 0 ? <MaterialCommunityIcons name="refresh" size={24} color="#111827" /> : <View style={{width: 24}}/>}</TouchableOpacity>
      </View>

      {isFetching ? (
        <View style={styles.loader}>
          <ActivityIndicator size="large" color="#2F855A" />
          <Text style={styles.loaderText}>Syncing Field Guide...</Text>
        </View>
      ) : (
        <Animated.View style={[{ flex: 1, opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
          {currentStep < WIZARD_STEPS.length ? (
            <View style={styles.questionSection}>
              <Text style={styles.mainQuestion}>{WIZARD_STEPS[currentStep].title}</Text>
              <Text style={styles.subQuestion}>{WIZARD_STEPS[currentStep].subtitle}</Text>
              {renderOptions()}
            </View>
          ) : (
            <View style={styles.resultsSection}>
               <View style={styles.resultsHeader}>
                 <Text style={styles.resultsTitle}>Wizard Results</Text>
                 <Text style={styles.resultsSubtitle}>Based on your observations</Text>
               </View>
               {renderResults()}
            </View>
          )}
        </Animated.View>
      )}

      {/* ➤ DETAIL PREVIEW MODAL (FULL DETAILS) */}
      <Modal visible={isModalVisible} transparent={true} animationType="slide" onRequestClose={() => setIsModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalDragHandle} />
            <TouchableOpacity style={styles.closeModalBtn} onPress={() => setIsModalVisible(false)}>
               <MaterialCommunityIcons name="close-circle" size={30} color="#9CA3AF" />
            </TouchableOpacity>

            {previewBird && (
              <>
                <ScrollView style={styles.modalScrollView} showsVerticalScrollIndicator={false}>
                  
                  {/* ➤ SWIPEABLE HERO IMAGE GALLERY */}
                  <View style={styles.imageGalleryContainer}>
                    <FlatList
                       data={getPhotos(previewBird)}
                       horizontal
                       pagingEnabled
                       showsHorizontalScrollIndicator={false}
                       keyExtractor={(item, index) => index.toString()}
                       onMomentumScrollEnd={onImageScrollEnd}
                       getItemLayout={(data, index) => ({ length: IMAGE_WIDTH, offset: IMAGE_WIDTH * index, index })}
                       bounces={false}
                       renderItem={({ item }) => (
                         <View style={styles.imageSlide}>
                           <Image 
                             source={item.source} 
                             style={styles.previewImage} 
                             resizeMode="contain" 
                           />
                           {item.gender && item.gender !== 'Unknown' && item.gender !== 'No Image' && (
                             <View style={styles.genderBadge}>
                               <Text style={styles.genderBadgeText}>{item.gender}</Text>
                             </View>
                           )}
                         </View>
                       )}
                    />
                    
                    {getPhotos(previewBird).length > 1 && (
                       <View style={styles.paginationContainer}>
                         {getPhotos(previewBird).map((_, index) => (
                            <View 
                              key={index} 
                              style={[styles.dot, activeImageIndex === index ? styles.activeDot : null]} 
                            />
                         ))}
                       </View>
                    )}
                  </View>

                  <Text style={styles.previewCommonName}>{previewBird.common_name}</Text>
                  {previewBird.bengali_name ? <Text style={styles.previewBengaliName}>{previewBird.bengali_name}</Text> : null}
                  <Text style={styles.previewSciName}>{previewBird.scientific_name}</Text>

                  {/* Status Badges Row */}
                  <View style={styles.badgeRow}>
                    <View style={[styles.badge, { backgroundColor: '#ECFDF5' }]}><Text style={[styles.badgeText, { color: '#065F46' }]}>{previewBird.status || 'Status Unknown'}</Text></View>
                    <View style={[styles.badge, { backgroundColor: '#FEF2F2' }]}><Text style={[styles.badgeText, { color: '#991B1B' }]}>IUCN: {previewBird.iucn_status ? previewBird.iucn_status.split('(')[0].trim() : 'N/A'}</Text></View>
                  </View>

                  <View style={styles.divider} />

                  {/* Scientific Stats Grid */}
                  <View style={styles.statsGrid}>
                    <View style={styles.statItem}><Text style={styles.statLabel}>Family</Text><Text style={styles.statValue}>{previewBird.family || 'N/A'}</Text></View>
                    <View style={styles.statItem}><Text style={styles.statLabel}>Category</Text><Text style={styles.statValue}>{previewBird.category || 'N/A'}</Text></View>
                    <View style={styles.statItem}><Text style={styles.statLabel}>Size Approx</Text><Text style={styles.statValue}>{previewBird.size_approx || previewBird.size || 'N/A'}</Text></View>
                    <View style={styles.statItem}><Text style={styles.statLabel}>WPA Schedule</Text><Text style={styles.statValue}>{previewBird.wpa_schedule || 'N/A'}</Text></View>
                  </View>

                  <Text style={styles.sectionTitle}>About</Text>
                  <Text style={styles.descriptionText}>{previewBird.description || 'No description available.'}</Text>

                  {previewBird.male_description ? (
                    <View style={styles.detailBlock}>
                      <Text style={styles.sectionTitle}>Male Appearance</Text>
                      <Text style={styles.descriptionText}>{previewBird.male_description}</Text>
                    </View>
                  ) : null}

                  {previewBird.female_description ? (
                    <View style={styles.detailBlock}>
                      <Text style={styles.sectionTitle}>Female Appearance</Text>
                      <Text style={styles.descriptionText}>{previewBird.female_description}</Text>
                    </View>
                  ) : null}

                  {previewBird.distribution ? (
                    <View style={styles.detailBlock}>
                      <Text style={styles.sectionTitle}>Distribution</Text>
                      <Text style={styles.descriptionText}>{previewBird.distribution}</Text>
                    </View>
                  ) : null}

                  {previewBird.similar_species ? (
                    <View style={styles.detailBlock}>
                      <Text style={styles.sectionTitle}>Similar Species</Text>
                      <Text style={styles.descriptionText}>{previewBird.similar_species}</Text>
                    </View>
                  ) : null}

                  {previewBird.note ? (
                    <View style={[styles.detailBlock, styles.noteBox]}>
                      <Text style={[styles.sectionTitle, { color: '#B45309' }]}>Field Notes</Text>
                      <Text style={styles.descriptionText}>{previewBird.note}</Text>
                    </View>
                  ) : null}
                  <View style={{height: 20}}/>
                </ScrollView>

                <View style={styles.fixedFooter}>
                  <TouchableOpacity style={styles.selectButton} onPress={() => { setIsModalVisible(false); navigation.navigate('AddDetails', { bird: previewBird }); }}>
                    <Text style={styles.selectButtonText}>Log this Species</Text>
                  </TouchableOpacity>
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
  container: { flex: 1, backgroundColor: '#FAFAFA', paddingTop: StatusBar.currentHeight || 0 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 20, paddingBottom: 10 },
  headerBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#fff', justifyContent: 'center', alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 4, elevation: 2 },
  progressRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#E5E7EB' },
  activeDot: { width: 24, backgroundColor: '#2F855A' },
  completedDot: { backgroundColor: '#A7F3D0' },

  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loaderText: { marginTop: 15, fontSize: 16, color: '#6B7280', fontWeight: '500' },

  questionSection: { flex: 1, paddingHorizontal: 24, paddingTop: 40 },
  mainQuestion: { fontSize: 34, fontWeight: '900', color: '#111827', letterSpacing: -0.5, marginBottom: 8 },
  subQuestion: { fontSize: 16, color: '#6B7280', marginBottom: 40, lineHeight: 24 },

  listContainer: { flexDirection: 'column', gap: 12 },
  rowCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 20, padding: 15, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.04, shadowRadius: 8, elevation: 2, borderWidth: 2, borderColor: 'transparent' },
  rowIconBox: { width: 60, height: 60, borderRadius: 15, backgroundColor: '#F0FDF4', justifyContent: 'center', alignItems: 'center', marginRight: 15 },
  rowCardLabel: { fontSize: 16, fontWeight: '700', color: '#374151', flex: 1 },

  cardsContainer: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 15 },
  card: { width: '47%', backgroundColor: '#fff', borderRadius: 24, padding: 20, alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.04, shadowRadius: 10, elevation: 3, borderWidth: 2, borderColor: 'transparent', marginBottom: 15 },
  cardSelected: { backgroundColor: '#F0FDF4', borderColor: '#34D399', shadowOpacity: 0.08 },
  iconBox: { height: 80, justifyContent: 'center', alignItems: 'center', marginBottom: 10 },
  iconBoxSelected: { transform: [{ scale: 1.1 }] },
  cardLabel: { fontSize: 16, fontWeight: '700', color: '#374151' },
  cardLabelSelected: { color: '#065F46' },

  paletteContainer: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 20 },
  colorRing: { width: 80, height: 80, borderRadius: 40, borderWidth: 3, justifyContent: 'center', alignItems: 'center', marginBottom: 10 },
  colorFill: { width: 64, height: 64, borderRadius: 32, justifyContent: 'center', alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.1, shadowRadius: 4, elevation: 3 },

  resultsSection: { flex: 1 },
  resultsHeader: { padding: 24, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: '#F3F4F6', backgroundColor: '#fff' },
  resultsTitle: { fontSize: 24, fontWeight: '900', color: '#111827' },
  resultsSubtitle: { fontSize: 14, color: '#6B7280', marginTop: 4 },
  resultsHeaderTitle: { fontSize: 18, fontWeight: '800', color: '#111827', marginBottom: 15 },

  heroCard: { width: '100%', height: 280, borderRadius: 24, overflow: 'hidden', marginBottom: 30, shadowColor: '#000', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.15, shadowRadius: 15, elevation: 8, backgroundColor: '#E5E7EB' },
  heroImage: { width: '100%', height: '100%', resizeMode: 'cover' },
  heroOverlay: { position: 'absolute', bottom: 0, left: 0, right: 0, padding: 20, paddingTop: 40, backgroundColor: 'rgba(0,0,0,0.6)' },
  heroBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FEF3C7', alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, marginBottom: 8 },
  heroBadgeText: { fontSize: 12, fontWeight: '800', color: '#B45309', marginLeft: 4 },
  heroTitle: { fontSize: 28, fontWeight: '900', color: '#fff', letterSpacing: -0.5 },
  heroSub: { fontSize: 14, color: '#D1D5DB', fontStyle: 'italic', marginTop: 2 },
  heroInfoBtn: { position: 'absolute', top: 15, right: 15, width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },

  listCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', padding: 12, borderRadius: 20, marginBottom: 12, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.03, shadowRadius: 5, elevation: 1 },
  listImage: { width: 60, height: 60, borderRadius: 14, backgroundColor: '#F3F4F6' },
  listTitle: { fontSize: 16, fontWeight: '800', color: '#1F2937' },
  listSub: { fontSize: 13, color: '#9CA3AF', fontStyle: 'italic', marginTop: 2 },
  smallBadge: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, marginTop: 4 },
  smallBadgeText: { fontSize: 10, fontWeight: '700', marginLeft: 4 },
  listInfoBtn: { padding: 10, backgroundColor: '#F0FDF4', borderRadius: 20, marginLeft: 'auto' },

  emptyState: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 40 },
  emptyTitle: { fontSize: 24, fontWeight: '900', color: '#111827', marginTop: 20 },
  emptySub: { fontSize: 16, color: '#6B7280', textAlign: 'center', marginTop: 10, marginBottom: 30, lineHeight: 24 },
  restartBtnLarge: { backgroundColor: '#111827', paddingHorizontal: 32, paddingVertical: 16, borderRadius: 30, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 8, elevation: 5 },
  restartBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },

  // ➤ MODAL STYLES
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#fff', borderTopLeftRadius: 30, borderTopRightRadius: 30, padding: MODAL_PADDING, paddingTop: 12, height: SCREEN_HEIGHT * 0.88 },
  modalDragHandle: { width: 40, height: 5, backgroundColor: '#E5E7EB', borderRadius: 3, alignSelf: 'center', marginBottom: 15 },
  closeModalBtn: { position: 'absolute', top: 15, right: 20, zIndex: 10 },
  modalScrollView: { flex: 1 },
  
  imageGalleryContainer: { width: IMAGE_WIDTH, height: 240, marginBottom: 16, borderRadius: 20, overflow: 'hidden', backgroundColor: '#000', position: 'relative' },
  imageSlide: { width: IMAGE_WIDTH, height: 240, justifyContent: 'center', alignItems: 'center' },
  previewImage: { width: '100%', height: '100%' },
  
  genderBadge: { position: 'absolute', bottom: 10, right: 10, backgroundColor: 'rgba(0,0,0,0.7)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  genderBadgeText: { color: '#fff', fontWeight: 'bold', fontSize: 10 },
  
  paginationContainer: { position: 'absolute', bottom: 10, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },

  previewCommonName: { fontSize: 24, fontWeight: '900', color: '#111827' },
  previewBengaliName: { fontSize: 18, color: '#2F855A', fontWeight: '700', marginTop: 2 },
  previewSciName: { fontSize: 14, color: '#6B7280', fontStyle: 'italic', marginBottom: 10 },
  badgeRow: { flexDirection: 'row', marginBottom: 15 },
  badge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, marginRight: 8 },
  badgeText: { fontSize: 11, fontWeight: 'bold' },
  divider: { height: 1, backgroundColor: '#E5E7EB', marginVertical: 15 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', backgroundColor: '#F9FAFB', borderRadius: 12, padding: 15, marginBottom: 20 },
  statItem: { width: '50%', marginBottom: 12 },
  statLabel: { fontSize: 11, color: '#6B7280', marginBottom: 2 },
  statValue: { fontSize: 13, fontWeight: '700', color: '#1F2937' },
  sectionTitle: { fontSize: 18, fontWeight: '800', color: '#111827', marginBottom: 8 },
  descriptionText: { fontSize: 15, color: '#4B5563', lineHeight: 24, marginBottom: 15 },
  detailBlock: { marginBottom: 15 },
  noteBox: { backgroundColor: '#FFFBEB', padding: 15, borderRadius: 12, borderWidth: 1, borderColor: '#FEF3C7' },
  fixedFooter: { paddingTop: 15, borderTopWidth: 1, borderTopColor: '#F3F4F6', backgroundColor: '#fff' },
  selectButton: { backgroundColor: '#2F855A', borderRadius: 16, height: 58, alignItems: 'center', justifyContent: 'center', shadowColor: '#2F855A', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8, elevation: 5 },
  selectButtonText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
});

export default BirdIdWizardScreen;