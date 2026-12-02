// Test helper, not a test: a stand-in screen that only prints its route name.
import React from 'react';
import { Text } from 'react-native';

export const stubScreen = (name: string) =>
  function StubScreen() {
    return <Text>{`screen:${name}`}</Text>;
  };
