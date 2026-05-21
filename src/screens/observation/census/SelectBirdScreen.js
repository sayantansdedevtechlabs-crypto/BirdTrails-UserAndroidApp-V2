import React, { useState, useEffect } from 'react';
import { 
  View, Text, StyleSheet, TextInput, FlatList, TouchableOpacity, Image, ActivityIndicator, Keyboard, Alert 
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import Geolocation from '@react-native-community/geolocation';
import { BIRD_DATA } from '../../../data/birdData';
import { supabase } from '../../../config/supabaseClient'; 

const CensusSelectBirdScreen = ({ route, navigation }) => {
  const { onSelect } = route.params; 
  const [search, setSearch] = useState('');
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
          const localNames = new Set(BIRD_DATA.map(b => b.common_name?.toLowerCase().trim()));

          const newBirds = onlineBirds
            .filter(b => !localNames.has(b.common_name?.toLowerCase().trim()))
            .map(b => ({
              id: b.id,
              common_name: b.common_name,
              scientific_name: b.scientific_name,
              image: b.image_url ? { uri: b.image_url } : require('../../../assets/placeholder_bird.png') 
            }));

          if (newBirds.length > 0) {
            setMasterBirdList(prev => [...prev, ...newBirds]);
          }
        }
      } catch (err) {
        console.log("Offline mode active. Could not fetch online birds:", err.message);
      } finally {
        setIsFetchingOnline(false);
      }
    };

    fetchAndMergeOnlineBirds();
  }, []);

  const filtered = masterBirdList.filter(b => 
    b.common_name?.toLowerCase().includes(search.toLowerCase()) ||
    b.scientific_name?.toLowerCase().includes(search.toLowerCase()) 
  );

  const handleConfirm = () => {
    if (!selectedBird) return;

    setIsLocating(true);

    Geolocation.getCurrentPosition(
      (pos) => {
        const loc = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        console.log("Captured Sighting Location:", loc);
        
        onSelect(selectedBird, count, loc);
        
        setIsLocating(false);
        navigation.goBack();
      },
      (err) => {
        console.log("GPS Error:", err);
        setIsLocating(false);
        Alert.alert("GPS Error", "Could not fetch location. Check permissions or signal.");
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
      image: { uri: 'https://ui-avatars.com/api/?name=?&background=F3F4F6&color=9CA3AF&size=100' }
    };
    setSelectedBird(customBird);
    Keyboard.dismiss();
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
            <MaterialCommunityIcons name="close" size={24} color="#000" />
        </TouchableOpacity>
        <Text style={styles.title}>Log Sighting</Text>
        <View style={{ width: 24 }} /> 
      </View>

      <View style={styles.searchBox}>
        <MaterialCommunityIcons name="magnify" size={20} color="#666" />
        <TextInput 
            style={styles.input} 
            placeholder="Search species..." 
            value={search}
            onChangeText={setSearch}
            autoFocus={false}
        />
        {isFetchingOnline && <ActivityIndicator size="small" color="#3730A3" />}
      </View>

      {/* ➤ RAPID ADD CUSTOM BIRD BUTTON (Shows only when typing) */}
      {search.trim().length > 0 && (
        <TouchableOpacity 
          style={[
            styles.customAddCard, 
            selectedBird?.isCustom && selectedBird?.common_name === search.trim() && styles.selectedItem
          ]} 
          onPress={handleSelectCustomBird}
        >
          <View style={styles.customIconBox}>
            <MaterialCommunityIcons name="pencil-plus" size={24} color="#D97706" />
          </View>
          <View style={{ flex: 1, marginLeft: 15 }}>
            <Text style={styles.customAddTitle}>Quick Add "{search.trim()}"</Text>
            <Text style={styles.customAddSub}>Log as unlisted species</Text>
          </View>
          {selectedBird?.isCustom && selectedBird?.common_name === search.trim() && (
              <MaterialCommunityIcons name="check-circle" size={24} color="#3730A3" style={{marginLeft: 'auto'}}/>
          )}
        </TouchableOpacity>
      )}

      <FlatList 
        data={filtered}
        keyExtractor={(item, index) => `${item?.id || 'bird'}-${index}`}
        keyboardShouldPersistTaps="always"
        renderItem={({ item }) => (
            <TouchableOpacity 
                style={[styles.item, selectedBird?.id === item.id && styles.selectedItem]}
                onPress={() => {
                    setSelectedBird(item);
                    Keyboard.dismiss();
                }}
            >
                <Image source={item.image || require('../../../assets/placeholder_bird.png')} style={styles.thumb} />
                <View style={{ flex: 1 }}>
                    <Text style={styles.name}>{item.common_name}</Text>
                    <Text style={styles.sci}>{item.scientific_name}</Text>
                </View>
                {selectedBird?.id === item.id && (
                    <MaterialCommunityIcons name="check-circle" size={24} color="#3730A3" style={{marginLeft: 'auto'}}/>
                )}
            </TouchableOpacity>
        )}
      />

      {selectedBird && (
          <View style={styles.footer}>
              <Text style={styles.footerLabel}>Count for {selectedBird.common_name}:</Text>
              <View style={styles.counter}>
                  <TouchableOpacity onPress={() => setCount(prev => Math.max(1, parseInt(prev)-1).toString())}>
                      <MaterialCommunityIcons name="minus-circle-outline" size={36} color="#3730A3" />
                  </TouchableOpacity>
                  <TextInput 
                      style={styles.countInput} 
                      value={count} 
                      onChangeText={setCount} 
                      keyboardType="numeric" 
                      selectTextOnFocus
                  />
                  <TouchableOpacity onPress={() => setCount(prev => (parseInt(prev)+1).toString())}>
                      <MaterialCommunityIcons name="plus-circle-outline" size={36} color="#3730A3" />
                  </TouchableOpacity>
              </View>
              
              <TouchableOpacity 
                style={[styles.addBtn, isLocating && styles.addBtnDisabled]} 
                onPress={handleConfirm}
                disabled={isLocating}
              >
                  {isLocating ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={styles.addBtnText}>ADD ENTRY & CAPTURE GPS</Text>
                  )}
              </TouchableOpacity>
          </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  header: { flexDirection: 'row', justifyContent: 'space-between', padding: 15, borderBottomWidth: 1, borderColor: '#eee', marginTop: 30 },
  title: { fontSize: 18, fontWeight: 'bold' },
  searchBox: { flexDirection: 'row', backgroundColor: '#F3F4F6', margin: 15, padding: 10, borderRadius: 10, alignItems: 'center' },
  input: { marginLeft: 10, flex: 1, fontSize: 16 },
  
  // ➤ Custom Bird Rapid-Add Styles
  customAddCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FEF3C7', marginHorizontal: 15, marginBottom: 10, padding: 12, borderRadius: 10, borderWidth: 1, borderColor: '#FDE68A', borderStyle: 'dashed' },
  customIconBox: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#FDE68A', justifyContent: 'center', alignItems: 'center' },
  customAddTitle: { fontSize: 16, fontWeight: 'bold', color: '#92400E' },
  customAddSub: { fontSize: 12, color: '#B45309', marginTop: 2 },

  item: { flexDirection: 'row', padding: 15, alignItems: 'center', borderBottomWidth: 1, borderColor: '#f0f0f0' },
  selectedItem: { backgroundColor: '#E0E7FF' },
  thumb: { width: 40, height: 40, borderRadius: 20, marginRight: 15, backgroundColor: '#eee' },
  name: { fontSize: 16, fontWeight: '600' },
  sci: { fontSize: 12, color: '#666', fontStyle: 'italic' },
  footer: { padding: 20, borderTopWidth: 1, borderColor: '#eee', backgroundColor: '#fff', elevation: 10, shadowColor: '#000', shadowOffset: { width: 0, height: -3 }, shadowOpacity: 0.1, shadowRadius: 5 },
  footerLabel: { fontSize: 14, color: '#666', marginBottom: 15, textAlign: 'center', fontWeight: '500' },
  counter: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginBottom: 20, gap: 30 },
  countInput: { fontSize: 28, fontWeight: 'bold', textAlign: 'center', minWidth: 60, borderBottomWidth: 2, borderColor: '#3730A3', paddingBottom: 5, color: '#111827' },
  addBtn: { backgroundColor: '#3730A3', padding: 15, borderRadius: 10, alignItems: 'center', height: 55, justifyContent: 'center' },
  addBtnDisabled: { backgroundColor: '#9CA3AF' },
  addBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 16 }
});

export default CensusSelectBirdScreen;