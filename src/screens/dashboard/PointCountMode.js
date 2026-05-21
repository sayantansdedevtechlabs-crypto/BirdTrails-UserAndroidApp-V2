import React, { useState, useEffect, useRef, useContext } from 'react';
import { 
  View, Text, StyleSheet, TouchableOpacity, Alert, FlatList, StatusBar, Platform, Vibration, BackHandler, TextInput, KeyboardAvoidingView, ActivityIndicator
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import Geolocation from '@react-native-community/geolocation';
import * as turf from '@turf/turf';
import { CommonActions } from '@react-navigation/native'; 

// Database & Context
import { supabase } from '/Users/sayantan_banerjee/Documents/EKW-Bird_Trail_App/BOTH/BirdTrailsApp/src/config/supabaseClient.js'; 
import { AuthContext } from '../../context/AuthContext';

const PointCountMode = ({ route, navigation }) => {
  // ➤ 1. GET ASSIGNMENT ID FROM ROUTE
  const { assignmentId } = route.params || {};
  const { userData } = useContext(AuthContext);

  const TOTAL_TIME = 600; // 10 Minutes
  const MAX_DRIFT = 15; // Meters allowed

  const [timeLeft, setTimeLeft] = useState(TOTAL_TIME);
  const [sessionBirds, setSessionBirds] = useState([]); 
  const [startLocation, setStartLocation] = useState(null);
  
  const [sessionName, setSessionName] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const sessionBirdsRef = useRef([]);
  const [currentDrift, setCurrentDrift] = useState(0);
  const [isDrifting, setIsDrifting] = useState(false);

  const timerRef = useRef(null);
  const watchRef = useRef(null);

  const totalCount = sessionBirds.reduce((sum, item) => sum + parseInt(item.count), 0);
  const uniqueSpecies = sessionBirds.length;
  const minutesElapsed = Math.ceil((TOTAL_TIME - timeLeft) / 60);

  useEffect(() => {
    const backAction = () => {
      Alert.alert("Exit Session?", "Are you sure you want to discard this session? All logs will be lost.", [
        { text: "Cancel", onPress: () => null, style: "cancel" },
        { text: "YES", onPress: () => navigation.goBack() }
      ]);
      return true;
    };
    const backHandler = BackHandler.addEventListener("hardwareBackPress", backAction);
    return () => backHandler.remove();
  }, []);

  useEffect(() => {
    sessionBirdsRef.current = sessionBirds;
  }, [sessionBirds]);

  useEffect(() => {
    startSession();
    return () => stopSession();
  }, []);

  const startSession = () => {
    Geolocation.getCurrentPosition(
      (pos) => {
        const start = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        setStartLocation(start);

        timerRef.current = setInterval(() => {
          setTimeLeft((prev) => {
            const newTime = prev - 1;
            if (newTime === 60) {
               Vibration.vibrate();
               Alert.alert("1 Minute Remaining", "Prepare to finalize your count.");
            }
            if (newTime <= 0) {
              clearInterval(timerRef.current);
              handleAutoSubmit(); 
              return 0;
            }
            return newTime;
          });
        }, 1000);

        watchRef.current = Geolocation.watchPosition(
          (position) => {
            const curr = { lat: position.coords.latitude, lon: position.coords.longitude };
            const from = turf.point([start.lon, start.lat]);
            const to = turf.point([curr.lon, curr.lat]);
            const dist = turf.distance(from, to, { units: 'meters' });
            
            setCurrentDrift(dist);
            
            if (dist > MAX_DRIFT) {
                if (!isDrifting) Vibration.vibrate(); 
                setIsDrifting(true);
            } else {
                setIsDrifting(false);
            }
          },
          (err) => console.log(err),
          { enableHighAccuracy: true, distanceFilter: 2 }
        );
      },
      (err) => Alert.alert("GPS Error", "Ensure location is on."),
      { enableHighAccuracy: true }
    );
  };

  const stopSession = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (watchRef.current) Geolocation.clearWatch(watchRef.current);
  };

  const handleAddBird = (bird, count, location) => {
    const existingIndex = sessionBirds.findIndex(b => b.birdId === bird.id);
    if (existingIndex >= 0) {
        const updated = [...sessionBirds];
        updated[existingIndex].count = (parseInt(updated[existingIndex].count) + parseInt(count)).toString();
        setSessionBirds(updated);
    } else {
        const newEntry = {
            id: Date.now().toString(),
            birdId: bird.id,
            name: bird.common_name,
            scientific_name: bird.scientific_name,
            image: bird.image,
            count: count,
            location: location 
        };
        setSessionBirds(prev => [newEntry, ...prev]);
    }
  };

  const onAddPress = () => {
    if (isDrifting) {
        Alert.alert("Out of Bounds", "Return to station to log birds.");
        return;
    }
    // Make sure 'CensusSelectBird' exists in your App.tsx!
    navigation.navigate('CensusSelectBird', { onSelect: handleAddBird });
  };

  const handleAutoSubmit = () => {
    stopSession();
    const finalBirds = sessionBirdsRef.current;
    
    if (finalBirds.length === 0) {
        Alert.alert("Time's Up", "No birds recorded. Session discarded.", [
            { text: "OK", onPress: () => navigation.goBack() }
        ]);
        return;
    }

    saveToLog(finalBirds);
  };

  const handleManualSubmit = () => {
    if (sessionBirds.length === 0) {
        Alert.alert("Empty Session", "Discard session?", [
            { text: "Cancel", style: "cancel" },
            { text: "Discard", style: "destructive", onPress: () => navigation.goBack() }
        ]);
        return;
    }

    Alert.alert(
      "Finish Session?",
      `Recorded ${totalCount} birds.`,
      [
        { text: "Resume", style: "cancel" },
        { 
          text: "Submit Now", 
          onPress: () => {
            stopSession();
            saveToLog(sessionBirds);
          } 
        }
      ]
    );
  };

  // ➤ 2. THE NEW SUPABASE UPLOAD LOGIC
  const saveToLog = async (birdsToSave) => {
    setIsSubmitting(true);

    try {
      // Step A: Insert into point_count_logs
      const { error: logError } = await supabase
        .from('point_count_logs')
        .insert({
          assignment_id: assignmentId || null, 
          user_id: userData.id,
          target_lat: startLocation?.lat || null,
          target_lng: startLocation?.lon || null,
          duration_minutes: minutesElapsed,
          bird_data: birdsToSave // Saves the array cleanly
        });

      if (logError) throw logError;

      // Step B: Mark the assignment as completed (if it was an official dispatch)
      if (assignmentId) {
        const { error: assignError } = await supabase
          .from('survey_assignments')
          .update({ 
             status: 'completed',
             completed_at: new Date().toISOString()
          })
          .eq('id', assignmentId);

        if (assignError) throw assignError;
      }

      Alert.alert("Success!", "Survey completed and uploaded to the dispatch center.");
      
      // Step C: Route back to the dashboard/assignments menu
      navigation.dispatch(
          CommonActions.reset({
              index: 0,
              routes: [{ name: 'MainApp', params: { screen: 'Assignments' } }],
          })
      );

    } catch (error) {
      console.error("Upload error:", error);
      Alert.alert("Sync Error", "Failed to save session. Check connection.");
      setIsSubmitting(false);
    }
  };

  const formatTime = (s) => `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, '0')}`;
  const getDriftText = () => isDrifting ? `Off Station (${currentDrift.toFixed(1)}m)` : "On Station";

  return (
    <KeyboardAvoidingView 
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <StatusBar barStyle="dark-content" backgroundColor="#F9FAFB" />
      
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Point Count Session</Text>
        <View style={[styles.badge, isDrifting ? styles.badgeErr : styles.badgeOk]}>
            <MaterialCommunityIcons name={isDrifting ? "alert-circle" : "check-circle"} size={14} color="#fff" />
            <Text style={styles.badgeText}>{getDriftText()}</Text>
        </View>
      </View>

      <View style={styles.timerCard}>
        <View style={styles.timerContainer}>
            <View style={styles.ring}>
                <Text style={[styles.timeText, timeLeft < 60 && { color: '#DC2626' }]}>
                    {formatTime(timeLeft)}
                </Text>
                <Text style={styles.timeLabel}>remaining</Text>
            </View>
        </View>
        <View style={styles.progressTrack}>
            <View style={[
                styles.progressFill, 
                { width: `${(timeLeft/TOTAL_TIME)*100}%` },
                timeLeft < 60 && { backgroundColor: '#DC2626' }
            ]} />
        </View>
        <Text style={styles.modeText}>10 Minute Protocol</Text>
      </View>

      <View style={styles.nameInputContainer}>
        <MaterialCommunityIcons name="pencil-outline" size={20} color="#9CA3AF" />
        <TextInput 
          style={styles.nameInput}
          placeholder="Session Name/Notes (Optional)..."
          placeholderTextColor="#9CA3AF"
          value={sessionName}
          onChangeText={setSessionName}
          maxLength={40}
        />
      </View>

      <TouchableOpacity 
        style={[styles.addButton, isDrifting && styles.disabledBtn]}
        onPress={onAddPress}
      >
        <MaterialCommunityIcons name={isDrifting ? "lock" : "plus"} size={24} color="#fff" />
        <Text style={styles.addBtnText}>
            {isDrifting ? "Return to Station to Log" : "Log Sighting"}
        </Text>
      </TouchableOpacity>

      <View style={styles.statsRow}>
        <View style={styles.statItem}>
            <Text style={styles.statVal}>{uniqueSpecies}</Text>
            <Text style={styles.statLabel}>Species</Text>
        </View>
        <View style={styles.statItem}>
            <Text style={styles.statVal}>{totalCount}</Text>
            <Text style={styles.statLabel}>Total Birds</Text>
        </View>
        <View style={styles.statItem}>
            <Text style={styles.statVal}>{minutesElapsed}</Text>
            <Text style={styles.statLabel}>Minutes</Text>
        </View>
      </View>

      <View style={styles.listContainer}>
        <Text style={styles.listHeader}>Species Recorded ({sessionBirds.length})</Text>
        <FlatList 
            data={sessionBirds}
            keyExtractor={item => item.id}
            renderItem={({ item }) => (
                <View style={styles.listItem}>
                    <Text style={styles.itemName}>{item.name}</Text>
                    <View style={styles.countBubble}>
                        <Text style={styles.itemCount}>{item.count}</Text>
                    </View>
                </View>
            )}
            contentContainerStyle={{ paddingBottom: 100 }}
            ListEmptyComponent={<Text style={styles.emptyText}>Waiting for observations...</Text>}
        />
      </View>

      <View style={styles.footer}>
        <TouchableOpacity 
          style={[styles.submitBtn, isSubmitting && styles.disabledBtn]} 
          onPress={handleManualSubmit}
          disabled={isSubmitting}
        >
            {isSubmitting ? (
               <ActivityIndicator color="#1F2937" />
            ) : (
               <Text style={styles.submitText}>End Session & Submit</Text>
            )}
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
  badgeOk: { backgroundColor: '#166534' },
  badgeErr: { backgroundColor: '#DC2626' },
  badgeText: { color: '#fff', fontSize: 12, fontWeight: 'bold' },
  timerCard: { backgroundColor: '#fff', marginHorizontal: 20, borderRadius: 20, padding: 20, alignItems: 'center', elevation: 2, marginBottom: 15 },
  timerContainer: { marginBottom: 15 },
  ring: { width: 100, height: 100, borderRadius: 50, borderWidth: 4, borderColor: '#E5E7EB', justifyContent: 'center', alignItems: 'center' },
  timeText: { fontSize: 28, fontWeight: 'bold', color: '#3730A3' },
  timeLabel: { fontSize: 10, color: '#6B7280' },
  progressTrack: { width: '100%', height: 6, backgroundColor: '#E5E7EB', borderRadius: 3, overflow: 'hidden', marginBottom: 8 },
  progressFill: { height: '100%', backgroundColor: '#3730A3' },
  modeText: { fontSize: 12, color: '#6B7280' },
  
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
  countBubble: { backgroundColor: '#F3F4F6', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  itemCount: { fontWeight: 'bold', color: '#1F2937' },
  emptyText: { textAlign: 'center', color: '#9CA3AF', marginTop: 20, fontStyle: 'italic' },
  footer: { position: 'absolute', bottom: 20, left: 20, right: 20 },
  submitBtn: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#E5E7EB', padding: 15, borderRadius: 30, alignItems: 'center', elevation: 5 },
  submitText: { color: '#1F2937', fontWeight: 'bold', fontSize: 16 },
});

export default PointCountMode;