import React, { createContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../config/supabaseClient';

export const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [isLoading, setIsLoading] = useState(true);
  const [userToken, setUserToken] = useState(null);
  const [userData, setUserData] = useState(null);

  // Check login status on app start
  const isLoggedIn = async () => {
    try {
      setIsLoading(true);
      const token = await AsyncStorage.getItem('userToken');
      const data = await AsyncStorage.getItem('userData');
      
      if (token) {
        setUserToken(token);
        setUserData(JSON.parse(data));
      }
    } catch (e) {
      console.log(`isLoggedIn error: ${e}`);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    isLoggedIn();
  }, []);

  // ➤ Production Login Logic
  const login = async (username, password) => {
    setIsLoading(true);
    try {
      const { data, error } = await supabase
        .from('app_users')
        .select('*')
        .eq('username', username)
        .eq('password', password) 
        .single();

      if (error || !data) {
        alert("Invalid Username or Password");
      } else {
        // Save full session including Role
        setUserToken(data.id);
        setUserData(data);
        await AsyncStorage.setItem('userToken', data.id.toString());
        await AsyncStorage.setItem('userData', JSON.stringify(data));
      }
    } catch (e) {
      console.log(`Login Error: ${e}`);
      alert("An unexpected error occurred during login.");
    } finally {
      setIsLoading(false);
    }
  };

  // ➤ Updated Production Signup Logic with Role
  const register = async (full_name, username, phone, password, role) => {
    setIsLoading(true);
    try {
      // ➤ FIX: Hard-wipe any lingering offline data before a new user is created
      await AsyncStorage.removeItem('local_observations');

      const { data, error } = await supabase
        .from('app_users')
        .insert([{ 
          full_name,
          username, 
          phone_number: phone, 
          password,
          role: role 
        }])
        .select()
        .single();

      if (error) {
        if (error.code === '23505') {
          alert("This username or phone number is already taken.");
        } else {
          alert(error.message);
        }
      } else {
        // Auto-login after successful registration
        setUserToken(data.id);
        setUserData(data);
        await AsyncStorage.setItem('userToken', data.id.toString());
        await AsyncStorage.setItem('userData', JSON.stringify(data));
      }
    } catch (e) {
      console.log(`Register Error: ${e}`);
      alert("An unexpected error occurred during signup.");
    } finally {
      setIsLoading(false);
    }
  };

  // ➤ Logout Function
  const logout = async () => {
    setIsLoading(true);
    try {
      setUserToken(null);
      setUserData(null);
      await AsyncStorage.removeItem('userToken');
      await AsyncStorage.removeItem('userData');
      
      // ➤ FIX: Destroy offline logs so the next user doesn't see them
      await AsyncStorage.removeItem('local_observations'); 
    } catch (e) {
      console.log(`Logout Error: ${e}`);
    } finally {
      setIsLoading(false);
    }
  };

  // ➤ Delete User Function
  const deleteUser = async () => {
    setIsLoading(true);
    try {
      if (!userToken) return;

      // 1. Delete from Supabase Database
      const { error } = await supabase
        .from('app_users')
        .delete()
        .eq('id', userToken);

      if (error) {
        throw error;
      }

      // 2. Clear Local Storage & State
      setUserToken(null);
      setUserData(null);
      await AsyncStorage.removeItem('userToken');
      await AsyncStorage.removeItem('userData');
      
      // ➤ FIX: Destroy offline logs so they don't bleed into a new account
      await AsyncStorage.removeItem('local_observations'); 

    } catch (e) {
      console.log(`Delete User Error: ${e.message}`);
      throw e; 
    } finally {
      setIsLoading(false);
    }
  };

  // ➤ Update User Profile Function
  const updateUserProfile = async (updates) => {
    try {
      if (!userToken) throw new Error("No user logged in.");

      const { data, error } = await supabase
        .from('app_users')
        .update(updates)
        .eq('id', userToken)
        .select()
        .single();

      if (error) throw error;

      setUserData(data);
      await AsyncStorage.setItem('userData', JSON.stringify(data));
      
      return { success: true };
    } catch (e) {
      console.log(`Update Profile Error: ${e.message}`);
      if (e.code === '23505') {
         return { success: false, message: "That username or phone number is already taken." };
      }
      return { success: false, message: e.message };
    }
  };

  return (
    <AuthContext.Provider value={{ 
      login, 
      register, 
      logout, 
      deleteUser, 
      updateUserProfile, 
      isLoading, 
      userToken, 
      userData 
    }}>
      {children}
    </AuthContext.Provider>
  );
};