import React, { useState, useEffect, useRef, useContext } from 'react';
import { 
  View, Text, StyleSheet, TouchableOpacity, Alert, FlatList, StatusBar, Platform 
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import Geolocation from '@react-native-community/geolocation';
import * as turf from '@turf/turf';
import { ObservationContext } from '../../../context/ObservationContext';

const ActiveCensusScreen = ({ route, navigation }) => {
  // 1. Get Mode (Point vs Total)
  const { mode } = route.params || { mode: 'point_count' };
  const DURATION = mode === 'point_count' ? 600 : 1800; // 10 mins vs 30 mins (in seconds)
  const MAX_DISTANCE = 10; // 10 meters allowed movement

  // 2. State
  const [timeLeft, setTimeLeft] = useState(DURATION);
  const [isPaused, setIsPaused] = useState(false);
  const [sessionBirds, setSessionBirds] = useState([]); // Local list for this session
  const [startLocation, setStartLocation] = useState(null);
  const [currentDistance, setCurrentDistance] = useState(0);
  
  const { addObservation } = useContext(ObservationContext);
  const timerRef = useRef(null);
  const watchId = useRef(null);

  // ➤ 3. TIMER LOGIC
  useEffect(() => {
    timerRef.current = setInterval(() => {
      if (!isPaused) {
        setTimeLeft((prev) => {
          if (prev <= 1) {
            endSession("Time's up!");
            return 0;
          }
          return prev - 1;
        });
      }
    }, 1000);

    return () => clearInterval(timerRef.current);
  }, [isPaused]);

  // ➤ 4. GPS TRACKING (For Point Count Logic)
  useEffect(() => {
    // Get Start Point
    Geolocation.getCurrentPosition(
      (pos) => {
        const start = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        setStartLocation(start);
        
        // Start Watching Movement
        if (mode === 'point_count') {
          watchId.current = Geolocation.watchPosition(
            (position) => {
              const current = { lat: position.coords.latitude, lon: position.coords.longitude };
              
              // Calculate Distance (using Turf)
              const from = turf.point([start.lon, start.lat]);
              const to = turf.point([current.lon, current.lat]);
              const dist = turf.distance(from, to, { units: 'meters' });
              
              setCurrentDistance(dist);

              // ⚠️ ALERT IF MOVED TOO FAR
              if (dist > MAX_DISTANCE) {
                Alert.alert("Warning!", "You have moved more than 10m. Point Count requires you to stay stationary.");
              }
            },
            (error) => console.log(error),
            { enableHighAccuracy: true, distanceFilter: 2 }
          );
        }
      },
      (err) => console.log(err),
      { enableHighAccuracy: true }
    );

    return () => {
      if (watchId.current) Geolocation.clearWatch(watchId.current);
    };
  }, []);

  // ➤ FORMAT TIME (MM:SS)
  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  // ➤ END SESSION
  const endSession = (reason) => {
    clearInterval(timerRef.current);
    Alert.alert(
      "Session Ended",
      `${reason} \nBirds Recorded: ${sessionBirds.length}`,
      [
        { text: "Discard", style: "cancel", onPress: () => navigation.goBack() },
        { text: "Save Data", onPress: saveSessionData }
      ]
    );
  };

  // ➤ SAVE DATA (Batch Upload to Context)
  const saveSessionData = () => {
    // Save each bird entry to the main log
    sessionBirds.forEach(bird => {
        const log = {
            id: Date.now().toString() + Math.random(),
            birdId: bird.id,
            birdName: bird.common_name,
            birdSci: bird.scientific_name,
            birdImage: bird.image,
            count: bird.count || 1,
            flora: "Census Data",
            waterBody: "Census Data",
            notes: `Census: ${mode}`,
            timestamp: new Date().toISOString(),
            isSynced: false
        };
        addObservation(log);
    });
    navigation.navigate('MainApp'); // Go Home
  };

  // ➤ ADD BIRD HANDLER (Mock Navigation for now)
  // In a real app, you'd navigate to SelectSpecies, passing a callback to return data here.
  // For this demo, I'll simulate adding a bird.
  const handleAddBird = () => {
      // Real implementation: navigation.navigate('SelectSpecies', { returnData: true });
      // For MVP Test:
      navigation.navigate('RandomObservation'); // Reusing the screen, but ideally needs return logic
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#F9FAFB" />
      
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Census Session</Text>
        <View style={[styles.badge, currentDistance > MAX_DISTANCE ? styles.badgeWarn : styles.badgeOk]}>
            <MaterialCommunityIcons name="map-marker" size={12} color={currentDistance > MAX_DISTANCE ? "#991B1B" : "#166534"} />
            <Text style={[styles.badgeText, { color: currentDistance > MAX_DISTANCE ? "#991B1B" : "#166534" }]}>
                {mode === 'point_count' 
                    ? (currentDistance > MAX_DISTANCE ? "Moved > 10m!" : "Stationary") 
                    : "Roaming"}
            </Text>
        </View>
      </View>

      {/* Timer Card */}
      <View style={styles.timerCard}>
        <View style={styles.timerRing}>
            <Text style={styles.timerText}>{formatTime(timeLeft)}</Text>
            <Text style={styles.timerLabel}>remaining</Text>
        </View>
        <View style={styles.progressBar}>
            <View style={[styles.progressFill, { width: `${(timeLeft / DURATION) * 100}%` }]} />
        </View>
        <Text style={styles.modeLabel}>
            {mode === 'point_count' ? "Point Count • 10 min" : "Total Count • 30 min"}
        </Text>
      </View>

      {/* Add Button */}
      <TouchableOpacity style={styles.addButton} onPress={handleAddBird}>
        <MaterialCommunityIcons name="plus" size={24} color="#fff" />
        <Text style={styles.addButtonText}>Add Bird</Text>
      </TouchableOpacity>

      {/* List Header */}
      <View style={styles.listHeader}>
        <Text style={styles.listTitle}>Species Recorded ({sessionBirds.length})</Text>
      </View>

      {/* Placeholder List (Empty State) */}
      {sessionBirds.length === 0 ? (
          <View style={styles.emptyState}>
              <MaterialCommunityIcons name="bird" size={40} color="#E5E7EB" />
              <Text style={styles.emptyText}>No birds recorded yet</Text>
          </View>
      ) : (
          <FlatList 
            data={sessionBirds}
            renderItem={({item}) => <Text>{item.name}</Text>}
          />
      )}

      {/* Stop Button */}
      <TouchableOpacity style={styles.stopButton} onPress={() => endSession("Manual Stop")}>
        <Text style={styles.stopButtonText}>Submit Now</Text>
      </TouchableOpacity>

    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F9FAFB', paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0 },
  
  header: { padding: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  headerTitle: { fontSize: 20, fontWeight: 'bold', color: '#111827' },
  
  badge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12, borderWidth: 1 },
  badgeOk: { backgroundColor: '#DCFCE7', borderColor: '#86EFAC' },
  badgeWarn: { backgroundColor: '#FEE2E2', borderColor: '#FCA5A5' },
  badgeText: { fontSize: 12, fontWeight: 'bold', marginLeft: 4 },

  timerCard: { backgroundColor: '#fff', margin: 20, borderRadius: 20, padding: 20, alignItems: 'center', elevation: 2 },
  timerRing: { width: 120, height: 120, borderRadius: 60, borderWidth: 4, borderColor: '#387C44', justifyContent: 'center', alignItems: 'center', marginBottom: 15 },
  timerText: { fontSize: 32, fontWeight: 'bold', color: '#111827' },
  timerLabel: { fontSize: 12, color: '#6B7280' },
  
  progressBar: { width: '100%', height: 8, backgroundColor: '#E5E7EB', borderRadius: 4, overflow: 'hidden', marginBottom: 10 },
  progressFill: { height: '100%', backgroundColor: '#387C44' },
  modeLabel: { fontSize: 14, color: '#6B7280' },

  addButton: { flexDirection: 'row', backgroundColor: '#387C44', marginHorizontal: 20, padding: 15, borderRadius: 12, justifyContent: 'center', alignItems: 'center', marginBottom: 20 },
  addButtonText: { color: '#fff', fontSize: 16, fontWeight: 'bold', marginLeft: 8 },

  listHeader: { paddingHorizontal: 20, marginBottom: 10 },
  listTitle: { fontSize: 16, fontWeight: 'bold', color: '#111827' },

  emptyState: { alignItems: 'center', marginTop: 20 },
  emptyText: { color: '#9CA3AF', marginTop: 10 },

  stopButton: { position: 'absolute', bottom: 30, left: 20, right: 20, borderWidth: 1, borderColor: '#E5E7EB', backgroundColor: '#fff', padding: 15, borderRadius: 30, alignItems: 'center' },
  stopButtonText: { color: '#374151', fontSize: 16, fontWeight: 'bold' }
});

export default ActiveCensusScreen;