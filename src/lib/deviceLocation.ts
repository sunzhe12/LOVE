import { Capacitor, registerPlugin } from '@capacitor/core'

type Fix = {
  latitude: number
  longitude: number
  accuracy: number
  capturedAt: number
}

export const location = registerPlugin<{
  startAuto(options: {
    base: string
    token: string
    version: string
    remainingMs: number
    address: boolean
  }): Promise<void>
  stopAuto(options: { version: string }): Promise<void>
  autoStatus(options: { version: string }): Promise<{ running: boolean; stopped: boolean }>
  locate(options: { interactive: boolean }): Promise<Fix>
  reverse(options: { latitude: number; longitude: number }): Promise<{ address: string }>
}>('HeartnestLocation')

export async function locateDevice(interactive: boolean): Promise<Fix> {
  if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable('HeartnestLocation'))
    throw Error('当前安装包不支持定位，请更新应用')
  try {
    return await location.locate({ interactive })
  } catch (error) {
    const code = (error as { code?: string } | undefined)?.code
    if (code === 'denied') {
      throw Object.assign(Error('未获得定位权限，请在系统设置中允许使用应用时定位'), { code })
    }
    if (code === 'background') throw Error('请回到应用前台后再定位')
    if (code === 'timeout') throw Error('定位超时，请到信号更好的地方重试')
    throw Error('无法获取位置，请检查系统定位服务后重试')
  }
}

export async function deviceAddress(latitude: number, longitude: number): Promise<string> {
  if (!Capacitor.isNativePlatform()) return ''
  try {
    const { address } = await location.reverse({ latitude, longitude })
    return address.replace(/\s+/g, ' ').trim()
  } catch {
    // Some devices have no geocoder. Never fabricate an address or contact another service here.
    return ''
  }
}
