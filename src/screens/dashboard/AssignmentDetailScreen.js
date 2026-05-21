import React, { useState, useEffect } from 'react';
import { 
  View, Text, StyleSheet, SafeAreaView, TouchableOpacity, ScrollView, Alert, ActivityIndicator
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

// Database & Geofence
import { supabase } from '/Users/sayantan_banerjee/Documents/EKW-Bird_Trail_App/BOTH/BirdTrailsApp/src/config/supabaseClient.js'; 
import { useGeofence } from '/Users/sayantan_banerjee/Documents/EKW-Bird_Trail_App/BOTH/BirdTrailsApp/src/hooks/useGeofence.js'; 

const AssignmentDetailScreen = ({ route, navigation }) => {
  const assignment = route?.params?.assignment || {};

  // ➤ 1. READ DIRECTLY FROM DB COLUMNS
  const title = assignment.title || 'Unnamed Area';
  const methodology = assignment.methodology || 'unknown';
  const instructions = assignment.instructions || '';
  const status = assignment.status || 'pending';
  const isCompleted = status === 'completed';

  // ➤ 2. CHECK GEOFENCE
  const { isWithinBoundary, loading: geoLoading } = useGeofence();
  
  // ⚠️ DEV OVERRIDE: Set to true if you are testing on an emulator outside EKW
  const DEV_IGNORE_GPS = false; 
  
  const isRestricted = !DEV_IGNORE_GPS && !isWithinBoundary;
  const showLoading = !DEV_IGNORE_GPS && geoLoading;

  // ➤ 3. STATE FOR FETCHING COMPLETED RESULTS
  const [surveyResults, setSurveyResults] = useState([]);
  const [fetchingResults, setFetchingResults] = useState(false);

  useEffect(() => {
    // Only fetch the bird logs if this specific assignment is marked as completed
    if (isCompleted && assignment.id) {
      fetchCompletedData();
    }
  }, [isCompleted, assignment.id]);

  const fetchCompletedData = async () => {
    setFetchingResults(true);
    try {
      // Determine which table holds this assignment's data
      const tableToQuery = methodology === 'point_count' ? 'point_count_logs' : 
                           methodology === 'total_count' ? 'total_count_logs' : null;

      if (!tableToQuery) {
        setFetchingResults(false);
        return;
      }

      // Fetch the bird_data array where the assignment_id matches
      const { data, error } = await supabase
        .from(tableToQuery)
        .select('bird_data')
        .eq('assignment_id', assignment.id)
        .single(); 

      if (error && error.code !== 'PGRST116') throw error; // Ignore 'no rows' error
      
      if (data && data.bird_data) {
        setSurveyResults(data.bird_data);
      }
    } catch (error) {
      console.warn("Could not fetch survey results", error);
    } finally {
      setFetchingResults(false);
    }
  };

  // ➤ 4. ROUTE EXTRACTION
  let routePoints = [];
  try {
    if (assignment.target_route) {
      const rawRoute = typeof assignment.target_route === 'string' ? JSON.parse(assignment.target_route) : assignment.target_route;
      if (Array.isArray(rawRoute)) {
        rawRoute.forEach(pt => {
           if (pt && typeof pt === 'object') {
              const rawLat = pt.lat !== undefined ? pt.lat : pt.latitude;
              const rawLng = pt.lng !== undefined ? pt.lng : pt.longitude;
              if (rawLat != null && rawLng != null && !isNaN(parseFloat(rawLat)) && !isNaN(parseFloat(rawLng))) {
                  routePoints.push({ latitude: parseFloat(rawLat), longitude: parseFloat(rawLng) });
              }
           }
        });
      }
    }
  } catch (e) {
    console.warn("Error parsing target_route", e);
  }
  const hasRoute = routePoints.length >= 2;

  // ➤ 5. START SURVEY LOGIC
  const handleStartSurvey = () => {
    if (!assignment.id) return Alert.alert("Error", "Assignment ID is missing.");
    if (showLoading) return Alert.alert("Verifying Location", "Please wait while we check your GPS coordinates.");
    if (isRestricted) return Alert.alert("Restricted Zone", "You must be physically inside the East Kolkata Wetlands to start.");

    let targetScreen = '';
    switch (methodology) {
      case 'random': targetScreen = 'RandomObservation'; break;
      case 'point_count': targetScreen = 'PointCountMode'; break;
      case 'total_count': targetScreen = 'TotalCountMode'; break;
      default: return Alert.alert("Error", "Unknown survey methodology assigned by dispatch.");
    }

    navigation.navigate(targetScreen, { 
        assignmentId: assignment.id, 
        assignedRoute: routePoints,
        endTargetLat: hasRoute ? routePoints[routePoints.length - 1].latitude : null,
        endTargetLng: hasRoute ? routePoints[routePoints.length - 1].longitude : null
    });
  };

  return (
    <SafeAreaView style={styles.container}>
      
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <MaterialCommunityIcons name="arrow-left" size={28} color="#111827" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Task Briefing</Text>
        <View style={{ width: 40 }} /> 
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        
        <View style={styles.detailsContainer}>

          {/* ➤ LOCATION STATUS CARD (Only shows if task is pending) */}
          {!isCompleted && (
            <View style={[styles.statusCard, isRestricted ? styles.statusFail : styles.statusOk]}>
                <MaterialCommunityIcons 
                    name={showLoading ? "compass-outline" : (isRestricted ? "map-marker-remove" : "map-marker-check")} 
                    size={28} 
                    color={showLoading ? "#4B5563" : (isRestricted ? "#991B1B" : "#166534")} 
                />
                <View style={styles.statusTextContainer}>
                    <Text style={[styles.statusTitle, { color: isRestricted ? "#991B1B" : "#166534" }]}>
                        {showLoading ? "Verifying Location..." : (isRestricted ? "Outside Boundary" : "Inside EKW Zone")}
                    </Text>
                    <Text style={styles.statusSubtitle}>
                        {showLoading ? "Checking GPS..." : (isRestricted ? "Survey start is locked." : "Ready to begin assignment.")}
                    </Text>
                </View>
                {showLoading && <ActivityIndicator size="small" color="#4B5563" />}
            </View>
          )}

          <View style={styles.titleRow}>
             <MaterialCommunityIcons name="map-marker-path" size={28} color="#1D4ED8" />
             <Text style={styles.locationTitle}>{title}</Text>
          </View>

          <View style={styles.methodBox}>
             <Text style={styles.methodLabel}>SURVEY METHODOLOGY</Text>
             <Text style={styles.methodValue}>{methodology.replace('_', ' ').toUpperCase()}</Text>
          </View>

          {instructions ? (
            <View style={styles.notesBox}>
              <View style={styles.notesHeader}>
                 <MaterialCommunityIcons name="information-outline" size={18} color="#B45309" />
                 <Text style={styles.notesLabel}>DISPATCH INSTRUCTIONS</Text>
              </View>
              <Text style={styles.notesText}>{instructions}</Text>
            </View>
          ) : (
            <View style={styles.emptyNotesBox}>
              <Text style={styles.emptyNotesText}>No specific dispatch instructions provided for this task.</Text>
            </View>
          )}

          {/* ======================================================== */}
          {/* ➤ THE NEW RESULTS SECTION FOR COMPLETED TASKS              */}
          {/* ======================================================== */}
          {isCompleted && (
            <View style={styles.resultsContainer}>
               <Text style={styles.resultsHeader}>Birds Logged During Session</Text>
               <View style={styles.resultsCard}>
                 {fetchingResults ? (
                    <ActivityIndicator size="small" color="#1D4ED8" style={{ margin: 30 }}/>
                 ) : surveyResults.length === 0 ? (
                    <Text style={styles.emptyResultsText}>No birds were logged during this session.</Text>
                 ) : (
                    surveyResults.map((bird, index) => (
                      <View key={index} style={styles.birdRow}>
                         <Text style={styles.birdName}>{bird.species || bird.name || 'Unknown'}</Text>
                         <View style={styles.countBadge}>
                            <Text style={styles.countText}>{bird.count}</Text>
                         </View>
                      </View>
                    ))
                 )}
               </View>
            </View>
          )}

        </View>
      </ScrollView>

      {/* STICKY BOTTOM BUTTON */}
      <View style={styles.footer}>
        {isCompleted ? (
          <View style={[styles.startBtn, styles.completedBtn]}>
             <MaterialCommunityIcons name="check-circle" size={24} color="#166534" style={{ marginRight: 8 }} />
             <Text style={styles.completedBtnText}>Task Completed</Text>
          </View>
        ) : (
          <TouchableOpacity 
            style={[styles.startBtn, (showLoading || isRestricted) ? styles.startBtnDisabled : null]} 
            onPress={handleStartSurvey}
            activeOpacity={0.7}
          >
             <MaterialCommunityIcons name={isRestricted && !showLoading ? "lock" : "play-circle"} size={24} color="#fff" style={{ marginRight: 8 }} />
             <Text style={styles.startBtnText}>{showLoading ? "Verifying GPS..." : "Acknowledge & Start"}</Text>
          </TouchableOpacity>
        )}
      </View>

    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 15, backgroundColor: '#fff', elevation: 2, zIndex: 10 },
  backButton: { padding: 5, marginLeft: -5 },
  headerTitle: { fontSize: 20, fontWeight: 'bold', color: '#111827' },
  
  scrollContent: { paddingBottom: 100 },
  detailsContainer: { padding: 20, paddingTop: 20 },

  statusCard: { flexDirection: 'row', padding: 15, borderRadius: 12, marginBottom: 25, borderWidth: 1, alignItems: 'center' },
  statusOk: { backgroundColor: '#DCFCE7', borderColor: '#86EFAC' },
  statusFail: { backgroundColor: '#FEE2E2', borderColor: '#FCA5A5' },
  statusTextContainer: { marginLeft: 12, flex: 1 },
  statusTitle: { fontSize: 15, fontWeight: 'bold', marginBottom: 2 },
  statusSubtitle: { fontSize: 13, color: '#4B5563' },
  
  titleRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 20 },
  locationTitle: { fontSize: 24, fontWeight: 'bold', color: '#0F172A', marginLeft: 10, flex: 1 },
  
  methodBox: { backgroundColor: '#EFF6FF', padding: 20, borderRadius: 12, marginBottom: 15, borderWidth: 1, borderColor: '#BFDBFE' },
  methodLabel: { fontSize: 12, fontWeight: 'bold', color: '#1D4ED8', marginBottom: 6 },
  methodValue: { fontSize: 18, fontWeight: 'bold', color: '#1E3A8A' },
  
  notesBox: { backgroundColor: '#FFFBEB', padding: 20, borderRadius: 12, marginBottom: 15, borderWidth: 1, borderColor: '#FDE68A' },
  notesHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  notesLabel: { fontSize: 12, fontWeight: 'bold', color: '#B45309', marginLeft: 6 },
  notesText: { fontSize: 15, color: '#92400E', fontStyle: 'italic', lineHeight: 24 },

  emptyNotesBox: { padding: 20, borderRadius: 12, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#F1F5F9', borderStyle: 'dashed' },
  emptyNotesText: { fontSize: 14, color: '#64748B', fontStyle: 'italic', textAlign: 'center' },

  // ➤ RESULTS SECTION STYLES
  resultsContainer: { marginTop: 20 },
  resultsHeader: { fontSize: 16, fontWeight: 'bold', color: '#0F172A', marginBottom: 10, marginLeft: 5 },
  resultsCard: { backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: '#E2E8F0', overflow: 'hidden' },
  birdRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  birdName: { fontSize: 16, fontWeight: '600', color: '#334155' },
  countBadge: { backgroundColor: '#EEF2FF', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12 },
  countText: { fontSize: 14, fontWeight: 'bold', color: '#4F46E5' },
  emptyResultsText: { fontSize: 14, color: '#64748B', fontStyle: 'italic', textAlign: 'center', marginVertical: 30 },

  footer: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: '#fff', padding: 20, borderTopWidth: 1, borderTopColor: '#E2E8F0' },
  startBtn: { backgroundColor: '#387C44', paddingVertical: 16, borderRadius: 30, flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
  startBtnDisabled: { backgroundColor: '#9CA3AF' },
  startBtnText: { color: '#fff', fontSize: 18, fontWeight: 'bold' },
  
  completedBtn: { backgroundColor: '#DCFCE7', elevation: 0 },
  completedBtnText: { color: '#166534', fontSize: 18, fontWeight: 'bold' }
});

export default AssignmentDetailScreen;