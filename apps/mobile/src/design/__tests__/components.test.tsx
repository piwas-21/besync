import React from 'react';
import { AccessibilityInfo } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Badge, Button, Card, Chip, EmptyState, Icon, PressableScale, Skeleton, Text, ThemeProvider, useTheme } from '..';

function Probe() {
  const t = useTheme();
  return <Text>{`${t.scheme}:${t.reduceMotion}`}</Text>;
}

describe('Button', () => {
  it('renders label and fires onPress', () => {
    const onPress = jest.fn();
    render(<Button label="Continue" onPress={onPress} />);
    fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('disabled blocks press and sets state', () => {
    const onPress = jest.fn();
    render(<Button label="Continue" onPress={onPress} disabled />);
    const b = screen.getByRole('button', { name: 'Continue' });
    fireEvent.press(b);
    expect(onPress).not.toHaveBeenCalled();
    expect(b.props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('loading is busy, blocks press and hides the label', () => {
    const onPress = jest.fn();
    render(<Button label="Save" onPress={onPress} loading />);
    const b = screen.getByRole('button', { name: 'Save' });
    fireEvent.press(b);
    expect(onPress).not.toHaveBeenCalled();
    expect(b.props.accessibilityState).toMatchObject({ busy: true, disabled: true });
    expect(screen.queryByText('Save')).toBeNull();
  });

  it('keeps a minimum 44pt height for both sizes', () => {
    render(
      <>
        <Button label="Medium" onPress={jest.fn()} />
        <Button label="Small" onPress={jest.fn()} size="sm" variant="quiet" icon="check" />
      </>,
    );
    const minHeightOf = (name: string) => {
      const flat = Object.assign({}, ...[screen.getByRole('button', { name }).props.style].flat(4).filter(Boolean));
      return flat.minHeight as number;
    };
    expect(minHeightOf('Medium')).toBe(52);
    expect(minHeightOf('Small')).toBeGreaterThanOrEqual(44);
  });
});

describe('Chip', () => {
  it('exposes selected state and presses', () => {
    const onPress = jest.fn();
    render(<Chip label="Marriage" selected onPress={onPress} />);
    const c = screen.getByRole('button', { name: 'Marriage' });
    expect(c.props.accessibilityState).toMatchObject({ selected: true });
    fireEvent.press(c);
    expect(onPress).toHaveBeenCalled();
  });
});

describe('Badge, Text, Card, Icon, Skeleton', () => {
  it('Badge renders its label', () => {
    render(<Badge label="Verified" variant="verified" />);
    expect(screen.getByText('Verified')).toBeTruthy();
  });

  it('Text applies variant size and clamps scaling', () => {
    render(<Text variant="display">Hello</Text>);
    const node = screen.getByText('Hello');
    const flat = Object.assign({}, ...[node.props.style].flat(3));
    expect(flat.fontSize).toBe(34);
    expect(node.props.maxFontSizeMultiplier).toBe(1.6);
    expect(node.props.allowFontScaling).toBe(true);
  });

  it('Card padding option', () => {
    render(<Card padding="lg" testID="card"><Text>x</Text></Card>);
    const flat = Object.assign({}, ...[screen.getByTestId('card').props.style].flat(3));
    expect(flat.padding).toBe(24);
  });

  it('Card renders children and Icon hides without a label', () => {
    render(
      <Card tone="vault">
        <Text>Inside</Text>
        <Icon name="lock" label="Locked" />
      </Card>,
    );
    expect(screen.getByText('Inside')).toBeTruthy();
    expect(screen.getByLabelText('Locked')).toBeTruthy();
  });

  it('Skeleton is hidden from accessibility', () => {
    const { toJSON } = render(<Skeleton />);
    expect(JSON.stringify(toJSON())).toContain('accessibilityElementsHidden');
  });
});

describe('EmptyState', () => {
  it('renders both actions', () => {
    const a = jest.fn();
    const b = jest.fn();
    render(
      <EmptyState title="Nothing yet" body="Come back soon" primaryAction={{ label: 'Refresh', onPress: a }} secondaryAction={{ label: 'Settings', onPress: b }} />,
    );
    expect(screen.getByText('Nothing yet')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Refresh' }));
    fireEvent.press(screen.getByRole('button', { name: 'Settings' }));
    expect(a).toHaveBeenCalled();
    expect(b).toHaveBeenCalled();
  });
});

describe('theme and reduce motion', () => {
  afterEach(() => jest.restoreAllMocks());

  it('override prop wins over system scheme', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    render(
      <ThemeProvider scheme="dark">
        <Probe />
      </ThemeProvider>,
    );
    expect(await screen.findByText('dark:false')).toBeTruthy();
  });

  it('PressableScale does not animate when reduce motion is on', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    const timing = jest.spyOn(require('react-native').Animated, 'timing');
    render(
      <ThemeProvider scheme="light">
        <PressableScale accessibilityRole="button" accessibilityLabel="Tap" onPress={jest.fn()}>
          <Text>Tap</Text>
        </PressableScale>
      </ThemeProvider>,
    );
    await act(async () => {});
    timing.mockClear();
    fireEvent(screen.getByRole('button', { name: 'Tap' }), 'pressIn');
    expect(timing).not.toHaveBeenCalled();
  });

  it('PressableScale animates when reduce motion is off', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const timing = jest.spyOn(require('react-native').Animated, 'timing');
    render(
      <ThemeProvider scheme="light">
        <PressableScale accessibilityRole="button" accessibilityLabel="Tap" onPress={jest.fn()}>
          <Text>Tap</Text>
        </PressableScale>
      </ThemeProvider>,
    );
    await act(async () => {});
    fireEvent(screen.getByRole('button', { name: 'Tap' }), 'pressIn');
    expect(timing).toHaveBeenCalled();
  });
});

