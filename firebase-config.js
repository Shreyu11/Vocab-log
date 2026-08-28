/* ==========================================================================
   FIREBASE CONFIGURATION — Vocab Log
   ==========================================================================

   SETUP INSTRUCTIONS (one-time, ~5 minutes):

   1. Go to https://console.firebase.google.com
      -> Click "Add project" -> Name it "vocab-log" -> Create project

   2. Enable Authentication:
      -> Build -> Authentication -> Get started
      -> Sign-in method tab -> Enable "Google" -> Save

   3. Enable Firestore:
      -> Build -> Firestore Database -> Create database
      -> "Start in production mode" -> Select a region -> Done

   4. Set Firestore Security Rules (Firestore -> Rules tab):

        rules_version = "2";
        service cloud.firestore {
          match /databases/{database}/documents {
            match /users/{userId}/words/{wordId} {
              allow read, write: if request.auth != null
                                 && request.auth.uid == userId;
            }
          }
        }

      -> Click "Publish"

   5. Register Web App and get config:
      -> Project Settings (gear icon) -> Your apps -> click Web (</>)
      -> App nickname: "Vocab Log Web" -> Register app
      -> Copy the firebaseConfig object -> paste it below

   6. Add authorized domains:
      -> Authentication -> Settings -> Authorized domains
      -> Add domain: localhost

   PASTE YOUR CONFIG BELOW (replace all placeholder values):
*/

const FIREBASE_CONFIG = {
  apiKey:            "AIzaSyC6ISJLaVl8-0X0pOGvgkJrXPu65UqgXAc",
  authDomain:        "vocab-log-a036e.firebaseapp.com",
  projectId:         "vocab-log-a036e",
  storageBucket:     "vocab-log-a036e.firebasestorage.app",
  messagingSenderId: "864588753744",
  appId:             "1:864588753744:web:1594f6fe2f8be8ef8ada55"
};
