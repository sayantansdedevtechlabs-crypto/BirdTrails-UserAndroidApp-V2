import React, { useContext, useEffect } from 'react';
import { View, ActivityIndicator, StatusBar } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

// Context
import { AuthProvider, AuthContext } from './src/context/AuthContext';
import { ObservationProvider } from './src/context/ObservationContext';

import SystemNavigationBar from 'react-native-system-navigation-bar';

// Navigators
import AuthStack from './src/navigation/AuthStack';
import MainTabNavigator from './src/navigation/MainTabNavigator';

// Screens
import BirdDetailScreen from './src/screens/directory/BirdDetailScreen';
import ObservationModeScreen from './src/screens/observation/ObservationModeScreen';
import SelectSpeciesScreen from './src/screens/observation/random/SelectSpeciesScreen';
import AddDetailsScreen from './src/screens/observation/random/AddDetailsScreen';
import SuccessScreen from './src/screens/observation/random/SuccessScreen';

import CensusSetupScreen from './src/screens/observation/census/CensusSetupScreen';

// ➤ IMPORT THE NEW ISOLATED TRACKING MODES
// (Be sure to adjust these paths based on exactly where you saved the new files!)
import PointCountMode from '/Users/sayantan_banerjee/Documents/EKW-Bird_Trail_App/BOTH/BirdTrailsApp/src/screens/dashboard/PointCountMode.js';
import TotalCountMode from '/Users/sayantan_banerjee/Documents/EKW-Bird_Trail_App/BOTH/BirdTrailsApp/src/screens/dashboard/TotalCountMode.js';

// Old Census Screens (Kept just in case you still need them elsewhere)
import TotalCountScreen from './src/screens/observation/census/total_count/TotalCountScreen';
import PointCountScreen from './src/screens/observation/census/PointCountScreen';
import CensusSelectBirdScreen from './src/screens/observation/census/SelectBirdScreen';

import LogBirdDetailScreen from './src/screens/dashboard/LogBirdDetailScreen';

import AssignmentsScreen from '/Users/sayantan_banerjee/Documents/EKW-Bird_Trail_App/BOTH/BirdTrailsApp/src/screens/dashboard/AssignmentsScreen.js'; 
import AssignmentDetailScreen from '/Users/sayantan_banerjee/Documents/EKW-Bird_Trail_App/BOTH/BirdTrailsApp/src/screens/dashboard/AssignmentDetailScreen.js'; 

import BirdIdWizardScreen from './src/screens/dashboard/BirdWizardScreen.js';
import SettingsScreen from './src/screens/dashboard/SettingsScreen';
import EditProfileScreen from '/Users/sayantan_banerjee/Documents/EKW-Bird_Trail_App/BOTH/BirdTrailsApp/src/screens/settings/EditProfileScreen.js'; 

const Stack = createNativeStackNavigator();

const AppNav = () => {
  const { isLoading, userToken } = useContext(AuthContext);
  
  // ➤ ACTIVATE IMMERSIVE MODE
  useEffect(() => {
    // 1. Hide the bottom navigation bar
    SystemNavigationBar.navigationHide();
    
    // 2. Enable "Sticky Immersive" (Swipe up to reveal, auto-hide after few seconds)
    SystemNavigationBar.stickyImmersive();
  }, []);

  if (isLoading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color="#4CAF50" />
      </View>
    );
  }

  return (
    <NavigationContainer>
      <StatusBar hidden={true} />
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {userToken !== null ? (
          // ➤ LOGGED IN STACK
          <>
            {/* Main Tab Bar */}
            <Stack.Screen name="MainApp" component={MainTabNavigator} />
            
            {/* Observation Flow */}
            <Stack.Screen name="ObservationMode" component={ObservationModeScreen} />
            <Stack.Screen name="RandomObservation" component={SelectSpeciesScreen} />
            <Stack.Screen name="AddDetails" component={AddDetailsScreen} />
            
            {/* ➤ NEW ISOLATED DISPATCH WORKFLOWS */}
            {/* gestureEnabled: false prevents accidental swipe-to-go-back during active tracking */}
            <Stack.Screen name="PointCountMode" component={PointCountMode} options={{ gestureEnabled: false }} />
            <Stack.Screen name="TotalCountMode" component={TotalCountMode} options={{ gestureEnabled: false }} />

            {/* Old Census Routes */}
            <Stack.Screen name="CensusSetup" component={CensusSetupScreen} />
            <Stack.Screen name="PointCount" component={PointCountScreen} options={{ gestureEnabled: false }} />
            <Stack.Screen name="TotalCount" component={TotalCountScreen} options={{ gestureEnabled: false }} />
            <Stack.Screen name="CensusSelectBird" component={CensusSelectBirdScreen} options={{ presentation: 'modal' }} />
            
            {/* Dashboard & Utilities */}
            <Stack.Screen name="LogDetail" component={LogBirdDetailScreen} />
            <Stack.Screen name="BirdIdWizard" component={BirdIdWizardScreen} options={{ headerShown: false }} />
            <Stack.Screen name="Settings" component={SettingsScreen} />
            <Stack.Screen name="EditProfile" component={EditProfileScreen} />
            
            {/* Assignments Flow */}
            <Stack.Screen name="Assignments" component={AssignmentsScreen} options={{ headerShown: false }} />
            <Stack.Screen name="AssignmentDetail" component={AssignmentDetailScreen} options={{ headerShown: false }} />

            <Stack.Screen name="ObservationSuccess" component={SuccessScreen} options={{ gestureEnabled: false }} />
            
            {/* Detail Screen */}
            <Stack.Screen 
              name="BirdDetail" 
              component={BirdDetailScreen}
              options={{ 
                presentation: 'card', 
                animation: 'slide_from_right' 
              }} 
            />
          </>
        ) : (
          // ➤ AUTH STACK
          <Stack.Screen name="Auth" component={AuthStack} />
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
};

const App = () => {
  return (
    <AuthProvider>
      {/* ➤ WRAP WITH OBSERVATION PROVIDER */}
      <ObservationProvider>
        <AppNav />
      </ObservationProvider>
    </AuthProvider>
  );
};

export default App;