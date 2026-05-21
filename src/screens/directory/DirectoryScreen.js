import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  TextInput, 
  FlatList, 
  Image, 
  TouchableOpacity, 
  StatusBar, 
  Dimensions,
  Platform,
  ActivityIndicator,
  Alert
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { BIRD_DATA as LOCAL_DATA } from '/Users/sayantan_banerjee/Documents/EKW-Bird_Trail_App/BOTH/BirdTrailsApp/src/data/birdData.js'; 
import { supabase } from '../../config/supabaseClient'; 

const { width } = Dimensions.get('window');
const FILTERS = ['All', 'Resident', 'Migrant', 'Threatened'];

const DirectoryScreen = ({ navigation }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('All');
  const [isGridView, setIsGridView] = useState(false); 
  
  // Data Source State
  const [isOnlineMode, setIsOnlineMode] = useState(false);
  const [remoteBirds, setRemoteBirds] = useState([]);
  const [loading, setLoading] = useState(false);

  // Fetch Live Data
  const fetchRemoteBirds = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('birds')
        .select('*')
        .order('common_name', { ascending: true });

      if (error) throw error;

      if (data) {
        setRemoteBirds(data);
        setIsOnlineMode(true);
      }
    } catch (error) {
      Alert.alert("Connection Error", "Could not fetch live data. Switching to offline.");
      setIsOnlineMode(false);
    } finally {
      setLoading(false);
    }
  };

  const toggleDataSource = () => {
    if (isOnlineMode) {
      setIsOnlineMode(false);
    } else {
      fetchRemoteBirds();
    }
  };

  const currentData = isOnlineMode ? remoteBirds : LOCAL_DATA;

  // Filter Logic
  const filteredBirds = currentData.filter(bird => {
    const name = bird.common_name || bird.name || '';
    const benName = bird.bengali_name || bird.bengaliName || '';
    const status = bird.status || '';

    const matchesSearch = name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          benName.includes(searchQuery);
    
    const matchesFilter = activeFilter === 'All' || status.includes(activeFilter);

    return matchesSearch && matchesFilter;
  });

  // --- HEADER COMPONENT ---
  const renderHeader = () => (
    <View style={styles.headerContent}>
      <View style={styles.navBar}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
             <MaterialCommunityIcons name="arrow-left" size={24} color="#1F2937" />
        </TouchableOpacity>
        <View>
            <Text style={styles.headerTitle}>Bird Directory</Text>
            <View style={[styles.modeBadge, isOnlineMode ? styles.bgGreen : styles.bgGrey]}>
                <Text style={styles.modeText}>
                    {isOnlineMode ? '● LIVE DATABASE' : '● OFFLINE MODE'}
                </Text>
            </View>
        </View>
        <TouchableOpacity onPress={toggleDataSource} style={styles.cloudBtn}>
             {loading ? (
                <ActivityIndicator size="small" color="#3730A3" />
             ) : (
                <MaterialCommunityIcons 
                    name={isOnlineMode ? "cloud-check" : "cloud-off-outline"} 
                    size={26} 
                    color={isOnlineMode ? "#3730A3" : "#6B7280"} 
                />
             )}
        </TouchableOpacity>
      </View>

      <View style={styles.searchSection}>
        <View style={styles.searchContainer}>
          <MaterialCommunityIcons name="magnify" size={24} color="#9CA3AF" style={styles.searchIcon} />
          {/* ➤ FIXED: TextInput now maintains focus because Header isn't remounting */}
          <TextInput
            style={styles.searchInput}
            placeholder="Search birds..."
            value={searchQuery}
            onChangeText={setSearchQuery}
            autoCapitalize="none"
            autoCorrect={false}
          />
        </View>
      </View>

      <View style={styles.filterSection}>
        <FlatList
          horizontal 
          data={FILTERS} 
          showsHorizontalScrollIndicator={false}
          keyExtractor={item => item} 
          contentContainerStyle={{ paddingHorizontal: 20 }}
          renderItem={({ item }) => (
            <TouchableOpacity 
              style={[styles.filterChip, activeFilter === item && styles.activeFilterChip]}
              onPress={() => setActiveFilter(item)}
            >
              <Text style={[styles.filterText, activeFilter === item && styles.activeFilterText]}>{item}</Text>
            </TouchableOpacity>
          )}
        />
      </View>

      <View style={styles.resultHeader}>
        <Text style={styles.resultCount}>{filteredBirds.length} species found</Text>
        <TouchableOpacity style={styles.viewToggle} onPress={() => setIsGridView(!isGridView)}>
          <MaterialCommunityIcons name={isGridView ? "view-list" : "view-grid"} size={24} color="#387C44" />
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderBirdCard = ({ item }) => {
    let imageSource;
    if (item.image_url) {
       imageSource = { uri: item.image_url };
    } else if (item.thumbnail) {
       imageSource = item.thumbnail; 
    } else if (item.image) {
       imageSource = item.image; 
    } else {
       imageSource = { uri: 'https://via.placeholder.com/150' };
    }

    const commonName = item.common_name || item.name;
    const bengaliName = item.bengali_name || item.bengaliName;

    return (
      <TouchableOpacity 
        style={isGridView ? styles.gridCard : styles.listCard}
        onPress={() => navigation.navigate('BirdDetail', { bird: item })}
      >
        <Image 
          source={imageSource} 
          style={isGridView ? styles.gridImage : styles.listImage} 
          resizeMode="cover"
          fadeDuration={0}
        />
        <View style={isGridView ? styles.gridContent : styles.listContent}>
            {!isGridView ? (
               <View>
                  <Text style={styles.birdName}>{commonName}</Text>
                  <Text style={styles.bengaliName}>{bengaliName}</Text>
                  <View style={styles.statusRow}>
                    <View style={[styles.statusChip, styles.statusBadge]}>
                        <Text style={styles.statusText}>{item.status}</Text>
                    </View>
                  </View>
                  <Text style={styles.description} numberOfLines={2}>{item.description}</Text>
               </View>
            ) : (
              <View>
                 <Text style={styles.birdName} numberOfLines={1}>{commonName}</Text>
                 <Text style={styles.bengaliName} numberOfLines={1}>{bengaliName}</Text>
              </View>
            )}
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent={true} />
      <FlatList
        data={filteredBirds} 
        renderItem={renderBirdCard}
        // ➤ FIX: We call renderHeader() to pass it as an Element, preventing re-mounts
        ListHeaderComponent={renderHeader()} 
        keyExtractor={item => item.id ? item.id.toString() : Math.random().toString()} 
        numColumns={isGridView ? 2 : 1}
        key={isGridView ? 'grid' : 'list'} 
        style={styles.listStyle}
        contentContainerStyle={styles.listContainerStyle}
        columnWrapperStyle={isGridView ? styles.columnWrapper : null}
        showsVerticalScrollIndicator={true}
        removeClippedSubviews={false} 
        keyboardShouldPersistTaps="handled"
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F9FAFB', paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0 },
  listStyle: { flex: 1 },
  listContainerStyle: { flexGrow: 1, paddingBottom: 150 },
  columnWrapper: { justifyContent: 'space-between', paddingHorizontal: 20 },

  headerContent: { marginBottom: 10 },
  navBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 15 },
  headerTitle: { fontSize: 20, fontWeight: 'bold', color: '#111827' },
  modeBadge: { borderRadius: 4, alignSelf: 'flex-start', paddingHorizontal: 6, paddingVertical: 2, marginTop: 2 },
  bgGreen: { backgroundColor: '#DCFCE7' },
  bgGrey: { backgroundColor: '#E5E7EB' },
  modeText: { fontSize: 10, fontWeight: 'bold', color: '#374151' },
  cloudBtn: { padding: 8, backgroundColor: '#EEF2FF', borderRadius: 20 },

  searchSection: { paddingHorizontal: 20, paddingBottom: 10 },
  searchContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 12, paddingHorizontal: 15, height: 50, borderWidth: 1, borderColor: '#E5E7EB' },
  searchIcon: { marginRight: 10 },
  searchInput: { flex: 1, fontSize: 16, color: '#111827' },
  
  filterSection: { paddingBottom: 10 },
  filterChip: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, backgroundColor: '#fff', borderWidth: 1, borderColor: '#E5E7EB', marginRight: 10 },
  activeFilterChip: { backgroundColor: '#387C44', borderColor: '#387C44' },
  filterText: { color: '#374151', fontSize: 14, fontWeight: '500' },
  activeFilterText: { color: '#fff' },
  resultHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, marginTop: 5, marginBottom: 5 },
  resultCount: { fontSize: 14, color: '#6B7280' },
  viewToggle: { padding: 4 },
  
  listCard: { flexDirection: 'row', backgroundColor: '#fff', borderRadius: 16, marginBottom: 16, padding: 12, elevation: 2, marginHorizontal: 20 },
  listImage: { width: 100, height: 100, borderRadius: 12, backgroundColor: '#E5E7EB' },
  listContent: { flex: 1, marginLeft: 15, justifyContent: 'center' },
  birdName: { fontSize: 16, fontWeight: 'bold', color: '#111827' },
  bengaliName: { fontSize: 14, color: '#387C44', fontWeight: '500', marginBottom: 2 },
  statusRow: { flexDirection: 'row', marginTop: 6, marginBottom: 6 },
  statusBadge: { backgroundColor: '#DCFCE7', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 },
  statusText: { fontSize: 11, color: '#166534', fontWeight: '600' },
  description: { fontSize: 13, color: '#4B5563', lineHeight: 18 },

  gridCard: { backgroundColor: '#fff', borderRadius: 16, marginBottom: 16, padding: 10, elevation: 2, width: (width - 50) / 2, marginHorizontal: 5 },
  gridImage: { width: '100%', height: 120, borderRadius: 12, backgroundColor: '#E5E7EB', marginBottom: 10 },
  gridContent: {},
});

export default DirectoryScreen;