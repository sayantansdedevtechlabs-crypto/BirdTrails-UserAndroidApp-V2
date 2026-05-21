import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  TouchableOpacity, 
  ScrollView, 
  StatusBar, 
  Platform,
  PermissionsAndroid,
  Alert,
  ActivityIndicator
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useGeofence } from '/Users/sayantan_banerjee/Documents/EKW-Bird_Trail_App/BOTH/BirdTrailsApp/src/hooks/useGeofence.js'; // ➤ IMPORT HOOK

const ObservationModeScreen = ({ navigation }) => {
  // ➤ 1. GET LOCATION STATUS
  const { isWithinBoundary, loading } = useGeofence();
  
  // ⚠️ TEMPORARY DEV OVERRIDE (Uncomment the line below to bypass GPS checks on emulator)
  // const isWithinBoundary = true; 

  const [permissionGranted, setPermissionGranted] = useState(false);

  // ➤ 2. REQUEST PERMISSION ON LOAD (Upgraded for Android 12+)
  useEffect(() => {
    const requestLocationPermission = async () => {
      if (Platform.OS === 'android') {
        try {
          const granted = await PermissionsAndroid.requestMultiple([
            PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
            PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
          ]);

          if (
            granted['android.permission.ACCESS_FINE_LOCATION'] === PermissionsAndroid.RESULTS.GRANTED ||
            granted['android.permission.ACCESS_COARSE_LOCATION'] === PermissionsAndroid.RESULTS.GRANTED
          ) {
            setPermissionGranted(true);
          } else {
            // Give the user feedback if it gets denied silently!
            Alert.alert(
              "Permission Required", 
              "GPS permission is required to verify the wetlands boundary. Please enable it in your phone settings."
            );
            setPermissionGranted(false);
          }
        } catch (err) {
          console.warn(err);
        }
      } else {
          // For iOS, permissions are typically handled via Geolocation library methods
          setPermissionGranted(true); 
      }
    };
    
    // Slight delay ensures the screen is fully mounted before popping the native alert
    const timer = setTimeout(() => {
        requestLocationPermission();
    }, 500);
    
    return () => clearTimeout(timer);
  }, []);

  // Block actions if outside
  const isRestricted = !isWithinBoundary;

  const handleRestrictedPress = () => {
    Alert.alert(
      "Restricted Zone", 
      "You must be within the East Kolkata Wetlands to log observations."
    );
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#F9FAFB" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity 
          style={styles.backButton} 
          onPress={() => navigation.goBack()}
        >
          <MaterialCommunityIcons name="arrow-left" size={24} color="#1F2937" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Start Observation</Text>
        <View style={{ width: 24 }} /> 
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        
        {/* ➤ 3. LOCATION STATUS CARD */}
        <View style={[styles.statusCard, isRestricted ? styles.statusFail : styles.statusOk]}>
            <MaterialCommunityIcons 
                name={loading ? "compass-outline" : (isRestricted ? "map-marker-remove" : "map-marker-check")} 
                size={28} 
                color={loading ? "#4B5563" : (isRestricted ? "#991B1B" : "#166534")} 
            />
            <View style={styles.statusTextContainer}>
                <Text style={[styles.statusTitle, { color: isRestricted ? "#991B1B" : "#166534" }]}>
                    {loading ? "Verifying Location..." : (isRestricted ? "Outside Boundary" : "Inside EKW Zone")}
                </Text>
                <Text style={styles.statusSubtitle}>
                    {loading 
                        ? "Checking GPS..." 
                        : (isRestricted ? "Logging disabled." : "You can start logging.")}
                </Text>
            </View>
            {loading && <ActivityIndicator size="small" color="#4B5563" />}
        </View>

        {/* Random Observation Card */}
        <TouchableOpacity 
          style={[styles.card, isRestricted && styles.cardDisabled]}
          disabled={isRestricted || loading}
          onPress={() => isRestricted ? handleRestrictedPress() : navigation.navigate('RandomObservation')}
        >
          <View style={styles.cardHeader}>
            <View style={[styles.iconCircle, { backgroundColor: '#DCFCE7' }]}>
               <MaterialCommunityIcons name="camera-outline" size={24} color="#166534" />
            </View>
            <Text style={styles.cardTitle}>Random Observation</Text>
          </View>
          <Text style={styles.cardDescription}>
            Log individual bird sightings with photos and notes. Perfect for casual birdwatching.
          </Text>
          <View style={styles.cardFooter}>
            <View style={styles.timeTag}>
               <MaterialCommunityIcons name="clock-outline" size={14} color="#4B5563" />
               <Text style={styles.timeText}>2-5 minutes</Text>
            </View>
            {isRestricted && <MaterialCommunityIcons name="lock" size={18} color="#9CA3AF" />}
          </View>
        </TouchableOpacity>

        {/* Census Mode Card */}
        <TouchableOpacity 
          style={[styles.card, isRestricted && styles.cardDisabled]}
          disabled={isRestricted || loading}
          onPress={() => isRestricted ? handleRestrictedPress() : navigation.navigate('CensusSetup')}
        >
          <View style={styles.cardHeader}>
            <View style={[styles.iconCircle, { backgroundColor: '#E0E7FF' }]}>
               <MaterialCommunityIcons name="chart-bar" size={24} color="#3730A3" />
            </View>
            <Text style={styles.cardTitle}>Census Mode</Text>
          </View>
          <Text style={styles.cardDescription}>
            Scientific bird counting sessions (Point or Total Count). Requires strict adherence to protocol.
          </Text>
          <View style={styles.cardFooter}>
            <View style={styles.timeTag}>
               <MaterialCommunityIcons name="timer-sand" size={14} color="#4B5563" />
               <Text style={styles.timeText}>10 or 30 minutes</Text>
            </View>
            {isRestricted && <MaterialCommunityIcons name="lock" size={18} color="#9CA3AF" />}
          </View>
        </TouchableOpacity>

      </ScrollView>

      {/* Expert Review Footer */}
      <TouchableOpacity style={styles.footerLink}>
        <View style={styles.footerContent}>
           <MaterialCommunityIcons name="help-circle-outline" size={20} color="#387C44" />
           <Text style={styles.footerText}>Can't identify? Submit for expert review</Text>
        </View>
        <MaterialCommunityIcons name="chevron-right" size={20} color="#387C44" />
      </TouchableOpacity>

    </View>
  );
};

