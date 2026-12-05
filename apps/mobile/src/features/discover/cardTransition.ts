import { FadeIn, SlideInRight } from 'react-native-reanimated';
import { motion, springs } from '../../design';

/**
 * How the next profile arrives (spec section 1): a spring (damping 20, inside the 18 to 22 band)
 * that slides it in from the right; a plain cross-fade under Reduce Motion, so nothing moves.
 */
export const calmCardEntering = () => FadeIn.duration(motion.durations.base);

export const slidingCardEntering = () =>
  SlideInRight.springify().damping(springs.gentle.damping).stiffness(springs.gentle.stiffness);
