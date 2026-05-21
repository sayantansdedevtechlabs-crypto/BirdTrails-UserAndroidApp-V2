import xml.etree.ElementTree as ET
import os

KML_FILE = '/Users/sayantan_banerjee/Documents/EKW-Bird_Trail_App/BOTH/BirdTrailsApp/src/geofence_coord/EKW_boundary..kml'
OUTPUT_FILE = '/Users/sayantan_banerjee/Documents/EKW-Bird_Trail_App/BOTH/BirdTrailsApp/src/geofence_coord/ekwBoundary.js'

def parse_kml():
    if not os.path.exists(KML_FILE):
        print("❌ KML file not found. Please download it to this folder.")
        return

    tree = ET.parse(KML_FILE)
    root = tree.getroot()

    coords = []
    
    # Iterate to find <coordinates> tag
    for elem in root.iter():
        if 'coordinates' in elem.tag:
            text = elem.text.strip()
            # KML coordinates are space-separated tuples
            points = text.split()
            
            for p in points:
                # KML Standard: lon,lat,alt
                parts = p.split(',')
                if len(parts) >= 2:
                    lon = float(parts[0])
                    lat = float(parts[1])
                    
                    # Basic Validation for Kolkata area (22N, 88E)
                    # This prevents swapping errors
                    if 22 < lat < 23 and 88 < lon < 89:
                        coords.append(f"  {{ latitude: {lat}, longitude: {lon} }},")

    # Write to JS file
    with open(OUTPUT_FILE, 'w') as f:
        f.write("// Boundary of East Kolkata Wetlands\n")
        f.write("export const EKW_BOUNDARY = [\n")
        # Use all points for accuracy, or slice [::5] to simplify if too slow
        for line in coords: 
            f.write(line + "\n")
        f.write("];\n")

    print(f"✅ Generated {len(coords)} points in {OUTPUT_FILE}")
    print(f"   Sample: {coords[0].strip()}")

if __name__ == "__main__":
    parse_kml()