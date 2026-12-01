import React from 'react';
import { StyleSheet } from 'react-native';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { DiscoverHeader } from '../DiscoverHeader';
import { setLocaleForTests, tp } from '../../../i18n';

const base = {
  title: 'Discover',
  subtitle: '9 likes left today',
  insetTop: 47,
  filterCount: 0,
  filterLabel: 'Filters',
  onFilters: jest.fn(),
};

afterEach(() => setLocaleForTests(null));

describe('DiscoverHeader', () => {
  it('is a solid bar that starts below the status bar, with the title as a header', () => {
    render(<DiscoverHeader {...base} />);
    const bar = screen.getByTestId('discover-header');
    const style = Array.isArray(bar.props.style) ? Object.assign({}, ...bar.props.style) : bar.props.style;
    expect(style.paddingTop).toBe(47);
    expect(style.position).toBeUndefined();
    expect(style.backgroundColor).toBeTruthy();
    expect(screen.getByText('Discover').props.accessibilityRole).toBe('header');
  });

  it('shows the likes-left line under the title and nothing when there is none', () => {
    const { rerender } = render(<DiscoverHeader {...base} />);
    expect(screen.getByTestId('discover-likes-left').props.children).toBe('9 likes left today');
    rerender(<DiscoverHeader {...base} subtitle={undefined} />);
    expect(screen.queryByTestId('discover-likes-left')).toBeNull();
  });

  it('has one icon-only filter button, 44pt, labelled Filters, with no visible word', () => {
    const onFilters = jest.fn();
    render(<DiscoverHeader {...base} onFilters={onFilters} />);
    const button = screen.getByRole('button', { name: 'Filters' });
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(StyleSheet.flatten(button.props.style)).toEqual(expect.objectContaining({ width: 44, height: 44 }));
    expect(within(button).queryByText('Filters')).toBeNull();
    fireEvent.press(button);
    expect(onFilters).toHaveBeenCalledTimes(1);
  });

  it('shows the active count as a small badge, and the button label says it too', () => {
    render(<DiscoverHeader {...base} filterCount={3} filterLabel="Filters, 3 active" />);
    const badge = screen.getByTestId('discover-filter-count');
    expect(within(badge).getByText('3')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Filters, 3 active' })).toBeTruthy();
  });

  it('shows no badge without active filters', () => {
    render(<DiscoverHeader {...base} />);
    expect(screen.queryByTestId('discover-filter-count')).toBeNull();
  });

  it('has no tip of its own: tips are coach-marks that float over the screen and never push the header', () => {
    render(<DiscoverHeader {...base} />);
    expect(screen.queryByTestId('today-tip')).toBeNull();
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });

  it('uses the tab-title style and the 20pt gutter, with the filter glyph optically on the gutter', () => {
    render(<DiscoverHeader {...base} />);
    const style = StyleSheet.flatten(screen.getByTestId('discover-header').props.style);
    expect(style.paddingHorizontal).toBe(20);
    // title1 is the Likes, Chats and Profile title role (28/34)
    expect(StyleSheet.flatten(screen.getByText('Discover').props.style)).toMatchObject({ fontSize: 28, lineHeight: 34 });
    // The 44pt target reaches (44 - 24) / 2 past the gutter so the 24pt glyph's edge sits on it.
    expect(StyleSheet.flatten(screen.getByRole('button', { name: 'Filters' }).props.style).marginRight).toBe(-10);
  });

  it('draws the hairline only while the content has scrolled', () => {
    const { rerender } = render(<DiscoverHeader {...base} />);
    const border = () => {
      const style = screen.getByTestId('discover-header').props.style;
      return (Array.isArray(style) ? Object.assign({}, ...style) : style).borderBottomColor;
    };
    expect(border()).toBe('transparent');
    rerender(<DiscoverHeader {...base} scrolled />);
    expect(border()).not.toBe('transparent');
  });
});

describe('likes-left line, plural-correct', () => {
  it.each([
    [1, '1 like left today'],
    [2, '2 likes left today'],
    [9, '9 likes left today'],
  ])('EN %i', (count, text) => {
    setLocaleForTests('en');
    expect(tp('discover.header.likesLeft', count)).toBe(text);
  });

  it.each([
    [1, '1 like over vandaag'],
    [9, '9 likes over vandaag'],
  ])('NL %i', (count, text) => {
    setLocaleForTests('nl');
    expect(tp('discover.header.likesLeft', count)).toBe(text);
  });
});
