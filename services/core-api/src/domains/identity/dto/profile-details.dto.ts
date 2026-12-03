/**
 * Profile details v1 DTO (T-114): the non-sensitive details a user may add to the profile
 * with PATCH /profiles/me. Every field is optional.
 *
 * - `null` clears a scalar; `null` or `[]` clears a list. An absent key changes nothing.
 * - Text is trimmed, control/bidi/zero-width characters are dropped and whitespace collapsed.
 * - Lists are validated against the server taxonomies in `constants/profile-options.ts`.
 * - `religion` and `politics` are NOT here: they are special-category data (GDPR Art. 9) and are
 *   only written through PUT /profiles/me/sensitive/:field. Sending them to PATCH is a 400
 *   (the global ValidationPipe uses forbidNonWhitelisted).
 *
 * The global pipe runs with implicit conversion, which would turn `true` into 1 or an object
 * into "[object Object]". The transforms below therefore read the RAW value (`obj[key]`) so a
 * wrong type is rejected by the validators instead of being coerced.
 *
 * @module Identity/Profile
 */

import { ProfileValuesDetailsDto } from './profile-details-values.dto';

export { cleanKeyList, cleanProfileText } from './profile-details.transforms';

/**
 * The fields are declared on the parent classes (basics -> habits -> lists -> values) and this
 * class declares none of its own. class-validator lists a class's own constraints before the
 * inherited ones, so keeping the leaf empty keeps the 400 messages in the original field order.
 */
export class ProfileDetailsDto extends ProfileValuesDetailsDto {}