const styles = StyleSheet.create({
  container: { 
    flex: 1, 
    backgroundColor: '#F9FAFB',
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0 
  },
  
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingVertical: 15, backgroundColor: '#F9FAFB',
  },
  headerTitle: { fontSize: 20, fontWeight: 'bold', color: '#111827' },
  backButton: { padding: 4 },
  content: { padding: 20 },
  
  // Status Card
  statusCard: { flexDirection: 'row', padding: 12, borderRadius: 12, marginBottom: 20, borderWidth: 1, alignItems: 'center' },
  statusOk: { backgroundColor: '#DCFCE7', borderColor: '#86EFAC' },
  statusFail: { backgroundColor: '#FEE2E2', borderColor: '#FCA5A5' },
  statusTextContainer: { marginLeft: 12, flex: 1 },
  statusTitle: { fontSize: 14, fontWeight: 'bold', marginBottom: 2 },
  statusSubtitle: { fontSize: 12, color: '#4B5563' },

  // Cards
  card: {
    backgroundColor: '#FFFFFF', borderRadius: 16, padding: 20, marginBottom: 20,
    shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 2,
    borderWidth: 1, borderColor: '#E5E7EB',
  },
  cardDisabled: { opacity: 0.6, backgroundColor: '#F3F4F6' },

  cardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  iconCircle: { width: 40, height: 40, borderRadius: 20, justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  cardTitle: { fontSize: 18, fontWeight: 'bold', color: '#111827' },
  cardDescription: { fontSize: 14, color: '#6B7280', lineHeight: 22, marginBottom: 16 },
  cardFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderTopColor: '#F3F4F6', paddingTop: 12 },
  timeTag: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F3F4F6', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  timeText: { fontSize: 12, color: '#4B5563', marginLeft: 6, fontWeight: '500' },

  footerLink: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    padding: 20, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#E5E7EB',
  },
  footerContent: { flexDirection: 'row', alignItems: 'center' },
  footerText: { marginLeft: 10, fontSize: 14, color: '#387C44', fontWeight: '600' },
});

export default ObservationModeScreen;