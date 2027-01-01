import {
  CHARACTER_IDS,
  CHARACTER_NAMES,
  NEUTRAL_INPUT,
  TERMINAL_GROUND,
  PLAYER_CROUCH_EYE_HEIGHT,
  PLAYER_EYE_HEIGHT,
  add,
  dot,
  rotate,
  createPredictor,
  getCourse,
  getCourseDef,
  getVehicleConfig,
  holdPoseAt,
  TICK_DT,
  isCrouchedStance,
  predictedFrom,
  vec3,
  type ClientMessage,
  type Emote,
  type EventMessage,
  type GolfSnapshot,
  type InputFields,
  type InteractAction,
  type ShopItem,
  type Weather,
  type LobbyMessage,
  type PlayerSnapshot,
  type PropSnapshot,
  type Rapier,
  type SnapshotMessage,
  type Vec3,
  type VehicleState, type TallyMessage,
  type TrafficSnapshot,
  VILLA_WALLS,
  VILLA_GYM_RECT,
  type CharacterId,
  GYM_BEAT_SECONDS,
  GYM_BEAT_WINDOW,
  PLAYER_HEIGHT,
  type SplashMessage,
  STORY_DAYS,
  jamFloor,
  type SideKind,
  type SideSnapshotMessage,
  withBayFront, type PianoNote } from '@lodgy/shared';
import * as THREE from 'three';
import { engineRate, rainOn, winchOn } from './audio/engine';
import type { GameAudio } from './audio/audio';
import { soundFor, type SoundName, LOOPS } from './audio/soundMap';
import { createSoukPeople } from './render/soukPeople';
import type { SoukUi } from './ui/souk/soukUi';
import type { GameInput } from './input/source';
import { hasJoystick } from './input/touch';
import { createFixedStepper, createFrameClock } from './loop';
import { createSnapshotBuffer } from './net/snapshotBuffer';
import { predictionActive } from './prediction/gate';
import { createReconciler } from './prediction/reconciler';
import { BUGGY_OFFSET, updateFollowCamera } from './render/followCamera';
import { createSaturday } from './ui/story/saturday/saturdayControl';
import { caseHud, type SaturdayModel } from './ui/story/saturday/saturdayModel';
import { createDemoView, DEMO_FOV } from './render/demoView';
import { createFridayLook, lyingPose, sofaPose, type FridayLook } from './render/fridayLook';
import { createPlayerMesh, disposePlayerMesh, LABEL_RANGE, placePlayerMesh, playEmote, playGetUp, playGolfStroke, playShot, seatPlayerMesh, setFigureDistance, setGolfClub, setNameVisible, posePlayerMesh } from './render/playerMesh';
import { setLiteHumans, lookFor as figureLookFor } from './render/humanRig';
import { createCoinMeshes } from './render/coinMesh';
import { createAnimalMeshes } from './render/animalMeshes';
import { createEnemyMeshes } from './render/enemyMeshes';
import { createShotEffects } from './render/shotEffects';
import { createHandsFeed, createViewHands } from './render/viewHands';
import { createCockpit } from './render/buggyCockpit';
import { createPropMesh, disposePropMesh, placePropMesh } from './render/propMesh';
import { applyConditions, blendLook, conditionsLook, configureRenderer, toneMappedColour, type Look } from './render/conditions';
import { createWeatherTracker } from './render/weatherTracker';
import { applySky, hasSky, prewarmEnvironment } from './render/environment';
import { createCorridorTerrain, OPENING_RADIUS } from './render/corridorMesh';
import { createGroundLook, STONY_PALETTE } from './render/groundBlend';
import { createStonyDesert } from './render/stonyDesert';
import { createRoadDecals } from './render/roadDecals';
import { DESKTOP_DECOR, SOFTWARE_DECOR, TOUCH_DECOR, courseReach } from './render/decorChunks';
import { courseModelKeys, forDevice } from './render/courseModels';
import { createAirportSights } from './render/airportSights';
import { createStageBackdrop } from './render/backdrop';
import { createFlags } from './render/flags';
import { createMountainScenery, type MountainScenery } from './render/mountainScenery';
import { createDecorRenderer, type DecorRenderer } from './render/decorRenderer';
import { withModels } from './render/models';
import { decorFor } from './render/warm';
import { createScene } from './render/scene';
import { tintFor } from './render/groundTextures';
import { isFigureCheckpointAt } from './render/souleyman';
import { disposeScene } from './render/disposeScene';
import { FIRST_PERSON_FOV, onFootPose, seatedPose } from './render/firstPersonCamera';
import { cameraPlacement } from './render/shoulderCamera';
import { createWinchMesh, disposeWinchMesh, placeWinchMesh } from './render/winchMesh';
import { createSeatRing, createVehicleMesh, disposeSeatRing, placeSeatRing, placeVehicleMesh, seatedFigureAt, seatsShown, winchPoint } from './render/vehicleMesh';
import { worldVehicleId } from './render/worldVehicle';
import { createAgafayScene } from './render/agafayScene';
import { campLook } from './render/campLook';
import { createCampScene, type CampScene } from './render/campScene';
import { soukLook } from './render/soukLook';
import { createSoukScene, stripPlainGround, type SoukScene } from './render/soukScene';
import { createVillaScene, type VillaScene } from './render/villaScene';
import { SOFA_SEATS, VILLA_CAMERA_BOXES, VILLA_WATER_Y } from './render/villaLayout';
import { createVillaSplash } from './render/villaSplash';
import { createPauseOverlay } from './ui/pause/pauseOverlay';
import { createPauseClock, pauseView } from './ui/pause/pauseView';
import { createBeatRing } from './ui/story/beatRing';
import { createQuarterScene, type QuarterScene } from './render/quarterScene';
import { createJamScene, jamPropMesh, withFlankers, type JamScene } from './render/jamScene';
import { applySlump, slumpAt } from './render/hungover';
import { rainGain } from './render/villaRain';
import { rainyLook, wetNightLook } from './render/rainFall';
import { createJamUi } from './ui/story/jamUi';
import { connectedCount, jamHud, jamModel, riadMap, vibeLine } from './ui/story/jamModel';
import { createTrafficView, type TrafficView } from './render/trafficView';
import { createDayHud } from './ui/story/dayHud';
import { createFlightGame } from './render/flight/flightGame';
import { createFridayControl } from './ui/story/friday/fridayControl';
import { fridayHud, nearestVehicle, shuttleMark, spotsShut, takesSpot, boardPrompt, type FridayModel } from './ui/story/friday/fridayModel';
import { createFridayUi } from './ui/story/friday/fridayUi';
import { attendantMoved, parkingCard, parkingTop, quarterHud, wheelsInBay, type ParkingTop, type TrackedPos } from './ui/story/driveView';
import { createQuarterUi } from './ui/story/quarterUi';
import { mapAllowed } from './ui/story/touristMap';
import { floatStep, gymView, inPool, poolLine, sunsetBlend, wetBy } from './ui/story/dayView';
import { GYM_PLACES, createRepTracker, exercisePose, gymPlaceAt } from './ui/story/exercise';
import { createArrivalScene } from './render/arrivalScene';
import { PODIUM_COLOUR } from './render/arrivalLayout';
import { arrivalLook, arrivalSkyTime, warmHemisphere } from './render/arrivalLighting';
import { ARRIVAL_CAMERA_CEILING } from './render/terminal/terminalCamera';
import { createGolfScene, type GolfScene } from './render/golfScene';
import { BALL_FOLLOW_AHEAD, ballFollowPose, golfAimPose, golfCameraWalls, blendFollow, headingFrom, type Heading } from './render/golfCamera';
import { createGolfHud, type GolfHud } from './ui/golf/golfHud';
import { createRaceHud, type RaceHud } from './ui/race/raceHud';
import { raceHudView } from './ui/race/raceView';
import { canShoot, golfHudView } from './ui/golf/golfHudView';
import { landText, type LandText } from './ui/golf/golfView';
import { IDLE_SHOT, aimYaw, shotMessage, stepShot, type ShotState } from './ui/golf/shot';
import { showBubble, tickBubble } from './render/speechBubble';
import { complaintText } from './ui/story/complaints';
import { cashText, storyHudModel } from './ui/story/needsView';
import { createStoryHud } from './ui/story/storyHud';
import { isComplainKey, isPhoneKey, type StoryUi } from './ui/story/storyUi';
import { gateGoalLabel, gateWait, spotPrompt, usableSpot } from './ui/story/spots';
import { touchWording } from './ui/hud/touchWording';
import { createEventToast, toastFor } from './ui/hud/eventToast';
import { createSeatAnnouncer } from './ui/hud/seatToast';
import { createNightRoom, isNightRoom, nightLook } from './ui/story/night/nightRoom';
import { createMassageRoom, type MassageRoom } from './ui/story/massage/massageRoom';
import { createStormRide, type StormRide } from './ui/story/stormRide';
import { stormTouch, wayHome } from './ui/story/stormUi';
import { riadLook } from './render/riadScene';
import { stormLook } from './render/stormScene';
import { ROOM_NAMES } from './ui/stageBanner';
import { interactAction, overlayText, type OverlayData } from './ui/overlay';
import { createHud } from './ui/hud/hud';
import { facePortrait } from './render/facePortraits';
import { courseLabel } from './ui/lobby';
import { crosshairOpen, crosshairShown } from './ui/hud/crosshair';
import { createFeed } from './ui/hud/feed';
import { centreText, walletText } from './ui/hud/hudExtras';
import { createGoalNotice } from './ui/hud/messageBar';
import { placeName } from './ui/hud/placeName';
import { boardOpen, createBoardCache, scoreboardView } from './ui/hud/scoreboardView';
import { teamView } from './ui/hud/teamView';
import { buildHudModel } from './ui/hud/hudModel';
import { projectMarker } from './ui/hud/downedMarkers';
import { CLOSED, createShopMenu, gateControl, menuFeet, menuInput, shopMenuState, type ShopMenuState } from './ui/shopMenu';
import type { Album } from './net/album';
import type { AlbumField } from './ui/albumField';
import { checkpointsOffered, createRunMenu, inputFrozen, runMenuState, type RunMenuEvent, type RunMenuState } from './ui/runMenu';
import { isChatKey } from './ui/chat';
import { isViewKey } from './ui/controls';
import { MAX_TILT, MAX_TILT_RV, bodyBob, cameraShake } from './render/bodyBob';
import { emoteWheelAllowed, isEmoteKey } from './ui/emoteWheel';
import type { TouchUi } from './ui/touchUi';
import { createSideRun, type SideRun } from './side/sideRun';
import { touchView } from './ui/touchView';

// Survives a restart of the run, so an F3 toggle sticks; the stored flag only sets the first value.
let debugShown = (() => {
  try {
    return localStorage.getItem('lodgy.debug') === '1';
  } catch {
    return false;
  }
})();

// A frame longer than this (a background tab, a debugger pause) is treated as this long.
const MAX_FRAME_SECONDS = 0.25;
const THIRD_PERSON_FOV = 60;
// How fast the body's bob follows the acceleration, per second; the velocity difference between frames is noisy.
const BOB_RATE = 10;
// The camera eye eases to a new stance's height in about this long.
const EYE_EASE_SECONDS = 0.1;
// The murmur at full is heard with this many people within the radius.
const CROWD_RADIUS = 14;
const CROWD_FULL = 10;
// How long the landing popup and the scoreboard stay; the server keeps the ball and the turn for 2.5 s.
const GOLF_POP_SECONDS = 2.2;
const GOLF_BOARD_SECONDS = 2.4;

export interface Game {
  setLobby(lobby: LobbyMessage): void;
  pushSnapshot(snapshot: SnapshotMessage): void;
  // Plays the sound of a server event as it arrives.
  onEvent(message: EventMessage): void;
  onTally(message: TallyMessage): void;
  // The controls panel or the tutorial opened or closed: the game stands still, and Esc is not the game's while it is open.
  setControlsOpen(open: boolean): void;
  // The chat panel opened or closed: the game stands still while it is open.
  setChatOpen(open: boolean): void;
  // Opens the chat through the page when no menu or panel is open during a run; the touch Chat button uses it like T does.
  requestChat(): void;
  // The server says a player did an emote: plays it on their figure.
  onEmote(message: { playerId: string; emote: Emote }): void;
  // Luiz complained: a speech bubble over his figure.
  onComplain(message: { playerId: string; line: number }): void;
  // A stage seen from the side begins over this run, and its snapshots.
  startSide(kind: SideKind): void;
  onPianoNote(note: PianoNote): void;
  pushSide(message: SideSnapshotMessage): void;
  inSide(): boolean;
  // A friend jumped into the villa's pool.
  onSplash(message: SplashMessage): void;
  // Whether M opens the quarter's map here instead of muting.
  mapKeyTaken(): boolean;
  // The emote wheel opened or closed: the game stands still while it is open.
  setEmoteOpen(open: boolean): void;
  // Opens the emote wheel through the page when nothing blocks it; the touch Emote button uses it like B does.
  requestEmote(): void;
  // Shows the mute state in the run menu.
  setMuted(muted: boolean): void;
  // Shows "Cannot buy" in the shop menu if it is open.
  showShopError(): void;
  // Gives the mouse back without opening the run menu, for something on screen to be clicked.
  releasePointer(): void;
  playSound(sound: SoundName): void;
  // Switches the camera between first and third person; V and the touch View button call it through the page.
  setFirstPerson(on: boolean): void;
  isFirstPerson(): boolean;
  // The course this game drew; a chained run builds a new game when the stage changes.
  readonly courseId: string;
  // The sequence number of the last input sent; a stage change continues from it, since the server drops inputs that are not newer.
  lastSeq(): number;
  // Stops drawing and listening for input. A stage change keeps the pointer lock, so the mouse stays captured.
  stop(keepPointerLock?: boolean): void;
}

