import React, { useState, useEffect } from 'react';
import { 
  View, Text, StyleSheet, TextInput, FlatList, Image, TouchableOpacity, 
  StatusBar, ActivityIndicator, Modal, ScrollView, Dimensions 
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

// ➤ Required Config/Data
import { BIRD_DATA } from '/Users/sayantan_banerjee/Documents/EKW-Bird_Trail_App/BOTH/BirdTrailsApp/src/data/birdData.js'; 
import { supabase } from '/Users/sayantan_banerjee/Documents/EKW-Bird_Trail_App/BOTH/BirdTrailsApp/src/config/supabaseClient.js'; 

const { height: SCREEN_HEIGHT, width: SCREEN_WIDTH } = Dimensions.get('window');
const MODAL_PADDING = 24;
const IMAGE_WIDTH = SCREEN_WIDTH - (MODAL_PADDING * 2); // Exact width of the image inside the modal

const SelectSpeciesScreen = ({ navigation }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [masterBirdList, setMasterBirdList] = useState(BIRD_DATA || []);
  const [isFetchingOnline, setIsFetchingOnline] = useState(false);

  // ➤ Modal State
  const [previewBird, setPreviewBird] = useState(null);
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [activeImageIndex, setActiveImageIndex] = useState(0);

  // ➤ 1. Fetch & Merge Logic (Online Priority)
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
          // Map EVERY single scientific and field detail, including the new photos array
          const formattedOnlineBirds = onlineBirds.map(b => ({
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
              image_url: b.image_url || null, // Keep for fallback
              photos: b.photos || [],         // ➤ NEW: Array of photos
              image: b.image_url ? { uri: b.image_url } : require('../../../assets/placeholder_bird.png'),
              thumbnail: b.image_url ? { uri: b.image_url } : require('../../../assets/placeholder_bird.png')
          }));

          const onlineNames = new Set(formattedOnlineBirds.map(b => b.common_name?.toLowerCase().trim()));
          const fallbackLocalBirds = BIRD_DATA.filter(b => !onlineNames.has(b.common_name?.toLowerCase().trim()));

          setMasterBirdList([...formattedOnlineBirds, ...fallbackLocalBirds]);
        }
      } catch (err) {
        console.warn("Using Local Data: Online fetch failed.");
      } finally {
        setIsFetchingOnline(false);
      }
    };

    fetchAndMergeOnlineBirds();
  }, []);

  // ➤ 2. Search Logic
  const filteredBirds = masterBirdList.filter(bird => {
    const name = bird.common_name || '';
    const benName = bird.bengali_name || '';
    const query = searchQuery.toLowerCase();
    return name.toLowerCase().includes(query) || benName.includes(query);
  });

  // ➤ 3. Handlers
  const openPreviewModal = (bird) => {
    setPreviewBird(bird);
    setActiveImageIndex(0); // Reset swipe position
    setIsModalVisible(true);
  };

  const handleLogUnknownBird = () => {
    const customBird = {
      id: `custom-${Date.now()}`,
      common_name: searchQuery.trim() || 'Unknown Species',
      scientific_name: 'Unidentified',
      isCustom: true,
      image: { uri: 'https://ui-avatars.com/api/?name=Add+Photo&background=F3F4F6&color=9CA3AF&size=400' }
    };
    navigation.navigate('AddDetails', { bird: customBird });
  };

  // ➤ 4. INTELLIGENT PHOTO EXTRACTION (Fixes Offline Crash)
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

  const onImageScrollEnd = (event) => {
    const index = Math.round(event.nativeEvent.contentOffset.x / IMAGE_WIDTH);
    if (index >= 0) setActiveImageIndex(index);
  };

  const renderItem = ({ item }) => (
    <TouchableOpacity style={styles.card} onPress={() => navigation.navigate('AddDetails', { bird: item })}>
      <Image source={item.thumbnail || item.image} style={styles.birdImage} resizeMode="cover" />
      <View style={styles.textContainer}>
        <Text style={styles.commonName}>{item.common_name}</Text>
        <Text style={styles.bengaliName}>{item.bengali_name}</Text>
      </View>
      <TouchableOpacity style={styles.infoButton} onPress={() => openPreviewModal(item)}>
        <MaterialCommunityIcons name="information-outline" size={24} color="#387C44" />
      </TouchableOpacity>
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#F9FAFB" />
      
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}><MaterialCommunityIcons name="arrow-left" size={24} color="#1F2937" /></TouchableOpacity>
        <View><Text style={styles.title}>Random Observation</Text><Text style={styles.stepText}>Step 1: Select Species</Text></View>
        <View style={{ width: 24 }} />
      </View>

      {/* Search Bar */}
      <View style={styles.searchContainer}>
        <MaterialCommunityIcons name="magnify" size={24} color="#9CA3AF" />
        <TextInput style={styles.input} placeholder="Search species..." value={searchQuery} onChangeText={setSearchQuery} />
        {isFetchingOnline && <ActivityIndicator size="small" color="#387C44" />}
      </View>

      {/* ➤ PERMANENT UNKNOWN SPECIES BUTTON */}
      <View style={{ paddingHorizontal: 20, paddingBottom: 10 }}>
        <TouchableOpacity style={styles.unknownBtn} onPress={handleLogUnknownBird}>
          <View style={styles.unknownIconBox}><MaterialCommunityIcons name="camera-plus" size={22} color="#B45309" /></View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={styles.unknownTitle}>{searchQuery.trim().length > 0 ? `Log "${searchQuery}"` : "Log an Unknown Bird"}</Text>
            <Text style={styles.unknownSub}>Click to add manually with a photo</Text>
          </View>
          <MaterialCommunityIcons name="chevron-right" size={24} color="#D97706" />
        </TouchableOpacity>
      </View>

      {/* Bird List */}
      <FlatList
        data={filteredBirds}
        renderItem={renderItem}
        keyExtractor={(item, index) => `${item.id}-${index}`}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 30 }}
        showsVerticalScrollIndicator={false}
      />

      {/* ➤ DETAIL PREVIEW MODAL (FULL DETAILS) */}
      <Modal visible={isModalVisible} transparent={true} animationType="slide" onRequestClose={() => setIsModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalDragHandle} />
            <TouchableOpacity style={styles.closeBtn} onPress={() => setIsModalVisible(false)}>
               <MaterialCommunityIcons name="close-circle" size={30} color="#9CA3AF" />
            </TouchableOpacity>

            {previewBird && (
              <>
                <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
                  
                  {/* ======================================================= */}
                  {/* ➤ SWIPEABLE HERO IMAGE GALLERY                          */}
                  {/* ======================================================= */}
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
                    
                    {/* Pagination Dots */}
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
                  <Text style={styles.previewBengaliName}>{previewBird.bengali_name}</Text>
                  <Text style={styles.previewSciName}>{previewBird.scientific_name}</Text>

                  {/* Status Chips */}
                  <View style={styles.chipRow}>
                    <View style={[styles.chip, { backgroundColor: '#DCFCE7' }]}><Text style={[styles.chipText, { color: '#166534' }]}>{previewBird.status}</Text></View>
                    <View style={[styles.chip, { backgroundColor: '#FEE2E2' }]}><Text style={[styles.chipText, { color: '#991B1B' }]}>IUCN: {previewBird.iucn_status ? previewBird.iucn_status.split('(')[0].trim() : 'N/A'}</Text></View>
                  </View>

                  <View style={styles.divider} />

                  {/* Scientific Data Grid */}
                  <View style={styles.statsGrid}>
                    <View style={styles.statBox}><Text style={styles.statLabel}>Family</Text><Text style={styles.statValue}>{previewBird.family}</Text></View>
                    <View style={styles.statBox}><Text style={styles.statLabel}>Category</Text><Text style={styles.statValue}>{previewBird.category}</Text></View>
                    <View style={styles.statBox}><Text style={styles.statLabel}>Size Approx</Text><Text style={styles.statValue}>{previewBird.size_approx}</Text></View>
                    <View style={styles.statBox}><Text style={styles.statLabel}>WPA Schedule</Text><Text style={styles.statValue}>{previewBird.wpa_schedule}</Text></View>
                  </View>

                  <Text style={styles.sectionTitle}>About</Text>
                  <Text style={styles.descriptionText}>{previewBird.description}</Text>

                  {/* Dynamic Sections (Only show if data exists) */}
                  {previewBird.male_description ? (
                    <View style={styles.detailBlock}><Text style={styles.sectionTitle}>Male Appearance</Text><Text style={styles.descriptionText}>{previewBird.male_description}</Text></View>
                  ) : null}
                  {previewBird.female_description ? (
                    <View style={styles.detailBlock}><Text style={styles.sectionTitle}>Female Appearance</Text><Text style={styles.descriptionText}>{previewBird.female_description}</Text></View>
                  ) : null}
                  {previewBird.subspecies ? (
                    <View style={styles.detailBlock}><Text style={styles.sectionTitle}>Subspecies</Text><Text style={styles.descriptionText}>{previewBird.subspecies}</Text></View>
                  ) : null}
                  {previewBird.similar_species ? (
                    <View style={styles.detailBlock}><Text style={styles.sectionTitle}>Similar Species</Text><Text style={styles.descriptionText}>{previewBird.similar_species}</Text></View>
                  ) : null}
                  {previewBird.distribution ? (
                    <View style={styles.detailBlock}><Text style={styles.sectionTitle}>Distribution</Text><Text style={styles.descriptionText}>{previewBird.distribution}</Text></View>
                  ) : null}
                  {previewBird.note ? (
                    <View style={styles.noteBlock}><Text style={[styles.sectionTitle, { color: '#B45309' }]}>Field Notes</Text><Text style={styles.descriptionText}>{previewBird.note}</Text></View>
                  ) : null}
                </ScrollView>

                {/* Sticky Footer Button */}
                <View style={styles.fixedFooter}>
                  <TouchableOpacity style={styles.selectBtn} onPress={() => { setIsModalVisible(false); navigation.navigate('AddDetails', { bird: previewBird }); }}>
                    <Text style={styles.selectBtnText}>Log this Species</Text>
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
  container: { flex: 1, backgroundColor: '#F9FAFB', paddingTop: StatusBar.currentHeight || 0 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 20, backgroundColor: '#fff', elevation: 2 },
  title: { fontSize: 18, fontWeight: 'bold', color: '#111827' },
  stepText: { fontSize: 12, color: '#387C44', marginTop: 2, fontWeight: '600' },
  searchContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', margin: 20, marginBottom: 15, paddingHorizontal: 15, borderRadius: 12, height: 50, borderWidth: 1, borderColor: '#E5E7EB' },
  input: { flex: 1, marginLeft: 10, fontSize: 16, color: '#000' },
  
  unknownBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFBEB', padding: 15, borderRadius: 12, borderWidth: 1, borderColor: '#FDE68A', borderStyle: 'dashed' },
  unknownIconBox: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#FEF3C7', justifyContent: 'center', alignItems: 'center' },
  unknownTitle: { fontSize: 15, fontWeight: 'bold', color: '#92400E' },
  unknownSub: { fontSize: 12, color: '#B45309' },

  card: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', padding: 12, borderRadius: 12, marginBottom: 12, elevation: 1 },
  birdImage: { width: 50, height: 50, borderRadius: 25, backgroundColor: '#F3F4F6' },
  textContainer: { flex: 1, marginLeft: 15 },
  commonName: { fontSize: 16, fontWeight: '600', color: '#111827' },
  bengaliName: { fontSize: 14, color: '#6B7280' },
  infoButton: { padding: 8, backgroundColor: '#F0FDF4', borderRadius: 20 },

  // Modal Styles
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#fff', borderTopLeftRadius: 30, borderTopRightRadius: 30, padding: MODAL_PADDING, paddingTop: 12, height: SCREEN_HEIGHT * 0.88 },
  modalDragHandle: { width: 40, height: 5, backgroundColor: '#E5E7EB', borderRadius: 3, alignSelf: 'center', marginBottom: 15 },
  closeBtn: { position: 'absolute', top: 15, right: 20, zIndex: 10 },
  
  // Modal Image Gallery
  imageGalleryContainer: { width: IMAGE_WIDTH, height: 240, marginBottom: 16, borderRadius: 20, overflow: 'hidden', backgroundColor: '#000', position: 'relative' },
  imageSlide: { width: IMAGE_WIDTH, height: 240, justifyContent: 'center', alignItems: 'center' },
  previewImage: { width: '100%', height: '100%' },
  
  genderBadge: { position: 'absolute', bottom: 10, right: 10, backgroundColor: 'rgba(0,0,0,0.7)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  genderBadgeText: { color: '#fff', fontWeight: 'bold', fontSize: 10 },
  
  paginationContainer: { position: 'absolute', bottom: 10, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.4)', marginHorizontal: 4 },
  activeDot: { backgroundColor: '#fff', width: 8, height: 8, borderRadius: 4 },

  previewCommonName: { fontSize: 24, fontWeight: 'bold', color: '#111827' },
  previewBengaliName: { fontSize: 18, color: '#387C44', fontWeight: '600', marginTop: 2 },
  previewSciName: { fontSize: 14, color: '#6B7280', fontStyle: 'italic', marginBottom: 12 },
  chipRow: { flexDirection: 'row', marginBottom: 15 },
  chip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, marginRight: 8 },
  chipText: { fontSize: 11, fontWeight: 'bold' },
  divider: { height: 1, backgroundColor: '#F3F4F6', marginVertical: 15 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', backgroundColor: '#F9FAFB', borderRadius: 15, padding: 12, marginBottom: 20 },
  statBox: { width: '50%', marginBottom: 12 },
  statLabel: { fontSize: 11, color: '#6B7280', marginBottom: 2 },
  statValue: { fontSize: 13, fontWeight: 'bold', color: '#1F2937' },
  sectionTitle: { fontSize: 17, fontWeight: 'bold', color: '#111827', marginBottom: 8 },
  descriptionText: { fontSize: 14, color: '#4B5563', lineHeight: 22, marginBottom: 15 },
  detailBlock: { marginBottom: 10 },
  noteBlock: { backgroundColor: '#FFFBEB', padding: 15, borderRadius: 12, borderWidth: 1, borderColor: '#FEF3C7' },
  fixedFooter: { paddingTop: 15, borderTopWidth: 1, borderTopColor: '#F3F4F6' },
  selectBtn: { backgroundColor: '#387C44', borderRadius: 15, height: 58, alignItems: 'center', justifyContent: 'center' },
  selectBtnText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
});

export default SelectSpeciesScreen;