export type UiLanguage = 'en' | 'ja' | 'es' | 'fr' | 'de' | 'zh' | 'ko' | 'vi' | 'sw' | 'ar' | 'ki' | 'luo';

export const UI_LANGUAGES: { code: UiLanguage; name: string; flag: string }[] = [
  { code: 'en', name: 'English', flag: '🇺🇸' },
  { code: 'ja', name: 'Japanese (日本語)', flag: '🇯🇵' },
  { code: 'es', name: 'Spanish (Español)', flag: '🇪🇸' },
  { code: 'fr', name: 'French (Français)', flag: '🇫🇷' },
  { code: 'de', name: 'German (Deutsch)', flag: '🇩🇪' },
  { code: 'zh', name: 'Chinese (中文)', flag: '🇨🇳' },
  { code: 'ko', name: 'Korean (한국어)', flag: '🇰🇷' },
  { code: 'vi', name: 'Vietnamese (Tiếng Việt)', flag: '🇻🇳' },
  { code: 'sw', name: 'Kiswahili (Swahili)', flag: '🇰🇪' },
  { code: 'ar', name: 'Arabic (العربية)', flag: '🇸🇦' },
  { code: 'ki', name: 'Kikuyu (Gĩkũyũ)', flag: '🇰🇪' },
  { code: 'luo', name: 'Luo (Dholuo)', flag: '🇰🇪' },
];