export interface GameView {
  // The souk's offer card, checklist and area names.
  souk?: SoukUi;
  // Where the input sequence numbers start from; a later stage of a chained run continues the earlier one's.
  firstSeq?: number;
  renderer: THREE.WebGLRenderer;
  overlay: HTMLElement;
  // The initialised Rapier module.
  rapier: Rapier;
  // Makes the run's input source; chosen once at load by the page.
  input: () => GameInput;
  // The touch buttons, or null on a device without touch.
  touchUi: TouchUi | null;
  // The mouse source's click gate; blocked while the shop menu is open.
  pointerGate: { blocked: boolean };
  // The page's one audio; the game turns its loops off when it stops but does not dispose it.
  audio: GameAudio;
  muted: boolean;
  softwareGl?: boolean;
  // Whether the run starts in first person; V or the View button changes it at any time.
  firstPerson?: boolean;
  // The view was switched by V or the View button; the page remembers it for the next run.
  onViewChange?: (firstPerson: boolean) => void;
  // The remembered "Vehicle sway" choice; off means no body bob and no camera shake.
  sway: boolean;
  onSwayChange?: (on: boolean) => void;
  onMute: () => void;
  onHelp: () => void;
  onTutorial: () => void;
  // Whether the controls panel is open when the game starts.
  controlsOpen: boolean;
  // Whether the chat panel is open when the game starts.
  chatOpen: boolean;
  // Whether the emote wheel is open when the game starts.
  emoteOpen: boolean;
  // T was pressed in a state where chat may open; the page opens its panel.
  onChat: () => void;
  // B was pressed in a state where the wheel may open; the page opens it.
  onEmoteWheel: () => void;
  // The wheel must close: the local player was seated, downed or removed.
  onEmoteWheelClose: () => void;
  onChatClose: () => void;
  // The page's one album, and in a story the menu's field for its word.
  album: Album;
  albumField?: AlbumField;
  // The page's story menus and state; given only in a story run.
  story?: StoryUi;
}

const stanceFields = (stance: PlayerSnapshot['stance']): Pick<PlayerSnapshot, 'stance'> | Record<string, never> => (stance === undefined ? {} : { stance });

