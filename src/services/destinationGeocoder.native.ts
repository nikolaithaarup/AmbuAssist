import * as Location from "expo-location";

import { DestinationGeocoderError } from "./destinationGeocoder.types";
import type {
  DestinationGeocodedAddress,
  ReverseGeocodeCoordinates,
} from "./destinationGeocoder.types";

export async function reverseGeocodeDestination(
  coordinates: ReverseGeocodeCoordinates,
): Promise<DestinationGeocodedAddress[]> {
  if (process.env.EXPO_PUBLIC_DESTINATION_REMOTE_GPS_APPROVED !== "true") {
    throw new DestinationGeocoderError("provider_error", "GPS-opslag er ikke aktiveret.");
  }
  return Location.reverseGeocodeAsync(coordinates);
}

export type { DestinationGeocodedAddress } from "./destinationGeocoder.types";
