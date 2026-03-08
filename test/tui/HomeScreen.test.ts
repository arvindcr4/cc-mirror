/**
 * HomeScreen Tests
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { render } from 'ink-testing-library';
import { HomeScreen } from '../../src/tui/screens/HomeScreen.js';
import { tick, send, KEYS } from '../helpers/index.js';

test('HomeScreen renders with logo and menu items', async () => {
  let _selectedValue = '';
  const app = render(
    React.createElement(HomeScreen, {
      onSelect: (value: string) => {
        _selectedValue = value;
      },
    })
  );

  const frame = app.lastFrame() || '';

  // Check logo is rendered (ASCII art contains block characters and MIRROR text)
  assert.ok(frame.includes('MIRROR') || frame.includes('██'), 'Logo should be rendered');

  // Check menu items
  assert.ok(frame.includes('Quick Setup'), 'Quick Setup menu item should be visible');
  assert.ok(frame.includes('New Variant'), 'New Variant menu item should be visible');
  assert.ok(frame.includes('Manage Variants'), 'Manage Variants menu item should be visible');
  assert.ok(frame.includes('Until next time'), 'Exit menu item should be visible');

  app.unmount();
});

test('HomeScreen arrow navigation moves selection', async () => {
  let selectedValue = '';
  const app = render(
    React.createElement(HomeScreen, {
      onSelect: (value: string) => {
        selectedValue = value;
      },
    })
  );

  await tick();

  // Press down to move to New Variant
  await send(app.stdin, KEYS.down);

  // Press enter to select
  await send(app.stdin, KEYS.enter);

  assert.equal(selectedValue, 'create', 'New Variant should be selected');

  app.unmount();
});

test('HomeScreen quick setup is first item and selectable', async () => {
  let selectedValue = '';
  const app = render(
    React.createElement(HomeScreen, {
      onSelect: (value: string) => {
        selectedValue = value;
      },
    })
  );

  await tick();

  // Press enter immediately (first item is Quick Setup)
  await send(app.stdin, KEYS.enter);

  assert.equal(selectedValue, 'quick', 'Quick Setup should be first item');

  app.unmount();
});

test('Menu wrap-around navigation works correctly', async () => {
  let selectedValue = '';
  const app = render(
    React.createElement(HomeScreen, {
      onSelect: (value: string) => {
        selectedValue = value;
      },
    })
  );

  await tick();

  // There are 8 menu items (index 0-7). Navigate down 8 times to wrap
  // from first (index 0) through last (index 7) and back to first (index 0).
  // Then press enter to verify wrap happened by checking the callback value.
  for (let i = 0; i < 8; i += 1) {
    await send(app.stdin, KEYS.down);
  }

  // After 8 down presses: 0->1->2->3->4->5->6->7->0 (wrapped to Quick Setup)
  await send(app.stdin, KEYS.enter);

  assert.equal(selectedValue, 'quick', 'Should wrap back to Quick Setup after navigating past last item');

  app.unmount();
});
