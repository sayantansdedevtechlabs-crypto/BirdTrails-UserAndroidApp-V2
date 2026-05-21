import React, { useState, useContext } from 'react';
import { 
  View, Text, TextInput, TouchableOpacity, StyleSheet, SafeAreaView, 
  KeyboardAvoidingView, Platform, ScrollView, ActivityIndicator, Alert, Dimensions 
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { AuthContext } from '../../context/AuthContext';

const { width } = Dimensions.get('window');
const ROLES = ['Bird Watcher', 'Photographer', 'Researcher', 'Student'];

const GetStartedScreen = ({ navigation }) => {
  const { register, isLoading } = useContext(AuthContext);
  
  // Step Management: 1 = Credentials, 2 = Role Selection
  const [step, setStep] = useState(1);
  
  // Form State
  const [full_name, setfull_name] = useState('');
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [selectedRole, setSelectedRole] = useState('Bird Watcher');

  const validateStepOne = () => {
    if (!full_name.trim() || !username.trim() || !phone.trim() || !password.trim()) {
      Alert.alert("Required", "Please fill in all fields to proceed.");
      return;
    }
    if (phone.length !== 10) {
      Alert.alert("Invalid Phone", "Please enter a valid 10-digit mobile number.");
      return;
    }
    if (password.length < 6) {
      Alert.alert("Security", "Password must be at least 6 characters long.");
      return;
    }
    setStep(2); // Progress to Role Selection
  };

  const handleFinalSignup = async () => {
    // Final database call to Supabase
    await register(full_name.trim(), username.trim(), phone, password, selectedRole);
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView 
        behavior={Platform.OS === "ios" ? "padding" : "height"} 
        style={{ flex: 1 }}
      >
        <ScrollView contentContainerStyle={styles.scrollContainer} showsVerticalScrollIndicator={false}>
          
          {/* Header Row */}
          <View style={styles.headerRow}>
            <TouchableOpacity 
              onPress={() => step === 2 ? setStep(1) : navigation.goBack()}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <MaterialCommunityIcons 
                name={step === 2 ? "arrow-left" : "close"} 
                size={24} 
                color="#1F2937" 
              />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>{step === 1 ? "Get Started" : "Profile Setup"}</Text>
            <View style={{ width: 24 }} />
          </View>

          <View style={styles.content}>
            {/* Dynamic Progress Indicator */}
            <View style={styles.progressWrapper}>
                <View style={[styles.progressBar, { width: step === 1 ? '50%' : '100%' }]} />
            </View>

            <View style={styles.textContainer}>
              <Text style={styles.title}>
                {step === 1 ? "Create Account" : "Tell us about you"}
              </Text>
              <Text style={styles.subtitle}>
                {step === 1 
                  ? "Enter your credentials to join the Bird Trails community." 
                  : "Select the role that best describes your interest in birding."}
              </Text>
            </View>

            {step === 1 ? (
              /* --- STEP 1: CREDENTIALS --- */
              <View style={styles.formSection}>
                <View style={styles.inputWrapper}>
                  <MaterialCommunityIcons name="account-outline" size={20} color="#6B7280" style={styles.icon} />
                  <TextInput
                    style={styles.input}
                    placeholder="Full Name"
                    placeholderTextColor="#9CA3AF"
                    value={full_name}
                    onChangeText={setfull_name}
                    autoCapitalize="words"
                  />
                </View>
                <View style={styles.inputWrapper}>
                  <MaterialCommunityIcons name="at" size={20} color="#6B7280" style={styles.icon} />
                  <TextInput
                    style={styles.input}
                    placeholder="Username"
                    placeholderTextColor="#9CA3AF"
                    value={username}
                    onChangeText={setUsername}
                    autoCapitalize="words"
                  />
                </View>

                <View style={styles.inputWrapper}>
                  <MaterialCommunityIcons name="phone-outline" size={20} color="#6B7280" style={styles.icon} />
                  <TextInput
                    style={styles.input}
                    placeholder="Mobile Number"
                    placeholderTextColor="#9CA3AF"
                    keyboardType="phone-pad"
                    value={phone}
                    onChangeText={setPhone}
                    maxLength={10}
                  />
                </View>

                <View style={styles.inputWrapper}>
                  <MaterialCommunityIcons name="lock-outline" size={20} color="#6B7280" style={styles.icon} />
                  <TextInput
                    style={styles.input}
                    placeholder="Password"
                    placeholderTextColor="#9CA3AF"
                    secureTextEntry
                    value={password}
                    onChangeText={setPassword}
                  />
                </View>

                <TouchableOpacity style={styles.primaryButton} onPress={validateStepOne}>
                  <Text style={styles.primaryButtonText}>Next Step</Text>
                  <MaterialCommunityIcons name="chevron-right" size={20} color="#FFF" />
                </TouchableOpacity>
              </View>
            ) : (
              /* --- STEP 2: ROLE SELECTION --- */
              <View style={styles.formSection}>
                <Text style={styles.label}>Identify your role</Text>
                <View style={styles.roleGrid}>
                  {ROLES.map((role) => (
                    <TouchableOpacity 
                      key={role} 
                      style={[styles.roleChip, selectedRole === role && styles.roleActive]}
                      onPress={() => setSelectedRole(role)}
                    >
                      <Text style={[styles.roleText, selectedRole === role && styles.roleTextActive]}>
                        {role}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <TouchableOpacity 
                  style={[styles.primaryButton, { marginTop: 40 }]} 
                  onPress={handleFinalSignup}
                  disabled={isLoading}
                >
                  {isLoading ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.primaryButtonText}>Complete Signup</Text>
                  )}
                </TouchableOpacity>
              </View>
            )}

            {step === 1 && (
              <View style={styles.footer}>
                <Text style={styles.footerText}>Already have an account? </Text>
                <TouchableOpacity onPress={() => navigation.navigate('Login')}>
                  <Text style={styles.footerLink}>Log In</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F9FAFB' },
  scrollContainer: { flexGrow: 1 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 20,
    marginBottom: 10,
  },
  headerTitle: { fontSize: 18, fontWeight: '600', color: '#111827' },
  content: { flex: 1, paddingHorizontal: 24, justifyContent: 'center', paddingBottom: 40 },
  progressWrapper: { height: 4, backgroundColor: '#E5E7EB', borderRadius: 2, marginBottom: 40, overflow: 'hidden' },
  progressBar: { height: '100%', backgroundColor: '#8EAC91' },
  textContainer: { marginBottom: 35 },
  title: { fontSize: 28, fontWeight: '700', color: '#111827', marginBottom: 12 },
  subtitle: { fontSize: 15, color: '#6B7280', lineHeight: 22 },
  formSection: { gap: 16 },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 12,
    paddingHorizontal: 16,
    height: 60,
  },
  icon: { marginRight: 12 },
  input: { flex: 1, fontSize: 16, color: '#111827' },
  primaryButton: {
    flexDirection: 'row',
    height: 56,
    borderRadius: 28,
    backgroundColor: '#8EAC91',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 10,
    elevation: 2,
    gap: 8,
  },
  primaryButtonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  label: { fontSize: 14, fontWeight: '700', color: '#374151', marginBottom: 8 },
  roleGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  roleChip: { 
    paddingHorizontal: 20, 
    paddingVertical: 12, 
    borderRadius: 24, 
    borderWidth: 1, 
    borderColor: '#E5E7EB', 
    backgroundColor: '#fff' 
  },
  roleActive: { backgroundColor: '#8EAC91', borderColor: '#8EAC91' },
  roleText: { fontSize: 14, color: '#374151', fontWeight: '600' },
  roleTextActive: { color: '#fff' },
  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: 30 },
  footerText: { color: '#6B7280', fontSize: 14 },
  footerLink: { color: '#387C44', fontWeight: '700' },
});

export default GetStartedScreen;