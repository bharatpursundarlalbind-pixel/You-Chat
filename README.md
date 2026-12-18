# YOU CHAT — Connect. Chat. Share.

Modern real-time messaging platform with private 1-to-1 conversations, permissioned group channels, validated file sharing, 9-category emoji picker, notifications, Light/Dark themes, and a dedicated Admin Console.

## Architecture & Security
- **Frontend**: React 19, TypeScript, Tailwind CSS v4, React Router, Lucide Icons
- **Authentication**: Firebase Authentication (Google Sign-In + Email/Password with Email Verification & Password Recovery)
- **Real-Time Database**: Cloud Firestore (Enterprise Edition) with live `onSnapshot` listeners
- **Security Rules**: Enforced in `firestore.rules` (PII isolation via `/profiles` and `/profilePrivate`, member-gated conversations & messages, immutable timestamps, strict field allowlists, and verified admin RBAC)

## Installation & Local Development
1. Install dependencies:
   ```bash
   npm install
   ```
2. Ensure `firebase-applet-config.json` is configured in the project root.
3. Start the development server on port 3000:
   ```bash
   npm run dev
   ```

## Enabling Email/Password Sign-In (Optional)
Google Sign-In works immediately out of the box. To also enable Email/Password registration and login in Firebase:
1. Open the Firebase Console for your project.
2. Navigate to **Authentication -> Sign-in method**.
3. Enable **Email/Password** and save.

## Building & Deploying
1. Lint TypeScript and security rules:
   ```bash
   npm run lint
   npx eslint firestore.rules
   ```
2. Build production bundle:
   ```bash
   npm run build
   ```
3. Deploy `firestore.rules` via Firebase CLI (`firebase deploy --only firestore:rules`) or AI Studio Firebase provisioning, then publish the application.
