import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { DiscoveryFeedQueryDto } from './discovery-filters.dto';
import { parseCsv } from './discovery-filters.decorators';

describe('parseCsv', () => {
  it('splits and trims comma-separated and repeated values', () => {
    expect(parseCsv('a, b')).toEqual(['a', 'b']);
    expect(parseCsv(['a,b', 'c'])).toEqual(['a', 'b', 'c']);
  });

  it('passes non-strings through', () => {
    expect(parseCsv(5)).toBe(5);
  });
});

describe('DiscoveryFeedQueryDto field decorators', () => {
  const check = (raw: Record<string, unknown>) =>
    validateSync(plainToInstance(DiscoveryFeedQueryDto, raw)).map((e) => e.property);

  it('accepts an empty query', () => {
    expect(check({})).toEqual([]);
  });

  it('rejects maxAge below minAge and heights the same way', () => {
    expect(check({ minAge: '30', maxAge: '25' })).toEqual(['maxAge']);
    expect(check({ minHeightCm: '190', maxHeightCm: '170' })).toEqual(['maxHeightCm']);
  });

  it('parses booleans from the raw query string', () => {
    const dto = plainToInstance(DiscoveryFeedQueryDto, { verifiedOnly: 'false', runOut: 'true' });
    expect(dto.verifiedOnly).toBe(false);
    expect(dto.runOut).toBe(true);
    expect(check({ verifiedOnly: 'maybe' })).toEqual(['verifiedOnly']);
  });

  it('rejects ANY combined with other values', () => {
    expect(check({ smoking: 'ANY,NEVER' })).toEqual(['smoking']);
    expect(check({ smoking: 'ANY' })).toEqual([]);
  });
});
