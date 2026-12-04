import { BadRequestException } from '@nestjs/common';
import { buildProfileUpdateData, resolveFavoriteInterest } from './profile-update-data';

describe('resolveFavoriteInterest', () => {
  it('accepts a favorite among the new interests', () => {
    expect(resolveFavoriteInterest({}, { interests: ['art'], favoriteInterest: 'art' })).toBe(
      'art'
    );
  });

  it('rejects a favorite outside the interests', () => {
    expect(() =>
      resolveFavoriteInterest({ interests: ['art'] }, { favoriteInterest: 'golf' })
    ).toThrow(BadRequestException);
  });

  it('allows clearing the favorite with null', () => {
    expect(resolveFavoriteInterest({ interests: ['art'] }, { favoriteInterest: null })).toBeNull();
  });

  it('clears a stored favorite whose interest was removed', () => {
    expect(
      resolveFavoriteInterest({ interests: ['art'], favoriteInterest: 'art' }, { interests: [] })
    ).toBeNull();
  });

  it('leaves the column alone otherwise', () => {
    expect(
      resolveFavoriteInterest({ interests: ['art'], favoriteInterest: 'art' }, {})
    ).toBeUndefined();
  });
});

describe('buildProfileUpdateData', () => {
  it('only carries fields the request set', () => {
    expect(buildProfileUpdateData({ bio: 'hi', heightCm: null } as never)).toEqual({
      bio: 'hi',
      heightCm: null,
    });
  });

  it('converts the date of birth and stores null lists as empty', () => {
    const data = buildProfileUpdateData({ dateOfBirth: '1990-01-02', languages: null } as never);
    expect(data.dateOfBirth).toEqual(new Date('1990-01-02'));
    expect(data.languages).toEqual([]);
  });

  it('drops the consent-flow visible flags when religion or politics are hidden', () => {
    expect(buildProfileUpdateData({ hiddenFields: ['religion', 'politics'] } as never)).toEqual({
      hiddenFields: ['religion', 'politics'],
      religionVisible: false,
      politicsVisible: false,
    });
  });
});
