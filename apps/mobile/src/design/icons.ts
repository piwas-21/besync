/**
 * The one place icons are chosen. Every icon the app draws is a semantic key here (what it MEANS,
 * not what it looks like), mapped to a Phosphor glyph, so a wrong metaphor is fixed in one line and
 * a screen never imports a glyph itself.
 *
 * Each glyph is imported from its own file (`phosphor-react-native/src/icons/<Name>`) instead of the
 * package barrel: Metro does not tree-shake the barrel reliably, and the barrel holds about 1,500
 * glyphs, each with six weights.
 */
import type { ComponentType } from 'react';
import type { IconProps } from 'phosphor-react-native';
import { AnchorIcon } from 'phosphor-react-native/src/icons/Anchor';
import { ArrowCounterClockwiseIcon } from 'phosphor-react-native/src/icons/ArrowCounterClockwise';
import { ArrowLeftIcon } from 'phosphor-react-native/src/icons/ArrowLeft';
import { ArrowsClockwiseIcon } from 'phosphor-react-native/src/icons/ArrowsClockwise';
import { BabyCarriageIcon } from 'phosphor-react-native/src/icons/BabyCarriage';
import { BabyIcon } from 'phosphor-react-native/src/icons/Baby';
import { BankIcon } from 'phosphor-react-native/src/icons/Bank';
import { BarbellIcon } from 'phosphor-react-native/src/icons/Barbell';
import { BellIcon } from 'phosphor-react-native/src/icons/Bell';
import { BriefcaseIcon } from 'phosphor-react-native/src/icons/Briefcase';
import { CakeIcon } from 'phosphor-react-native/src/icons/Cake';
import { CalendarBlankIcon } from 'phosphor-react-native/src/icons/CalendarBlank';
import { CameraIcon } from 'phosphor-react-native/src/icons/Camera';
import { CaretDownIcon } from 'phosphor-react-native/src/icons/CaretDown';
import { CaretLeftIcon } from 'phosphor-react-native/src/icons/CaretLeft';
import { CaretRightIcon } from 'phosphor-react-native/src/icons/CaretRight';
import { CaretUpIcon } from 'phosphor-react-native/src/icons/CaretUp';
import { ChartBarIcon } from 'phosphor-react-native/src/icons/ChartBar';
import { ChatCircleIcon } from 'phosphor-react-native/src/icons/ChatCircle';
import { CheckCircleIcon } from 'phosphor-react-native/src/icons/CheckCircle';
import { CheckIcon } from 'phosphor-react-native/src/icons/Check';
import { CircleIcon } from 'phosphor-react-native/src/icons/Circle';
import { ClockIcon } from 'phosphor-react-native/src/icons/Clock';
import { CompassIcon } from 'phosphor-react-native/src/icons/Compass';
import { DeviceMobileIcon } from 'phosphor-react-native/src/icons/DeviceMobile';
import { DotsThreeIcon } from 'phosphor-react-native/src/icons/DotsThree';
import { DownloadSimpleIcon } from 'phosphor-react-native/src/icons/DownloadSimple';
import { EnvelopeIcon } from 'phosphor-react-native/src/icons/Envelope';
import { EyeSlashIcon } from 'phosphor-react-native/src/icons/EyeSlash';
import { FileTextIcon } from 'phosphor-react-native/src/icons/FileText';
import { FlagIcon } from 'phosphor-react-native/src/icons/Flag';
import { FloppyDiskIcon } from 'phosphor-react-native/src/icons/FloppyDisk';
import { GearIcon } from 'phosphor-react-native/src/icons/Gear';
import { GenderIntersexIcon } from 'phosphor-react-native/src/icons/GenderIntersex';
import { GiftIcon } from 'phosphor-react-native/src/icons/Gift';
import { GraduationCapIcon } from 'phosphor-react-native/src/icons/GraduationCap';
import { HandHeartIcon } from 'phosphor-react-native/src/icons/HandHeart';
import { HandsPrayingIcon } from 'phosphor-react-native/src/icons/HandsPraying';
import { HeartIcon } from 'phosphor-react-native/src/icons/Heart';
import { ImageIcon } from 'phosphor-react-native/src/icons/Image';
import { InfoIcon } from 'phosphor-react-native/src/icons/Info';
import { LockIcon } from 'phosphor-react-native/src/icons/Lock';
import { LockOpenIcon } from 'phosphor-react-native/src/icons/LockOpen';
import { MagnifyingGlassIcon } from 'phosphor-react-native/src/icons/MagnifyingGlass';
import { MapPinIcon } from 'phosphor-react-native/src/icons/MapPin';
import { MicrophoneIcon } from 'phosphor-react-native/src/icons/Microphone';
import { MinusIcon } from 'phosphor-react-native/src/icons/Minus';
import { MoonStarsIcon } from 'phosphor-react-native/src/icons/MoonStars';
import { NavigationArrowIcon } from 'phosphor-react-native/src/icons/NavigationArrow';
import { PuzzlePieceIcon } from 'phosphor-react-native/src/icons/PuzzlePiece';
import { PaperPlaneRightIcon } from 'phosphor-react-native/src/icons/PaperPlaneRight';
import { PauseIcon } from 'phosphor-react-native/src/icons/Pause';
import { PencilSimpleIcon } from 'phosphor-react-native/src/icons/PencilSimple';
import { PhoneIcon } from 'phosphor-react-native/src/icons/Phone';
import { PlayIcon } from 'phosphor-react-native/src/icons/Play';
import { PlusCircleIcon } from 'phosphor-react-native/src/icons/PlusCircle';
import { PlusIcon } from 'phosphor-react-native/src/icons/Plus';
import { ProhibitIcon } from 'phosphor-react-native/src/icons/Prohibit';
import { QuestionIcon } from 'phosphor-react-native/src/icons/Question';
import { RulerIcon } from 'phosphor-react-native/src/icons/Ruler';
import { ScissorsIcon } from 'phosphor-react-native/src/icons/Scissors';
import { SealCheckIcon } from 'phosphor-react-native/src/icons/SealCheck';
import { ShareNetworkIcon } from 'phosphor-react-native/src/icons/ShareNetwork';
import { ShieldCheckIcon } from 'phosphor-react-native/src/icons/ShieldCheck';
import { ShieldSlashIcon } from 'phosphor-react-native/src/icons/ShieldSlash';
import { SignOutIcon } from 'phosphor-react-native/src/icons/SignOut';
import { SlidersHorizontalIcon } from 'phosphor-react-native/src/icons/SlidersHorizontal';
import { SparkleIcon } from 'phosphor-react-native/src/icons/Sparkle';
import { StarIcon } from 'phosphor-react-native/src/icons/Star';
import { TargetIcon } from 'phosphor-react-native/src/icons/Target';
import { ThumbsDownIcon } from 'phosphor-react-native/src/icons/ThumbsDown';
import { ThumbsUpIcon } from 'phosphor-react-native/src/icons/ThumbsUp';
import { TrashIcon } from 'phosphor-react-native/src/icons/Trash';
import { TranslateIcon } from 'phosphor-react-native/src/icons/Translate';
import { TrayIcon } from 'phosphor-react-native/src/icons/Tray';
import { UserIcon } from 'phosphor-react-native/src/icons/User';
import { UserMinusIcon } from 'phosphor-react-native/src/icons/UserMinus';
import { UserPlusIcon } from 'phosphor-react-native/src/icons/UserPlus';
import { UsersIcon } from 'phosphor-react-native/src/icons/Users';
import { WarningCircleIcon } from 'phosphor-react-native/src/icons/WarningCircle';
import { WarningIcon } from 'phosphor-react-native/src/icons/Warning';
import { WarningOctagonIcon } from 'phosphor-react-native/src/icons/WarningOctagon';
import { WineIcon } from 'phosphor-react-native/src/icons/Wine';
import { XIcon } from 'phosphor-react-native/src/icons/X';
import { CigaretteIcon } from 'phosphor-react-native/src/icons/Cigarette';
import { CannabisIcon } from './CannabisIcon';

