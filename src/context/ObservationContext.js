import React, { createContext, useState, useEffect, useContext } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../config/supabaseClient';
import { AuthContext } from './AuthContext';

export const ObservationContext = createContext();

const PHOTO_BUCKET = 'bird_images'; // same public bucket the admin portal already uses

/* ------------------------------------------------------------------
   PHOTO HELPERS
   Root cause of the "no picture after sign out" problem:
   the app saved the picture in `birdImage`, but the upload only sent
   `imageUri` (which was never set), so the cloud copy had no picture.
------------------------------------------------------------------- */

// Uploads a photo taken on this phone (file://...) and returns a public link, or null on failure
const uploadLocalPhoto = async (uri, userId) => {
  try {
    const ext = (uri.split('?')[0].split('.').pop() || 'jpg').toLowerCase();
    const isPng = ext === 'png';
    const contentType = isPng ? 'image/png' : 'image/jpeg';
    const fileName = `${Date.now()}_${Math.random().toString(36).slice(2)}.${isPng ? 'png' : 'jpg'}`;
    const path = `observations/${userId}/${fileName}`;

    // FormData is the upload format that works reliably in React Native
    const formData = new FormData();
    formData.append('file', { uri, name: fileName, type: contentType });

    const { error } = await supabase.storage.from(PHOTO_BUCKET).upload(path, formData, { contentType });
    if (error) throw error;

    const { data } = supabase.storage.from(PHOTO_BUCKET).getPublicUrl(path);
    return data.publicUrl;
  } catch (e) {
    console.warn('Photo upload failed, syncing the log without it:', e.message);
    return null;
  }
};

// Works out which picture a log should send to the cloud
const resolveImageForCloud = async (obs, userId) => {
  const raw = obs.imageUri || (obs.birdImage && obs.birdImage.uri) || (typeof obs.birdImage === 'string' ? obs.birdImage : null);
  if (!raw || typeof raw !== 'string') return null;
  if (/^https?:/i.test(raw)) return raw; // bird-directory photos are already web links
  if (/^(file|content):/i.test(raw)) return uploadLocalPhoto(raw, userId); // photo taken on this phone
  return null;
};

const isCensusType = (type) => type === 'point_count' || type === 'total_count' || type === 'census';

// Builds the row that is sent to the `observations` table
const buildCloudRow = (obs, userId, imageUrl) => ({
  user_id: userId,
  obs_type: obs.type || 'random',
  bird_name: obs.type === 'random' ? obs.birdName : null,
  count: obs.type === 'random' ? parseInt(obs.count || 1, 10) : null,
  location_name: obs.locationName || 'East Kolkata Wetlands',
  lat: obs.lat || null,
  lng: obs.lng || null,
  notes: obs.notes || '',
  census_data: (obs.type === 'point_count' || obs.type === 'total_count') ? obs.censusData : null,
  image_uri: imageUrl || null,
  timestamp: obs.timestamp || new Date().toISOString(),
  needs_feedback: obs.needsFeedback ? true : false,
  feedback_status: obs.feedbackStatus || null,
  // Habitat details (the admin portal already reads these two columns)
  flora: obs.flora || null,
  water_body: obs.waterBody || null,
});

// Inserts rows. If the database does not have the flora / water_body columns yet,
// it retries without them, so syncing never breaks.
const insertObservationRows = async (rows) => {
  let result = await supabase.from('observations').insert(rows).select();
  if (result.error && /column|PGRST204|42703/i.test(`${result.error.code} ${result.error.message}`)) {
    console.warn('flora / water_body columns are missing in `observations`; syncing without them.');
    const stripped = rows.map(({ flora, water_body, ...rest }) => rest);
    result = await supabase.from('observations').insert(stripped).select();
  }
  return result;
};

