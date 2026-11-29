/**
 * Global Jest setup. The real Feather icon sets state after its font loads, which logs
 * "An update to Icon inside a test was not wrapped in act(...)" in every suite that renders an
 * icon. Tests never look at the glyph, so every suite gets a plain stand-in that still passes the
 * accessibility props through (an Icon with a label stays findable by that label).
 */
jest.mock('@expo/vector-icons', () => {
  const { Text } = require('react-native');
  return {
    Feather: ({ name: _name, size: _size, color: _color, ...a11y }) => <Text {...a11y}>icon</Text>,
  };
});