// Draws one run: sends an input every tick and shows the vehicle and the players from the server's snapshots.
export function createGame(
  view: GameView,
  playerId: string,
  firstLobby: LobbyMessage,
  send: (message: ClientMessage) => void,
): Game {
  const { renderer, overlay, rapier } = view;
  let lobby = firstLobby;
  const colourIn = (message: LobbyMessage) => message.players.find((info) => info.playerId === playerId)?.colour ?? '#ffffff';
  let ownColour = colourIn(firstLobby);
  const course = getCourse(lobby.courseId);
  // Saturday's drive has the terminal's front to stop against, as the server has it.
  const solid = lobby.mode === 'story' && view.story !== undefined && course.id === 'airport-road' ? withBayFront(course) : course;
  // The arrival's ceiling is drawn but not solid: the camera stops at it all the same.
  const cameraBoxes = [...course.ground, ...(course.id === 'villa' ? [...VILLA_WALLS, ...VILLA_CAMERA_BOXES] : course.golf ? golfCameraWalls(course) : solid.walls), ...(course.id === 'arrival' ? [ARRIVAL_CAMERA_CEILING] : [])];
  const tint = tintFor(getCourseDef(course.id)?.theme);
  // PrimeGolf and the arrival draw their own ground and walls (the golf scene and the arrival scene below); the collision stays the shared course's.
  const isGolf = course.golf !== undefined;
  const isArrival = course.id === 'arrival';
  // The story's arrival gets the clear sunny sky, the warm light and the haze, unless the weather says otherwise.
  const arrivalStory = isArrival && lobby.mode === 'story' && view.story !== undefined;
  const skyTime = arrivalStory ? arrivalSkyTime(firstLobby.timeOfDay) : firstLobby.timeOfDay;
  // The camp draws its own walls (the fence and the tent); the collision stays the shared course's.
  const isCamp = course.id === 'camp';
  const isRace = course.id === 'agafay';
  // The souk and the villa draw their own ground, patches and walls.
  const isSouk = course.id === 'souk';
  const isQuarter = course.id === 'quarter';
  // Wednesday's way through the same quarter, drawn whole by its own scene.
  const isJam = course.id === 'jam';
  // The palais and the casino draw their whole room.
  const isNight = lobby.mode === 'story' && view.story !== undefined && isNightRoom(course.id);
  const isRiad = lobby.mode === 'story' && view.story !== undefined && course.id === 'riad';
  const isStorm = lobby.mode === 'story' && view.story !== undefined && course.id === 'storm-home';
  const isLanes = lobby.mode === 'story' && view.story !== undefined && course.id === 'lanes';
  const sceneCourse = isQuarter || isJam || course.id === 'lanes' ? { ...course, ground: [], walls: [], terrain: [], checkpoints: [] } : course.id === 'villa' && lobby.mode === 'story' && view.story !== undefined ? { ...course, ground: [], walls: [], terrain: [] } : isGolf ? { ...course, ground: [], walls: [], terrain: [] } : isSouk || isNight || isRiad || course.id === 'balloon' ? { ...course, ground: [], walls: [], terrain: [], checkpoints: [] } : isCamp ? { ...course, walls: [] } : isArrival ? { ...course, walls: [], ...(arrivalStory ? { ground: course.ground.filter((box) => !TERMINAL_GROUND.includes(box)) } : {}) } : course;
  const theme = getCourseDef(course.id)?.theme;
  const ground = theme && !isArrival ? createGroundLook(course.route, theme, { lite: view.touchUi !== null, flat: view.softwareGl === true, palette: isRace ? STONY_PALETTE : undefined }) : undefined;
  const scene = createScene(sceneCourse, { lite: view.touchUi !== null, flat: view.softwareGl === true, tint, ground, looseRoad: isRace, noFinish: lobby.mode === 'story' && view.story !== undefined && course.id === 'airport-road', ...(course.id === 'balloon' ? { surround: false } : {}), ...(isArrival ? { kerb: PODIUM_COLOUR, wholeTerrain: true } : {}) });
  // The course's own scenery is usually in from the lobby; when it is not, it appears as soon as it arrives.
  const light = view.touchUi !== null || view.softwareGl === true;
  const placements = forDevice(decorFor(course.id), light);
  const sceneryKeys = courseModelKeys(course.id, placements, light);
  let stopped = false;
  const withScenery = (build: () => void) => withModels(sceneryKeys, () => stopped, build);
  const decals = theme && !isArrival && !isRace ? createRoadDecals(course, getCourseDef(course.id)!) : null;
  if (decals) scene.add(decals.group);
  const flags = createFlags(placements);
  scene.add(flags.group);
  // The stony desert has its own hills and balloons on the horizon, not the painted snowy range and palm grove.
  const backdrop = theme && !isArrival && !isRace ? createStageBackdrop(theme) : null;
  let scenery: MountainScenery | null = null;
  if (theme === 'mountain') {
    withScenery(() => {
      scenery = createMountainScenery(course, { lite: view.touchUi !== null || view.softwareGl === true });
      scene.add(scenery.group);
    });
  }
  const sights = course.id === 'airport-road' ? createAirportSights(course) : null;
  for (const extra of [backdrop, sights]) if (extra) scene.add(extra.group);
  const desert = isRace ? createStonyDesert(course, { lite: view.touchUi !== null, flat: view.softwareGl === true }) : null;
  if (desert) scene.add(desert.group);
  let decor: DecorRenderer | null = null;
  withScenery(() => {
    decor = createDecorRenderer(placements, course.route, { touch: view.touchUi !== null, softwareGl: view.softwareGl === true, theme: getCourseDef(course.id)?.theme, reach: courseReach(course.id) });
    scene.add(decor.group);
  });
  const decorLimits = view.softwareGl === true ? SOFTWARE_DECOR : view.touchUi !== null ? TOUCH_DECOR : DESKTOP_DECOR;
  const corridorTerrain = isGolf ? null : createCorridorTerrain(course, Math.min(decorLimits.radius, courseReach(course.id)), { lite: view.touchUi !== null, flat: view.softwareGl === true, tint, ground });
  if (corridorTerrain) {
    scene.add(corridorTerrain.group);
    const start = course.route[0]!;
    corridorTerrain.update({ x: start[0], z: start[1] }, 0, true, getCourseDef(course.id)?.theme === 'mountain' ? OPENING_RADIUS : undefined);
  }
  // The story's race and camp are the buggy's, whatever vehicle the lobby holds.
  const vehicleConfig = getVehicleConfig(worldVehicleId(course.id, lobby.vehicleId, lobby.mode === 'story'));
  // Random weather starts clear and snaps to the first snapshot's weather; a fixed weather never changes.
  const startWeather: Weather = firstLobby.weather === 'random' ? 'clear' : firstLobby.weather;
  const looks = new Map<Weather, Look>();
  const lookFor = (weather: Weather): Look => {
    let found = looks.get(weather);
    if (!found) {
      found = conditionsLook(firstLobby.timeOfDay, weather);
      if (arrivalStory) found = arrivalLook(found, firstLobby.timeOfDay);
      if (isCamp) found = campLook(found, firstLobby.timeOfDay);
      if (isSouk) found = soukLook(found, firstLobby.timeOfDay);
      if (isNight) found = nightLook(course.id, found);
      if (isRiad) found = riadLook(found);
      if (isStorm) found = stormLook(found);
      // Only Wednesday's villa has rain by night: the same light for who reloads there as for who saw it fall.
      if (lobby.mode === 'story' && course.id === 'villa' && firstLobby.timeOfDay === 'night' && weather === 'rain') found = wetNightLook();
      looks.set(weather, found);
    }
    return found;
  };
  // Tuesday's sunset changes the villa's light where it stands; the room's own sunset and night stay as they are.
  const sunsetComes = firstLobby.timeOfDay === 'midday' || firstLobby.timeOfDay === 'dawn';
  const sunsetLooks = new Map<Weather, Look>();
  const sunsetLookFor = (weather: Weather): Look => {
    let found = sunsetLooks.get(weather);
    if (!found) sunsetLooks.set(weather, (found = conditionsLook('sunset', weather)));
    return found;
  };
  let sunsetSince: number | null = null;
  let sunsetSkyShown = false;
  let eveningLook: { from: Look; blend: number; look: Look } | null = null;
  // Wednesday by day is greyer and dimmer than any rain the lobby can set; at night it is the night in the rain.
  const grey = rainyLook();
  const wetNight = wetNightLook();
  const wetLook = (): Look | null => {
    const state = view.story?.state();
    const wet = lobby.mode === 'story' && (course.id === 'jam' || course.id === 'villa') && state != null && STORY_DAYS[state.day]?.goals.some((goal) => goal.kind === 'jam') === true;
    return wet ? (state.night ? wetNight : grey) : null;
  };
  // The night that falls on it brings its own sky.
  let nightFallen = firstLobby.timeOfDay === 'night';
  // Friday's balloon: its scene, its screen and its keys.
  let latestSky: SnapshotMessage['sky'];
  const flight = view.story !== undefined && course.id === 'balloon'
    ? createFlightGame({ doc: document, touch: view.touchUi !== null, lite: view.touchUi !== null, calm: matchMedia('(prefers-reduced-motion: reduce)').matches, send, audio: view.audio, aim: () => input.aim(), turn: (yaw, pitch) => input.turn?.(yaw, pitch) })
    : null;
  // The look at this moment: the weather's, on its way to the sunset's once the villa's evening has begun.
  // Friday: the clothes, the torches and the demo screen at the villa; the lanes and the ride.
  let fridayLook: FridayLook | null = null;
  let seenPlayers: PlayerSnapshot[] = [];
  const lookNow = (weather: Weather, now: number): Look => {
    const friday = fridayLook?.look() ?? flight?.look();
    if (friday) return friday;
    const wet = wetLook();
    if (wet) return wet;
    const blend = sunsetBlend(sunsetSince, now);
    const day = lookFor(weather);
    if (blend <= 0) return day;
    if (!eveningLook || eveningLook.from !== day || eveningLook.blend !== blend) {
      const look = blendLook(day, sunsetLookFor(weather), blend);
      // The sky's picture changes half way, behind a dip in its brightness.
      eveningLook = { from: day, blend, look: blend < 1 ? { ...look, backgroundIntensity: look.backgroundIntensity * (1 - 0.7 * Math.sin(Math.PI * blend)) } : look };
    }
    return eveningLook.look;
  };
  const look = lookFor(startWeather);
  const weatherTracker = createWeatherTracker(startWeather);
  const isTouch = view.touchUi !== null;
  // Software GL cannot afford shadows or image-based light.
  const shadows = !isTouch && !view.softwareGl;
  const imageLight = course.id !== 'balloon' && hasSky(skyTime, startWeather) && hasSky(firstLobby.timeOfDay, startWeather) && !view.softwareGl;
  const conditions = applyConditions(scene, look, isTouch, vehicleConfig.halfExtents, imageLight, shadows);
  if (arrivalStory) warmHemisphere(scene);
  applySky(renderer, scene, look, skyTime, imageLight, startWeather, firstLobby.timeOfDay);
  // A random room will meet the overcast sky later; build its light now rather than mid-run.
  if (firstLobby.weather === 'random' && imageLight) {
    prewarmEnvironment(renderer, firstLobby.timeOfDay, 'clear');
    prewarmEnvironment(renderer, firstLobby.timeOfDay, 'rain');
  }
  configureRenderer(renderer, look, shadows);
  const vehicleMesh = createVehicleMesh(vehicleConfig, view.softwareGl, isTouch);
  vehicleMesh.visible = false;
  scene.add(vehicleMesh);
  const cockpit = createCockpit(vehicleMesh, vehicleConfig, figureLookFor, { lite: isTouch || view.softwareGl === true });
  const bobVelocity = new THREE.Vector3();
  const bobPrev = new THREE.Vector3();
  const bobInverse = new THREE.Quaternion();
  const bobTilt = new THREE.Quaternion();
  const bobEuler = new THREE.Euler();
  const bobState = { pitch: 0, roll: 0, lift: 0 };
  let bobFresh = true;
  let sway = view.sway;
  const forwardSpeedOf = (state: VehicleState) => dot(state.linvel, rotate(state.rot, vec3(0, 0, -1)));
  const seatRing = createSeatRing();
  const seatAnnouncer = createSeatAnnouncer();
  const eventToast = createEventToast();
  const winchMesh = createWinchMesh();
  winchMesh.visible = false;
  scene.add(winchMesh);
  const coinMeshes = createCoinMeshes(scene, course.coins);
  const animalMeshes = createAnimalMeshes(scene);
  setLiteHumans(isTouch);
  const enemyMeshes = createEnemyMeshes(scene);
  const soukPeople = isSouk ? createSoukPeople(scene, { lite: view.touchUi !== null }) : null;
  const shots = createShotEffects(scene);
  let firstPerson = view.firstPerson === true;
  const camera = new THREE.PerspectiveCamera(firstPerson ? FIRST_PERSON_FOV : THIRD_PERSON_FOV, 1, 0.1, 1000);
  camera.position.set(0, 6, 14);
  // The camera carries the first-person hands, so it is part of the scene.
  const viewHands = createViewHands();
  if (viewHands) camera.add(viewHands.group);
  const handsFeed = createHandsFeed(viewHands, figureLookFor);
  handsFeed.setSway(sway);
  scene.add(camera);

  const predictor = createPredictor(rapier, solid, vehicleConfig);
  const reconciler = createReconciler(predictor);
  const resize = () => {
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', resize);
  resize();

  const buffer = createSnapshotBuffer();
  const input = view.input();
  const playerMeshes = new Map<string, { mesh: THREE.Group; name: string; colour: string; look: string; seated: boolean }>();
  const propMeshes = new Map<string, { mesh: THREE.Object3D; kind: string }>();
  // The local player's entry in the newest snapshot, not interpolated.
  let latestLocal: PlayerSnapshot | null = null;
  let seq = view.firstSeq ?? 0;
  // What the last frame drew, for resolving an interact press the way the hint does.
  let lastVehicle: VehicleState | null = null;
  let lastPlayers: PlayerSnapshot[] = [];
  let lastProps: PropSnapshot[] = [];
  let lastDrawn: Vec3 | null = null;
  // The local stance the last frame drew: predicted while the reconciler is active, else the newest snapshot's.
  let drawnStance: PlayerSnapshot['stance'];
  // The camera eye's height above the feet, eased between the standing and crouched heights.
  let eyeHeight = PLAYER_EYE_HEIGHT;
  let menuState: ShopMenuState = CLOSED;
  let wasInteract = false;
  let lastSent: InputFields = NEUTRAL_INPUT;

  const gate = gateControl(view.pointerGate);
  let runState: RunMenuState = { open: false };
  let controlsOpen = view.controlsOpen;
  let chatOpen = view.chatOpen;
  let emoteOpen = view.emoteOpen;
  const pauseClock = createPauseClock();
  const halted = () => pauseClock.state(performance.now() / 1000).halted;
  // A loop is silent while the world stands still.
  const setLoop: typeof audio.setLoop = (name, on, options) => audio.setLoop(name, on && !halted(), options);
  const anyOpen = () => menuState.open || runState.open || controlsOpen || chatOpen || emoteOpen;
  // The open chat stands on the HUD's bottom row, so the HUD stays under it.
  const hudCovered = () => menuState.open || runState.open || controlsOpen || emoteOpen;
  const frozen = () => inputFrozen(anyOpen(), lobby.phase);
  // The lock change this causes is not the player's Esc.
  let releasedByGame = false;
  const releaseLock = () => {
    if (document.pointerLockElement !== renderer.domElement) return;
    releasedByGame = true;
    document.exitPointerLock();
  };
  const applyRun = (event: RunMenuEvent) => {
    const was = runState.open;
    runState = runMenuState(runState, event, menuState.open, lobby.phase === 'playing');
    if (runState.open === was) return;
    runMenu.setOpen(runState.open);
    if (runState.open) {
      if (menuState.open) {
        menuState = { open: false, feet: menuState.feet };
        shopMenu.setOpen(false);
      }
      releaseLock();
    }
    gate.follow(frozen());
  };
  const closeRun = (action: ClientMessage | null) => {
    if (action) send(action);
    applyRun('resume');
  };
  const runMenu = createRunMenu(document, {
    onResume: () => closeRun(null),
    onPause: (on) => closeRun({ type: 'pause', on }),
    onRestartCheckpoint: () => closeRun({ type: 'restartCheckpoint' }),
    onRestartCourse: () => closeRun({ type: 'restartCourse' }),
    onToLobby: () => closeRun({ type: 'toLobby' }),
    onSkip: () => closeRun({ type: 'adminTool', tool: 'skipCheckpoint' }),
    onRefill: () => closeRun({ type: 'adminTool', tool: 'refill' }),
    onFly: () => closeRun({ type: 'adminTool', tool: 'fly' }),
    onInfinite: () => closeRun({ type: 'adminTool', tool: 'infinite' }),
    onKick: (target) => closeRun({ type: 'kick', playerId: target }),
    onMute: view.onMute,
    onSway: () => {
      sway = !sway;
      runMenu.setSway(sway);
      handsFeed.setSway(sway);
      view.onSwayChange?.(sway);
    },
    onHelp: view.onHelp,
    onTutorial: view.onTutorial,
  }, view.albumField);
  runMenu.setMuted(view.muted);
  runMenu.setSway(sway);
  const hudRoot = document.createElement('div');
  document.body.append(hudRoot);
  const hud = createHud(hudRoot, { touch: view.touchUi !== null, route: isQuarter || isJam ? [] : course.route, finish: { x: course.finish.center.x, z: course.finish.center.z }, portrait: facePortrait, onFaces: () => (boardTapped = !boardTapped) });
  // The scoreboard is held with Tab, or opened and closed by a tap on the faces.
  let boardHeld = false;
  let boardTapped = false;
  let tally: TallyMessage['players'] = {};
  let lastShot = -Infinity;
  let lastFeet: Vec3 | null = null;
  const feed = createFeed();
  const goalNotice = createGoalNotice();
  let lastPlace: string | null = null;
  const placeHere = () => {
    const at = lastPlayers.find((player) => player.playerId === playerId)?.pos ?? null;
    return (lastPlace = placeName(course.id, ROOM_NAMES[course.id] ?? courseLabel(course.id).replace(/^\d+\s+/, ''), course.spots ?? [], at, lastPlace));
  };
  const boardData = createBoardCache(() => {
    const storyState = story?.state() ?? null;
    return {
      title: placeHere(),
      note: storyState ? `Bank ${cashText(story?.friend()?.bank ?? 0)}${view.touchUi ? '' : '   P phone   Z complain (Luiz)'}` : '',
      ...scoreboardView({
        players: lobby.players,
        snapshot: lastPlayers,
        tally,
        localId: playerId,
        goals: story && storyState ? storyHudModel(storyState, story.character()).goals : [],
        cashOf: storyState
          ? (id) => {
              const who = lobby.players.find((entry) => entry.playerId === id)?.appearance.characterId;
              const friend = who ? storyState.friends[who] : undefined;
              return friend ? cashText(friend.cash) : null;
            }
          : undefined,
      }),
    };
  });
  // Story mode: the villa's dressing and absent friends, and the needs HUD.
  const story = lobby.mode === 'story' ? view.story : undefined;
  let villa: VillaScene | null = null;
  if (story && course.id === 'villa') {
    withScenery(() => {
      villa = createVillaScene(course, { lite: view.touchUi !== null, flat: view.softwareGl === true });
      scene.add(villa.group);
    });
  }
  if (story && (course.id === 'villa' || course.id === 'lanes')) {
    withScenery(() => {
      fridayLook = createFridayLook(course, { lite: view.touchUi !== null, flat: view.softwareGl === true });
      scene.add(fridayLook.group);
    });
  }
  if (flight) withScenery(() => scene.add(flight.group));
  // Tuesday at the villa: the gym's beat, floating, the cannonball and what is seen of friends doing them.
  const atVilla = story !== undefined && course.id === 'villa';
  const beatRing = atVilla
    ? createBeatRing(document, {
        timing: { period: GYM_BEAT_SECONDS, window: GYM_BEAT_WINDOW },
        now: () => performance.now() / 1000,
        label: view.touchUi ? 'LIFT' : 'F',
        touch: view.touchUi !== null,
        onHit: () => {
          if (gymPlace) send({ type: 'beat', place: gymPlace });
        },
        onBeat: () => view.audio.play('beat', { volume: 0.5 }),
      })
    : null;
  let gymPlace: string | null = null;
  const dayHud = atVilla ? createDayHud(document, { touch: view.touchUi !== null }) : null;
  const villaSplash = atVilla ? createVillaSplash(view.touchUi !== null) : null;
  if (villaSplash) scene.add(villaSplash.group);
  const reps = createRepTracker();
  let floating = false;
  const floats = (player: PlayerSnapshot, characterId: string): boolean => {
    if (player.seat !== null || player.downed !== null || !inPool(player.pos)) return false;
    // His own back is shown at once; the others' as the server tells it.
    return player.playerId === playerId ? floating : story?.state()?.pool?.floating?.includes(characterId as CharacterId) === true;
  };
  const onSofa = (player: PlayerSnapshot): boolean => {
    const demo = story?.state()?.demo;
    return atVilla && demo !== undefined && demo.phase !== 'notice' && (course.spots ?? []).some((spot) => spot.kind === 'couch' && Math.hypot(spot.pos.x - player.pos.x, spot.pos.z - player.pos.z) < 0.15);
  };
  const demoView = createDemoView();
  // A friend at an exercise or on his back in the water is drawn there instead of standing.
  const villaPose = (player: PlayerSnapshot, characterId: string, clock: number): Parameters<typeof posePlayerMesh>[1] | null => {
    if (flight) return flight.pose(player, characterId as CharacterId);
    if (!atVilla) return null;
    const today = story?.state();
    if (today?.lying?.includes(characterId as CharacterId)) return lyingPose(player.pos);
    // Seated for demo night: drawn on the sofa, not on the spot in front of it that the server holds him at.
    if (onSofa(player)) return sofaPose(CHARACTER_IDS.indexOf(characterId as CharacterId));
    if (floats(player, characterId)) {
      const back = PLAYER_HEIGHT / 2;
      return { x: player.pos.x - Math.sin(player.yaw) * back, y: VILLA_WATER_Y - 0.06 + Math.sin(clock * 1.7 + player.pos.x) * 0.02, z: player.pos.z - Math.cos(player.yaw) * back, yaw: player.yaw, base: 'idle', lie: true, arms: -0.25, spine: 0 };
    }
    if (player.seat !== null || player.downed !== null) return null;
    const spot = gymPlaceAt(course.spots ?? [], player.pos);
    const place = spot ? GYM_PLACES[spot] : undefined;
    const since = reps.since(characterId as CharacterId, clock);
    if (!place || since === null) return null;
    const { base, lie, arms, spine } = exercisePose(place.kind, since);
    return { x: place.x, y: place.y, z: place.z, yaw: place.yaw, base, lie, arms, spine };
  };
  // Tuesday's drive: the map, the parking view and card, and the end at the restaurant's door.
  const quarterData = story && isQuarter ? course.quarter : undefined;
  let topView: ParkingTop = { top: false, near: false };
  let viewToggle = false;
  let ownDriver = false;
  let driveEnded = false;
  let offeredAt = -Infinity;
  const carTrack: TrackedPos[] = [];
  const acceptOffer = () => {
    send({ type: 'attendantParks' });
    quarterUi?.fade();
  };
  // Wednesday: the way to the riad, and the villa's line while the group vibecodes.
  const jamData = story && isJam ? course.jam : undefined;
  const jamUi = story && (jamData || atVilla) ? createJamUi(document, { touch: view.touchUi !== null }) : null;
  let jamArrived = false;
  let cartHeard = false;
  let holdingUse = false;
  let calmOffered = false;
  // Tuesday's screen also gives Wednesday its map, of the same streets.
  const quarterUi = quarterData || jamData
    ? createQuarterUi(document, { touch: view.touchUi !== null, onView: () => (viewToggle = true), onAccept: acceptOffer, ...(jamData ? { paper: riadMap() } : {}) })
    : null;
  // The views from above and from the restaurant's door take the camera over.
  const quarterCamera = (vehiclePos: Vec3 | null) => {
    camera.up.set(0, 1, 0);
    // In from the street, through the riad's open door.
    if (jamData && jamArrived) {
      const floor = jamFloor(-52.75, -94);
      camera.position.set(-52.75, floor + 1.85, -94.15);
      camera.lookAt(-47, floor + 1.55, -93.8);
    }
    if (!quarterData) return;
    const { bay, door } = quarterData;
    if (driveEnded) {
      const dx = door.x - bay.center.x;
      const dz = door.z - bay.center.z;
      const long = Math.hypot(dx, dz) || 1;
      camera.position.set(door.x, door.y + 1.7, door.z);
      camera.lookAt(door.x + (dx / long) * 10, door.y + 1.3, door.z + (dz / long) * 10);
    } else if (topView.top && vehiclePos) {
      const x = (vehiclePos.x + bay.center.x) / 2;
      const z = (vehiclePos.z + bay.center.z) / 2;
      // North up, high enough that the car and the space are both in the picture.
      const height = 16 + 0.9 * Math.hypot(vehiclePos.x - bay.center.x, vehiclePos.z - bay.center.z);
      camera.up.set(0, 0, -1);
      camera.position.set(x, bay.center.y + height, z);
      camera.lookAt(x, bay.center.y - 1, z);
    }
  };
  const menusBlock = () => halted() || menuState.open || runState.open || chatOpen || emoteOpen || (controlsOpen && !story?.isOpen());
  const storyHud = story
    ? createStoryHud(document, { touch: view.touchUi !== null }, {
        onPhone: () => !menusBlock() && story.togglePhone(),
        onGoals: () => !menusBlock() && story.openGoals(),
        onComplain: () => !menusBlock() && story.complain(),
      })
    : null;
  // The camp is walked like the villa (its clock and goals, no race gauges); the buggy race has its own timer.
  storyHud?.setVenue(course.id === 'villa' || isCamp ? 'villa' : isSouk ? 'souk' : isArrival || isLanes || flight ? 'foot' : isRace ? 'race' : 'outing');
  // The terminal's exits and the car park's cut are clipping planes on the models.
  if (story && isArrival) renderer.localClippingEnabled = true;
  const arrivalScene = story && isArrival ? createArrivalScene(course, { lite: view.touchUi !== null, flat: view.softwareGl === true, timeOfDay: firstLobby.timeOfDay }) : null;
  if (arrivalScene) scene.add(arrivalScene.group);
  // The buggy race: arches at the start and the finish, and the big timer; the desert camp: the tent, the table and the camels.
  if (story && isRace) scene.add(createAgafayScene(course).group);
  const raceHud: RaceHud | null = story && isRace ? createRaceHud(document, { touch: view.touchUi !== null }) : null;
  let camp: CampScene | null = null;
  if (story && isCamp) {
    withScenery(() => {
      camp = createCampScene(course, { lite: view.touchUi !== null, flat: view.softwareGl === true, night: firstLobby.timeOfDay === 'night' });
      scene.add(camp.group);
    });
  }
  let souk: SoukScene | null = null;
  if (isSouk) {
    stripPlainGround(scene);
    withScenery(() => {
      souk = createSoukScene(course, { lite: view.touchUi !== null, flat: view.softwareGl === true });
      scene.add(souk.group);
    });
  }
  if (isNight || isRiad) stripPlainGround(scene);
  // Both place their furniture once, so they wait for the course's models.
  let massage: MassageRoom | null = null;
  let storm: StormRide | null = null;
  let insideGiven = false;
  if (isRiad) withScenery(() => (massage = createMassageRoom({ doc: document, course, scene, lite: view.touchUi !== null, touch: view.touchUi !== null, playerId, send, audio: view.audio })));
  if (isStorm) withScenery(() => (storm = createStormRide({ doc: document, course, scene, lite: view.touchUi !== null, touch: view.touchUi !== null, playerId, audio: view.audio })));
  const friday = story && (course.id === 'villa' || isLanes)
    ? createFridayControl({
        ui: createFridayUi(document, { touch: view.touchUi !== null }, (action) => friday?.press(action)),
        send,
        play: (sound) => view.audio.play(sound),
        now: () => performance.now() / 1000,
      })
    : null;
  let fridayNow: FridayModel | null = null;
  // Saturday: the suitcases at the villa and in the car, and the return bay at the end of the road.
  let saturday: ReturnType<typeof createSaturday> | null = null;
  let saturdayNow: SaturdayModel | null = null;
  if (story && (course.id === 'villa' || course.id === 'airport-road')) withScenery(() => {
    saturday = createSaturday(document, course, { lite: view.touchUi !== null, touch: view.touchUi !== null, vehicle: vehicleMesh });
    scene.add(saturday.group);
  });
  const night = story && isNight
    ? createNightRoom({ doc: document, course, scene, lite: view.touchUi !== null, touch: view.touchUi !== null, playerId, send, audio: view.audio, friend: () => story.friend(), releasePointer: releaseLock })
    : null;
  let nightReady = night === null;
  void night?.ready.then(() => (nightReady = true));
  let quarter: QuarterScene | null = null;
  let trafficView: TrafficView | null = null;
  if (isQuarter) {
    withScenery(() => {
      const lite = view.touchUi !== null;
      quarter = createQuarterScene(course, { lite, flat: view.softwareGl === true });
      scene.add(quarter.group);
      trafficView = createTrafficView(scene, { lite });
    });
  }
  let jamScene: JamScene | null = null;
  if (isJam) {
    withScenery(() => {
      const lite = view.touchUi !== null;
      jamScene = createJamScene(course, { lite, flat: view.softwareGl === true });
      scene.add(jamScene.group);
      trafficView = createTrafficView(scene, { lite });
      // The scooter and the cart get their own look, which the first snapshot may have come before.
      for (const [id, entry] of propMeshes) {
        if (!jamPropMesh(id)) continue;
        scene.remove(entry.mesh);
        disposePropMesh(entry.mesh);
        propMeshes.delete(id);
      }
    });
  }
  // PrimeGolf: the range, the golf HUD, and the shot being made.
  const golfScene: GolfScene | null = story && isGolf ? createGolfScene(course, { lite: view.touchUi !== null, flat: view.softwareGl === true, night: firstLobby.timeOfDay === 'night' }) : null;
  if (golfScene) {
    scene.add(golfScene.group);
    withScenery(() => golfScene.furnish());
  }
  const golfHud: GolfHud | null = golfScene ? createGolfHud(document, { touch: view.touchUi !== null }) : null;
  view.touchUi?.setFireLabel(golfScene ? 'Shoot' : 'Fire');
  let shot: ShotState = IDLE_SHOT;
  // The newest snapshot's golf, kept as it arrives.
  let golfNow: GolfSnapshot | null = null;
  let golfPop: LandText | null = null;
  let golfPopUntil = 0;
  let golfBoardUntil = 0;
  // The follow camera while a ball is out: how much of it shows, where the ball last was and which way it flew.
  let followBlend = 0;
  let followBall: Vec3 | null = null;
  let followHeading: Heading = { x: 0, z: -1 };
  const localCharacter = () => lobby.players.find((entry) => entry.playerId === playerId)?.appearance.characterId ?? null;
  const markerPoint = new THREE.Vector3();
  const project = (point: Vec3) => markerPoint.set(point.x, point.y, point.z).project(camera);
  const cameraSpaceZ = (point: Vec3) => markerPoint.set(point.x, point.y, point.z).applyMatrix4(camera.matrixWorldInverse).z;
  // The debug overlay keeps updating while hidden.
  overlay.hidden = !debugShown;
  const { audio } = view;
  // The first snapshot of a game does not count as a win.
  let wasWon: boolean | null = null;
  const forward = new THREE.Vector3();
  // The menu is rebuilt only when its content changes, so a click is not lost to a rebuild.
  let runMenuKey = '';
  // A stage seen from the side has no checkpoint to go back to or skip.
  let sideOn = false;
  const updateRunMenu = () => {
    const isAdmin = lobby.adminId === playerId;
    const kickable = lobby.players.filter((entry) => entry.playerId !== playerId).map((entry) => ({ playerId: entry.playerId, name: entry.name }));
    const paused = lobby.paused === true && lobby.resumeIn === undefined;
    const key = isAdmin ? JSON.stringify([kickable, paused, sideOn]) : '';
    if (runMenuKey === `${isAdmin}${key}`) return;
    runMenuKey = `${isAdmin}${key}`;
    runMenu.update(isAdmin, kickable, paused, !sideOn && checkpointsOffered(course.id, isNight));
  };
  // The corner button is only for the run.
  const showMenuButton = () => {
    for (const id of ['touch-menu', 'touch-chat', 'touch-emote']) {
      const button = document.getElementById(id);
      if (button) button.hidden = lobby.phase !== 'playing';
    }
  };
  updateRunMenu();
  showMenuButton();
  view.touchUi?.onMenu(() => applyRun('button'));
  const refreshMenu = (feet: Vec3 | null, press: InteractAction | null, dismiss: boolean) => {
    const was = menuState.open;
    menuState = shopMenuState(menuState, {
      feet,
      seated: latestLocal === null || latestLocal.seat !== null,
      downed: latestLocal === null || latestLocal.downed !== null,
      won: buffer.latestStatus()?.won ?? false,
      stops: course.stops,
      press,
      dismiss,
    });
    if (menuState.open !== was) {
      shopMenu.setOpen(menuState.open);
      if (menuState.open) {
        applyRun('shopOpened');
        releaseLock();
      }
      gate.follow(frozen());
    }
    if (menuState.open) shopMenu.setWallet(buffer.latestStatus()?.wallet ?? 0);
  };
  const shopMenu = createShopMenu(document, {
    onBuy: (item: ShopItem) => send({ type: 'buy', item }),
    onClose: () => refreshMenu(menuFeet(lastDrawn, latestLocal?.pos ?? null), null, true),
  });
  const requestChat = () => {
    if (lobby.phase === 'playing' && !anyOpen() && side?.talks() !== false) view.onChat();
  };
  const requestEmote = () => {
    if (side) {
      if (!halted() && !anyOpen() && lobby.phase === 'playing' && side.talks()) view.onEmoteWheel();
      return;
    }
    const entry = latestLocal;
    if (!halted() && emoteWheelAllowed({ phase: lobby.phase, seated: entry === null || entry.seat !== null, downed: entry === null || entry.downed !== null, carrying: entry !== null && entry.hands !== null, open: anyOpen() })) view.onEmoteWheel();
  };
  const setFirstPerson = (on: boolean) => {
    if (on === firstPerson) return;
    firstPerson = on;
    camera.fov = on ? FIRST_PERSON_FOV : THIRD_PERSON_FOV;
    camera.updateProjectionMatrix();
    view.onViewChange?.(on);
  };
  const onKeyUp = (event: KeyboardEvent) => {
    flight?.key(event.code, false);
    if (event.code === 'Tab') boardHeld = false;
  };
  const onWindowBlur = () => {
    boardHeld = false;
  };
  const onKeyDown = (event: KeyboardEvent) => {
    // In a menu Tab still moves the focus.
    if (event.code === 'Tab' && lobby.phase === 'playing' && !anyOpen()) {
      event.preventDefault();
      boardHeld = true;
      return;
    }
    if (isViewKey(event, event.target instanceof Element ? event.target.tagName : null)) {
      setFirstPerson(!firstPerson);
      return;
    }
    if (beatRing?.visible() && event.code === 'KeyF' && !event.ctrlKey && !event.metaKey && !event.altKey && !anyOpen() && !halted()) {
      if (!event.repeat) beatRing.press();
      return;
    }
    if (night && !anyOpen() && !halted() && night.key(event)) return;
    if (friday && !anyOpen() && !halted() && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey && friday.key(event.code)) return;
    if (flight && !anyOpen() && !halted() && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey && flight.key(event.code, true)) {
      event.preventDefault();
      return;
    }
    if (massage && !anyOpen() && !halted() && massage.key(event)) return;
    if (quarterUi && !anyOpen() && !halted()) {
      if (quarterUi.key(event)) return;
      if (event.code === 'KeyF' && !event.repeat && ownDriver && story?.state()?.drive?.offer) {
        acceptOffer();
        return;
      }
    }
    if (event.code === 'F3') {
      event.preventDefault();
      if (!event.repeat) overlay.hidden = debugShown = !debugShown;
      return;
    }
    // anyOpen() covers the run menu, the shop, help, the tutorial and an open chat; the page's own T check skips fields.
    if (isChatKey(event, event.target instanceof Element ? event.target.tagName : null)) {
      // Without this the T would be typed into the input that opening focuses.
      event.preventDefault();
      requestChat();
      return;
    }
    if (story && isPhoneKey(event, event.target instanceof Element ? event.target.tagName : null)) {
      event.preventDefault();
      if (!menusBlock()) story.togglePhone();
      return;
    }
    if (story && isComplainKey(event, event.target instanceof Element ? event.target.tagName : null)) {
      event.preventDefault();
      if (!menusBlock() && !anyOpen()) story.complain();
      return;
    }
    if (isEmoteKey(event, event.target instanceof Element ? event.target.tagName : null)) {
      event.preventDefault();
      requestEmote();
      return;
    }
    if (event.code !== 'Escape' || event.repeat) return;
    if (menuState.open) refreshMenu(menuFeet(lastDrawn, latestLocal?.pos ?? null), null, true);
    else if (lobby.phase === 'playing') applyRun('esc');
  };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onWindowBlur);
  // The frame loop starts the loops again when the tab is visible.
  const onVisibility = () => {
    if (document.visibilityState === 'hidden') for (const loop of LOOPS) audio.setLoop(loop, false);
  };
  document.addEventListener('visibilitychange', onVisibility);
  // Browsers swallow the Esc that releases the lock, so a lock lost on its own opens the menu.
  const onLockChange = () => {
    if (document.pointerLockElement === renderer.domElement) return;
    if (releasedByGame) {
      releasedByGame = false;
      return;
    }
    if (lobby.phase === 'playing' && !anyOpen()) applyRun('button');
  };
  document.addEventListener('pointerlockchange', onLockChange);

  // A stage seen from the side takes the screen and the controls; the course behind it stands still.
  let side: SideRun | null = null;
  const startSide = (kind: SideKind) => {
    if (side) return side.change(kind);
    for (const loop of LOOPS) audio.setLoop(loop, false);
    reconciler.reset();
    story?.closeActions();
    sideOn = true;
    updateRunMenu();
    side = createSideRun(kind, { doc: document, win: window, renderer, playerId, lobby: () => lobby, input, touchUi: view.touchUi, faces: (faces) => hud.faces(faces), audio: { play: (name) => audio.play(name), setLoop, bus: () => (halted() ? null : audio.bus()) }, blocked: () => menusBlock() || anyOpen(), lite: view.touchUi !== null || view.softwareGl === true, rapier: view.rapier, send, alone: () => {
      // Their panels are hidden by now, and an open one would still hold the controls.
      view.onChatClose();
      view.onEmoteWheelClose();
    }, complain: () => !menusBlock() && !anyOpen() && story?.complain(), album: view.album });
  };

  const stepper = createFixedStepper(() => {
    // Nothing is sent or predicted; sampling still takes the presses, so none is left over for the resume.
    if (halted()) {
      wasInteract = input.sample().interact;
      return;
    }
    seq += 1;
    const read = input.sample();
    // The phone's large button, shown while something is in the hands.
    const sampled = friday?.takeDrop() ? { ...read, drop: true } : read;
    const pressed = sampled.interact && !wasInteract;
    wasInteract = sampled.interact;
    if (side) return side.tick(seq, sampled, frozen());
    // On turn in PrimeGolf the player only aims: no walking, and the shoot button makes the shot instead of firing.
    const golfAiming = golfNow !== null && canShoot(golfNow, localCharacter()) && !frozen();
    if (golfScene) {
      const step = stepShot(shot, TICK_DT, sampled.fire === true, golfAiming);
      shot = step.state;
      if (step.send) send(shotMessage(sampled.yaw, step.send));
    }
    const fields = menuInput(frozen() || golfAiming, sampled, lastSent);
    holdingUse = fields.use === true;
    if (!frozen()) lastSent = fields;
    send({ type: 'input', ...fields, seq });
    reconciler.record(seq, fields);
    if (atVilla) {
      const feet = menuFeet(lastDrawn, latestLocal?.pos ?? null);
      const next = floatStep(floating, { feet, use: fields.use === true, moving: fields.moveX !== 0 || fields.moveY !== 0 || fields.jump });
      floating = next.on;
      if (next.send) send({ type: 'float', on: next.on });
    }
    if (pressed && !frozen() && latestLocal && lastVehicle) {
      const feet = menuFeet(lastDrawn, latestLocal.pos)!;
      const action = interactAction(
        vehicleConfig,
        lastVehicle,
        { ...latestLocal, pos: feet, ...stanceFields(drawnStance) },
        lastPlayers,
        sampled.yaw,
        sampled.pitch,
        lastProps,
        buffer.latestCable(),
        course.anchors,
        course.stops,
      );
      refreshMenu(feet, action, false);
    }
  });

  // Seated players are hidden, not removed (in the open buggy they are drawn sitting in it); meshes are remade when a player's name, colour or look changes or when they sit down in or get out of the buggy, and dropped when they leave.
  const syncPlayerMeshes = (players: PlayerSnapshot[], seconds: number, clock: number) => {
    const present = new Set<string>();
    const today = story?.state();
    // Hung over for the first minute of Wednesday, to be seen only.
    const slump = today && STORY_DAYS[today.day]?.goals.some((goal) => goal.kind === 'jam') ? slumpAt(today.clock) : 0;
    for (const player of players) {
      const info = lobby.players.find((candidate) => candidate.playerId === player.playerId);
      if (!info) continue;
      present.add(player.playerId);
      const { characterId, glasses, top, hat, skin, eyes, smile } = info.appearance;
      const wear = (flight ?? fridayLook)?.wear(characterId as CharacterId, info.appearance) ?? null;
      const look = `${characterId}|${glasses}|${top}|${hat}|${skin}|${eyes}|${smile}|${JSON.stringify(info.appearance.outfit)}|${wear?.key ?? ''}`;
      const sitting = seatsShown(vehicleConfig) && player.seat !== null ? seatedFigureAt(vehicleConfig, player.seat) : null;
      let entry = playerMeshes.get(player.playerId);
      if (entry && (entry.name !== info.name || entry.colour !== info.colour || entry.look !== look || entry.seated !== (sitting !== null))) {
        entry.mesh.removeFromParent();
        disposePlayerMesh(entry.mesh);
        entry = undefined;
      }
      if (!entry) {
        entry = { mesh: createPlayerMesh(info.name, info.colour, info.appearance, wear ?? undefined), name: info.name, colour: info.colour, look, seated: sitting !== null };
        playerMeshes.set(player.playerId, entry);
        // A seated figure rides in the buggy's frame, so it follows the body's bounce.
        if (sitting) vehicleMesh.add(entry.mesh);
        else scene.add(entry.mesh);
      }
      const distance = Math.hypot(player.pos.x - camera.position.x, player.pos.y - camera.position.y, player.pos.z - camera.position.z);
      setFigureDistance(entry.mesh, distance);
      if (sitting) {
        entry.mesh.position.set(sitting.x, sitting.y, sitting.z);
        entry.mesh.rotation.set(0, 0, 0);
        entry.mesh.visible = !(firstPerson && player.playerId === playerId);
        seatPlayerMesh(entry.mesh, player.seat === 'driver' ? 'drive' : 'sit', seconds, clock);
      } else {
        entry.mesh.visible = player.seat === null && !(firstPerson && player.playerId === playerId && !flight?.posing());
        const posed = villaPose(player, characterId, clock);
        if (posed) posePlayerMesh(entry.mesh, posed, seconds, clock);
        else if (!night?.figure(entry.mesh, player, characterId as CharacterId, seconds, clock)) placePlayerMesh(entry.mesh, player, seconds, clock);
      }
      if (atVilla) applySlump(entry.mesh, slump);
      // The riad draws the friends itself, in their robes.
      if (isRiad) entry.mesh.visible = false;
      if (golfScene) setGolfClub(entry.mesh, golfNow !== null && golfNow.turn !== null && info.appearance.characterId === golfNow.turn);
      // Seated riders carry no tag, as in the other vehicles: the buggy's roof would cut it.
      setNameVisible(entry.mesh, !jamArrived && sitting === null && player.playerId !== playerId && distance <= LABEL_RANGE);
    }
    for (const [id, entry] of playerMeshes) {
      if (present.has(id)) continue;
      entry.mesh.removeFromParent();
      disposePlayerMesh(entry.mesh);
      playerMeshes.delete(id);
    }
  };

  // A prop in a player's hands is drawn at that player's hold pose; the rest where the snapshot puts them.
  const syncPropMeshes = (props: PropSnapshot[], players: PlayerSnapshot[]) => {
    const held = new Map<string, PlayerSnapshot>();
    for (const player of players) if (player.hands !== null && player.hands !== 'hook') held.set(player.hands, player);
    const present = new Set<string>();
    for (const prop of props) {
      present.add(prop.id);
      let entry = propMeshes.get(prop.id);
      if (entry && entry.kind !== prop.kind) {
        scene.remove(entry.mesh);
        disposePropMesh(entry.mesh);
        propMeshes.delete(prop.id);
        entry = undefined;
      }
      if (!entry) {
        entry = { mesh: (isJam ? jamPropMesh(prop.id) : null) ?? createPropMesh(prop.kind), kind: prop.kind };
        propMeshes.set(prop.id, entry);
        scene.add(entry.mesh);
      }
      const holder = held.get(prop.id);
      placePropMesh(entry.mesh, holder ? holdPoseAt(holder.pos, holder.yaw) : prop);
    }
    for (const [id, entry] of propMeshes) {
      if (present.has(id)) continue;
      scene.remove(entry.mesh);
      disposePropMesh(entry.mesh);
      propMeshes.delete(id);
    }
  };

  // The engine of the nearest vehicle that moves.
  const trafficNoise = (traffic: readonly TrafficSnapshot[]) => {
    const nearest = traffic.reduce<{ at: Vec3; distance: number; speed: number } | null>((found, other) => {
      const away = Math.hypot(other.x - camera.position.x, other.z - camera.position.z);
      return other.speed > 0.5 && (!found || away < found.distance) ? { at: vec3(other.x, camera.position.y, other.z), distance: away, speed: other.speed } : found;
    }, null);
    if (nearest && nearest.distance < 40 && lobby.phase === 'playing') setLoop('traffic', true, { at: nearest.at, rate: 0.8 + nearest.speed / 25, volume: 0.18 });
    else setLoop('traffic', false);
  };

  const frameClock = createFrameClock(MAX_FRAME_SECONDS);
  let fps = 60;
  // The first frames compile the shaders, so the load ends after them.
  let framesToLoaded = 3;
  let frameRequest = requestAnimationFrame(function frame(now: number) {
    const frameSeconds = frameClock(now);
    stepper.advance(frameSeconds);
    if (side) {
      for (const text of story?.takeToasts() ?? []) side.toast(text, now / 1000);
      side.frame(frameSeconds, now / 1000, stepper.alpha());
      pauseOverlay.update(anyOpen() ? null : pauseView(lobby, playerId, pauseClock.state(now / 1000)));
      frameRequest = requestAnimationFrame(frame);
      return;
    }
    if (frameSeconds > 0) fps += (1 / frameSeconds - fps) * 0.05;

    const aim = input.aim();
    const sampled = buffer.sample(now / 1000);
    const vehicle = sampled?.vehicle ?? null;
    const interpolated = sampled?.players ?? [];
    const predictedView = reconciler.active ? reconciler.view(frameSeconds, stepper.alpha()) : null;
    const drawnPosition = predictedView?.pos ?? null;
    drawnStance = predictedView ? (predictedView.sliding ? 'slide' : predictedView.crouched ? 'crouch' : undefined) : latestLocal?.stance;
    let players = interpolated;
    if (drawnPosition && latestLocal) {
      // Seat and ground come from the newest snapshot so leaving a seat switches the view at once.
      const { stance: _server, ...rest } = latestLocal;
      const drawn: PlayerSnapshot = { ...rest, ...stanceFields(drawnStance), pos: drawnPosition, yaw: aim.yaw, seat: null, ground: null };
      players = interpolated.some((player) => player.playerId === playerId)
        ? interpolated.map((player) => (player.playerId === playerId ? drawn : player))
        : [...interpolated, drawn];
    }
    lastVehicle = vehicle;
    lastPlayers = players;
    lastProps = sampled?.props ?? [];
    lastDrawn = drawnPosition;
    coinMeshes.update(new Set(buffer.latestCoinsLeft()), now / 1000);
    if (vehicle) {
      vehicleMesh.visible = night === null && !isRiad && !flight;
      placeVehicleMesh(vehicleMesh, vehicle);
      // The body bobs on its own frame: wheel spin above used the plain pose.
      bobVelocity.set(vehicle.linvel.x, vehicle.linvel.y, vehicle.linvel.z).applyQuaternion(bobInverse.copy(vehicleMesh.quaternion).invert());
      const raw = bobFresh ? { pitch: 0, roll: 0, lift: 0 } : bodyBob(bobPrev, bobVelocity, frameSeconds, forwardSpeedOf(vehicle), lobby.vehicleId === 'rv' ? MAX_TILT_RV : MAX_TILT);
      const follow = 1 - Math.exp(-BOB_RATE * frameSeconds);
      bobState.pitch += (raw.pitch - bobState.pitch) * follow;
      bobState.roll += (raw.roll - bobState.roll) * follow;
      bobState.lift += (raw.lift - bobState.lift) * follow;
      bobPrev.copy(bobVelocity);
      bobFresh = false;
      // Kept running while off, so switching on does not jump.
      if (sway && !halted()) {
        vehicleMesh.quaternion.multiply(bobTilt.setFromEuler(bobEuler.set(bobState.pitch, 0, bobState.roll)));
        vehicleMesh.position.y += bobState.lift;
      }
    } else bobFresh = true;
    if (flight) players = lastPlayers = flight.players(players, { state: story?.state() ?? null, lobby, sky: latestSky, floor: predictedView?.floor, self: playerId, dt: frameSeconds, halted: halted() });
    syncPlayerMeshes(players, frameSeconds, now / 1000);
    const cable = sampled?.cable;
    winchMesh.visible = vehicle !== null && cable !== undefined;
    if (vehicle && cable) {
      const mount = add(vehicle.pos, rotate(vehicle.rot, winchPoint(vehicleConfig)));
      const holder = cable.state === 'held' ? players.find((player) => player.playerId === cable.holderId) : undefined;
      const hook = cable.state === 'stowed' ? mount : holder ? holdPoseAt(holder.pos, holder.yaw).pos : cable.hookPos;
      placeWinchMesh(winchMesh, mount, hook, cable.state !== 'stowed', vehicleConfig.id === 'buggy');
    }
    syncPropMeshes(sampled?.props ?? [], players);
    animalMeshes.update(sampled?.animals ?? []);
    enemyMeshes.update(sampled?.enemies ?? [], frameSeconds, camera.position);
    soukPeople?.update(sampled?.sellers ?? [], frameSeconds, camera.position, playerId);
    shots.update(now / 1000);

    const local = players.find((player) => player.playerId === playerId);
    const onFoot = local !== undefined && local.seat === null;
    cockpit?.update(vehicle, local?.seat, firstPerson, lobby.players.find((candidate) => candidate.playerId === playerId)?.appearance, frameSeconds);
    handsFeed.update(lobby.players.find((candidate) => candidate.playerId === playerId), local, firstPerson, golfScene !== null, frameSeconds);
    if (local && onFoot) {
      const eyeTarget = isCrouchedStance(drawnStance) ? PLAYER_CROUCH_EYE_HEIGHT : PLAYER_EYE_HEIGHT;
      eyeHeight += (eyeTarget - eyeHeight) * (1 - Math.exp(-frameSeconds / EYE_EASE_SECONDS));
      const head = vec3(local.pos.x, local.pos.y + eyeHeight, local.pos.z);
      // On the sofa for demo night one looks at the screen, closer in.
      const mine = onSofa(local) ? lobby.players.find((candidate) => candidate.playerId === playerId)?.appearance.characterId : undefined;
      const watching = demoView.update(mine ? SOFA_SEATS[CHARACTER_IDS.indexOf(mine as CharacterId)]! : null, aim, firstPerson);
      const fov = watching ? DEMO_FOV : firstPerson ? FIRST_PERSON_FOV : THIRD_PERSON_FOV;
      if (atVilla && camera.fov !== fov) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
      const placement = watching ?? (firstPerson ? onFootPose(local.pos, eyeHeight, aim.yaw, aim.pitch) : cameraPlacement(head, aim.yaw, aim.pitch, cameraBoxes));
      camera.position.set(placement.position.x, placement.position.y, placement.position.z);
      camera.lookAt(placement.target.x, placement.target.y, placement.target.z);
    } else if (vehicle) {
      eyeHeight = PLAYER_EYE_HEIGHT;
      const seatedEye = firstPerson && local?.seat ? seatedPose(vehicle.pos, vehicle.rot, vehicleConfig, local.seat, aim.yaw, aim.pitch) : null;
      if (seatedEye) {
        camera.position.set(seatedEye.position.x, seatedEye.position.y, seatedEye.position.z);
        camera.lookAt(seatedEye.target.x, seatedEye.target.y, seatedEye.target.z);
      } else {
        updateFollowCamera(camera, vehicle, frameSeconds, vehicleConfig.id === 'buggy' ? BUGGY_OFFSET : undefined);
      }
      if (sway && !halted() && local?.seat) {
        const shake = cameraShake(now / 1000, forwardSpeedOf(vehicle));
        camera.translateX(shake.x);
        camera.translateY(shake.y);
      }
    }
    // PrimeGolf: the follow camera takes over while a ball is out and hands back once it is gone.
    let golfAimNow = false;
    if (golfScene) {
      const ball = buffer.golfBall(now / 1000);
      const tee = course.golf?.tee ?? vec3(0, 0, 0);
      golfAimNow = golfNow !== null && canShoot(golfNow, localCharacter()) && !frozen();
      // Lining up a shot: behind and above the tee, looking down the field at the rings.
      if (golfAimNow) {
        const aimPose = golfAimPose(tee, aimYaw(aim.yaw));
        camera.position.set(aimPose.position.x, aimPose.position.y, aimPose.position.z);
        camera.lookAt(aimPose.target.x, aimPose.target.y, aimPose.target.z);
      }
      if (ball) {
        followHeading = headingFrom(followBall ?? tee, ball, followHeading);
        followBall = ball;
      } else if (followBlend <= 0.001) {
        followBall = null;
        followHeading = { x: 0, z: -1 };
      }
      followBlend = blendFollow(followBlend, ball !== null, frameSeconds);
      if (followBall && followBlend > 0.001) {
        const pose = ballFollowPose(followBall, followHeading);
        const eased = followBlend * followBlend * (3 - 2 * followBlend);
        const lookAt = camera.getWorldDirection(forward).multiplyScalar(BALL_FOLLOW_AHEAD).add(camera.position);
        camera.position.lerp(markerPoint.set(pose.position.x, pose.position.y, pose.position.z), eased);
        lookAt.lerp(markerPoint.set(pose.target.x, pose.target.y, pose.target.z), eased);
        camera.lookAt(lookAt);
      }
      golfScene.update({ aim: golfAimNow ? aimYaw(aim.yaw) : null, ball, golf: golfNow });
      const boardShown = now / 1000 < golfBoardUntil;
      const popShown = now / 1000 < golfPopUntil;
      if (golfHud && golfNow) golfHud.update(golfHudView({ golf: golfNow, local: localCharacter(), shot, boardShown, pop: popShown ? golfPop : null, touch: view.touchUi !== null }), localCharacter());
    }
    const latestCable = buffer.latestCable();
    const overlayData: OverlayData = {
      lobby,
      config: vehicleConfig,
      tick: buffer.latestTick(),
      fps,
      vehicle,
      players,
      localId: playerId,
      predicted: drawnPosition,
      server: latestLocal?.pos ?? null,
      aim,
      propPoses: sampled?.props ?? [],
      cable: latestCable,
      anchors: course.anchors,
      status: buffer.latestStatus(),
      stops: course.stops,
      targetTime: course.targetTime,
      touch: view.touchUi !== null,
      weather: weatherTracker.weather(),
      ...(local && onFoot ? { eye: eyeHeight } : {}),
      ...(fridayLook?.dark() ? { vehicleShut: true } : {}),
    };
    overlay.textContent = overlayText(overlayData);
    // In the souk the compass points back to the parked car.
    const goalCourse = isSouk && overlayData.vehicle ? { checkpoints: [], finish: { ...course.finish, center: overlayData.vehicle.pos } } : course;
    let hudModel = buildHudModel(overlayData, { checkpoints: goalCourse.checkpoints, finish: goalCourse.finish }, sampled?.enemies ?? []);
    if (raceHud || night || isRiad) hudModel = { ...hudModel, timerHidden: true };
    // Nobody gets out in the storm.
    if (isStorm && hudModel.prompt) hudModel = { ...hudModel, prompt: hudModel.prompt.split('   ').filter((part) => !part.endsWith('leave the seat')).join('   ') || null };
    let spotAt: ReturnType<typeof usableSpot> = null;
    let gateLabel: string | null = null;
    souk?.update({ feet: local ? local.pos : null, night: firstLobby.timeOfDay === 'night' || story?.state()?.night === true, now: now / 1000, eye: camera.position });
    if (story && storyHud) {
      const feet = local ? local.pos : null;
      const state = story.state();
      story.setPlace(feet, course.spots ?? []);
      villa?.update({ feet, absent: buffer.latestAbsent(), now: now / 1000, night: state?.night === true, dark: fridayLook?.dark() === true, seated: fridayLook?.seated() === true, leaving: state?.saturday !== undefined, sunset: firstLobby.timeOfDay === 'sunset' || sunsetSkyShown, rain: rainOn(weatherTracker.weather()), wednesday: state ? STORY_DAYS[state.day]?.goals.some((goal) => goal.kind === 'jam') === true : false });
      seenPlayers = players;
      fridayLook?.frame({
        state: state ?? null,
        friends: players.flatMap((player) => {
          const info = lobby.players.find((candidate) => candidate.playerId === player.playerId);
          return info ? [{ player: player.playerId === playerId && local ? { ...player, pos: local.pos, yaw: aim.yaw } : player, id: info.appearance.characterId as CharacterId }] : [];
        }),
        present: lobby.players.map((candidate) => candidate.appearance.characterId as CharacterId),
        self: playerId,
        aim,
        camera,
        now: now / 1000,
      });
      if (fridayLook?.hidesCar()) vehicleMesh.visible = false;
      saturdayNow = saturday?.frame(state ?? null, {
        friends: players.flatMap((player) => {
          const info = lobby.players.find((candidate) => candidate.playerId === player.playerId);
          return info ? [{ id: info.appearance.characterId as CharacterId, player: player.playerId === playerId && local ? { ...player, pos: local.pos, yaw: aim.yaw } : player }] : [];
        }),
        me: localCharacter() ?? null,
        present: lobby.players.filter((entry) => entry.connected).map((entry) => entry.appearance.characterId as CharacterId),
        car: vehicle ? { pos: vehicle.pos, rot: vehicle.rot } : null,
        playing: lobby.phase === 'playing' && !anyOpen(),
      }) ?? null;
      camp?.update({ feet, now: now / 1000 });
      quarter?.update({ camera, now: now / 1000, parked: state?.drive?.parked === true, signal: state?.drive?.signal ?? null }, vehicle ? { x: vehicle.pos.x, z: vehicle.pos.z, speed: Math.hypot(vehicle.linvel.x, vehicle.linvel.z) } : null);
      const traffic = isJam ? withFlankers(sampled?.traffic ?? []) : (sampled?.traffic ?? []);
      trafficView?.update(traffic, now / 1000);
      const jam = state?.jam;
      jamScene?.update({ camera, now: now / 1000, parked: jam?.ending === true, signal: null, open: jam?.open ?? [false, false, false], traffic }, vehicle ? { x: vehicle.pos.x, z: vehicle.pos.z, speed: Math.hypot(vehicle.linvel.x, vehicle.linvel.z) } : null);
      for (const text of story.takeToasts()) eventToast.showText(text, now / 1000);
      const friend = story.friend();
      storyHud.update(state ? storyHudModel(state, story.character()) : null, story.canComplain());
      spotAt = local && onFoot && local.downed === null && !spotsShut(state) ? usableSpot(course.spots ?? [], feet) : null;
      gateLabel = state ? gateGoalLabel(state.day, state.goals, state.night, state.clock) : null;
      const wait = state ? gateWait(state.day, state.goals, state.night, state.clock) : null;
      // Loading comes before the gate's own prompt.
      const line = spotAt && !saturdayNow?.prompt ? (spotAt.kind === 'board' && takesSpot('board', state) ? boardPrompt(state) : spotPrompt(spotAt.kind, state?.night === true, gateLabel, wait)) : null;
      if (line) {
        const shown = view.touchUi ? touchWording(line) : line;
        hudModel = { ...hudModel, prompt: hudModel.prompt ? `${hudModel.prompt}   ${shown}` : shown };
      }
      if (quarterData) {
        const drive = state?.drive;
        const seconds = now / 1000;
        ownDriver = local?.seat === 'driver';
        driveEnded = drive?.ending === true;
        const bay = quarterData.bay.center;
        const distance = vehicle ? Math.hypot(vehicle.pos.x - bay.x, vehicle.pos.z - bay.z) : Infinity;
        topView = parkingTop(topView, { distance, toggle: viewToggle, driver: ownDriver, parked: drive?.parked === true });
        viewToggle = false;
        if (drive?.offer) offeredAt = seconds;
        if (vehicle) {
          const here = { x: vehicle.pos.x, z: vehicle.pos.z, time: seconds };
          while (carTrack.length > 0 && seconds - carTrack[0]!.time > 1) carTrack.shift();
          // The car was taken to the space for the driver: the picture hides the jump.
          if (seconds - offeredAt < 4 && attendantMoved(carTrack, here)) {
            quarterUi!.fade();
            offeredAt = -Infinity;
          }
          carTrack.push(here);
        }
        const card = drive && local?.seat !== null ? parkingCard(drive, ownDriver, distance) : null;
        const playing = lobby.phase === 'playing' && !anyOpen();
        quarterUi!.update({
          map: playing && !driveEnded && mapAllowed(true, local?.seat ?? null),
          card,
          wheels: card && vehicle && !drive?.parked ? wheelsInBay(vehicle, vehicleConfig, quarterData.bay) : null,
          viewButton: playing && topView.near ? (topView.top ? 'car' : 'top') : null,
          ending: driveEnded,
        });
        quarterUi!.setVisible(playing);
        trafficNoise(sampled?.traffic ?? []);
      }
      if (jamData) {
        if (jam?.ending && !jamArrived) {
          quarterUi!.fade();
          audio.play('door');
        }
        jamArrived = jam?.ending === true;
        if (jam && jam.reached[1] !== null && !cartHeard) {
          cartHeard = true;
          audio.play('oranges', { at: jamData.blockages[1]!.pos });
        }
        const playing = lobby.phase === 'playing' && !anyOpen() && !halted();
        quarterUi!.update({ map: playing && !jamArrived && mapAllowed(true, local?.seat ?? null), card: null, wheels: null, viewButton: null, ending: jamArrived });
        quarterUi!.setVisible(playing);
        trafficNoise(traffic);
        const men = jamData.blockages[2]!.men!;
        const arguing = jam !== undefined && !jam.open[2] && lobby.phase === 'playing';
        setLoop('mumble', arguing, arguing ? { at: vec3((men[0].x + men[1].x) / 2, men[0].y + 1.6, (men[0].z + men[1].z) / 2), volume: 0.6 } : undefined);
        setLoop('roofRain', lobby.phase === 'playing' && local !== undefined && local.seat !== null && rainOn(weatherTracker.weather()), { volume: 0.2 });
      }
      for (const entry of playerMeshes.values()) tickBubble(entry.mesh, now / 1000);
      if (atVilla && state) {
        if (state.sunset && sunsetComes && sunsetSince === null) sunsetSince = now / 1000;
        reps.update(state.gym?.mine ?? {}, now / 1000);
        const pending = state.goals.some((goal) => goal.id === 'workout' && goal.status === 'pending');
        gymPlace = local && onFoot && local.downed === null ? gymPlaceAt(course.spots ?? [], local.pos) : null;
        const gym = gymView(state.gym, story.character(), gymPlace !== null, pending);
        const playing = lobby.phase === 'playing' && !anyOpen();
        beatRing?.setVisible(playing && gym?.ring === true);
        beatRing?.frame();
        const present = lobby.players.map((entry) => entry.appearance.characterId);
        const line = poolLine(state.pool, story.character(), present, local !== undefined && inPool(local.pos));
        const inGym = local !== undefined && local.pos.x > VILLA_GYM_RECT.x0 - 2 && local.pos.z > VILLA_GYM_RECT.z0 - 2 && local.pos.z < VILLA_GYM_RECT.z1 + 1;
        dayHud?.update(inGym ? gym : null, line);
        dayHud?.setVisible(playing);
        villaSplash?.update(now / 1000);
      }
    }
    hudModel = caseHud(hudModel, { mark: saturdayNow?.mark ?? null, from: local?.pos ?? null });
    if (saturdayNow?.prompt) {
      const shown = view.touchUi ? touchWording(saturdayNow.prompt) : saturdayNow.prompt;
      hudModel = { ...hudModel, prompt: hudModel.prompt ? `${hudModel.prompt}   ${shown}` : shown };
    }
    if (quarterData) hudModel = quarterHud(hudModel, { help: story?.state()?.drive?.help === true, bay: { x: quarterData.bay.center.x, z: quarterData.bay.center.z }, from: vehicle ? vehicle.pos : null, traffic: sampled?.traffic ?? [] });
    if (isLanes) hudModel = fridayHud(hudModel, { mark: shuttleMark(story?.state() ?? null), from: local?.pos ?? null });
    if (jamData) hudModel = jamHud(hudModel, { marker: jamData.marker, from: local?.pos ?? vehicle?.pos ?? null, traffic: sampled?.traffic ?? [] });
    const announced = seatAnnouncer.update(hudModel.ownSeat, now / 1000);
    placeSeatRing(seatRing, vehicleMesh, vehicleConfig, hudModel.ownSeat?.id ?? null, ownColour, announced.ringAge);
    camera.updateMatrixWorld();
    const markers = hudModel.downedOthers.map((other) => {
      const projected = projectMarker(project, cameraSpaceZ, other.pos, window.innerWidth, window.innerHeight);
      return { id: other.id, name: other.name, seconds: other.seconds, ...projected };
    });
    if (jamUi) {
      const state = story?.state() ?? null;
      const jam = state?.jam;
      const me = local ? { id: localCharacter()!, pos: local.pos, seat: local.seat, downed: local.downed } : null;
      const model = jamData && jam ? jamModel({ jam, place: jamData, me, present: connectedCount(lobby.players) }) : null;
      let marker = null;
      if (jamData && model && local) {
        const distance = Math.hypot(jamData.marker.x - local.pos.x, jamData.marker.z - local.pos.z);
        const at = projectMarker(project, cameraSpaceZ, add(jamData.marker, vec3(0, 4, 0)), window.innerWidth, window.innerHeight);
        // Held clear of the panels at the top and of the screen's edges.
        if (distance > 10 && !at.behind) marker = { x: Math.min(window.innerWidth - 40, Math.max(40, at.x)), y: Math.max(window.innerHeight * (view.touchUi ? 0.5 : 0.34), at.y), text: `Riad ${Math.round(distance)} m` };
      }
      const calm = model?.calm ?? null;
      jamUi.update({
        head: model?.time.text ?? null,
        urgent: model?.time.urgent === true,
        line: model ? model.line : vibeLine(state?.vibing, connectedCount(lobby.players)),
        note: model?.atDoor ?? null,
        bar: model?.drivers ?? null,
        calm: calm ? { text: view.touchUi ? 'Hold Use: calm him down' : 'Hold F: calm him down', progress: (calm.done + (holdingUse ? 1 : 0)) / calm.of } : null,
        marker,
        ending: model?.ending === true,
      });
      jamUi.setVisible(lobby.phase === 'playing' && !anyOpen() && !halted());
      calmOffered = calm !== null;
    }
    const seconds = now / 1000;
    const storyState = story?.state() ?? null;
    const storyModel = story && storyState ? storyHudModel(storyState, story.character()) : null;
    const cash = story ? (story.friend()?.cash ?? 0) : null;
    const speed = lastFeet && local && frameSeconds > 0 ? Math.hypot(local.pos.x - lastFeet.x, local.pos.z - lastFeet.z) / frameSeconds : 0;
    lastFeet = local?.pos ?? null;
    const outing = story !== undefined && course.id !== 'villa' && course.id !== 'camp' && !isSouk && !night && !isRiad;
    const sharedCoins = outing && (course.coins.length > 0 || course.stops.some((stop) => stop.shopCounter));
    const still = !!(storyState?.dressing || storyState?.search || storyState?.ride || storyState?.flight);
    // In the air there is nowhere to measure to.
    const centre = centreText({ timer: hudModel.timer, goal: hudModel.goal, story: storyModel, race: raceHud !== null, outing: outing && !storyState?.flight, still });
    const place = placeHere();
    const board = boardOpen({ held: boardHeld, tapped: boardTapped }, lobby.phase === 'playing' && !anyOpen());
    boardHeld = board.held;
    boardTapped = board.tapped;
    hud.update(hudModel, markers, announced.toast ?? eventToast.current(seconds), {
      team: teamView(lobby.players, players, playerId, story ? CHARACTER_IDS : []),
      feed: feed.lines(seconds),
      place,
      // No time limit on the way home: no counter, only the way left to the villa under the day's clock.
      // Saturday's drive is no race: no counter either.
      clock: isStorm || (saturday && course.id === 'airport-road') ? '' : centre.clock,
      sub: isStorm && storyModel && vehicle ? `Day ${storyModel.day} · ${wayHome(course.route, vehicle.pos)}` : centre.sub,
      subWarn: centre.warn,
      cash: walletText(hudModel.wallet, cash, sharedCoins),
      shopKey: !view.touchUi && (hudModel.shopInReach || spotAt?.kind === 'shop') ? 'E' : null,
      goal: fridayNow && fridayNow.part !== 'day' ? null : goalNotice.update(storyModel?.goals.find((goal) => goal.status === 'pending')?.label ?? null, seconds),
      crosshair: {
        shown: golfScene === null && crosshairShown({ onFoot: onFoot && local.downed === null, firstPerson, armed: hudModel.gun.drawn }),
        open: crosshairOpen(speed, seconds - lastShot),
      },
      board: boardData(board.open, seconds),
    });
    hud.setVisible(lobby.phase === 'playing' && !hudCovered() && !driveEnded);
    if (isSouk) {
      const feet = local?.pos ?? null;
      const people = sampled?.sellers ?? [];
      view.souk?.update({ feet, people, visible: lobby.phase === 'playing' && !anyOpen(), areas: story?.state()?.areas });
      const around = feet ? people.filter((s) => Math.hypot(s.x - feet.x, s.z - feet.z) <= CROWD_RADIUS).length : 0;
      setLoop('crowd', around > 0 && lobby.phase === 'playing', { volume: Math.min(1, around / CROWD_FULL) * 0.3 });
    }
    storyHud?.setVisible(lobby.phase === 'playing' && !hudCovered() && golfScene === null && !driveEnded && !jamArrived);
    if (raceHud) {
      raceHud.update(raceHudView(buffer.latestStatus()?.elapsed ?? 0, course.targetTime));
      raceHud.setVisible(lobby.phase === 'playing' && !hudCovered());
    }
    golfHud?.setVisible(lobby.phase === 'playing' && !hudCovered());
    if (view.touchUi) {
      const touch = touchView({ config: vehicleConfig, vehicle, players, localId: playerId, aim, cable: latestCable });
      // Near a spot the Use button is shown, since a use press is how a spot is worked.
      view.touchUi.update(
        isStorm
          ? stormTouch(touch, local?.seat ?? null, !players.some((player) => player.playerId !== playerId && player.seat !== null))
          : golfScene
          ? { ...touch, useVisible: false, reelVisible: false, resetVisible: false, sprintVisible: false, fireVisible: golfAimNow, slots: [null, null, null] }
          : driveEnded || jamArrived ? { ...touch, useVisible: false, reelVisible: false, resetVisible: false, sprintVisible: false, fireVisible: false, slots: [null, null, null] }
          : beatRing?.visible() ? { ...touch, useVisible: false }
          : saturdayNow?.prompt?.startsWith('F to') ? { ...touch, useVisible: true }
          : calmOffered || fridayNow?.part === 'dress' || fridayNow?.part === 'search' ? { ...touch, useVisible: true }
          : spotAt && spotPrompt(spotAt.kind, story?.state()?.night === true, gateLabel) !== null ? { ...touch, useVisible: true } : touch,
      );
      view.touchUi.setSlotsShown(!saturdayNow?.carrying);
      view.touchUi.setJoystick(hasJoystick(input) ? input.joystick() : null);
    }
    audio.setListener(camera.position, camera.getWorldDirection(forward));
    const playing = lobby.phase === 'playing';
    if (vehicle && playing) {
      const speed = dot(vehicle.linvel, rotate(vehicle.rot, vec3(0, 0, -1)));
      const seated = latestLocal !== null && latestLocal.seat !== null;
      setLoop('engine', true, { rate: engineRate(speed, vehicleConfig.maxSpeed, vehicle.throttle), volume: seated ? 0.35 : 0.2, at: vehicle.pos });
    } else setLoop('engine', false);
    if (vehicle && winchOn(latestCable, lobby.phase)) setLoop('winch', true, { at: add(vehicle.pos, rotate(vehicle.rot, vehicleConfig.winchMount)) });
    else setLoop('winch', false);
    // Softer under the villa's roof.
    setLoop('rain', rainOn(weatherTracker.weather()), { volume: 0.3 * (atVilla ? rainGain(local?.pos ?? null) : 1) });
    decor?.update(camera.position, now / 1000);
    desert?.update(camera.position, now / 1000, frameSeconds, vehicle ? vehicleMesh : null, vehicle);
    quarterCamera(vehicle?.pos ?? null);
    night?.frame({ now: now / 1000, seconds: frameSeconds, state: story?.state() ?? null, lobby, players, local, yaw: aim.yaw, camera, playing: lobby.phase === 'playing' && !anyOpen(), halted: halted(), figures: playerMeshes });
    if (night?.cameraTaken() && viewHands) viewHands.group.visible = false;
    if (friday) {
      const state = story?.state() ?? null;
      const me = localCharacter();
      const present = lobby.players.filter((entry) => entry.connected).map((entry) => entry.appearance.characterId);
      fridayNow = me ? friday.frame(state, { me, present, touch: view.touchUi !== null, playing: lobby.phase === 'playing' && !anyOpen() && !halted(), halted: halted() }) : null;
      const engine = isLanes && local && state?.search && lobby.phase === 'playing' && !halted() ? nearestVehicle(local.pos) : null;
      if (isLanes) setLoop('traffic', engine !== null, engine ? { at: engine, volume: 0.25, rate: 0.7 } : undefined);
    }
    massage?.frame({ now: now / 1000, seconds: frameSeconds, state: story?.state() ?? null, lobby, players, camera, playing: lobby.phase === 'playing' && !anyOpen(), halted: halted() });
    if (isRiad && viewHands) viewHands.group.visible = false;
    // Sat watching the show, the hands hold nothing.
    if (local && onSofa(local) && viewHands) viewHands.group.visible = false;
    // The driver starts with the view from inside; the saved choice of view is left as it was.
    if (isStorm && !insideGiven && local?.seat === 'driver') {
      insideGiven = true;
      if (!firstPerson) {
        firstPerson = true;
        camera.fov = FIRST_PERSON_FOV;
        camera.updateProjectionMatrix();
      }
    }
    storm?.frame({ now: now / 1000, state: story?.state() ?? null, lobby, players, vehicle: vehicle ?? null, camera, playing: lobby.phase === 'playing' && !anyOpen(), halted: halted() });
    arrivalScene?.update(camera.position, local?.pos, weatherTracker.weather());
    flight?.frame({ players, self: playerId, camera, seconds: now / 1000, dt: frameSeconds, playing: lobby.phase === 'playing' && !anyOpen() && !halted() });
    if (flight?.posing() && viewHands) viewHands.group.visible = false;
    const shownLook = conditions.setLook(lookNow(weatherTracker.weather(), now / 1000), sunsetSince === null ? weatherTracker.blend(now / 1000) : 1);
    renderer.toneMappingExposure = shownLook.exposure;
    backdrop?.update(shownLook, frameSeconds);
    scenery?.update(shownLook.rain, frameSeconds);
    const turned = !sunsetSkyShown && sunsetBlend(sunsetSince, now / 1000) >= 0.5;
    if (turned) sunsetSkyShown = true;
    const fell = !nightFallen && wetLook() === wetNight;
    if (fell) nightFallen = true;
    const newSky = weatherTracker.takeSky(now / 1000) ?? (turned || fell ? weatherTracker.weather() : null);
    if (newSky) {
      const skyNow = nightFallen ? 'night' : sunsetSkyShown ? 'sunset' : skyTime;
      const lightTime = nightFallen ? 'night' : sunsetSkyShown ? 'sunset' : firstLobby.timeOfDay;
      const lighting = imageLight && hasSky(skyNow, newSky) && hasSky(lightTime, newSky);
      if (!applySky(renderer, scene, shownLook, skyNow, lighting, newSky, lightTime)) {
        scene.background = toneMappedColour(shownLook.sky, shownLook.exposure);
        // The old sky's light would stay lit under a flat background.
        if (imageLight) scene.environment = null;
      }
    }
    corridorTerrain?.update(camera.position, now / 1000);
    conditions.update(camera.position, frameSeconds, local && onFoot ? local.pos : vehicle ? vehicle.pos : camera.position);
    conditions.setLights(vehicle, players);
    pauseOverlay.update(anyOpen() ? null : pauseView(lobby, playerId, pauseClock.state(now / 1000)));
    renderer.render(scene, camera);
    if (nightReady && framesToLoaded > 0 && --framesToLoaded === 0) send({ type: 'loaded' });
    frameRequest = requestAnimationFrame(frame);
  });

  const pauseOverlay = createPauseOverlay(document, { onResume: () => send({ type: 'pause', on: false }), onPause: () => send({ type: 'pause', on: true }) });
  const applyPause = () => {
    const was = halted();
    pauseClock.set(lobby, performance.now() / 1000);
    const on = halted();
    buffer.hold(on);
    view.souk?.setPaused(on);
    // The admin needs the pointer for Resume; a click on the view takes it back to look round.
    if (on && lobby.adminId === playerId && lobby.resumeIn === undefined) releaseLock();
    if (!on || was) return;
    reconciler.reset();
    side?.pause();
    lastSent = NEUTRAL_INPUT;
    story?.closeActions();
    if (emoteOpen) view.onEmoteWheelClose();
    if (menuState.open) refreshMenu(menuFeet(lastDrawn, latestLocal?.pos ?? null), null, true);
  };
  // A page that joins a paused run builds its game paused.
  applyPause();

  return {
    setLobby(next) {
      lobby = next;
      ownColour = colourIn(next);
      applyPause();
      updateRunMenu();
      showMenuButton();
      if (next.phase === 'playing') {
        gate.follow(frozen());
        return;
      }
      applyRun('phaseLeft');
      releaseLock();
      gate.follow(true);
      if (menuState.open) {
        menuState = { open: false, feet: menuState.feet };
        shopMenu.setOpen(false);
        gate.follow(frozen());
      }
    },
    pushSnapshot(snapshot) {
      buffer.push(snapshot, performance.now() / 1000);
      const won = buffer.latestStatus()?.won ?? false;
      if (wasWon === false && won) audio.play('win');
      wasWon = won;
      weatherTracker.push(snapshot.weather, performance.now() / 1000);
      predictor.setVehicle(snapshot.vehicle.pos, snapshot.vehicle.rot);
      const held = new Set(snapshot.players.flatMap((player) => (player.hands === null || player.hands === 'hook' ? [] : [player.hands])));
      predictor.setProps(buffer.latestProps().filter((prop) => !held.has(prop.id)));
      predictor.setSky(snapshot.sky);
      latestSky = snapshot.sky;
      const entry = snapshot.players.find((player) => player.playerId === playerId);
      latestLocal = entry ?? null;
      const golfBefore = golfNow;
      golfNow = buffer.latestGolf();
      // A ball appearing is the stroke of whoever's turn it was.
      if (golfBefore && !golfBefore.ball && golfNow?.ball) {
        const striker = lobby.players.find((candidate) => candidate.appearance.characterId === golfBefore.turn);
        const figure = striker && playerMeshes.get(striker.playerId);
        if (figure) playGolfStroke(figure.mesh);
      }
      if (emoteOpen && (!entry || entry.seat !== null || entry.downed !== null)) view.onEmoteWheelClose();
      refreshMenu(menuFeet(lastDrawn, latestLocal?.pos ?? null), null, false);
      if (entry && predictionActive(entry)) reconciler.correct(predictedFrom(entry), snapshot.ackSeq);
      else reconciler.suspend();
    },
    onTally(message) {
      tally = message.players;
    },
    onEvent(message) {
      const at = performance.now() / 1000;
      night?.event(message, at);
      const heardFrom = lobby.players.find((entry) => entry.playerId === message.playerId);
      friday?.heard(message.kind, heardFrom && CHARACTER_NAMES[heardFrom.appearance.characterId]);
      flight?.heard(message.kind);
      storm?.event(message, at);
      fridayLook?.event(message.kind, message.playerId, seenPlayers.flatMap((player) => {
        const info = lobby.players.find((candidate) => candidate.playerId === player.playerId);
        return info ? [{ player, id: info.appearance.characterId as CharacterId }] : [];
      }), at);
      if (message.kind === 'shot' && message.playerId === playerId) lastShot = at;
      feed.add(message, (id) => lobby.players.find((entry) => entry.playerId === id)?.name, at);
      if (message.kind === 'golfLand' && golfScene) {
        const at = performance.now() / 1000;
        golfPop = landText(message.ring ?? null, message.points ?? 0);
        golfPopUntil = at + GOLF_POP_SECONDS;
        golfBoardUntil = at + GOLF_BOARD_SECONDS;
        audio.play((message.points ?? 0) > 0 ? 'coin' : 'impact');
        return;
      }
      if (message.kind === 'golfEnd') {
        audio.play('win');
        return;
      }
      // Every checkpoint saves; only Souleyman's greet.
      if (message.kind === 'checkpoint' && !isFigureCheckpointAt(course.checkpoints, message.pos)) return;
      const sound = soundFor(message, playerId);
      if (sound) audio.play(sound.kind, { ...(sound.positional ? { at: message.pos } : {}), ...(sound.volume === undefined ? {} : { volume: sound.volume }) });
      const actor = message.playerId === undefined ? undefined : playerMeshes.get(message.playerId);
      if (actor && message.kind === 'shot') playShot(actor.mesh);
      if (message.kind === 'shot' && message.playerId === playerId) viewHands?.shot();
      if (actor && !actor.seated && (message.kind === 'revive' || message.kind === 'respawn')) playGetUp(actor.mesh);
      if (message.kind === 'shot' && message.pos && message.to) shots.fire(message.pos, message.to, message.hit === true, performance.now() / 1000);
      if (toastFor(message, playerId)) eventToast.show(message.kind, performance.now() / 1000, message.item);
    },
    setControlsOpen(open) {
      controlsOpen = open;
      if (open) releaseLock();
      gate.follow(frozen());
    },
    requestChat,
    requestEmote,
    startSide,
    pushSide: (message) => side?.push(message),
    onPianoNote: (note) => side?.note(note),
    inSide: () => side !== null,
    onComplain(message) {
      if (side) return side.say(message.playerId, message.line);
      const entry = playerMeshes.get(message.playerId);
      if (entry) showBubble(entry.mesh, complaintText(message.line), performance.now() / 1000);
    },
    mapKeyTaken: () => quarterUi?.mapKeyTaken() === true && !anyOpen(),
    onSplash(message) {
      villaSplash?.splash(message.pos, performance.now() / 1000);
      audio.play('splash', message.playerId === playerId ? {} : { at: message.pos });
      if (wetBy(message.playerId, message.pos, playerId, lastPlayers.find((player) => player.playerId === playerId)?.pos ?? null)) dayHud?.splash();
    },
    onEmote(message) {
      if (side) return side.emote(message.playerId, message.emote);
      const entry = playerMeshes.get(message.playerId);
      if (entry) playEmote(entry.mesh, message.emote, performance.now() / 1000);
    },
    setEmoteOpen(open) {
      emoteOpen = open;
      if (open) releaseLock();
      gate.follow(frozen());
    },
    setChatOpen(open) {
      chatOpen = open;
      // Before the lock is released the panel's focus would leave the pointer captured.
      if (open) releaseLock();
      gate.follow(frozen());
    },
    setFirstPerson,
    isFirstPerson: () => firstPerson,
    setMuted: (muted) => runMenu.setMuted(muted),
    showShopError: () => {
      if (!night?.showError()) shopMenu.showError();
    },
    releasePointer: releaseLock,
    playSound: (sound) => audio.play(sound),
    courseId: course.id,
    lastSeq: () => seq,
    stop(keepPointerLock = false) {
      side?.dispose();
      side = null;
      stopped = true;
      cancelAnimationFrame(frameRequest);
      for (const loop of LOOPS) audio.setLoop(loop, false);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('resize', resize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
      document.removeEventListener('pointerlockchange', onLockChange);
      view.touchUi?.onMenu(() => {});
      gate.release();
      shopMenu.dispose();
      runMenu.dispose();
      hud.dispose();
      storyHud?.dispose();
      golfHud?.dispose();
      golfScene?.dispose();
      raceHud?.dispose();
      camp?.dispose();
      quarter?.dispose();
      jamScene?.dispose();
      jamUi?.dispose();
      trafficView?.dispose();
      souk?.dispose();
      desert?.dispose();
      view.touchUi?.setFireLabel('Fire');
      villa?.dispose();
      fridayLook?.dispose();
      flight?.dispose();
      beatRing?.dispose();
      pauseOverlay.dispose();
      view.souk?.setPaused(false);
      dayHud?.dispose();
      night?.dispose();
      massage?.dispose();
      friday?.dispose();
      saturday?.dispose();
      storm?.dispose();
      villaSplash?.dispose();
      quarterUi?.dispose();
      disposeSeatRing(seatRing);
      coinMeshes.dispose();
      animalMeshes.dispose();
      enemyMeshes.dispose();
      soukPeople?.dispose();
      shots.dispose();
      input.dispose();
      predictor.dispose();
      if (!keepPointerLock && document.pointerLockElement === renderer.domElement) document.exitPointerLock();
      for (const entry of playerMeshes.values()) disposePlayerMesh(entry.mesh);
      playerMeshes.clear();
      for (const entry of propMeshes.values()) disposePropMesh(entry.mesh);
      propMeshes.clear();
      scene.remove(winchMesh);
      disposeWinchMesh(winchMesh);
      conditions.dispose();
      decor?.dispose();
      ground?.dispose();
      decals?.dispose();
      flags.dispose();
      backdrop?.dispose();
      scenery?.dispose();
      sights?.dispose();
      corridorTerrain?.dispose();
      arrivalScene?.dispose();
      if (arrivalScene) renderer.localClippingEnabled = false;
      disposeScene(scene);
    },
  };
}
