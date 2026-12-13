import { registerRootComponent } from 'expo';

import App from './App';

// Release builds: drop debug logs. They slow the app a little and can put
// contact details into the phone's system log. Warnings and errors stay.
if (!__DEV__) {
  console.log = () => {};
  console.debug = () => {};
  console.info = () => {};
}

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
