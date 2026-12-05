import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { GlassSurface, Text, ThemeProvider, glassMode, resolveFontFamily, useTheme } from '..';
import { contrastRatio } from '../contrast';
import { colorSchemes } from '../tokens/colors';

describe('glassMode', () => {
  it('uses Liquid Glass on iOS when available', () => {
    expect(glassMode('ios', true, false)).toBe('liquid');
  });
  it('falls back to blur on older iOS', () => {
    expect(glassMode('ios', false, false)).toBe('blur');
  });
  it('is solid on Android and web', () => {
    expect(glassMode('android', true, false)).toBe('solid');
    expect(glassMode('web', false, false)).toBe('solid');
  });
  it('is solid whenever Reduce Transparency is on', () => {
    expect(glassMode('ios', true, true)).toBe('solid');
  });
});

describe('GlassSurface', () => {
  it('renders its children', () => {
    render(
      <GlassSurface testID="bar">
        <Text>Inside</Text>
      </GlassSurface>,
    );
    expect(screen.getByTestId('bar')).toBeTruthy();
    expect(screen.getByText('Inside')).toBeTruthy();
  });
});

describe('resolveFontFamily', () => {
  it('returns undefined until fonts are loaded', () => {
    expect(resolveFontFamily('display', '600', false)).toBeUndefined();
  });
  it('maps family and weight to one loaded face', () => {
    expect(resolveFontFamily('display', '600', true)).toBe('Fraunces_600SemiBold');
    expect(resolveFontFamily('display', '400', true)).toBe('Fraunces_400Regular');
    expect(resolveFontFamily('text', '500', true)).toBe('Inter_500Medium');
    expect(resolveFontFamily('text', 'bold', true)).toBe('Inter_600SemiBold');
    expect(resolveFontFamily('text', undefined, true)).toBe('Inter_400Regular');
  });
});

function FontProbe() {
  const t = useTheme();
  return <Text variant="display">{`fonts:${t.fontsReady}`}</Text>;
}

describe('ThemeProvider fonts', () => {
  it('passes fontsReady through and Text uses the face without a synthetic weight', async () => {
    render(
      <ThemeProvider scheme="light" fontsReady>
        <FontProbe />
      </ThemeProvider>,
    );
    const node = await screen.findByText('fonts:true');
    const flat = Object.assign({}, ...[node.props.style].flat(Infinity).filter(Boolean));
    expect(flat.fontFamily).toBe('Fraunces_600SemiBold');
    expect(flat.fontWeight).toBeUndefined();
  });
});

describe('quiet button pressed contrast', () => {
  it.each(['light', 'dark'] as const)('onPrimarySoft on primarySoft >= 4.5 (%s)', (scheme) => {
    const c = colorSchemes[scheme];
    expect(contrastRatio(c.onPrimarySoft, c.primarySoft)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('Text with a loaded face', () => {
  it('drops a caller fontWeight so no synthetic bold is applied', () => {
    render(
      <ThemeProvider scheme="light" fontsReady>
        <Text variant="body" style={{ fontWeight: '700', marginTop: 4 }}>Weighted</Text>
      </ThemeProvider>,
    );
    const node = screen.getByText('Weighted');
    const flat = Object.assign({}, ...[node.props.style].flat(Infinity).filter(Boolean));
    expect(flat.fontFamily).toBe('Inter_400Regular');
    expect(flat.fontWeight).toBeUndefined();
    expect(flat.marginTop).toBe(4);
  });
});
