/**
 * Firebase Configuration
 * 
 * TODO: Replace the placeholders below with your actual Firebase project config.
 * You can get these from the Firebase Console: Project Settings > General > Your Apps > Web App
 */
const firebaseConfig = {
    apiKey: "YOUR_API_KEY",
    authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
    projectId: "YOUR_PROJECT_ID",
    storageBucket: "YOUR_PROJECT_ID.firebasestorage.app",
    messagingSenderId: "YOUR_SENDER_ID",
    appId: "YOUR_APP_ID"
};

// Export config so it can be used in main.js
// Note: Since we are using basic script tags (no modules yet), we just define a global variable
// or we can initialize it right here if we change the architecture to modules.
// For simplicity with the current setup, we will attach it to window or use ES modules if index.html supports it.

// Let's use ES modules in index.html for modern best practices.
export { firebaseConfig };