// Adds the bird's picture and scientific name (from the bird directory) to logs that came from the cloud
const enrichWithDirectory = async (logs) => {
  const names = [...new Set(logs.filter((l) => l.type === 'random' && l.birdName).map((l) => l.birdName))];
  if (names.length === 0) return logs;
  try {
    const { data, error } = await supabase.from('birds').select('common_name, scientific_name, image_url, photos').in('common_name', names);
    if (error || !data) return logs;

    const byName = new Map(data.map((b) => [b.common_name, b]));
    const firstPhotoUrl = (b) => {
      if (Array.isArray(b.photos) && b.photos.length > 0) {
        const p = b.photos[0];
        const url = typeof p === 'string' ? p : p && p.url;
        if (url) return url;
      }
      return b.image_url || null;
    };

    return logs.map((l) => {
      if (l.type !== 'random') return l;
      const b = byName.get(l.birdName);
      const uri = l.imageUri || (b ? firstPhotoUrl(b) : null);
      return {
        ...l,
        birdSci: l.birdSci || (b ? b.scientific_name : undefined),
        imageUri: uri || l.imageUri,
        birdImage: uri ? { uri } : l.birdImage,
      };
    });
  } catch (e) {
    console.warn('Could not load bird directory details:', e.message);
    return logs;
  }
};

