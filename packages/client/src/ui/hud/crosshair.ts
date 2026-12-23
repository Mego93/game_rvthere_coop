export const CROSSHAIR_OPEN_SECONDS = 0.2;
// m/s
const MOVING = 0.5;

export const crosshairOpen = (speed: number, sinceShot: number): boolean => speed > MOVING || sinceShot < CROSSHAIR_OPEN_SECONDS;

export const crosshairShown = ({ onFoot, firstPerson, armed }: { onFoot: boolean; firstPerson: boolean; armed: boolean }): boolean => onFoot && (firstPerson || armed);
