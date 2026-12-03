/**
 * Profile and filter attribute glyphs, spread into {@link ICONS} in `icons.ts`. Literal on purpose:
 * a coffee cup is not drinking, a trend line is not height, a smiley is not kids. Each glyph comes
 * from its own file, not the package barrel (see `icons.ts`).
 */
import { BabyCarriageIcon } from 'phosphor-react-native/src/icons/BabyCarriage';
import { BabyIcon } from 'phosphor-react-native/src/icons/Baby';
import { BankIcon } from 'phosphor-react-native/src/icons/Bank';
import { BarbellIcon } from 'phosphor-react-native/src/icons/Barbell';
import { BriefcaseIcon } from 'phosphor-react-native/src/icons/Briefcase';
import { CakeIcon } from 'phosphor-react-native/src/icons/Cake';
import { GenderIntersexIcon } from 'phosphor-react-native/src/icons/GenderIntersex';
import { GraduationCapIcon } from 'phosphor-react-native/src/icons/GraduationCap';
import { HandHeartIcon } from 'phosphor-react-native/src/icons/HandHeart';
import { HandsPrayingIcon } from 'phosphor-react-native/src/icons/HandsPraying';
import { HeartIcon } from 'phosphor-react-native/src/icons/Heart';
import { MapPinIcon } from 'phosphor-react-native/src/icons/MapPin';
import { MoonStarsIcon } from 'phosphor-react-native/src/icons/MoonStars';
import { NavigationArrowIcon } from 'phosphor-react-native/src/icons/NavigationArrow';
import { PuzzlePieceIcon } from 'phosphor-react-native/src/icons/PuzzlePiece';
import { RulerIcon } from 'phosphor-react-native/src/icons/Ruler';
import { SealCheckIcon } from 'phosphor-react-native/src/icons/SealCheck';
import { ShieldCheckIcon } from 'phosphor-react-native/src/icons/ShieldCheck';
import { SparkleIcon } from 'phosphor-react-native/src/icons/Sparkle';
import { TargetIcon } from 'phosphor-react-native/src/icons/Target';
import { TranslateIcon } from 'phosphor-react-native/src/icons/Translate';
import { UsersIcon } from 'phosphor-react-native/src/icons/Users';
import { WineIcon } from 'phosphor-react-native/src/icons/Wine';
import { CigaretteIcon } from 'phosphor-react-native/src/icons/Cigarette';
import { CannabisIcon } from './CannabisIcon';

export const ATTRIBUTE_ICONS = {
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
} as const;