export type GlyphComponent = ComponentType<IconProps>;

/**
 * Semantic key -> glyph. Attribute keys (first block) are literal on purpose: a coffee cup is not
 * drinking, a trend line is not height, a smiley is not kids.
 */
export const ICONS = {
  // Profile and filter attributes
  height: RulerIcon,
  drinking: WineIcon,
  smoking: CigaretteIcon,
  cannabis: CannabisIcon,
  kids: BabyIcon,
  familyPlans: BabyCarriageIcon,
  religion: HandsPrayingIcon,
  politics: BankIcon,
  education: GraduationCapIcon,
  exercise: BarbellIcon,
  starSign: MoonStarsIcon,
  languages: TranslateIcon,
  location: MapPinIcon,
  distance: NavigationArrowIcon,
  intention: HeartIcon,
  lookingFor: TargetIcon,
  verified: SealCheckIcon,
  safety: ShieldCheckIcon,
  work: BriefcaseIcon,
  gender: GenderIntersexIcon,
  age: CakeIcon,
  values: SparkleIcon,
  causes: HandHeartIcon,
  interests: PuzzlePieceIcon,
  family: UsersIcon,
  // Navigation and actions
  discover: CompassIcon,
  chat: ChatCircleIcon,
  profile: UserIcon,
  /** Creating an account. */
  userPlus: UserPlusIcon,
  heart: HeartIcon,
  back: ArrowLeftIcon,
  chevronLeft: CaretLeftIcon,
  chevronRight: CaretRightIcon,
  chevronUp: CaretUpIcon,
  chevronDown: CaretDownIcon,
  close: XIcon,
  plus: PlusIcon,
  addCircle: PlusCircleIcon,
  minus: MinusIcon,
  check: CheckIcon,
  checkCircle: CheckCircleIcon,
  circle: CircleIcon,
  filters: SlidersHorizontalIcon,
  more: DotsThreeIcon,
  flag: FlagIcon,
  search: MagnifyingGlassIcon,
  settings: GearIcon,
  edit: PencilSimpleIcon,
  save: FloppyDiskIcon,
  trim: ScissorsIcon,
  delete: TrashIcon,
  refresh: ArrowsClockwiseIcon,
  undo: ArrowCounterClockwiseIcon,
  share: ShareNetworkIcon,
  logout: SignOutIcon,
  download: DownloadSimpleIcon,
  send: PaperPlaneRightIcon,
  play: PlayIcon,
  pause: PauseIcon,
  microphone: MicrophoneIcon,
  camera: CameraIcon,
  image: ImageIcon,
  thumbsUp: ThumbsUpIcon,
  thumbsDown: ThumbsDownIcon,
  // Status, safety and communication
  info: InfoIcon,
  warning: WarningIcon,
  warningCircle: WarningCircleIcon,
  warningOctagon: WarningOctagonIcon,
  help: QuestionIcon,
  lock: LockIcon,
  unlock: LockOpenIcon,
  hidden: EyeSlashIcon,
  safetyOff: ShieldSlashIcon,
  blockUser: UserMinusIcon,
  block: ProhibitIcon,
  mail: EnvelopeIcon,
  phone: PhoneIcon,
  device: DeviceMobileIcon,
  notifications: BellIcon,
  statistics: ChartBarIcon,
  document: FileTextIcon,
  inbox: TrayIcon,
  calendar: CalendarBlankIcon,
  clock: ClockIcon,
  gift: GiftIcon,
  star: StarIcon,
  /** A Sync Signal: a like with a note. */
  syncSignal: SparkleIcon,
  anchor: AnchorIcon,
} as const satisfies Record<string, GlyphComponent>;

export type IconName = keyof typeof ICONS;
