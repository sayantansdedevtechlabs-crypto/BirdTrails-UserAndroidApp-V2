import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://qdnmqhcbciwmegjsfifw.supabase.co';
const SUPABASE_BUCKET_NAME = "bird_images"
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFkbm1xaGNiY2l3bWVnanNmaWZ3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjM4MzUyMzEsImV4cCI6MjA3OTQxMTIzMX0.IPaakKReIqIv1Xc3DkG66y-nPMXB-6ajJ5AcYkjsxbY';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
console.log("URL:", SUPABASE_URL); 
console.log("KEY:", SUPABASE_ANON_KEY);