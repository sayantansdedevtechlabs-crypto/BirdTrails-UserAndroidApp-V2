import { useState, useEffect, useRef } from 'react';
import Geolocation from '@react-native-community/geolocation';
import * as turf from '@turf/turf';
import { EKW_BOUNDARY } from '/Users/sayantan_banerjee/Documents/EKW-Bird_Trail_App/BOTH/BirdTrailsApp/src/data/ekwBoundary.js';
import { Platform, PermissionsAndroid, AppState, InteractionManager } from 'react-native';

export const useGeofence = () => {
  const [location, setLocation] = useState(null);
  const [isWithinBoundary, setIsWithinBoundary] = useState(false);
  const [loading, setLoading] = useState(true);
  const [debugMsg, setDebugMsg] = useState("Initializing GPS...");
  
  const watchIdRef = useRef(null);

  useEffect(() => {
    let isMounted = true;

    const initLocation = async () => {
      // 1. Stop if App is in background (Prevents silent background crashes)
      if (AppState.currentState !== 'active') {
        console.log("App in background, pausing GPS init...");
        return; 
      }

      // ➤ CRITICAL FIX: Wait for all navigation animations to finish!
      // This completely eliminates the "Activity is null" crash.
      await new Promise(resolve => InteractionManager.runAfterInteractions(resolve));

      if (!isMounted) return;

      // 2. Permission Check (Upgraded for Android 12+ compatibility)
      if (Platform.OS === 'android') {
        try {
            const granted = await PermissionsAndroid.requestMultiple([
              PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
              PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
            ]);

            if (
              granted['android.permission.ACCESS_FINE_LOCATION'] !== PermissionsAndroid.RESULTS.GRANTED &&
              granted['android.permission.ACCESS_COARSE_LOCATION'] !== PermissionsAndroid.RESULTS.GRANTED
            ) {
              setDebugMsg("Permission Denied");
              setLoading(false);
              return;
            }
        } catch (err) {
            console.warn("Permission Error:", err);
            setLoading(false);
            return;
        }
      }

      if (!isMounted) return;

      // 3. Prepare Polygon
      const polyCoords = EKW_BOUNDARY.map(p => [p.longitude, p.latitude]);
      if (polyCoords[0][0] !== polyCoords[polyCoords.length-1][0]) {
          polyCoords.push(polyCoords[0]);
      }
      const ekwPoly = turf.polygon([polyCoords]);

      // 4. Location Handler
      const handlePosition = (position) => {
        if (!isMounted) return;
        const { latitude, longitude } = position.coords;
        setLocation({ latitude, longitude });

        const userPoint = turf.point([longitude, latitude]);
        const isInside = turf.booleanPointInPolygon(userPoint, ekwPoly);

        setIsWithinBoundary(isInside);
        setLoading(false);
        setDebugMsg(`Lat: ${latitude.toFixed(4)}, Lon: ${longitude.toFixed(4)}\n${isInside ? "INSIDE EKW" : "OUTSIDE EKW"}`);
      };

      // 5. Error Handler
      const handleError = (error) => {
        if (!isMounted) return;
        
        // Ignore "Activity is null" errors specifically
        if (error.message && error.message.includes('activity is null')) {
            console.log("GPS paused (Activity null), retrying later...");
            return;
        }

        if (error.code === 3) { 
            setDebugMsg("Weak Signal. Retrying...");
            startWatch(false);
        } else {
            setDebugMsg(`GPS Error: ${error.message}`);
            setLoading(false);
        }
      };

      // 6. Watch Function
      const startWatch = (highAccuracy) => {
        if (watchIdRef.current !== null) Geolocation.clearWatch(watchIdRef.current);

        watchIdRef.current = Geolocation.watchPosition(
          handlePosition,
          handleError,
          { enableHighAccuracy: highAccuracy, distanceFilter: 10, timeout: 20000, maximumAge: 5000 }
        );
      };

      startWatch(true);
    };

    // Run init
    initLocation();

    // Cleanup
    return () => {
      isMounted = false;
      if (watchIdRef.current !== null) {
          Geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  return { location, isWithinBoundary, loading, debugMsg };
};