import React, { useState, useEffect, useRef, useContext } from 'react';
import { 
  View, Text, StyleSheet, TouchableOpacity, Alert, FlatList, StatusBar, Platform, Vibration, TextInput, KeyboardAvoidingView, ActivityIndicator
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import Geolocation from '@react-native-community/geolocation';
import * as turf from '@turf/turf';
import { CommonActions } from '@react-navigation/native'; 

// Database & Context
import { supabase } from '/Users/sayantan_banerjee/Documents/EKW-Bird_Trail_App/BOTH/BirdTrailsApp/src/config/supabaseClient.js'; 
import { AuthContext } from '../../context/AuthContext';
import { EKW_BOUNDARY } from '/Users/sayantan_banerjee/Documents/EKW-Bird_Trail_App/BOTH/BirdTrailsApp/src/data/ekwBoundary.js';

const TotalCountMode = ({ route, navigation }) => {
  const { assignmentId } = route.params || {};
  const { userData } = useContext(AuthContext);

  const TOTAL_TIME = 1800; // 30 Minutes
  
  const [timeLeft, setTimeLeft] = useState(TOTAL_TIME);
  const [sessionBirds, setSessionBirds] = useState([]); 
  const [distanceWalked, setDistanceWalked] = useState(0);
  const [isOutside, setIsOutside] = useState(false);
  const [isSessionActive, setIsSessionActive] = useState(true);
  const [sessionName, setSessionName] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const timerRef = useRef(null);
  const watchRef = useRef(null);
  const lastPointRef = useRef(null);
  const routePathRef = useRef([]); 

  const totalCount = sessionBirds.reduce((sum, item) => sum + parseInt(item.count), 0);
  const uniqueSpecies = sessionBirds.length;
  const minutesElapsed = Math.ceil((TOTAL_TIME - timeLeft) / 60);

  useEffect(() => {
    startSession();
    return () => stopSession();
  }, []);

  const startSession = () => {
    setIsSessionActive(true);
    const polyCoords = EKW_BOUNDARY.map(p => [p.longitude, p.latitude]);
    if (polyCoords[0][0] !== polyCoords[polyCoords.length-1][0]) {
        polyCoords.push(polyCoords[0]);
    }
    const ekwPoly = turf.polygon([polyCoords]);

    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev === 60) { Vibration.vibrate(); Alert.alert("1 Minute Left", "Wrap up your transect."); }
        if (prev <= 0) { stopSession(); handleAutoSubmit(); return 0; }
        return prev - 1;
      });
    }, 1000);

    watchRef.current = Geolocation.watchPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        const currentPoint = { lat: latitude, lng: longitude };
        
        const pt = turf.point([longitude, latitude]);
        const inside = turf.booleanPointInPolygon(pt, ekwPoly);
        
        if (!isOutside && !inside) Vibration.vibrate();
        setIsOutside(!inside);

        if (inside) {
            if (!lastPointRef.current) {
                lastPointRef.current = currentPoint;
                routePathRef.current.push(currentPoint);
            } else {
                const from = turf.point([lastPointRef.current.lng, lastPointRef.current.lat]);
                const to = turf.point([longitude, latitude]);
                const distKm = turf.distance(from, to, { units: 'kilometers' });
                
                if (distKm > 0.01) { 
                    setDistanceWalked(d => d + distKm);
                    routePathRef.current.push(currentPoint);
                    lastPointRef.current = currentPoint;
                }
            }
        }
      },
      (err) => console.log("GPS Error", err),
      { enableHighAccuracy: true, distanceFilter: 5 }
    );
  };

  const stopSession = () => {
    setIsSessionActive(false);
    if (timerRef.current) clearInterval(timerRef.current);
    if (watchRef.current) Geolocation.clearWatch(watchRef.current);
  };

  const handleAddBird = (bird, count, location) => {
    if (!isSessionActive) return;
    const newEntry = {
        id: Date.now().toString(),
        species: bird.common_name,
        count: parseInt(count),
        lat: location.lat,
        lng: location.lon,
        time: new Date().toLocaleTimeString()
    };
    setSessionBirds(prev => [newEntry, ...prev]);
  };

  const saveToLog = async () => {
    setIsSubmitting(true);
    try {
      const { error: logError } = await supabase
        .from('total_count_logs')
        .insert({
          assignment_id: assignmentId || null,
          user_id: userData.id,
          walked_route: routePathRef.current,
          bird_data: sessionBirds 
        });

      if (logError) throw logError;

      if (assignmentId) {
        await supabase
          .from('survey_assignments')
          .update({ status: 'completed', completed_at: new Date().toISOString() })
          .eq('id', assignmentId);
      }

      navigation.dispatch(
          CommonActions.reset({
              index: 0,
              routes: [{ name: 'MainApp', params: { screen: 'Assignments' } }],
          })
      );
    } catch (e) {
      console.error("Save Error:", e);
      Alert.alert("Error", "Could not save transect logs.");
      setIsSubmitting(false);
    }
  };

  const handleManualSubmit = () => {
    Alert.alert("Finish Census?", "Submit transect data?", [
        { text: "Resume", style: "cancel" },
        { text: "Submit", onPress: () => { stopSession(); saveToLog(); } }
    ]);
  };

  const handleAutoSubmit = () => {
      stopSession();
      saveToLog();
      Alert.alert("Time's Up", "Session saved automatically.");
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <StatusBar barStyle="dark-content" backgroundColor="#F9FAFB" />
      
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Total Count</Text>
        <View style={[styles.badge, isOutside ? styles.badgeErr : styles.badgeOk]}>
            <MaterialCommunityIcons name={isOutside ? "alert-circle" : "map-marker-path"} size={14} color="#fff" />
            <Text style={styles.badgeText}>{isOutside ? "Outside Boundary" : "Recording Path"}</Text>
        </View>
      </View>

      <View style={styles.timerCard}>
         <View style={styles.timerRow}>
            <MaterialCommunityIcons name="timer-sand" size={24} color="#3730A3" />
            <Text style={styles.timerText}>{Math.floor(timeLeft/60)}:{(timeLeft%60).toString().padStart(2,'0')}</Text>
         </View>
         <View style={styles.progressBar}>
            <View style={[styles.progressFill, { width: `${(timeLeft / TOTAL_TIME) * 100}%` }]} />
         </View>
         <Text style={styles.modeText}>Line Transect • 30 minutes</Text>
      </View>

      <View style={styles.nameInputContainer}>
        <MaterialCommunityIcons name="pencil-outline" size={20} color="#9CA3AF" />
        <TextInput 
          style={styles.nameInput}
          placeholder="Trail Name (Optional)..."
          placeholderTextColor="#9CA3AF"
          value={sessionName}
          onChangeText={setSessionName}
          maxLength={40}
        />
      </View>

      <TouchableOpacity 
        style={[styles.addButton, (isOutside || !isSessionActive) && styles.disabledBtn]}
        onPress={() => navigation.navigate('CensusSelectBird', { onSelect: handleAddBird })}
        disabled={!isSessionActive}
      >
        <Text style={styles.addBtnText}>Log Sighting</Text>
      </TouchableOpacity>

      <View style={styles.listContainer}>
        <Text style={styles.listHeader}>Birds Recorded ({sessionBirds.length})</Text>
        <FlatList 
            data={sessionBirds}
            keyExtractor={item => item.id}
            renderItem={({ item }) => (
                <View style={styles.listItem}>
                    <View>
                        <Text style={styles.itemName}>{item.species}</Text>
                        <Text style={styles.coordText}>{item.lat.toFixed(4)}, {item.lng.toFixed(4)}</Text>
                    </View>
                    <View style={styles.countBubble}><Text style={styles.itemCount}>{item.count}</Text></View>
                </View>
            )}
            contentContainerStyle={{ paddingBottom: 100 }}
            ListEmptyComponent={<Text style={styles.emptyText}>Waiting for sightings...</Text>}
        />
      </View>

      <View style={styles.footer}>
        <TouchableOpacity style={styles.submitBtn} onPress={handleManualSubmit}>
            <Text style={styles.submitText}>Finish & Save Route</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F9FAFB', paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0 },
  header: { padding: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  headerTitle: { fontSize: 20, fontWeight: 'bold', color: '#111827' },
  badge: { flexDirection: 'row', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, alignItems: 'center', gap: 5 },
  badgeOk: { backgroundColor: '#059669' },
  badgeErr: { backgroundColor: '#DC2626' },
  badgeText: { color: '#fff', fontSize: 12, fontWeight: 'bold' },
  timerCard: { backgroundColor: '#fff', marginHorizontal: 20, borderRadius: 16, padding: 20, alignItems: 'center', elevation: 2, marginBottom: 15 },
  timerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginBottom: 10, gap: 10 },
  timerText: { fontSize: 36, fontWeight: 'bold', color: '#3730A3' },
  progressBar: { width: '100%', height: 6, backgroundColor: '#E5E7EB', borderRadius: 3, overflow: 'hidden', marginBottom: 8 },
  progressFill: { height: '100%', backgroundColor: '#3730A3' },
  modeText: { fontSize: 12, color: '#6B7280', textAlign: 'center' },
  nameInputContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', marginHorizontal: 20, marginBottom: 15, paddingHorizontal: 15, borderRadius: 12, height: 50, borderWidth: 1, borderColor: '#E5E7EB', elevation: 1 },
  nameInput: { flex: 1, marginLeft: 10, fontSize: 15, color: '#111827' },
  addButton: { flexDirection: 'row', backgroundColor: '#3730A3', marginHorizontal: 20, padding: 16, borderRadius: 12, justifyContent: 'center', alignItems: 'center', marginBottom: 20, elevation: 3 },
  disabledBtn: { backgroundColor: '#9CA3AF', elevation: 0 },
  addBtnText: { color: '#fff', fontSize: 16, fontWeight: 'bold', marginLeft: 8 },
  statsRow: { flexDirection: 'row', justifyContent: 'space-between', marginHorizontal: 20, marginBottom: 20 },
  statItem: { backgroundColor: '#fff', flex: 1, marginHorizontal: 5, padding: 15, borderRadius: 12, alignItems: 'center', elevation: 1 },
  statVal: { fontSize: 20, fontWeight: 'bold', color: '#387C44' },
  statLabel: { fontSize: 11, color: '#6B7280', marginTop: 2 },
  listContainer: { flex: 1, backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, elevation: 10 },
  listHeader: { fontSize: 16, fontWeight: 'bold', color: '#111827', marginBottom: 15 },
  listItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  itemName: { fontSize: 16, color: '#374151', fontWeight: '500' },
  coordText: { fontSize: 11, color: '#9CA3AF', marginTop: 2, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace' },
  countBubble: { backgroundColor: '#F3F4F6', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  itemCount: { fontWeight: 'bold', color: '#1F2937' },
  emptyText: { textAlign: 'center', color: '#9CA3AF', marginTop: 20, fontStyle: 'italic' },
  footer: { position: 'absolute', bottom: 20, left: 20, right: 20 },
  submitBtn: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#E5E7EB', padding: 15, borderRadius: 30, alignItems: 'center', elevation: 5 },
  submitText: { color: '#1F2937', fontWeight: 'bold', fontSize: 16 },
});

export default TotalCountMode;