export const ObservationProvider = ({ children }) => {
  const { userToken } = useContext(AuthContext);

  const [observations, setObservations] = useState([]);
  const [isSyncing, setIsSyncing] = useState(false);

  // Watch the userToken: load local logs first, then pull the cloud history
  useEffect(() => {
    if (userToken) {
      (async () => {
        await loadLocalLogs();
        await fetchCloudLogs(userToken);
      })();
    } else {
      setObservations([]);
    }
  }, [userToken]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadLocalLogs = async () => {
    try {
      const storedLogs = await AsyncStorage.getItem('local_observations');
      if (storedLogs) {
        const parsedLogs = JSON.parse(storedLogs);
        const fixedLogs = parsedLogs.map((log, index) => ({
          ...log,
          id: log.id ? String(log.id) : `${Date.now()}-${index}`,
        }));
        setObservations(fixedLogs);
      }
    } catch (e) {
      console.error('Failed to load logs:', e);
    }
  };

  // PULL ENGINE: downloads existing logs from the cloud
  const fetchCloudLogs = async (userId) => {
    try {
      const { data, error } = await supabase.from('observations').select('*').eq('user_id', userId).order('timestamp', { ascending: false });
      if (error) throw error;

      if (data) {
        // Convert the database format (snake_case) back to the mobile format (camelCase)
        const rawCloudLogs = data.map((dbLog) => ({
          id: dbLog.id, // the real cloud UUID
          type: dbLog.obs_type || 'random',
          birdName: dbLog.bird_name,
          count: dbLog.count,
          locationName: dbLog.location_name,
          lat: dbLog.lat,
          lng: dbLog.lng,
          notes: dbLog.notes,
          censusData: dbLog.census_data,
          imageUri: dbLog.image_uri,
          birdImage: dbLog.image_uri ? { uri: dbLog.image_uri } : undefined, // the detail screen reads this field
          flora: dbLog.flora,
          waterBody: dbLog.water_body,
          timestamp: dbLog.timestamp,
          isSynced: true, // anything from the cloud is safely synced
          needsFeedback: dbLog.needs_feedback,
          feedbackStatus: dbLog.feedback_status,
        }));

        // Fill in pictures / scientific names from the bird directory (also repairs older logs saved without a picture)
        const cloudLogs = await enrichWithDirectory(rawCloudLogs);

        setObservations((prevLogs) => {
          // Keep any logs the user just created offline (unsynced)
          const unsyncedLogs = prevLogs.filter((log) => !log.isSynced);
          const mergedLogs = [...unsyncedLogs, ...cloudLogs];
          mergedLogs.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
          AsyncStorage.setItem('local_observations', JSON.stringify(mergedLogs));
          return mergedLogs;
        });
      }
    } catch (e) {
      console.error('Error fetching cloud logs:', e);
    }
  };

  const addObservation = async (newLog) => {
    try {
      const logWithId = {
        ...newLog,
        id: newLog.id ? String(newLog.id) : String(Date.now()),
        isSynced: false,
      };

      setObservations((prevLogs) => {
        const updatedLogs = [logWithId, ...prevLogs];
        AsyncStorage.setItem('local_observations', JSON.stringify(updatedLogs));
        return updatedLogs;
      });
    } catch (e) {
      console.error('Failed to save log:', e);
    }
  };

  const updateObservation = async (id, updatedData) => {
    try {
      let targetLog = null;

      setObservations((prevLogs) => {
        const updatedLogs = prevLogs.map((log) => {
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

        const { error } = await supabase.from('observations').update(dbUpdatePayload).eq('timestamp', targetLog.timestamp);
        if (error) throw error;
      }
    } catch (e) {
      console.error('Failed to update log:', e);
    }
  };

  const deleteObservation = async (id, userId) => {
    try {
      const logToDelete = observations.find((obs) => String(obs.id) === String(id));
      if (!logToDelete) return { success: false, message: 'Log not found' };

      if (logToDelete.isSynced && userId) {
        const { error } = await supabase.from('observations').delete().eq('user_id', userId).eq('timestamp', logToDelete.timestamp);
        if (error) throw error;
      }

      setObservations((prevLogs) => {
        const updatedLogs = prevLogs.filter((obs) => String(obs.id) !== String(id));
        AsyncStorage.setItem('local_observations', JSON.stringify(updatedLogs));
        return updatedLogs;
      });

      return { success: true };
    } catch (e) {
      console.error('Failed to delete log remotely:', e.message);
      return { success: false, message: e.message };
    }
  };

  const deleteAllLogs = async () => {
    try {
      setObservations([]);
      await AsyncStorage.removeItem('local_observations');
    } catch (e) {
      console.error('Error clearing logs:', e);
    }
  };

  // After a successful upload, keep the cloud picture link on the local copy too
  const markSynced = (obs, cloudRow) => ({
    ...obs,
    id: cloudRow ? cloudRow.id : obs.id,
    isSynced: true,
    imageUri: (cloudRow && cloudRow.image_uri) || obs.imageUri,
    birdImage: cloudRow && cloudRow.image_uri ? { uri: cloudRow.image_uri } : obs.birdImage,
  });

  const syncToDatabase = async (userId) => {
    if (!userId || observations.length === 0) return;
    const unsynced = observations.filter((obs) => !obs.isSynced);
    if (unsynced.length === 0) return;

    setIsSyncing(true);

    try {
      // Upload photos first (only photos taken on this phone need uploading)
      const uploadData = await Promise.all(
        unsynced.map(async (obs) => buildCloudRow(obs, userId, await resolveImageForCloud(obs, userId)))
      );

      // Capture the returned data so we can grab the real cloud IDs
      const { data, error } = await insertObservationRows(uploadData);
      if (error) throw error;

      setObservations((prevLogs) => {
        const updatedLogs = prevLogs.map((obs) => {
          if (!obs.isSynced) {
            const cloudMatch = data.find((d) => d.timestamp === obs.timestamp);
            return markSynced(obs, cloudMatch);
          }
          return obs;
        });
        AsyncStorage.setItem('local_observations', JSON.stringify(updatedLogs));
        return updatedLogs;
      });
    } catch (error) {
      console.error('Sync failed:', error.message);
    } finally {
      setIsSyncing(false);
    }
  };

  const syncSingleLog = async (logId, userId) => {
    if (!userId) return;

    const logToSync = observations.find((obs) => String(obs.id) === String(logId));
    if (!logToSync || logToSync.isSynced) return;

    setIsSyncing(true);

    try {
      const imageUrl = await resolveImageForCloud(logToSync, userId);
      const uploadData = buildCloudRow(logToSync, userId, imageUrl);

      const { data, error } = await insertObservationRows([uploadData]);
      if (error) throw error;

      setObservations((prevLogs) => {
        const updatedLogs = prevLogs.map((obs) => (String(obs.id) === String(logId) ? markSynced(obs, data[0]) : obs));
        AsyncStorage.setItem('local_observations', JSON.stringify(updatedLogs));
        return updatedLogs;
      });
    } catch (error) {
      console.error(`Single sync failed for ${logId}:`, error.message);
      alert('Failed to sync observation to the server.');
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <ObservationContext.Provider
      value={{
        observations,
        addObservation,
        updateObservation,
        deleteObservation,
        deleteAllLogs,
        syncToDatabase,
        syncSingleLog,
        isSyncing,
      }}
    >
      {children}
    </ObservationContext.Provider>
  );
};