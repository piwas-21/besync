import type { TranslationKey } from '../../i18n';

/** One rendered line of a legal document. Its text always comes from the dictionary. */
export interface LegalBlock {
  readonly kind: 'paragraph' | 'subtitle' | 'bullet';
  readonly key: TranslationKey;
}

export interface LegalSection {
  readonly title: TranslationKey;
  readonly blocks: readonly LegalBlock[];
}

export interface LegalDocumentContent {
  readonly title: TranslationKey;
  readonly sections: readonly LegalSection[];
}

const p = (key: TranslationKey): LegalBlock => ({ kind: 'paragraph', key });
const sub = (key: TranslationKey): LegalBlock => ({ kind: 'subtitle', key });
const b = (key: TranslationKey): LegalBlock => ({ kind: 'bullet', key });

export const PRIVACY_DOCUMENT: LegalDocumentContent = {
  title: 'legal.privacy.title',
  sections: [
    { title: 'legal.privacy.s1.title', blocks: [p('legal.privacy.s1.p1'), p('legal.privacy.s1.p2')] },
    {
      title: 'legal.privacy.s2.title',
      blocks: [
        sub('legal.privacy.s2.sub1'),
        b('legal.privacy.s2.a1'),
        b('legal.privacy.s2.a2'),
        b('legal.privacy.s2.a3'),
        b('legal.privacy.s2.a4'),
        b('legal.privacy.s2.a5'),
        sub('legal.privacy.s2.sub2'),
        b('legal.privacy.s2.b1'),
        b('legal.privacy.s2.b2'),
        b('legal.privacy.s2.b3'),
        b('legal.privacy.s2.b4'),
      ],
    },
    {
      title: 'legal.privacy.s3.title',
      blocks: [
        p('legal.privacy.s3.p1'),
        b('legal.privacy.s3.b1'),
        b('legal.privacy.s3.b2'),
        b('legal.privacy.s3.b3'),
        b('legal.privacy.s3.b4'),
        b('legal.privacy.s3.b5'),
        b('legal.privacy.s3.b6'),
      ],
    },
    { title: 'legal.privacy.s4.title', blocks: [p('legal.privacy.s4.p1')] },
    {
      title: 'legal.privacy.s5.title',
      blocks: [p('legal.privacy.s5.p1'), b('legal.privacy.s5.b1'), b('legal.privacy.s5.b2'), b('legal.privacy.s5.b3')],
    },
    {
      title: 'legal.privacy.s6.title',
      blocks: [
        p('legal.privacy.s6.p1'),
        b('legal.privacy.s6.b1'),
        b('legal.privacy.s6.b2'),
        b('legal.privacy.s6.b3'),
        b('legal.privacy.s6.b4'),
        b('legal.privacy.s6.b5'),
        b('legal.privacy.s6.b6'),
        p('legal.privacy.s6.p2'),
      ],
    },
    { title: 'legal.privacy.s7.title', blocks: [p('legal.privacy.s7.p1')] },
    { title: 'legal.privacy.s8.title', blocks: [p('legal.privacy.s8.p1')] },
    { title: 'legal.privacy.s9.title', blocks: [p('legal.privacy.s9.p1')] },
    { title: 'legal.privacy.s10.title', blocks: [p('legal.privacy.s10.p1')] },
  ],
};

export const TERMS_DOCUMENT: LegalDocumentContent = {
  title: 'legal.terms.title',
  sections: [
    { title: 'legal.terms.s1.title', blocks: [p('legal.terms.s1.p1')] },
    { title: 'legal.terms.s2.title', blocks: [p('legal.terms.s2.p1')] },
    {
      title: 'legal.terms.s3.title',
      blocks: [p('legal.terms.s3.p1'), b('legal.terms.s3.b1'), b('legal.terms.s3.b2'), b('legal.terms.s3.b3'), b('legal.terms.s3.b4')],
    },
    {
      title: 'legal.terms.s4.title',
      blocks: [
        p('legal.terms.s4.p1'),
        b('legal.terms.s4.b1'),
        b('legal.terms.s4.b2'),
        b('legal.terms.s4.b3'),
        b('legal.terms.s4.b4'),
        b('legal.terms.s4.b5'),
        b('legal.terms.s4.b6'),
      ],
    },
    { title: 'legal.terms.s5.title', blocks: [p('legal.terms.s5.p1')] },
    { title: 'legal.terms.s6.title', blocks: [p('legal.terms.s6.p1')] },
    { title: 'legal.terms.s7.title', blocks: [p('legal.terms.s7.p1')] },
    { title: 'legal.terms.s8.title', blocks: [p('legal.terms.s8.p1')] },
    { title: 'legal.terms.s9.title', blocks: [p('legal.terms.s9.p1')] },
    { title: 'legal.terms.s10.title', blocks: [p('legal.terms.s10.p1')] },
    { title: 'legal.terms.s11.title', blocks: [p('legal.terms.s11.p1')] },
    { title: 'legal.terms.s12.title', blocks: [p('legal.terms.s12.p1')] },
  ],
};
