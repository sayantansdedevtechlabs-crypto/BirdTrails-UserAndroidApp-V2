import React, { useState, useContext, useRef, useEffect } from 'react';
import { 
  View, 
  Text, 
  TextInput, 
  TouchableOpacity, 
  StyleSheet, 
  SafeAreaView, 
  KeyboardAvoidingView, 
  Platform,
  Dimensions,
  Keyboard,
  Alert
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AuthContext } from '../../context/AuthContext';

const { width } = Dimensions.get('window');

const OtpScreen = ({ navigation, route }) => {
  const { login } = useContext(AuthContext);
  const [otp, setOtp] = useState('');
  const inputRef = useRef(null);
  
  // Extract phone number safely
  const { phoneNumber } = route.params || { phoneNumber: '' };

  // Auto-focus the hidden input on mount
  useEffect(() => {
    setTimeout(() => {
      inputRef.current?.focus();
    }, 100);
  }, []);

  // ➤ UPDATED VERIFY LOGIC
  const handleVerify = async () => {
    // 1. Here you would verify the OTP with your backend
    // For now, we assume 6 digits = success

    try {
      // 2. Check if user already has a profile saved locally
      const userProfile = await AsyncStorage.getItem('user_profile');

      if (userProfile) {
        // Profile exists -> Log them in (Go to Home)
        login();
      } else {
        // No Profile -> Go to Create Profile Screen
        navigation.navigate('CreateProfile', { phoneNumber: phoneNumber });
      }
    } catch (e) {
      console.log("Error checking profile:", e);
      // Fallback safety
      login();
    }
  };

  // Render the 6 circles based on the single hidden input's value
  const renderOtpCircles = () => {
    const circles = [];
    for (let i = 0; i < 6; i++) {
      const digit = otp[i] || '';
      const isFocused = i === otp.length;
      const isFilled = i < otp.length;

      circles.push(
        <View 
          key={i} 
          style={[
            styles.circleInput,
            isFocused && styles.circleFocused,
            isFilled && styles.circleFilled
          ]}
        >
          <Text style={styles.digitText}>{digit}</Text>
        </View>
      );
    }
    return circles;
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView 
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        {/* Header Row */}
        <View style={styles.headerRow}>
          <TouchableOpacity 
            onPress={() => navigation.goBack()}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <MaterialCommunityIcons name="arrow-left" size={24} color="#1F2937" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Verify Phone</Text>
          <View style={{ width: 24 }} />
        </View>

        <View style={styles.content}>
          {/* Main Text */}
          <View style={styles.textContainer}>
            <Text style={styles.title}>Enter verification code</Text>
            <Text style={styles.subtitle}>
              We sent a 6-digit code to {phoneNumber ? `+91 ${phoneNumber}` : 'your phone'}
            </Text>
          </View>

          {/* OTP Input Section */}
          <View style={styles.otpContainer}>
             {/* Invisible Input capturing keystrokes */}
            <TextInput
              ref={inputRef}
              style={styles.hiddenInput}
              keyboardType="number-pad"
              maxLength={6}
              value={otp}
              onChangeText={setOtp}
              autoFocus={true}
              caretHidden={true}
            />
            
            {/* Visible Circles Layer */}
            <TouchableOpacity 
              style={styles.circlesRow} 
              activeOpacity={1} 
              onPress={() => inputRef.current?.focus()}
            >
              {renderOtpCircles()}
            </TouchableOpacity>
          </View>

          {/* Verify Button */}
          <TouchableOpacity 
            style={[
              styles.primaryButton, 
              { backgroundColor: otp.length === 6 ? '#8EAC91' : '#A9C2AD' }
            ]}
            onPress={handleVerify}
            disabled={otp.length !== 6}
          >
            <Text style={styles.primaryButtonText}>Verify & Continue</Text>
          </TouchableOpacity>

          {/* Resend Text */}
          <View style={styles.resendContainer}>
            <Text style={styles.resendText}>Didn't receive code? Resend in 55s</Text>
          </View>

        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { 
    flex: 1, 
    backgroundColor: '#F9FAFB' 
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 20,
    marginBottom: 40,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#111827',
  },
  content: { 
    flex: 1, 
    paddingHorizontal: 20,
    alignItems: 'center',
    paddingTop: 20,
  },
  textContainer: {
    width: '100%',
    marginBottom: 40,
    alignItems: 'center',
  },
  title: { 
    fontSize: 22, 
    fontWeight: '600', 
    color: '#111827', 
    marginBottom: 10 
  },
  subtitle: { 
    fontSize: 14, 
    color: '#6B7280', 
    textAlign: 'center',
    maxWidth: '80%'
  },
  // OTP Styles
  otpContainer: {
    width: '100%',
    alignItems: 'center',
    marginBottom: 40,
    height: 60,
    justifyContent: 'center'
  },
  hiddenInput: {
    position: 'absolute',
    width: '100%', 
    height: 60,
    opacity: 0, 
    zIndex: 2,
  },
  circlesRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 10,
    width: '100%',
  },
  circleInput: {
    width: 45,
    height: 45,
    borderRadius: 22.5, 
    borderWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  circleFocused: {
    borderColor: '#8EAC91', 
    borderWidth: 1.5,
  },
  circleFilled: {
    borderColor: '#D1D5DB',
    backgroundColor: '#F9FAFB',
  },
  digitText: {
    fontSize: 20,
    fontWeight: '600',
    color: '#111827',
  },
  // Button Styles
  primaryButton: {
    width: '100%',
    height: 54,
    borderRadius: 27,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 30,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  primaryButtonText: { 
    color: '#FFFFFF', 
    fontSize: 16, 
    fontWeight: '600' 
  },
  resendContainer: {
    marginTop: 10,
  },
  resendText: {
    color: '#6B7280',
    fontSize: 14,
  }
});

export default OtpScreen;