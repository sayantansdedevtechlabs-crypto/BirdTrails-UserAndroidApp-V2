import pandas as pd
import os
import re

# ==========================================
# ➤ CONFIGURATION
# ==========================================
EXCEL_FILE = '/Users/sayantan_banerjee/Documents/EKW-Bird_Trail_App/BOTH/BirdTrailsApp/src/data/Content_For_Bird_App.xlsx' # Your Excel file
OUTPUT_FILE = '/Users/sayantan_banerjee/Documents/EKW-Bird_Trail_App/BOTH/BirdTrailsApp/src/data/birdData.js'

# ➤ The NEW Clean Folders (Created by rebuild_assets.py)
HD_DIR_NAME = 'birdAssets_HD'
THUMB_DIR_NAME = 'birdAssets_thumb'

# Physical path to check if files exist (relative to script)
HD_CHECK_PATH = os.path.join('/Users/sayantan_banerjee/Documents/EKW-Bird_Trail_App/BOTH/BirdTrailsApp/src/assets/birdDirectory', HD_DIR_NAME)

# ==========================================
# ➤ COLUMN MAPPING (Excel Header -> App Key)
# ==========================================
COLUMN_MAPPING = {
    'Common Name': 'common_name',
    'Scientific Name': 'scientific_name',
    'Local Bengali Name': 'bengali_name',
    'Migratory Status': 'status',
    'Size': 'size',
    'Family': 'family',
    'Category': 'category',
    'IUCN Status': 'iucn_status',
    'Description': 'description',
    'Male Description ': 'male_description', # Note the space
    'Female Description': 'female_description',
    'Distribution': 'distribution'
}

# ==========================================
# ➤ MANUAL MAPPING (Optional)
# Use this if a bird's Excel Name doesn't match its Image Filename
# Format: "Excel Name": "filename_without_extension"
# ==========================================
MANUAL_MAPPINGS = {
    # Example: "White-throated Kingfisher": "white_throated_kingfisher",
    # Most should match automatically now!
}

def clean_name_slug(text):
    """
    Standardize naming: 'Asian Koel' -> 'asian_koel'
    MUST match the logic used in rebuild_assets.py
    """
    if not isinstance(text, str): return ""
    # Remove potential prefixes if they leaked into data (unlikely from Excel, but safe)
    text = text.replace("DSC_", "").replace("IMG_", "")
    
    clean = text.lower().strip()
    clean = clean.replace(' ', '_').replace('-', '_')
    clean = re.sub(r'[^a-z0-9_]', '', clean)
    while '__' in clean:
        clean = clean.replace('__', '_')
    return clean

def clean_text(text):
    """Escape quotes/newlines for JS string safety"""
    if pd.isna(text): return ""
    text = str(text).strip()
    return text.replace('"', '\\"').replace('\n', ' ')

def find_image_filename(bird_name, base_dir):
    """Returns the actual filename (e.g. 'asian_koel.jpg') if found"""
    
    # 1. Check Manual Mapping
    if bird_name in MANUAL_MAPPINGS:
        target_base = MANUAL_MAPPINGS[bird_name]
        for ext in ['.jpg', '.jpeg', '.png', '.webp']:
            if os.path.exists(os.path.join(base_dir, f"{target_base}{ext}")):
                return f"{target_base}{ext}"

    # 2. Auto-Generate Slug
    slug = clean_name_slug(bird_name)
    for ext in ['.jpg', '.jpeg', '.png', '.webp']:
        if os.path.exists(os.path.join(base_dir, f"{slug}{ext}")):
            return f"{slug}{ext}"
    
    # 3. Try Partial Match (Last Resort)
    if os.path.exists(base_dir):
        for file in os.listdir(base_dir):
            if file.lower().startswith(slug) and file.lower().endswith(('jpg','png','jpeg')):
                return file

    return None

def generate_js():
    if not os.path.exists(EXCEL_FILE):
        print(f"❌ Error: Excel file '{EXCEL_FILE}' not found.")
        return

    print(f"🚀 Reading Excel: {EXCEL_FILE}")
    print(f"📂 Scanning Images in: {HD_CHECK_PATH}")

    try:
        # Read Excel (header=1 usually means row 2)
        df = pd.read_excel(EXCEL_FILE, header=1)
        df.columns = df.columns.str.strip()
    except Exception as e:
        print(f"❌ Error reading Excel: {e}")
        return

    js_output = "export const BIRD_DATA = [\n"
    count = 1
    success_count = 0
    missing_count = 0

    for index, row in df.iterrows():
        raw_name = row.get('Common Name')
        if pd.isna(raw_name) or str(raw_name).strip() == "": continue

        # ➤ FIND IMAGE
        filename = find_image_filename(raw_name, HD_CHECK_PATH)
        
        if filename:
            # Correct Relative Path for React Native
            # Points to src/assets/images/birdAssets_HD/...
            img_code = f"require('/Users/sayantan_banerjee/Documents/EKW-Bird_Trail_App/BOTH/BirdTrailsApp/src/assets/birdDirectory/{HD_DIR_NAME}/{filename}')"
            thumb_code = f"require('/Users/sayantan_banerjee/Documents/EKW-Bird_Trail_App/BOTH/BirdTrailsApp/src/assets/birdDirectory/{THUMB_DIR_NAME}/{filename}')"
            success_count += 1
        else:
            print(f"⚠️  MISSING IMAGE: '{raw_name}' (Expected slug: {clean_name_slug(raw_name)})")
            img_code = "null"
            thumb_code = "null"
            missing_count += 1

        # ➤ WRITE OBJECT
        js_output += "  {\n"
        js_output += f"    id: '{count}',\n"

        # Write all text fields
        for excel_key, js_key in COLUMN_MAPPING.items():
            val = row.get(excel_key)
            js_output += f"    {js_key}: \"{clean_text(val)}\",\n"

        # Write Image Paths
        js_output += f"    image: {img_code},\n"
        js_output += f"    thumbnail: {thumb_code},\n"
        
        js_output += "  },\n"
        count += 1

    js_output += "];\n"
    
    with open(OUTPUT_FILE, 'w', encoding='utf-8') as f:
        f.write(js_output)
    
    print("-" * 60)
    print(f"✅ GENERATION COMPLETE!")
    print(f"   - Birds Processed: {count-1}")
    print(f"   - Images Linked:   {success_count}")
    print(f"   - Missing Images:  {missing_count}")
    print(f"📂 File Saved: {OUTPUT_FILE}")

if __name__ == "__main__":
    generate_js()