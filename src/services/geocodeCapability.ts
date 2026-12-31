import { Platform } from "react-native";

// Check capability before requesting a location. Native uses the platform
// geocoder and never calls this DAR endpoint.
export async function geocodeAvailable(){
  if(Platform.OS!=="web") return true;
  try {
    const response=await fetch("/api/destination-geocode",{cache:"no-store",credentials:"same-origin",signal:AbortSignal.timeout(5000)});
    return response.ok && (await response.json())?.enabled===true;
  } catch {return false;}
}
