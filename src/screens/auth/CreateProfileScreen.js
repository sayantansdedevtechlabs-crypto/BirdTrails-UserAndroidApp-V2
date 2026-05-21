import React, { useState, useContext } from 'react';
import { 
  View, Text, StyleSheet, TextInput, TouchableOpacity, StatusBar, Alert, KeyboardAvoidingView, Platform, ActivityIndicator
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { AuthContext } from '../../context/AuthContext';

const ROLES = ['Bird Watcher', 'Photographer', 'Researcher', 'Student'];

const CreateProfileScreen = ({ route, navigation }) => {
  // Destructure register and isLoading from your production AuthContext
  const { register, isLoading } = useContext(AuthContext);
  
  // phoneNumber passed from your previous auth flow
  const { phoneNumber } = route.params || { phoneNumber: '' }; 
  
  const [name, setName] = useState('');
  const [password, setPassword] = useState(''); // Added password for database entry
  const [selectedRole, setSelectedRole] = useState('Bird Watcher');

  const handleSave = async () => {
    if (name.trim().length < 2) {
      Alert.alert("Invalid Name", "Please enter your full name.");
      return;
    }

    if (password.length < 6) {
      Alert.alert("Weak Password", "Please set a password of at least 6 characters.");
      return;
    }

    try {
      // Use the production register function to save to Supabase
      // We pass the role as extra metadata if you've added that column, 
      // otherwise, name and phone are the core credentials.
      await register(name.trim(), phoneNumber, password); 
      
      // Note: AuthContext handles the navigation to Home automatically 
      // once userToken is set.
    } catch (e) {
      Alert.alert("Error", "Could not create your profile. Please try again.");
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#F9FAFB" />
      <KeyboardAvoidingView 
        behavior={Platform.OS === "ios" ? "padding" : "height"} 
        style={{ flex: 1 }}
      >
        <View style={styles.header}>
          <Text style={styles.title}>Complete Profile</Text>
          <Text style={styles.subtitle}>Set your credentials to get started.</Text>
        </View>

        <View style={styles.form}>
          {/* Full Name / Username */}
          <Text style={styles.label}>Full Name</Text>
          <View style={styles.inputContainer}>
            <MaterialCommunityIcons name="account-outline" size={20} color="#6B7280" />
            <TextInput 
              style={styles.input} 
              placeholder="e.g., John Doe"
              placeholderTextColor="#9CA3AF"
              value={name}
              onChangeText={setName}
              editable={!isLoading}
            />
          </View>

          {/* Password Field */}
          <Text style={styles.label}>Set Password</Text>
          <View style={styles.inputContainer}>
            <MaterialCommunityIcons name="lock-outline" size={20} color="#6B7280" />
            <TextInput 
              style={styles.input} 
              placeholder="Minimum 6 characters"
              placeholderTextColor="#9CA3AF"
              secureTextEntry
              value={password}
              onChangeText={setPassword}
              editable={!isLoading}
            />
          </View>

          {/* Role Selection */}
          <Text style={styles.label}>I am a...</Text>
          <View style={styles.roleContainer}>
            {ROLES.map((role) => (
              <TouchableOpacity 
                key={role} 
                style={[styles.roleChip, selectedRole === role && styles.roleActive]}
                onPress={() => setSelectedRole(role)}
                disabled={isLoading}
              >
                <Text style={[styles.roleText, selectedRole === role && styles.roleTextActive]}>
                  {role}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Save Button */}
        <View style={styles.footer}>
          <TouchableOpacity 
            style={[styles.button, { backgroundColor: (name && password.length >= 6) ? '#8EAC91' : '#A9C2AD' }]} 
            onPress={handleSave}
            disabled={isLoading}
          >
            {isLoading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <Text style={styles.buttonText}>Create Profile</Text>
                <MaterialCommunityIcons name="check-circle-outline" size={20} color="#fff" />
              </>
            )}
          </TouchableOpacity>
        </View>

      </KeyboardAvoidingView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F9FAFB', padding: 25 },
  header: { marginTop: 40, marginBottom: 20 },
  title: { fontSize: 26, fontWeight: '700', color: '#111827' },
  subtitle: { fontSize: 15, color: '#6B7280', marginTop: 8 },
  
  form: { flex: 1 },
  label: { fontSize: 14, fontWeight: '600', color: '#374151', marginBottom: 8, marginTop: 20 },
  inputContainer: { 
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1, 
    borderColor: '#E5E7EB', 
    borderRadius: 12, 
    paddingHorizontal: 16,
    height: 58,
    backgroundColor: '#fff' 
  },
  input: { flex: 1, marginLeft: 10, fontSize: 16, color: '#111827' },

  roleContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 5 },
  roleChip: { 
    paddingHorizontal: 16, paddingVertical: 10, borderRadius: 20, 
    borderWidth: 1, borderColor: '#E5E7EB', backgroundColor: '#fff' 
  },
  roleActive: { backgroundColor: '#8EAC91', borderColor: '#8EAC91' },
  roleText: { fontSize: 14, color: '#374151', fontWeight: '500' },
  roleTextActive: { color: '#fff' },

  footer: { marginBottom: 20 },
  button: { 
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', 
    padding: 18, borderRadius: 30, gap: 8,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
  },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});

export default CreateProfileScreen;