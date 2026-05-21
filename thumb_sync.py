import os
from PIL import Image

# ➤ PATHS (Relative to where you run the script)
# Assuming you run this from the project root folder
BASE_DIR = '/Users/sayantan_banerjee/Documents/EKW-Bird_Trail_App/BOTH/BirdTrailsApp/src/assets/images'
SOURCE_DIR = os.path.join(BASE_DIR, 'birdDirectory')
DEST_DIR = os.path.join(BASE_DIR, 'birdThumbnails')

# ➤ SETTINGS
THUMB_SIZE = (200, 200)

def sync_thumbnails():
    if not os.path.exists(SOURCE_DIR):
        print(f"❌ Error: Source directory not found at {SOURCE_DIR}")
        print("   Make sure you are running this from your project root folder.")
        return

    if not os.path.exists(DEST_DIR):
        os.makedirs(DEST_DIR)
        print(f"uq Created thumbnail folder: {DEST_DIR}")

    print("-" * 60)
    print(f"🚀 Syncing Thumbnails...")
    print(f"   Source: {SOURCE_DIR}")
    print(f"   Dest:   {DEST_DIR}")
    print("-" * 60)

    count = 0
    
    # Walk through the HD directory
    for root, dirs, files in os.walk(SOURCE_DIR):
        for file in files:
            if file.lower().endswith(('.jpg', '.jpeg', '.png', '.webp')):
                
                # 1. Get paths
                source_path = os.path.join(root, file)
                
                # Get relative path (e.g. "asian_koel/image.png")
                rel_path = os.path.relpath(source_path, SOURCE_DIR)
                
                # Construct destination path (Must match source extension!)
                dest_path = os.path.join(DEST_DIR, rel_path)
                
                # Create subfolder if needed
                os.makedirs(os.path.dirname(dest_path), exist_ok=True)

                # 2. Generate Thumbnail if it doesn't exist
                # (Or overwrite to be safe)
                try:
                    with Image.open(source_path) as img:
                        # Convert to RGB if needed (but keep RGBA for PNG transparency)
                        if img.mode == 'P':
                            img = img.convert('RGBA')
                        
                        # Create Thumbnail
                        img.thumbnail(THUMB_SIZE)
                        
                        # Save (Keep original format to match 'require' statements)
                        # If source was .png, save as .png
                        img.save(dest_path)
                        
                        # print(f"✅ Synced: {rel_path}")
                        count += 1
                except Exception as e:
                    print(f"❌ Failed: {rel_path} - {e}")

    print("-" * 60)
    print(f"🎉 Done! Synced {count} thumbnails.")
    print("   Now your 'birdData.js' require paths will match.")

if __name__ == "__main__":
    sync_thumbnails()