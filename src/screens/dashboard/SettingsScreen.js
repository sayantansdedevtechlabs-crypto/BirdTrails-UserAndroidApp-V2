import React, { useContext, useState } from 'react';
import { 
  View, Text, StyleSheet, TouchableOpacity, StatusBar, Alert, ScrollView, ActivityIndicator
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { AuthContext } from '../../context/AuthContext';
import { ObservationContext } from '../../context/ObservationContext';

const SettingsScreen = ({ navigation }) => {
  // ➤ 1. Added deleteUser from AuthContext
  const { logout, deleteUser } = useContext(AuthContext); 
  const { deleteAllLogs } = useContext(ObservationContext);
  const [isDeleting, setIsDeleting] = useState(false); // To show a spinner while deleting

  // ➤ 2. RESET LOGS ONLY (Untouched)
  const handleWipeData = () => {
    Alert.alert(
      "Reset Logs",
      "This will delete all your local observation history. Continue?",
      [
        { text: "Cancel", style: "cancel" },
        { 
          text: "Clear Logs", 
          style: "destructive", 
          onPress: async () => {
            await deleteAllLogs();
            Alert.alert("Success", "Observation history cleared.");
          } 
        }
      ]
    );
  };

  // ➤ 3. FULL ACCOUNT DELETION LOGIC
  const handleDeleteAccount = () => {
    Alert.alert(
      "Delete Account",
      "This will permanently delete your profile from the database and wipe all local logs. This CANNOT be undone.",
      [
        { text: "Cancel", style: "cancel" },
        { 
          text: "Delete Forever", 
          style: "destructive", 
          onPress: async () => {
            setIsDeleting(true);
            try {
              // 1. Wipe Local Logs
              await deleteAllLogs();
              
              // 2. Tell AuthContext to wipe the database and logout
              await deleteUser(); 
              
            } catch (e) {
              Alert.alert("Error", "Could not connect to database to delete account. Try again later.");
              setIsDeleting(false);
            }
          } 
        }
      ]
    );
  };

  const handleLogout = () => {
    Alert.alert("Log Out", "Are you sure you want to log out?", [
        { text: "Cancel", style: "cancel" },
        { text: "Log Out", style: "destructive", onPress: logout }
    ]);
  };

  const SettingItem = ({ icon, label, onPress, isDestructive, subtext }) => (
    <TouchableOpacity style={styles.item} onPress={onPress} disabled={isDeleting}>
      <View style={[styles.iconBox, isDestructive && styles.iconDestructive]}>
        <MaterialCommunityIcons name={icon} size={22} color={isDestructive ? "#DC2626" : "#374151"} />
      </View>
      <View style={styles.textContainer}>
        <Text style={[styles.label, isDestructive && styles.labelDestructive]}>{label}</Text>
        {subtext && <Text style={styles.subtext}>{subtext}</Text>}
      </View>
      <MaterialCommunityIcons name="chevron-right" size={20} color="#9CA3AF" />
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#F9FAFB" />
      
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn} disabled={isDeleting}>
          <MaterialCommunityIcons name="arrow-left" size={24} color="#1F2937" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Settings</Text>
        <View style={{ width: 40 }}>
           {isDeleting && <ActivityIndicator size="small" color="#DC2626" />}
        </View> 
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        
        <Text style={styles.sectionHeader}>Account</Text>
        <View style={styles.section}>
            <SettingItem icon="account-edit-outline" label="Edit Profile" onPress={() => navigation.navigate("EditProfile")} />
            <SettingItem icon="bell-outline" label="Notifications" onPress={() => Alert.alert("Coming Soon")} />
        </View>

        <Text style={styles.sectionHeader}>Data Management</Text>
        <View style={styles.section}>
            <SettingItem 
                icon="database-remove-outline" 
                label="Clear Local History" 
                subtext="Delete local logs but keep account"
                onPress={handleWipeData} 
            />
        </View>

        <Text style={styles.sectionHeader}>Danger Zone</Text>
        <View style={styles.section}>
            <SettingItem 
                icon="account-remove-outline" 
                label="Delete Account" 
                subtext="Permanently remove user & data"
                isDestructive 
                onPress={handleDeleteAccount} 
            />
            <SettingItem 
                icon="logout" 
                label="Log Out" 
                isDestructive 
                onPress={handleLogout} 
            />
        </View>
        
        <Text style={styles.versionText}>Version 1.0.0 • BirdTrails</Text>
      </ScrollView>
    </View>
  );
};

// ... keep your exact styles from before
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F9FAFB' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 20, backgroundColor: '#fff', elevation: 2 },
  headerTitle: { fontSize: 18, fontWeight: 'bold', color: '#111827' },
  backBtn: { padding: 4 },
  content: { padding: 20 },
  sectionHeader: { fontSize: 13, fontWeight: '700', color: '#6B7280', marginBottom: 10, marginTop: 10, textTransform: 'uppercase' },
  section: { backgroundColor: '#fff', borderRadius: 12, paddingVertical: 5, marginBottom: 20, elevation: 1 },
  item: { flexDirection: 'row', alignItems: 'center', paddingVertical: 15, paddingHorizontal: 15, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  iconBox: { width: 36, height: 36, borderRadius: 8, backgroundColor: '#F3F4F6', justifyContent: 'center', alignItems: 'center', marginRight: 15 },
  iconDestructive: { backgroundColor: '#FEE2E2' },
  textContainer: { flex: 1 },
  label: { fontSize: 16, fontWeight: '500', color: '#1F2937' },
  labelDestructive: { color: '#DC2626' },
  subtext: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  versionText: { textAlign: 'center', color: '#9CA3AF', fontSize: 12, marginTop: 10, marginBottom: 30 }
});

export default SettingsScreen;