export const TRANSLATIONS: Record<UiLanguage, Record<string, string>> = {
  en: {
    signInToFeedback: 'Sign in to submit feedback',
    signInWithGoogle: 'Sign in with Google',
    wasHelpful: 'Was this helpful?',
    submitFeedback: 'Submit Feedback',
    exportSummary: 'Export Summary',
    designedBy: 'Designed by',
    poweredBy: 'Powered by',
    footerTagline: 'Multilingual Meeting Summarizer',
    helpGuide: `### 🚀 Quick Start Guide

Welcome to the **Multilingual Meeting Summarizer**! Here is how to get the most out of it:

#### 1. Capture Your Meeting
*   **Voice Recording:** Click the **Mic** icon to start real-time transcription. We support multiple languages and can even auto-detect them!
*   **Pause & Resume:** Click the **Pause** icon to temporarily stop recording. The timer and transcription will pause until you resume.
*   **Import Audio:** Click the **Audio** icon to upload an existing audio file for transcription.
*   **Manual Entry:** You can also type or paste your meeting notes directly into the text area.

#### 2. Generate Summary
*   Select your **Target Language** from the dropdown.
*   Click **"Summarize Meeting"**. Our AI will analyze your notes and create a structured summary.

#### 3. Translation & Audio
*   **Translate:** Change the target language and click **"Translate Summary"**.
*   **Listen:** Click the **Play** icon to hear the summary spoken aloud. You can also download the audio file.

#### 4. Share & Export
*   **Share:** Click the **Share** icon to get a unique link to this summary.
*   **Export:** Download your summary as a **.txt** or **.md** file.
*   **Copy:** Quickly copy the summary to your clipboard.

#### 5. Offline Mode & App Install
*   **Offline Mode:** Toggle offline mode to use basic features without an internet connection.
*   **Install App:** Install this tool as a PWA on your device for quick access.

---
*Tip: Use Dark Mode (Moon icon) for a more comfortable experience in low-light environments.*`,
    howToUse: 'How to Use',
    goOnline: 'Go Online',
    goOffline: 'Go Offline',
    offlineBanner: 'You are currently offline',
    sharedTimes: 'Shared {count} times',
    subtitle: 'Turn your meetings into actionable insights, instantly.',
    liveSubtitles: 'Live Subtitles',
  },
  ja: {
    signInToFeedback: 'フィードバックを送信するにはログインしてください',
    signInWithGoogle: 'Googleでログイン',
    wasHelpful: 'お役に立ちましたか？',
    submitFeedback: 'フィードバックを送信',
    exportSummary: '要約をエクスポート',
    designedBy: 'デザイン：',
    poweredBy: '提供：',
    footerTagline: '多言語会議要約ツール',
    helpGuide: `### 🚀 クイックスタートガイド

**多言語会議要約ツール**へようこそ！使い方は以下の通りです：

#### 1. 会議内容の入力
*   **音声録音:** **マイク**アイコンをクリックして、リアルタイム文字起こしを開始します。複数の言語に対応しており、自動検出も可能です！
*   **一時停止と再開:** **一時停止**アイコンをクリックすると、録音を一時的に停止できます。再開するまでタイマーと文字起こしも一時停止します。
*   **音声のインポート:** **音声**アイコンをクリックして、既存の音声ファイルをアップロードし、文字起こしを行います。
*   **手動入力:** メモエリアに直接入力したり、貼り付けたりすることもできます。

#### 2. 要約の生成
*   ドロップダウンから**ターゲット言語**を選択します。
*   **「会議を要約する」**をクリックします。AIがメモを分析し、構造化された要約を作成します。

#### 3. 翻訳と音声
*   **翻訳:** ターゲット言語を変更して**「要約を翻訳」**をクリックします。
*   **音声読み上げ:** **再生**アイコンをクリックすると、要約が音声で読み上げられます。音声ファイルをダウンロードすることも可能です。

#### 4. 共有とエクスポート
*   **共有:** **共有**アイコンをクリックして、この要約のユニークなリンクを取得します。
*   **エクスポート:** 要約を**.txt**または**.md**ファイルとしてダウンロードします。
*   **コピー:** 要約をクリップボードに素早くコピーします。

#### 5. オフラインモードとアプリのインストール
*   **オフラインモード:** オフラインモードに切り替えると、インターネット接続なしで基本的な機能を使用できます。
*   **アプリのインストール:** このツールをPWAとしてデバイスにインストールすると、すばやくアクセスできます。

---
*ヒント: 暗い場所ではダークモード（月アイコン）を使用すると、より快適に利用できます。*`,
    howToUse: '使い方',
    goOnline: 'オンラインにする',
    goOffline: 'オフラインにする',
    offlineBanner: '現在オフラインです',
    sharedTimes: '{count}回共有されました',
    subtitle: '会議を瞬時に実用的なインサイトに変換します。',
    liveSubtitles: 'ライブ字幕',
  },
  // Add other languages as needed
  es: {
    helpGuide: `### 🚀 Guía de Inicio Rápido

¡Bienvenido al **Resumidor de Reuniones Multilingüe**! Así es como puedes sacarle el máximo provecho:

#### 1. Captura tu Reunión
*   **Grabación de Voz:** Haz clic en el icono del **Micrófono** para iniciar la transcripción en tiempo real. ¡Soportamos múltiples idiomas e incluso podemos detectarlos automáticamente!
*   **Pausar y Reanudar:** Haz clic en el icono de **Pausa** para detener temporalmente la grabación. El temporizador y la transcripción se pausarán hasta que reanudes.
*   **Importar Audio:** Haz clic en el icono de **Audio** para subir un archivo de audio existente para su transcripción.
*   **Entrada Manual:** También puedes escribir o pegar tus notas de reunión directamente en el área de texto.

#### 2. Generar Resumen
*   Selecciona tu **Idioma de Destino** en el menú desplegable.
*   Haz clic en **"Resumir Reunión"**. Nuestra IA analizará tus notas y creará un resumen estructurado.

#### 3. Traducción y Audio
*   **Traducir:** Cambia el idioma de destino y haz clic en **"Traducir Resumen"**.
*   **Escuchar:** Haz clic en el icono de **Reproducir** para escuchar el resumen en voz alta. También puedes descargar el archivo de audio.

#### 4. Compartir y Exportar
*   **Compartir:** Haz clic en el icono de **Compartir** para obtener un enlace único a este resumen.
*   **Exportar:** Descarga tu resumen como un archivo **.txt** o **.md**.
*   **Copiar:** Copia rápidamente el resumen a tu portapapeles.

#### 5. Modo Sin Conexión e Instalación de App
*   **Modo Sin Conexión:** Activa el modo sin conexión para usar funciones básicas sin conexión a internet.
*   **Instalar App:** Instala esta herramienta como PWA en tu dispositivo para un acceso rápido.

---
*Consejo: Usa el Modo Oscuro (icono de la Luna) para una experiencia más cómoda en entornos con poca luz.*`,
    howToUse: 'Cómo usar',
    sharedTimes: 'Compartido {count} veces',
    subtitle: 'Convierte tus reuniones en información procesable, al instante.',
    liveSubtitles: 'Subtítulos en vivo',
  },
  fr: {
    helpGuide: `### 🚀 Guide de Démarrage Rapide

Bienvenue dans le **Résumeur de Réunion Multilingue** ! Voici comment en tirer le meilleur parti :

#### 1. Capturez votre Réunion
*   **Enregistrement Vocal :** Cliquez sur l'icône **Micro** pour démarrer la transcription en temps réel. Nous prenons en charge plusieurs langues et pouvons même les détecter automatiquement !
*   **Mettre en Pause et Reprendre :** Cliquez sur l'icône **Pause** pour arrêter temporairement l'enregistrement. Le minuteur et la transcription seront mis en pause jusqu'à ce que vous repreniez.
*   **Importer de l'Audio :** Cliquez sur l'icône **Audio** pour télécharger un fichier audio existant pour la transcription.
*   **Saisie Manuelle :** Vous pouvez également taper ou coller vos notes de réunion directement dans la zone de texte.

#### 2. Générer un Résumé
*   Sélectionnez votre **Langue Cible** dans le menu déroulant.
*   Cliquez sur **"Résumer la Réunion"**. Notre IA analysera vos notes et créera un résumé structuré.

#### 3. Traduction et Audio
*   **Traduire :** Changez la langue cible et cliquez sur **"Traduire le Résumé"**.
*   **Écouter :** Cliquez sur l'icône **Lecture** pour entendre le résumé lu à haute voix. Vous pouvez également télécharger le fichier audio.

#### 4. Partager et Exporter
*   **Partager :** Cliquez sur l'icône **Partager** pour obtenir un lien unique vers ce résumé.
*   **Exporter :** Téléchargez votre résumé sous forme de fichier **.txt** ou **.md**.
*   **Copier :** Copiez rapidement le résumé dans votre presse-papiers.

#### 5. Mode Hors Ligne et Installation de l'App
*   **Mode Hors Ligne :** Activez le mode hors ligne pour utiliser les fonctionnalités de base sans connexion Internet.
*   **Installer l'App :** Installez cet outil en tant que PWA sur votre appareil pour un accès rapide.

---
*Conseil : Utilisez le mode sombre (icône Lune) pour une expérience plus confortable dans les environnements peu éclairés.*`,
    howToUse: 'Comment utiliser',
    sharedTimes: 'Partagé {count} fois',
    subtitle: 'Transformez vos réunions en informations exploitables, instantanément.',
    liveSubtitles: 'Sous-titres en direct',
  },
  de: {},
  zh: {},
  ko: {},
  vi: {},
  sw: {},
  ar: {},
  ki: {},
  luo: {},
};
