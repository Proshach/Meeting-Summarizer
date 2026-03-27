importScripts('https://www.gstatic.com/firebasejs/9.22.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/9.22.0/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: "AIzaSyD5BO0LEhDUOCCk11W7F3LjYp-PpsvHo5Q",
  authDomain: "gen-lang-client-0286480129.firebaseapp.com",
  projectId: "gen-lang-client-0286480129",
  storageBucket: "gen-lang-client-0286480129.firebasestorage.app",
  messagingSenderId: "320050038889",
  appId: "1:320050038889:web:f8eda70e18ac4ea184baf8"
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  console.log('[firebase-messaging-sw.js] Received background message ', payload);
  const notificationTitle = payload.notification.title;
  const notificationOptions = {
    body: payload.notification.body,
    icon: '/logo.png'
  };

  self.registration.showNotification(notificationTitle, notificationOptions);
});
