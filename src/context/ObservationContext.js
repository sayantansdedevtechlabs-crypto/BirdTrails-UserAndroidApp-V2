import React, { createContext, useState, useEffect, useContext } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../config/supabaseClient';
import { AuthContext } from './AuthContext'; 

export const ObservationContext = createContext();

export const ObservationProvider = ({ children }) => {
  const { userToken } = useContext(AuthContext); 
  
  const [observations, setObservations] = useState([]);
  const [isSyncing, setIsSyncing] = useState(false);

  // ➤ UPGRADED: Watch the userToken. Load local, then fetch cloud!
  useEffect(() => {
    if (userToken) {
      loadLocalLogs();
      fetchCloudLogs(userToken); // ➤ NEW: Download history from Supabase
    } else {
      setObservations([]); 
    }
  }, [userToken]);

  const loadLocalLogs = async () => {
    try {
      const storedLogs = await AsyncStorage.getItem('local_observations');
      if (storedLogs) {
        let parsedLogs = JSON.parse(storedLogs);
        const fixedLogs = parsedLogs.map((log, index) => ({
          ...log,
          id: log.id ? String(log.id) : `${Date.now()}-${index}`
        }));
        setObservations(fixedLogs);
      }
    } catch (e) {
      console.error("Failed to load logs:", e);
    }
  };

  // ➤ NEW: PULL ENGINE - Downloads existing logs from the cloud
  const fetchCloudLogs = async (userId) => {
    try {
      const { data, error } = await supabase
        .from('observations')
        .select('*')
        .eq('user_id', userId)
        .order('timestamp', { ascending: false });

      if (error) throw error;

      if (data) {
        // Convert Supabase database format (snake_case) back to Mobile format (camelCase)
        const cloudLogs = data.map(dbLog => ({
          id: dbLog.id, // Using the real Cloud UUID
          type: dbLog.obs_type || 'random',
          birdName: dbLog.bird_name,
          count: dbLog.count,
          locationName: dbLog.location_name,
          lat: dbLog.lat,
          lng: dbLog.lng,
          notes: dbLog.notes,
          censusData: dbLog.census_data,
          imageUri: dbLog.image_uri,
          timestamp: dbLog.timestamp,
          isSynced: true, // Anything coming from the cloud is safely synced
          needsFeedback: dbLog.needs_feedback,
          feedbackStatus: dbLog.feedback_status
        }));

        setObservations(prevLogs => {
          // Keep any logs that the user just created offline (unsynced)
          const unsyncedLogs = prevLogs.filter(log => !log.isSynced);
          
          // Merge offline logs with the newly downloaded cloud logs
          const mergedLogs = [...unsyncedLogs, ...cloudLogs];
          
          // Sort them by newest first
          mergedLogs.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

          AsyncStorage.setItem('local_observations', JSON.stringify(mergedLogs));
          return mergedLogs;
        });
      }
    } catch (e) {
      console.error("Error fetching cloud logs:", e);
    }
  };

  const addObservation = async (newLog) => {
    try {
      const logWithId = {
        ...newLog,
        id: newLog.id ? String(newLog.id) : String(Date.now()),
        isSynced: false 
      };

      setObservations(prevLogs => {
        const updatedLogs = [logWithId, ...prevLogs];
        AsyncStorage.setItem('local_observations', JSON.stringify(updatedLogs));
        return updatedLogs;
      });
    } catch (e) {
      console.error("Failed to save log:", e);
    }
  };

  const updateObservation = async (id, updatedData) => {
    try {
      let targetLog = null;

      setObservations(prevLogs => {
        const updatedLogs = prevLogs.map(log => {
          if (String(log.id) === String(id)) {
            targetLog = { ...log, ...updatedData };
            return targetLog;
          }
          return log;
        });
        AsyncStorage.setItem('local_observations', JSON.stringify(updatedLogs));
        return updatedLogs;
      });

      if (targetLog && targetLog.isSynced) {
        const dbUpdatePayload = {};
        
        if (updatedData.needsFeedback !== undefined) dbUpdatePayload.needs_feedback = updatedData.needsFeedback;
        if (updatedData.feedbackStatus !== undefined) dbUpdatePayload.feedback_status = updatedData.feedbackStatus;
        
        const { error } = await supabase
          .from('observations')
          .update(dbUpdatePayload)
          .eq('timestamp', targetLog.timestamp);

        if (error) throw error;
      }
    } catch (e) {
      console.error("Failed to update log:", e);
    }
  };

  const deleteObservation = async (id, userId) => {
    try {
      const logToDelete = observations.find(obs => String(obs.id) === String(id));
      if (!logToDelete) return { success: false, message: "Log not found" };

      if (logToDelete.isSynced && userId) {
        const { error } = await supabase
          .from('observations')
          .delete()
          .eq('user_id', userId)
          .eq('timestamp', logToDelete.timestamp);

        if (error) throw error;
      }

      setObservations(prevLogs => {
        const updatedLogs = prevLogs.filter(obs => String(obs.id) !== String(id));
        AsyncStorage.setItem('local_observations', JSON.stringify(updatedLogs));
        return updatedLogs;
      });
      
      return { success: true };
    } catch (e) {
      console.error("Failed to delete log remotely:", e.message);
      return { success: false, message: e.message };
    }
  };

  const deleteAllLogs = async () => {
    try {
      setObservations([]);
      await AsyncStorage.removeItem('local_observations');
    } catch (e) {
      console.error("Error clearing logs:", e);
    }
  };

  const syncToDatabase = async (userId) => {
    if (!userId || observations.length === 0) return;
    const unsynced = observations.filter(obs => !obs.isSynced);
    if (unsynced.length === 0) return;

    setIsSyncing(true);

    try {
      const uploadData = unsynced.map(obs => ({
        user_id: userId,
        obs_type: obs.type || 'random', 
        bird_name: obs.type === 'random' ? obs.birdName : null,
        count: obs.type === 'random' ? parseInt(obs.count || 1) : null,
        location_name: obs.locationName || 'East Kolkata Wetlands',
        lat: obs.lat || null,
        lng: obs.lng || null,
        notes: obs.notes || '',
        census_data: (obs.type === 'point_count' || obs.type === 'total_count') ? obs.censusData : null, 
        image_uri: obs.imageUri || null,
        timestamp: obs.timestamp || new Date().toISOString(),
        needs_feedback: obs.needsFeedback ? true : false,
        feedback_status: obs.feedbackStatus || null
      }));

      // ➤ Fix: Capture the returned data so we can grab the real Cloud IDs
      const { data, error } = await supabase.from('observations').insert(uploadData).select();
      if (error) throw error;

      setObservations(prevLogs => {
        const updatedLogs = prevLogs.map(obs => {
          if (!obs.isSynced) {
            // Find the matching log from Supabase to grab its real UUID
            const cloudMatch = data.find(d => d.timestamp === obs.timestamp);
            return { ...obs, id: cloudMatch ? cloudMatch.id : obs.id, isSynced: true };
          }
          return obs;
        });
        AsyncStorage.setItem('local_observations', JSON.stringify(updatedLogs));
        return updatedLogs;
      });
    } catch (error) {
      console.error("Sync failed:", error.message);
    } finally {
      setIsSyncing(false);
    }
  };

  const syncSingleLog = async (logId, userId) => {
    if (!userId) return;

    const logToSync = observations.find(obs => String(obs.id) === String(logId));
    if (!logToSync || logToSync.isSynced) return;

    setIsSyncing(true);

    try {
      const uploadData = {
        user_id: userId,
        obs_type: logToSync.type || 'random', 
        bird_name: logToSync.type === 'random' ? logToSync.birdName : null,
        count: logToSync.type === 'random' ? parseInt(logToSync.count || 1) : null,
        location_name: logToSync.locationName || 'East Kolkata Wetlands',
        lat: logToSync.lat || null,
        lng: logToSync.lng || null,
        notes: logToSync.notes || '',
        census_data: (logToSync.type === 'point_count' || logToSync.type === 'total_count') ? logToSync.censusData : null, 
        image_uri: logToSync.imageUri || null,
        timestamp: logToSync.timestamp || new Date().toISOString(),
        needs_feedback: logToSync.needsFeedback ? true : false,
        feedback_status: logToSync.feedbackStatus || null
      };

      const { data, error } = await supabase.from('observations').insert([uploadData]).select();
      if (error) throw error;

      setObservations(prevLogs => {
        const updatedLogs = prevLogs.map(obs => 
            String(obs.id) === String(logId) ? { ...obs, id: data[0].id, isSynced: true } : obs
        );
        AsyncStorage.setItem('local_observations', JSON.stringify(updatedLogs));
        return updatedLogs;
      });
    } catch (error) {
      console.error(`Single sync failed for ${logId}:`, error.message);
      alert("Failed to sync observation to the server.");
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <ObservationContext.Provider value={{ 
        observations, 
        addObservation, 
        updateObservation, 
        deleteObservation, 
        deleteAllLogs, 
        syncToDatabase, 
        syncSingleLog, 
        isSyncing 
    }}>
      {children}
    </ObservationContext.Provider>
  );
};