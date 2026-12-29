// Settings ki talash: kaun si cheez kis safhe par hai. id us qatar ka hai jahan le jana hai.
export type Page = 'profile' | 'security' | 'privacy' | 'notify' | 'look' | 'storage' | 'report' | 'about';
export interface Place { page: Page; id: string; name: string; more: string }
/** Har setting, aur woh lafz jo log us ke liye likhte hain. */
export const PLACES: Place[] = [
  { page: 'profile', id: 'profile-form', name: 'Name', more: 'username' }, { page: 'profile', id: 'photo-pick', name: 'Photo', more: 'picture camera avatar' }, { page: 'profile', id: 'character-open', name: 'Character', more: 'avatar face hat colour' },
  { page: 'profile', id: 'birthday-open', name: 'Birthday', more: 'date party' }, { page: 'profile', id: 'profile-form', name: 'About', more: 'status bio' }, { page: 'profile', id: 'delete-open', name: 'Delete my account', more: 'remove close' },
  { page: 'security', id: 'password-open', name: 'Change password', more: 'forgot reset' }, { page: 'security', id: 'email-open', name: 'Email', more: 'mail address code forgot password' }, { page: 'security', id: 'lock-switch', name: 'App lock', more: 'pin code fingerprint face hello' },
  { page: 'security', id: 'devices', name: 'Logged-in devices', more: 'log out sessions phone computer' }, { page: 'security', id: 'my-log', name: 'What happened on your account', more: 'history logins activity' },
  { page: 'privacy', id: 'show-online', name: 'Online and last seen', more: 'hide status' }, { page: 'privacy', id: 'show-receipts', name: 'Read receipts', more: 'seen ticks blue hide' }, { page: 'privacy', id: 'show-typing', name: 'Typing', more: 'hide' }, { page: 'privacy', id: 'blocked', name: 'Blocked people', more: 'unblock block' },
  { page: 'notify', id: 'notifications', name: 'Notifications', more: 'alerts sound push test' },
  { page: 'look', id: 'appearance', name: 'Light or dark', more: 'theme mode night' }, { page: 'look', id: 'paints', name: 'Colours', more: 'theme color ocean forest grape rose clay' }, { page: 'look', id: 'text-size', name: 'Text size', more: 'font big small letters' },
  { page: 'look', id: 'list-size', name: 'Chat list', more: 'home screen large list compact' }, { page: 'look', id: 'stars', name: 'Stars at night', more: 'sky' }, { page: 'look', id: 'black', name: 'Pure black', more: 'amoled oled dark battery' }, { page: 'look', id: 'snow', name: 'Winter snow', more: 'snowfall' }, { page: 'look', id: 'buzz', name: 'Vibrate on touch', more: 'haptic vibration' },
  { page: 'storage', id: 'quota', name: 'Storage used', more: 'space full files' }, { page: 'storage', id: 'kept', name: 'Clear saved chats', more: 'cache offline device' }, { page: 'storage', id: 'kept-files', name: 'Clear saved photos and files', more: 'cache device' },
  { page: 'storage', id: 'photo-quality', name: 'Photo and video quality', more: 'hd compression size original' }, { page: 'storage', id: 'less-data', name: 'Use less data', more: 'internet mobile saver' }, { page: 'storage', id: 'auto-download', name: 'Download automatically', more: 'photos videos voice files' },
  { page: 'report', id: 'bug-form', name: 'Report a problem', more: 'bug broken not working error crash help support feedback contact screenshot' },
  { page: 'about', id: 'app-version', name: 'Version', more: 'about update new source code' },
];
