import { ROAD_WIDTH, type Box, type ServiceStop } from '@lodgy/shared';
import * as THREE from 'three';

// Metres from the road edge to the front of a stop's building; the stop's pad ends 8 m out and the building stands on the shoulder.
const STOP_BUILDING_GAP = 8;
export const STOP_BUILDING = { width: 8, height: 5.5, depth: 4.5 };

// Where the building stands in the zone's frame: x across the road, positive or negative as the stop lies.
export function stopBuildingOffset(stop: ServiceStop): { side: number; x: number } {
  const zone = stop.zone;
  const rot = new THREE.Quaternion(zone.rot.x, zone.rot.y, zone.rot.z, zone.rot.w);
  const outward = new THREE.Vector3(stop.operatePoint.x - zone.center.x, 0, stop.operatePoint.z - zone.center.z).applyQuaternion(rot.invert());
  const side = outward.x < 0 ? -1 : 1;
  // Zone centre to the building's centre: the zone sits 0.5 m off the road and 2.5 m wide, the pad ends at 8 m, then the building's depth.
  const roadToZoneCentre = ROAD_WIDTH / 2 + 0.5 + zone.halfExtents.x;
  return { side, x: side * (ROAD_WIDTH / 2 + STOP_BUILDING_GAP + STOP_BUILDING.depth / 2 - roadToZoneCentre) };
}

// The building's footprint in the world, turned as the zone is.
export function stopBuildingBox(stop: ServiceStop): Box {
  const zone = stop.zone;
  const centre = new THREE.Vector3(stopBuildingOffset(stop).x, 0, 0).applyQuaternion(new THREE.Quaternion(zone.rot.x, zone.rot.y, zone.rot.z, zone.rot.w));
  return {
    center: { x: zone.center.x + centre.x, y: zone.center.y, z: zone.center.z + centre.z },
    halfExtents: { x: STOP_BUILDING.depth / 2, y: STOP_BUILDING.height / 2, z: STOP_BUILDING.width / 2 },
    rot: zone.rot,
  };
}
