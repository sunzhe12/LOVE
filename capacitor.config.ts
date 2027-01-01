import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'app.heartnest.couple',
  appName: '恋屿',
  webDir: 'dist',
  loggingBehavior: 'none',
  appendUserAgent: 'Heartnest/0.2.10 (+https://github.com/sunzhe12/LOVE)',
  backgroundColor: '#faf9f6',
  ios: { contentInset: 'never' },
}
export default config
