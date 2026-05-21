import React, { useState, useRef } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  Image, 
  TouchableOpacity, 
  ScrollView, 
  StatusBar, 
  Dimensions,
  Platform,
  FlatList,
  ActivityIndicator
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

const { width } = Dimensions.get('window');
const TABS = ['Overview', 'Appearance', 'Distribution', 'Call'];

const BirdDetailScreen = ({ route, navigation }) => {
  const { bird } = route.params;
  const [activeTab, setActiveTab] = useState('Overview');
  const [activeImageIndex, setActiveImageIndex] = useState(0); 
  
  const slidesRef = useRef(null);
  const tabScrollRef = useRef(null);

  // ➤ 1. INTELLIGENT PHOTO EXTRACTION (Fixes Offline Crash)
  const getPhotos = () => {
    if (bird.photos && bird.photos.length > 0) {
        return bird.photos.map(p => ({ 
            source: { uri: p.url }, 
            gender: p.gender 
        }));
    }
    if (bird.image_url) {
        return [{ 
            source: { uri: bird.image_url }, 
            gender: 'Unknown' 
        }];
    }
    if (bird.image) {
        const isRemote = typeof bird.image === 'string' && bird.image.startsWith('http');
        return [{ 
            source: isRemote ? { uri: bird.image } : bird.image, 
            gender: 'Unknown' 
        }];
    }
    return [{ source: { uri: 'https://via.placeholder.com/400?text=No+Image' }, gender: 'No Image' }];
  };
  
  const photos = getPhotos();

  // ➤ 2. HANDLE IMAGE SWIPE
  const onImageScrollEnd = (event) => {
    const index = Math.round(event.nativeEvent.contentOffset.x / width);
    if (index >= 0 && index < photos.length) {
      setActiveImageIndex(index);
    }
  };

  // ➤ 3. HANDLE TAB PRESS
  const onTabPress = (index) => {
    setActiveTab(TABS[index]);
    slidesRef.current?.scrollToIndex({ index, animated: true });
  };

  // ➤ 4. HANDLE CONTENT SWIPE
  const onContentScrollEnd = (event) => {
    const index = Math.round(event.nativeEvent.contentOffset.x / width);
    if (index >= 0 && index < TABS.length) {
      setActiveTab(TABS[index]);
    }
  };

  // ➤ RENDER PHOTO SLIDE
  const renderPhotoSlide = ({ item }) => (
    <View style={styles.imageSlide}>
      <Image 
        source={item.source} 
        style={styles.heroImage} 
        resizeMode="contain" 
      />
      {item.gender && item.gender !== 'Unknown' && item.gender !== 'No Image' && (
        <View style={styles.genderBadge}>
           <Text style={styles.genderBadgeText}>{item.gender}</Text>
        </View>
      )}
    </View>
  );

  // ➤ RENDER CONTENT SLIDE
  const renderSlide = ({ item }) => {
    return (
      <View style={styles.slideContainer}>
        {item === 'Overview' && (
          <View style={styles.tabContent}>
            <Text style={styles.sectionTitle}>About</Text>
            <Text style={styles.descriptionText}>
              {bird.description || 'No description available.'}
            </Text>

            {bird.note && (
              <View style={styles.noteBox}>
                 <MaterialCommunityIcons name="information" size={16} color="#B45309" />
                 <Text style={styles.noteText}>{bird.note}</Text>
              </View>
            )}

            {/* UPGRADED STATS GRID PULLING FROM DB SCHEMA */}
            <View style={styles.statsGrid}>
              <View style={styles.statItem}>
                 <Text style={styles.statLabel}>Size</Text>
                 <Text style={styles.statValue}>{bird.size_approx || 'N/A'}</Text>
              </View>
              <View style={styles.statItem}>
                 <Text style={styles.statLabel}>Family</Text>
                 <Text style={styles.statValue}>{bird.family || 'N/A'}</Text>
              </View>
              <View style={styles.statItem}>
                 <Text style={styles.statLabel}>Category</Text>
                 <Text style={styles.statValue}>{bird.category || 'N/A'}</Text>
              </View>
              <View style={styles.statItem}>
                 <Text style={styles.statLabel}>Migratory</Text>
                 <Text style={styles.statValue}>{bird.status || 'N/A'}</Text>
              </View>
              <View style={styles.statItem}>
                 <Text style={styles.statLabel}>WPA Sched.</Text>
                 <Text style={styles.statValue}>{bird.wpa_schedule || 'N/A'}</Text>
              </View>
              <View style={styles.statItem}>
                 <Text style={styles.statLabel}>IUCN</Text>
                 <Text style={[styles.statValue, { color: '#D97706' }]}>
                    {bird.iucn_status ? bird.iucn_status.split('(')[0].trim() : 'N/A'}
                 </Text>
              </View>
            </View>
          </View>
        )}

        {item === 'Appearance' && (
          <View style={styles.tabContent}>
            <Text style={styles.sectionTitle}>Identification</Text>
            
            <View style={styles.genderSection}>
                <View style={styles.genderHeader}>
                    <MaterialCommunityIcons name="gender-male" size={22} color="#1E40AF" />
                    <Text style={styles.genderTitle}>Male</Text>
                </View>
                <Text style={styles.genderText}>
                    {bird.male_description || 'Description not available.'}
                </Text>
            </View>
            
            <View style={[styles.genderSection, { marginTop: 15 }]}>
                <View style={styles.genderHeader}>
                    <MaterialCommunityIcons name="gender-female" size={22} color="#BE185D" />
                    <Text style={styles.genderTitle}>Female</Text>
                </View>
                <Text style={styles.genderText}>
                    {bird.female_description || 'Description not available.'}
                </Text>
            </View>

            {bird.similar_species && (
              <View style={[styles.genderSection, { marginTop: 15, backgroundColor: '#FFFBEB', borderColor: '#FDE68A' }]}>
                  <View style={styles.genderHeader}>
                      <MaterialCommunityIcons name="compare" size={22} color="#D97706" />
                      <Text style={[styles.genderTitle, { color: '#92400E' }]}>Similar Species</Text>
                  </View>
                  <Text style={[styles.genderText, { color: '#92400E' }]}>
                      {bird.similar_species}
                  </Text>
              </View>
            )}

            {bird.subspecies && (
              <View style={{ marginTop: 20 }}>
                 <Text style={styles.subTitle}>Known Subspecies</Text>
                 <Text style={styles.descriptionText}>{bird.subspecies}</Text>
              </View>
            )}
          </View>
        )}

        {item === 'Distribution' && (
          <View style={styles.tabContent}>
            <Text style={styles.sectionTitle}>Range & Distribution</Text>
            <View style={styles.mapPlaceholder}>
                <MaterialCommunityIcons name="map-marker-radius" size={40} color="#387C44" />
            </View>
            <Text style={styles.descriptionText}>
              {bird.distribution || 'Distribution data not available.'}
            </Text>
          </View>
        )}

        {item === 'Call' && (
          <View style={styles.tabContent}>
            <Text style={styles.sectionTitle}>Voice & Calls</Text>
            <View style={styles.voiceBox}>
                <MaterialCommunityIcons name="waveform" size={32} color="#387C44" style={{marginBottom: 10}}/>
                <Text style={styles.voiceText}>
                  {bird.voice_info || 'Audio description not available.'}
                </Text>
            </View>
          </View>
        )}
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 100 }} nestedScrollEnabled={true}>
        
        {/* SWIPEABLE HERO IMAGE GALLERY */}
        <View style={styles.imageGalleryContainer}>
          <FlatList
             data={photos}
             horizontal
             pagingEnabled
             showsHorizontalScrollIndicator={false}
             keyExtractor={(item, index) => index.toString()}
             renderItem={renderPhotoSlide}
             onMomentumScrollEnd={onImageScrollEnd}
             getItemLayout={(data, index) => ({ length: width, offset: width * index, index })}
             bounces={false}
          />
          
          {/* Pagination Dots */}
          {photos.length > 1 && (
             <View style={styles.paginationContainer}>
               {photos.map((_, index) => (
                  <View 
                    key={index} 
                    style={[styles.dot, activeImageIndex === index ? styles.activeDot : null]} 
                  />
               ))}
             </View>
          )}

          <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
            <MaterialCommunityIcons name="arrow-left" size={24} color="#fff" />
          </TouchableOpacity>
        </View>

        {/* Content Sheet */}
        <View style={styles.sheetContainer}>
          
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
                <Text style={styles.commonName}>{bird.common_name}</Text>
                <Text style={styles.bengaliName}>{bird.bengali_name}</Text>
                <Text style={styles.sciName}>{bird.scientific_name}</Text>
            </View>
            <View style={[styles.statusChip, bird.status?.includes('Resident') ? styles.residentChip : styles.migrantChip]}>
                <Text style={[styles.statusText, bird.status?.includes('Resident') ? styles.residentText : styles.migrantText]}>
                  {bird.status || 'Unknown'}
                </Text>
            </View>
          </View>

          <ScrollView ref={tabScrollRef} horizontal showsHorizontalScrollIndicator={false} style={styles.tabsScroll}>
            <View style={styles.tabContainer}>
                {TABS.map((tab, index) => (
                <TouchableOpacity 
                    key={tab} 
                    style={[styles.tabItem, activeTab === tab && styles.activeTabItem]}
                    onPress={() => onTabPress(index)}
                >
                    <Text style={[styles.tabText, activeTab === tab && styles.activeTabText]}>{tab}</Text>
                </TouchableOpacity>
                ))}
            </View>
          </ScrollView>

          <FlatList
            ref={slidesRef}
            data={TABS}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            keyExtractor={(item) => item}
            renderItem={renderSlide}
            onMomentumScrollEnd={onContentScrollEnd}
            getItemLayout={(data, index) => ({ length: width, offset: width * index, index })}
            nestedScrollEnabled={true}
          />
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff'   },
  
  imageGalleryContainer: { height: 350, width: width, backgroundColor: '#000', position: 'relative' },
  imageSlide: { width: width, height: 350, justifyContent: 'center', alignItems: 'center' },
  heroImage: { width: '100%', height: '100%' },
  
  genderBadge: { position: 'absolute', bottom: 45, right: 15, backgroundColor: 'rgba(0,0,0,0.7)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12 },
  genderBadgeText: { color: '#fff', fontWeight: 'bold', fontSize: 12 },

  paginationContainer: { position: 'absolute', bottom: 45, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.4)', marginHorizontal: 4 },
  activeDot: { backgroundColor: '#fff', width: 8, height: 8, borderRadius: 4 },

  backButton: { position: 'absolute', top: Platform.OS === 'android' ? 40 : 50, left: 20, padding: 8, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.4)', zIndex: 3 },

  sheetContainer: { marginTop: -30, backgroundColor: '#fff', borderTopLeftRadius: 30, borderTopRightRadius: 30, paddingTop: 30, minHeight: 600, zIndex: 4 },
  
  headerRow: { paddingHorizontal: 24, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 25 },
  commonName: { fontSize: 24, fontWeight: 'bold', color: '#111827' },
  bengaliName: { fontSize: 18, color: '#387C44', marginTop: 4, fontWeight: '500' },
  sciName: { fontSize: 14, color: '#6B7280', fontStyle: 'italic', marginTop: 2 },
  
  statusChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, alignSelf: 'flex-start' },
  residentChip: { backgroundColor: '#DCFCE7' },
  migrantChip: { backgroundColor: '#DBEAFE' },
  statusText: { fontSize: 12, fontWeight: '700' },
  residentText: { color: '#166534' },
  migrantText: { color: '#1E40AF' },

  tabsScroll: { marginBottom: 10, paddingHorizontal: 24 },
  tabContainer: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: '#E5E7EB', paddingRight: 40 },
  tabItem: { marginRight: 25, paddingBottom: 10 },
  activeTabItem: { borderBottomWidth: 3, borderBottomColor: '#387C44' },
  tabText: { fontSize: 15, color: '#6B7280', fontWeight: '500' },
  activeTabText: { color: '#387C44', fontWeight: '700' },

  slideContainer: { width: width, paddingHorizontal: 24 },
  tabContent: { marginTop: 10, paddingBottom: 50 },
  
  sectionTitle: { fontSize: 18, fontWeight: '700', color: '#111827', marginBottom: 12 },
  subTitle: { fontSize: 16, fontWeight: '700', color: '#374151', marginBottom: 8 },
  descriptionText: { fontSize: 15, color: '#4B5563', lineHeight: 24, marginBottom: 15, textAlign: 'left' },

  noteBox: { flexDirection: 'row', backgroundColor: '#FEF3C7', padding: 12, borderRadius: 8, marginBottom: 20, alignItems: 'center' },
  noteText: { fontSize: 13, color: '#92400E', fontStyle: 'italic', marginLeft: 8, flex: 1 },

  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', backgroundColor: '#F9FAFB', borderRadius: 16, padding: 15, marginBottom: 25 },
  statItem: { width: '33%', marginBottom: 15 },
  statLabel: { fontSize: 12, color: '#6B7280', marginBottom: 4 },
  statValue: { fontSize: 14, fontWeight: '700', color: '#1F2937' },

  genderSection: { backgroundColor: '#F9FAFB', padding: 15, borderRadius: 12, borderWidth: 1, borderColor: '#F3F4F6' },
  genderHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  genderTitle: { fontSize: 16, fontWeight: '700', color: '#374151', marginLeft: 8 },
  genderText: { fontSize: 14, color: '#4B5563', lineHeight: 22 },

  voiceBox: { backgroundColor: '#F9FAFB', padding: 20, borderRadius: 16, alignItems: 'center', borderWidth: 1, borderColor: '#E5E7EB' },
  voiceText: { textAlign: 'center', color: '#4B5563', fontStyle: 'italic' },
  mapPlaceholder: { height: 150, backgroundColor: '#F3F4F6', borderRadius: 16, justifyContent: 'center', alignItems: 'center', marginBottom: 15 },
});

export default BirdDetailScreen;