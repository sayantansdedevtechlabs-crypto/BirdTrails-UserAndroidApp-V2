import React, { useEffect, useState, useContext } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  SafeAreaView, 
  TouchableOpacity, 
  StatusBar, 
  ScrollView,
  Alert
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

// Contexts
import { AuthContext } from '../../context/AuthContext';
import { ObservationContext } from '../../context/ObservationContext';

const HomeScreen = ({ navigation }) => {
  // ➤ USE PRODUCTION AUTH CONTEXT
  const { logout, userData } = useContext(AuthContext);
  const { observations } = useContext(ObservationContext);
  
  const [greeting, setGreeting] = useState('Good morning');
  const [stats, setStats] = useState({ speciesToday: 0, totalLogs: 0, censusDone: 0 });
  
  // ➤ DERIVE INITIALS FROM DATABASE DATA
  const getInitials = (fullName) => {
    if (!fullName) return 'B';
    const nameParts = fullName.trim().split(' ');
    let initials = nameParts[0].charAt(0).toUpperCase();
    if (nameParts.length > 1) {
        initials += nameParts[nameParts.length - 1].charAt(0).toUpperCase();
    }
    return initials;
  };

  // 1. Time Based Greeting
  useEffect(() => {
    const hour = new Date().getHours();
    if (hour < 12) setGreeting('Good Morning');
    else if (hour < 18) setGreeting('Good Afternoon');
    else setGreeting('Good Evening');
  }, []);

  // 2. Calculate Stats based on local/synced observations
  useEffect(() => {
    const calculateStats = () => {
        const todayStr = new Date().toDateString();
        let uniqueSpeciesSet = new Set();
        let censusCount = 0;

        observations.forEach(log => {
            if (log.type === 'census') censusCount++;

            const logDate = new Date(log.timestamp).toDateString();
            if (logDate === todayStr) {
                if (log.type === 'census' && log.notes) {
                    try {
                        const sessionBirds = JSON.parse(log.notes);
                        sessionBirds.forEach(b => uniqueSpeciesSet.add(b.name));
                    } catch (e) {}
                } else if (log.birdName) {
                    uniqueSpeciesSet.add(log.birdName);
                }
            }
        });

        setStats({
            totalLogs: observations.length,
            censusDone: censusCount,
            speciesToday: uniqueSpeciesSet.size
        });
    };

    calculateStats();
  }, [observations]);

  const handleLogout = () => {
    Alert.alert("Sign Out", "Are you sure you want to log out?", [
        { text: "Cancel", style: "cancel" },
        { text: "Sign Out", style: "destructive", onPress: logout }
    ]);
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#F9FAFB" />
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        
        {/* ➤ HEADER WITH DATABASE DATA */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <TouchableOpacity onPress={() => navigation.navigate('MainApp', { screen: 'Profile' })}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{getInitials(userData?.full_name)}</Text>
                </View>
            </TouchableOpacity>
            
            <View>
              <Text style={styles.greeting}>
                {greeting}, {userData?.full_name?.split(' ')[0] || 'Birder'}!
              </Text>
              <View style={styles.locationRow}>
                <MaterialCommunityIcons name="map-marker" size={14} color="#666" />
                <Text style={styles.location}>East Kolkata Wetlands</Text>
              </View>
            </View>
          </View>

          <TouchableOpacity onPress={handleLogout} style={styles.logoutBtn}>
            <MaterialCommunityIcons name="logout" size={24} color="#374151" />
          </TouchableOpacity>
        </View>

        {/* Browse Birds Card */}
        <TouchableOpacity 
          style={styles.browseCard}
          onPress={() => navigation.navigate('Directory')} 
        >
          <View style={styles.browseContent}>
            <View>
              <Text style={styles.browseTitle}>Browse Birds</Text>
              <Text style={styles.browseSubtitle}>Discover 125+ wetland species</Text>
            </View>
            <MaterialCommunityIcons name="bird" size={40} color="rgba(255,255,255,0.8)" />
          </View>
        </TouchableOpacity>

        {/* Start Observation Card */}
        <TouchableOpacity 
          style={styles.observationCard}
          onPress={() => navigation.navigate('ObservationMode')} 
        >
          <View style={styles.obsContent}>
            <View>
              <Text style={styles.obsTitle}>Start Observation</Text>
              <Text style={styles.obsSubtitle}>Log bird sightings or join census</Text>
            </View>
            <View style={styles.cameraIconCircle}>
               <MaterialCommunityIcons name="camera-outline" size={24} color="#387C44" />
            </View>
          </View>
        </TouchableOpacity>

        {/* ➤ NEW: MY ASSIGNMENTS CARD */}
        <TouchableOpacity 
          style={styles.assignmentCard}
          onPress={() => navigation.navigate('Assignments')} 
        >
          <View style={styles.assignmentContent}>
            <View>
              <Text style={styles.assignmentTitle}>My Assignments</Text>
              <Text style={styles.assignmentSubtitle}>View dispatched survey tasks</Text>
            </View>
            <View style={styles.assignmentIconCircle}>
               <MaterialCommunityIcons name="clipboard-text-clock-outline" size={24} color="#1D4ED8" />
            </View>
          </View>
        </TouchableOpacity>

        {/* Bird ID Wizard Card */}
        <TouchableOpacity 
          style={styles.wizardCard}
          onPress={() => navigation.navigate('BirdIdWizard')} 
        >
          <View style={styles.wizardContent}>
            <View>
              <Text style={styles.wizardTitle}>Bird Identification</Text>
              <Text style={styles.wizardSubtitle}>Step-by-step Wizard</Text>
            </View>
            <View style={styles.magicIconCircle}>
               <MaterialCommunityIcons name="auto-fix" size={24} color="#B45309" />
            </View>
          </View>
        </TouchableOpacity>

        {/* Stats Row */}
        <View style={styles.statsContainer}>
          <View style={styles.statItem}>
            <Text style={styles.statNumber}>{stats.speciesToday}</Text>
            <Text style={styles.statLabel}>Species Today</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={styles.statNumber}>{stats.totalLogs}</Text>
            <Text style={styles.statLabel}>Total Logs</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={styles.statNumber}>{stats.censusDone}</Text>
            <Text style={styles.statLabel}>Census Done</Text>
          </View>
        </View>

        {/* User Role Badge */}
        {userData?.role && (
          <View style={styles.roleContainer}>
            <MaterialCommunityIcons name="shield-check" size={16} color="#387C44" />
            <Text style={styles.roleText}>Verified {userData.role}</Text>
          </View>
        )}

        {/* Quick Actions Grid */}
        <View style={styles.actionGrid}>
          <TouchableOpacity 
            style={styles.actionButton}
            onPress={() => navigation.navigate('MainApp', { screen: 'Logs' })}
          >
             <MaterialCommunityIcons name="file-document-outline" size={24} color="#387C44" />
             <Text style={styles.actionText}>My Logs</Text>
          </TouchableOpacity>

          <TouchableOpacity 
            style={styles.actionButton}
            onPress={() => navigation.navigate('MainApp', { screen: 'Profile' })}
          >
             <MaterialCommunityIcons name="account-details-outline" size={24} color="#387C44" />
             <Text style={styles.actionText}>Account</Text>
          </TouchableOpacity>
        </View>

      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F9FAFB' },
  scrollContent: { padding: 20, paddingBottom: 50 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 25, marginTop: 10 },
  headerLeft: { flexDirection: 'row', alignItems: 'center' },
  avatar: { width: 50, height: 50, borderRadius: 25, backgroundColor: '#387C44', justifyContent: 'center', alignItems: 'center', marginRight: 12, elevation: 2 },
  avatarText: { color: '#fff', fontSize: 18, fontWeight: 'bold' },
  greeting: { fontSize: 18, fontWeight: 'bold', color: '#111827' },
  locationRow: { flexDirection: 'row', alignItems: 'center', marginTop: 2 },
  location: { fontSize: 13, color: '#666', marginLeft: 2 },
  logoutBtn: { padding: 8 },
  
  browseCard: { backgroundColor: '#387C44', borderRadius: 16, padding: 20, marginBottom: 16, height: 100, justifyContent: 'center', elevation: 3 },
  browseContent: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  browseTitle: { fontSize: 20, fontWeight: 'bold', color: '#fff' },
  browseSubtitle: { fontSize: 13, color: 'rgba(255,255,255,0.9)', marginTop: 4 },
  
  observationCard: { backgroundColor: '#fff', borderRadius: 16, padding: 20, marginBottom: 16, borderWidth: 1, borderColor: '#E5E7EB', elevation: 2 },
  obsContent: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  obsTitle: { fontSize: 18, fontWeight: 'bold', color: '#111827' },
  obsSubtitle: { fontSize: 13, color: '#6B7280', marginTop: 4 },
  cameraIconCircle: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#F0FDF4', justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: '#387C44' },

  // ➤ NEW: MY ASSIGNMENTS STYLES
  assignmentCard: { backgroundColor: '#EFF6FF', borderRadius: 16, padding: 20, marginBottom: 16, borderWidth: 1, borderColor: '#BFDBFE', elevation: 2 },
  assignmentContent: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  assignmentTitle: { fontSize: 18, fontWeight: 'bold', color: '#1E3A8A' },
  assignmentSubtitle: { fontSize: 13, color: '#2563EB', marginTop: 4 },
  assignmentIconCircle: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#DBEAFE', justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: '#93C5FD' },

  wizardCard: { backgroundColor: '#FFFBEB', borderRadius: 16, padding: 20, marginBottom: 20, borderWidth: 1, borderColor: '#FDE68A', elevation: 2 },
  wizardContent: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  wizardTitle: { fontSize: 18, fontWeight: 'bold', color: '#92400E' },
  wizardSubtitle: { fontSize: 13, color: '#D97706', marginTop: 4 },
  magicIconCircle: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#FEF3C7', justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: '#FCD34D' },

  statsContainer: { flexDirection: 'row', backgroundColor: '#fff', borderRadius: 16, padding: 20, justifyContent: 'space-between', borderWidth: 1, borderColor: '#E5E7EB', marginBottom: 16, elevation: 1 },
  statItem: { alignItems: 'center', flex: 1 },
  statNumber: { fontSize: 22, fontWeight: 'bold', color: '#387C44', marginBottom: 4 },
  statLabel: { fontSize: 11, color: '#6B7280' },
  statDivider: { width: 1, height: '80%', backgroundColor: '#E5E7EB' },
  
  roleContainer: { flexDirection: 'row', alignItems: 'center', alignSelf: 'center', backgroundColor: '#F0FDF4', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20, marginBottom: 20, borderWidth: 1, borderColor: '#DCFCE7' },
  roleText: { fontSize: 12, color: '#166534', fontWeight: '600', marginLeft: 5 },
  
  actionGrid: { flexDirection: 'row', gap: 15 },
  actionButton: { flex: 1, backgroundColor: '#fff', borderRadius: 12, padding: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#E5E7EB', flexDirection: 'column', gap: 8, elevation: 1 },
  actionText: { fontSize: 14, fontWeight: '600', color: '#374151' },
});

export default HomeScreen;