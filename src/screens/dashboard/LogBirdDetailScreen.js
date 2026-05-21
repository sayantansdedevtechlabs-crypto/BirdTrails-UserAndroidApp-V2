import React, { useState } from 'react';
import { 
  View, Text, StyleSheet, Image, ScrollView, StatusBar, TouchableOpacity, 
  Linking, Platform, TextInput, KeyboardAvoidingView, Alert, ActivityIndicator 
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { WebView } from 'react-native-webview';

// Database Client
import { supabase } from '../../config/supabaseClient'; // Adjust path if needed

const LogBirdDetailScreen = ({ route, navigation }) => {
  const { log } = route.params;
  
  // ➤ Check Modes
  const isCensus = log.type === 'point_count' || log.type === 'total_count' || log.type === 'census';
  const isTotalCount = log.type === 'total_count';

  // Helper to parse JSON data safely
  const getParsedData = (jsonString) => {
    if (!jsonString) return [];
    try { return JSON.parse(jsonString); } catch (e) { return []; }
  };

  // ➤ RETRIEVE & INITIALIZE EDITABLE STATE
  const rawCensusList = isCensus ? (log.censusData || log.census_data || log.bird_data || []) : [];
  
  const [editableCensus, setEditableCensus] = useState(
    rawCensusList.map(item => {
      const birdName = item.name || item.species || item.common_name || '';
      return {
        ...item,
        name: birdName, // Standardize the name key locally
        // Flag it as editable if the original name contains "unknown"
        isUnknown: birdName.toLowerCase().includes('unknown')
      };
    })
  );

  const [additionalNotes, setAdditionalNotes] = useState(log.notes || '');
  const [hasChanges, setHasChanges] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Extract Route Path from notes (if Total Count)
  let routePath = [];
  if (isTotalCount && log.notes) {
      const match = log.notes.match(/\[.*\]/);
      if (match) routePath = getParsedData(match[0]);
  }

  // ➤ Coordinates Logic
  let lat = 0, lon = 0;
  let hasLocation = false;

  if (log.lat && log.lng) {
      lat = log.lat;
      lon = log.lng;
      hasLocation = true;
  } else if (log.latitude && log.longitude) {
      lat = log.latitude;
      lon = log.longitude;
      hasLocation = true;
  } else if (isCensus && editableCensus.length > 0 && editableCensus[0].location) {
      lat = editableCensus[0].location.lat || editableCensus[0].location.latitude;
      lon = editableCensus[0].location.lon || editableCensus[0].location.longitude;
      hasLocation = true;
  }

  const openMapsApp = () => {
    const scheme = Platform.select({ ios: 'maps:0,0?q=', android: 'geo:0,0?q=' });
    const latLng = `${lat},${lon}`;
    const label = isCensus ? 'Census Location' : 'Bird Sighting';
    const url = Platform.select({
      ios: `${scheme}${label}@${latLng}`,
      android: `${scheme}${latLng}(${label})`
    });
    Linking.openURL(url);
  };

  const routeCoordsJS = JSON.stringify(routePath.map(p => [p.latitude || p.lat, p.longitude || p.lon]));
  const pinLabel = (isCensus ? log.locationName : log.birdName)?.replace(/'/g, "\\'") || 'Sighting';

  // ➤ Smart Map HTML 
  const mapHTML = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
      <link rel="stylesheet" href="https://unpkg.com/leaflet@1.7.1/dist/leaflet.css" />
      <script src="https://unpkg.com/leaflet@1.7.1/dist/leaflet.js"></script>
      <style> 
        html, body { margin: 0; padding: 0; height: 100%; width: 100%; background-color: #E5E7EB; } 
        #map { position: absolute; top: 0; bottom: 0; left: 0; right: 0; } 
        .leaflet-popup-content-wrapper { border-radius: 8px; font-family: sans-serif; }
        .leaflet-popup-content { margin: 8px 12px; font-weight: bold; color: #111827; font-size: 14px; text-align: center; }
      </style>
    </head>
    <body>
      <div id="map"></div>
      <script>
        var map = L.map('map', { zoomControl: true }).setView([${lat}, ${lon}], 15);
        L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', { 
            maxZoom: 19, attribution: '&copy; CartoDB'
        }).addTo(map);

        var route = ${routeCoordsJS};
        if (route.length > 1) {
            var polyline = L.polyline(route, {color: '#387C44', weight: 4}).addTo(map);
            map.fitBounds(polyline.getBounds());
            L.circleMarker(route[0], {color: '#059669', radius: 6}).addTo(map).bindPopup("Start").openPopup();
            L.circleMarker(route[route.length-1], {color: '#DC2626', radius: 6}).addTo(map).bindPopup("End");
        } else {
            var icon = L.icon({
                iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
                shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
                iconSize: [25, 41], iconAnchor: [12, 41], popupAnchor: [1, -34]
            });
            var marker = L.marker([${lat}, ${lon}], {icon: icon}).addTo(map);
            marker.bindPopup("${pinLabel}").openPopup();
        }
      </script>
    </body>
    </html>
  `;

  // ➤ Image Resolver
  const getImageSource = () => {
    let img = log.birdImage || log.image_uri || log.image_url;
    if (!img) return require('../../assets/placeholder_bird.png');
    try {
      if (typeof img === 'string' && img.includes('uri')) img = JSON.parse(img);
      if (typeof img === 'number') return img;
      if (typeof img === 'object' && img !== null) {
        if (typeof img.uri === 'number') return img.uri; 
        if (typeof img.uri === 'string') return img; 
      }
      if (typeof img === 'string' && img.startsWith('http')) return { uri: img };
      return require('../../assets/placeholder_bird.png');
    } catch (e) {
      return require('../../assets/placeholder_bird.png');
    }
  };

  // --- EDIT HANDLERS ---
  const handleSpeciesRename = (text, index) => {
    const updatedList = [...editableCensus];
    // Update the internal name value securely without locking the input yet
    updatedList[index].name = text; 
    setEditableCensus(updatedList);
    setHasChanges(true);
  };

  const handleNotesChange = (text) => {
    setAdditionalNotes(text);
    setHasChanges(true);
  };

  const saveUpdates = async () => {
    if (!log.id) {
       Alert.alert("Error", "Missing observation ID. Is this log synced to the cloud?");
       return;
    }

    setIsSaving(true);
    try {
      // 1. Clean the 'isUnknown' flag before saving back to the DB and populate all name keys
      const cleanData = editableCensus.map(item => {
        const { isUnknown, ...rest } = item;
        rest.species = item.name;
        rest.common_name = item.name;
        return rest;
      });

      // 2. Update Supabase and actively request the returned data to verify success
      const { data, error } = await supabase
         .from('observations')
         .update({ 
             census_data: cleanData, 
             notes: additionalNotes 
         })
         .eq('id', log.id)
         .select(); // <--- This forces Supabase to return the modified row

      if (error) throw error;

      if (!data || data.length === 0) {
         Alert.alert("Sync Issue", "Could not find this record in the online database. Please ensure the log is synced first.");
         setIsSaving(false);
         return;
      }

      Alert.alert("Success", "Post-observation updates saved securely!");
      
      // 3. Visually lock the inputs that are no longer "unknown"
      const lockedList = editableCensus.map(item => ({
          ...item,
          isUnknown: item.name.toLowerCase().includes('unknown') || item.name.trim() === ''
      }));
      setEditableCensus(lockedList);
      setHasChanges(false);

      // 4. Force inject the new data into the current screen's route params 
      // so if the user scrolls around, it doesn't revert to the old data
      navigation.setParams({
         log: {
           ...log,
           census_data: cleanData,
           notes: additionalNotes
         }
      });

    } catch (error) {
      console.error(error);
      Alert.alert("Error", "Could not save updates. Please check your connection.");
    } finally {
      setIsSaving(false);
    }
  };

  const DetailRow = ({ icon, label, value }) => (
    <View style={styles.detailRow}>
      <View style={styles.detailIconBox}>
        <MaterialCommunityIcons name={icon} size={20} color="#374151" />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.detailLabel}>{label}</Text>
        <Text style={styles.detailValue}>{value || 'Not recorded'}</Text>
      </View>
    </View>
  );

  return (
    <KeyboardAvoidingView 
      style={styles.container} 
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar barStyle="dark-content" backgroundColor="#F3F4F6" />
      
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <MaterialCommunityIcons name="arrow-left" size={24} color="#1F2937" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Log Details</Text>
        <View style={{ width: 40 }} /> 
      </View>

      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: hasChanges ? 120 : 50 }]} showsVerticalScrollIndicator={false}>
        
        {/* Hero Section */}
        <View style={[styles.heroCard, isCensus && styles.censusHero]}>
          {isCensus ? (
             <View style={styles.censusIconCircle}>
                <MaterialCommunityIcons name="clipboard-list-outline" size={48} color="#fff" />
             </View>
          ) : (
             <Image source={getImageSource()} style={styles.heroImage} resizeMode="cover" />
          )}
          
          <View style={styles.heroContent}>
            <Text style={[styles.heroTitle, isCensus && { color: '#fff' }]}>
                {isCensus ? (log.locationName || log.location_name || 'Census Event') : log.birdName || log.bird_name}
            </Text>
            <Text style={[styles.heroSubtitle, isCensus && { color: '#E0E7FF' }]}>
                {isCensus ? `Mode: ${(log.type || 'Observation').replace('_', ' ')}` : log.birdSci}
            </Text>
            <View style={[styles.badge, (log.isSynced || log.is_verified || log.status === 'completed') ? styles.badgeSynced : styles.badgePending]}>
                <MaterialCommunityIcons name={(log.isSynced || log.is_verified || log.status === 'completed') ? "check-circle" : "clock-outline"} size={14} color={(log.isSynced || log.is_verified || log.status === 'completed') ? "#065F46" : "#92400E"} />
                <Text style={[styles.badgeText, (log.isSynced || log.is_verified || log.status === 'completed') ? styles.textSynced : styles.textPending]}>
                    {(log.isSynced || log.is_verified || log.status === 'completed') ? 'Synced to Database' : 'Pending Upload'}
                </Text>
            </View>
          </View>
        </View>

        {/* Details / Species Table Section */}
        {isCensus ? (
            <View style={styles.sectionCard}>
                <Text style={styles.sectionHeader}>Session Data</Text>
                
                <View style={styles.tableHeader}>
                    <Text style={[styles.colText, { flex: 1 }]}>Species Logged</Text>
                    <Text style={[styles.colText, { width: 50, textAlign: 'center' }]}>Qty</Text>
                </View>
                
                {editableCensus.map((item, index) => {
                    return (
                      <View key={`bird-${index}`} style={styles.tableRow}>
                          <View style={{flex: 1, paddingRight: 15}}>
                            {/* If it started as unknown, keep it as an input field so it doesn't vanish while typing */}
                            {item.isUnknown ? (
                               <View style={styles.editInputContainer}>
                                  <MaterialCommunityIcons name="pencil" size={14} color="#3B82F6" style={{ marginRight: 6 }}/>
                                  <TextInput 
                                     style={styles.editInput}
                                     value={item.name}
                                     onChangeText={(text) => handleSpeciesRename(text, index)}
                                     placeholder="Identify species..."
                                     placeholderTextColor="#9CA3AF"
                                     autoCapitalize="words"
                                  />
                               </View>
                            ) : (
                               <Text style={styles.rowBirdName}>{item.name}</Text>
                            )}
                          </View>
                          <View style={styles.countBadge}>
                              <Text style={styles.countText}>{item.count}</Text>
                          </View>
                      </View>
                    )
                })}
            </View>
        ) : (
            <View style={styles.sectionCard}>
                <Text style={styles.sectionHeader}>Observation Details</Text>
                <DetailRow icon="counter" label="Count" value={`${log.count} Observed`} />
                <View style={styles.divider} />
                <DetailRow icon="flower" label="Nearby Plants" value={log.flora} />
                <View style={styles.divider} />
                <DetailRow icon="water" label="Water Habitat Description" value={log.waterBody || log.water_body} />
            </View>
        )}

        {/* ADDITIONAL FIELD NOTES SECTION */}
        <View style={styles.sectionCard}>
            <Text style={styles.sectionHeader}>Field Notes</Text>
            <TextInput 
               style={styles.notesInput}
               multiline
               rows={4}
               placeholder="Tap to add post-observation analysis or notes..."
               placeholderTextColor="#9CA3AF"
               value={additionalNotes}
               onChangeText={handleNotesChange}
            />
        </View>

        {/* Location Map */}
        <View style={styles.sectionCard}>
            <View style={styles.mapHeaderRow}>
                <Text style={styles.sectionHeader}>
                    {routePath.length > 0 ? "Transect Route" : "Sighting Location"}
                </Text>
                {hasLocation && (
                    <TouchableOpacity onPress={openMapsApp} style={styles.openMapBtn}>
                        <Text style={styles.openMapText}>Open in Maps</Text>
                        <MaterialCommunityIcons name="open-in-new" size={14} color="#387C44" />
                    </TouchableOpacity>
                )}
            </View>

            <View style={styles.mapContainer}>
                {hasLocation ? (
                    <WebView
                        originWhitelist={['*']}
                        source={{ html: mapHTML, baseUrl: 'https://google.com' }}
                        style={styles.map}
                        nestedScrollEnabled={true} 
                        javaScriptEnabled={true}
                        domStorageEnabled={true}
                        mixedContentMode="always" 
                    />
                ) : (
                    <View style={styles.noGpsBox}>
                        <MaterialCommunityIcons name="map-marker-off" size={32} color="#9CA3AF" />
                        <Text style={styles.noGpsText}>No GPS data available</Text>
                    </View>
                )}
            </View>
            
            {hasLocation && !routePath.length && (
                <View style={styles.coordRowBottom}>
                    <MaterialCommunityIcons name="crosshairs-gps" size={16} color="#387C44" />
                    <Text style={styles.coordValue}>
                        {lat.toFixed(5)}, {lon.toFixed(5)}
                    </Text>
                </View>
            )}
        </View>

      </ScrollView>

      {/* STICKY SAVE BUTTON */}
      {hasChanges && (
        <View style={styles.stickyFooter}>
           <TouchableOpacity style={styles.saveBtn} onPress={saveUpdates} disabled={isSaving}>
              {isSaving ? (
                 <ActivityIndicator color="#fff" />
              ) : (
                 <>
                   <MaterialCommunityIcons name="cloud-upload" size={20} color="#fff" style={{ marginRight: 8 }}/>
                   <Text style={styles.saveBtnText}>Save Updates</Text>
                 </>
              )}
           </TouchableOpacity>
        </View>
      )}

    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F3F4F6', paddingTop: Platform.OS === 'android' ? 20 : 0 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 15, backgroundColor: '#fff', elevation: 2, zIndex: 10 },
  headerTitle: { fontSize: 18, fontWeight: 'bold', color: '#111827' },
  backBtn: { padding: 4 },
  content: { padding: 20 },
  
  heroCard: { backgroundColor: '#fff', borderRadius: 16, overflow: 'hidden', marginBottom: 20, elevation: 2 },
  censusHero: { backgroundColor: '#387C44' },
  heroImage: { width: '100%', height: 180, backgroundColor: '#E5E7EB' },
  censusIconCircle: { width: '100%', height: 120, justifyContent: 'center', alignItems: 'center', backgroundColor: '#2E6637' },
  heroContent: { padding: 20 },
  heroTitle: { fontSize: 22, fontWeight: 'bold', color: '#111827', textTransform: 'capitalize' },
  heroSubtitle: { fontSize: 14, color: '#6B7280', marginTop: 4, fontStyle: 'italic', textTransform: 'capitalize' },
  badge: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', marginTop: 12, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 20, gap: 6 },
  badgeSynced: { backgroundColor: '#D1FAE5' },
  badgePending: { backgroundColor: '#FEF3C7' },
  badgeText: { fontSize: 12, fontWeight: 'bold' },
  textSynced: { color: '#065F46' },
  textPending: { color: '#92400E' },
  
  sectionCard: { backgroundColor: '#fff', borderRadius: 16, padding: 20, marginBottom: 20, elevation: 1 },
  sectionHeader: { fontSize: 16, fontWeight: 'bold', color: '#374151', marginBottom: 15 },
  detailRow: { flexDirection: 'row', alignItems: 'flex-start', marginVertical: 8 },
  detailIconBox: { width: 32, alignItems: 'center', marginRight: 12, paddingTop: 2 },
  detailLabel: { fontSize: 12, color: '#6B7280', marginBottom: 2 },
  detailValue: { fontSize: 15, color: '#111827', fontWeight: '500' },
  divider: { height: 1, backgroundColor: '#F3F4F6', marginVertical: 8, marginLeft: 44 },
  
  tableHeader: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: '#E5E7EB', paddingBottom: 8, marginBottom: 8, marginTop: 10 },
  colText: { fontSize: 12, color: '#6B7280', fontWeight: 'bold', textTransform: 'uppercase' },
  tableRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F9FAFB' },
  rowBirdName: { fontSize: 15, color: '#111827', fontWeight: '600' },
  countBadge: { backgroundColor: '#F0FDF4', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, borderWidth: 1, borderColor: '#DCFCE7' },
  countText: { color: '#166534', fontWeight: 'bold' },

  editInputContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#EFF6FF', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4, borderWidth: 1, borderColor: '#BFDBFE' },
  editInput: { flex: 1, fontSize: 15, color: '#1E3A8A', fontWeight: '600', padding: 4, margin: 0 },
  notesInput: { backgroundColor: '#F9FAFB', borderRadius: 12, padding: 15, fontSize: 15, color: '#374151', minHeight: 100, textAlignVertical: 'top', borderWidth: 1, borderColor: '#E5E7EB' },

  mapHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 },
  openMapBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#F0FDF4', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  openMapText: { fontSize: 12, fontWeight: '600', color: '#166534' },
  mapContainer: { height: 300, borderRadius: 12, overflow: 'hidden', marginBottom: 10, backgroundColor: '#E5E7EB' },
  map: { flex: 1 },
  noGpsBox: { flex: 1, backgroundColor: '#F3F4F6', justifyContent: 'center', alignItems: 'center' },
  noGpsText: { color: '#9CA3AF', marginTop: 10, fontSize: 14 },
  coordRowBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', marginTop: 5 },
  coordValue: { fontSize: 14, color: '#387C44', fontWeight: '600', marginLeft: 6 },

  stickyFooter: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: '#fff', padding: 20, borderTopWidth: 1, borderTopColor: '#E5E7EB', elevation: 15, shadowColor: '#000', shadowOffset: { width: 0, height: -4 }, shadowOpacity: 0.05, shadowRadius: 8 },
  saveBtn: { backgroundColor: '#1D4ED8', borderRadius: 30, height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', elevation: 2 },
  saveBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' }
});

export default LogBirdDetailScreen;