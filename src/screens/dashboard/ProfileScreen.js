import React, { useContext, useMemo } from 'react';
import { 
  View, Text, StyleSheet, SafeAreaView, TouchableOpacity, ScrollView, StatusBar, Platform, Alert
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

// Contexts
import { AuthContext } from '../../context/AuthContext';
import { ObservationContext } from '../../context/ObservationContext';

const ProfileScreen = ({ navigation }) => {
  const { userData, logout } = useContext(AuthContext);
  const { observations } = useContext(ObservationContext);

  const getInitials = (name) => {
    if (!name) return "B";
    const nameParts = name.trim().split(' ');
    let initials = nameParts[0].charAt(0).toUpperCase();
    if (nameParts.length > 1) {
        initials += nameParts[nameParts.length - 1].charAt(0).toUpperCase();
    }
    return initials;
  };

  const stats = useMemo(() => {
    const totalObs = observations.length;
    const censusCount = observations.filter(o => o.type === 'census').length;
    const uniqueSpecies = new Set(
      observations.map(o => o.type === 'census' ? 'Census Session' : o.birdName)
    ).size;
    return { totalObs, censusCount, uniqueSpecies };
  }, [observations]);

  const handleLogout = () => {
    Alert.alert("Sign Out", "Are you sure you want to log out?", [
        { text: "Cancel", style: "cancel" },
        { text: "Logout", style: "destructive", onPress: logout }
    ]);
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#fff" />
      
      {/* ➤ FIXED HEADER: Properly Aligned Title and Settings Icon */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Profile</Text>
        <View style={styles.headerActions}>
            <TouchableOpacity 
                onPress={() => navigation.navigate('Settings')}
                style={styles.headerIconBtn}
            >
                <MaterialCommunityIcons name="cog-outline" size={26} color="#111827" />
            </TouchableOpacity>
            <TouchableOpacity onPress={handleLogout} style={styles.headerIconBtn}>
                <MaterialCommunityIcons name="logout" size={24} color="#DC2626" />
            </TouchableOpacity>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        
        {/* Profile Card */}
        <View style={styles.profileCard}>
            <View style={styles.avatar}>
                <Text style={styles.avatarText}>
                    {getInitials(userData?.full_name)}
                </Text>
            </View>
            <View style={styles.profileInfo}>
                <Text style={styles.name}>{userData?.full_name || "Birder"}</Text>
                <View style={styles.row}>
                    <MaterialCommunityIcons name="at" size={14} color="#6B7280" />
                    <Text style={styles.roleText}> @{userData?.username || "user"}</Text>
                </View>
                <View style={styles.row}>
                    <MaterialCommunityIcons name="shield-check-outline" size={14} color="#387C44" />
                    <Text style={styles.location}> {userData?.role || "Bird Enthusiast"}</Text>
                </View>
            </View>
        </View>

        {/* Stats Grid */}
        <View style={styles.statsGrid}>
            <View style={styles.statCard}>
                <View style={[styles.iconBox, { backgroundColor: '#F0FDF4' }]}>
                    <MaterialCommunityIcons name="camera-outline" size={22} color="#387C44" />
                </View>
                <Text style={styles.statNumber}>{stats.totalObs}</Text>
                <Text style={styles.statLabel}>Observations</Text>
            </View>
            
            <View style={styles.statCard}>
                <View style={[styles.iconBox, { backgroundColor: '#EFF6FF' }]}>
                    <MaterialCommunityIcons name="bird" size={22} color="#2563EB" />
                </View>
                <Text style={styles.statNumber}>{stats.uniqueSpecies}</Text>
                <Text style={styles.statLabel}>Species</Text>
            </View>

            <View style={styles.statCard}>
                <View style={[styles.iconBox, { backgroundColor: '#F5F3FF' }]}>
                    <MaterialCommunityIcons name="chart-bar" size={22} color="#7C3AED" />
                </View>
                <Text style={styles.statNumber}>{stats.censusCount}</Text>
                <Text style={styles.statLabel}>Census</Text>
            </View>

            <View style={styles.statCard}>
                <View style={[styles.iconBox, { backgroundColor: '#FFF7ED' }]}>
                    <MaterialCommunityIcons name="fire" size={22} color="#EA580C" />
                </View>
                <Text style={styles.statNumber}>0</Text> 
                <Text style={styles.statLabel}>Day Streak</Text>
            </View>
        </View>

        {/* Recent Activity Section */}
        <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Recent Activity</Text>
            <TouchableOpacity onPress={() => navigation.navigate('MainApp', { screen: 'Logs' })}>
                <Text style={styles.viewAllText}>View All</Text>
            </TouchableOpacity>
        </View>

        {observations.slice(0, 3).length > 0 ? (
            observations.slice(0, 3).map((item, index) => (
                <View key={index} style={styles.activityItem}>
                    <View style={styles.activityIcon}>
                        <MaterialCommunityIcons 
                            name={item.type === 'census' ? "chart-bar" : "bird"}
                            size={20} 
                            color="#387C44" 
                        />
                    </View>
                    <View style={{ flex: 1 }}>
                        <Text style={styles.activityTitle}>{item.birdName || 'Census Session'}</Text>
                        <Text style={styles.activityTime}>
                            {new Date(item.timestamp).toLocaleDateString()}
                        </Text>
                    </View>
                </View>
            ))
        ) : (
            <Text style={styles.emptyText}>No sightings logged yet.</Text>
        )}

      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  scrollContent: { paddingHorizontal: 20, paddingBottom: 50 },
  
  // ➤ UPDATED HEADER STYLES
  header: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    alignItems: 'center', 
    paddingHorizontal: 20,
    paddingVertical: 15,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6'
  },
  headerTitle: { fontSize: 24, fontWeight: '700', color: '#111827' },
  headerActions: { flexDirection: 'row', alignItems: 'center' },
  headerIconBtn: { marginLeft: 15, padding: 4 },

  profileCard: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    marginTop: 20,
    marginBottom: 30, 
    backgroundColor: '#F9FAFB', 
    padding: 15, 
    borderRadius: 20 
  },
  avatar: { width: 70, height: 70, borderRadius: 35, backgroundColor: '#387C44', justifyContent: 'center', alignItems: 'center', marginRight: 15 },
  avatarText: { color: '#fff', fontSize: 24, fontWeight: 'bold' },
  profileInfo: { flex: 1 },
  name: { fontSize: 22, fontWeight: '700', color: '#111827' },
  row: { flexDirection: 'row', alignItems: 'center', marginTop: 3, gap: 4 },
  roleText: { color: '#6B7280', fontSize: 14 },
  location: { color: '#387C44', fontSize: 13, fontWeight: '600' },

  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginBottom: 25 },
  statCard: { width: '48%', backgroundColor: '#fff', borderRadius: 16, padding: 15, marginBottom: 15, elevation: 2, borderWidth: 1, borderColor: '#F3F4F6' },
  iconBox: { width: 40, height: 40, borderRadius: 12, justifyContent: 'center', alignItems: 'center', marginBottom: 10 },
  statNumber: { fontSize: 22, fontWeight: 'bold', color: '#1F2937' },
  statLabel: { fontSize: 12, color: '#6B7280', marginTop: 2 },

  sectionTitle: { fontSize: 18, fontWeight: '700', color: '#111827', marginBottom: 15 },
  sectionHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10, marginBottom: 15 },
  viewAllText: { color: '#387C44', fontWeight: '700' },
  
  activityItem: { flexDirection: 'row', alignItems: 'center', marginBottom: 15, backgroundColor: '#fff', padding: 10, borderRadius: 12, borderWidth: 1, borderColor: '#F3F4F6' },
  activityIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#F3F4F6', justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  activityTitle: { fontSize: 16, fontWeight: '600', color: '#1F2937' },
  activityTime: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  emptyText: { color: '#9CA3AF', fontStyle: 'italic', textAlign: 'center', marginTop: 10 }
});

export default ProfileScreen;