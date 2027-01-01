import { useLayoutEffect, useRef, useState } from 'react'
import { ChevronRight, CloudSun } from 'lucide-react'
import { skyNames, type Sky } from './lib/windowView'
import { findWeatherCities, readWindowWeather, type WeatherCity } from './lib/windowWeather'
import './window-weather.css'

type Props = { city: string; sky?: Sky; disabled: boolean; onChoose: (sky: Sky) => void }

export function WindowWeather({ city, disabled, ...props }: Props) {
  // A different city (including a change back to a previous one) needs a
  // fresh confirmation. Nothing is requested on mount or while typing.
  if (disabled || !city.trim()) return null
  return <WeatherLookup key={city} city={city.trim()} {...props} />
}

export default WindowWeather

function WeatherLookup({ city, sky, onChoose }: Omit<Props, 'disabled'>) {
  const [expanded, expand] = useState(false)
  const [cities, setCities] = useState<WeatherCity[]>([])
  const [message, say] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<Sky>()
  const task = useRef<AbortController | null>(null)
  const apply = useRef(onChoose)

  function stop() {
    task.current?.abort()
    task.current = null
  }
  function close() {
    stop()
    expand(false)
    setBusy(false)
    setCities([])
    say('')
  }
  useLayoutEffect(() => stop, [])
  useLayoutEffect(() => {
    apply.current = onChoose
  }, [onChoose])
  useLayoutEffect(() => {
    if (sky !== result) {
      close()
      setResult(undefined)
    }
  }, [sky])

  async function lookup(choice?: WeatherCity) {
    if (task.current) return
    const op = new AbortController()
    task.current = op
    setBusy(true)
    say(choice ? '正在查询天气…' : '正在查找城市…')
    try {
      if (!choice) {
        const found = await findWeatherCities(city, op.signal)
        if (op.signal.aborted) return
        setCities(found)
        say(found.length ? '选一座城市，将当前天气用于窗景。' : '未找到明确的城市，试试完整城市名或拼音。')
      } else {
        const next = await readWindowWeather(choice, op.signal)
        if (op.signal.aborted) return
        setResult(next)
        expand(false)
        setCities([])
        say('')
        apply.current(next)
      }
    } catch (error) {
      if (!op.signal.aborted) say(error instanceof Error ? error.message : '查询失败，可手动选天空。')
    } finally {
      if (task.current === op) {
        task.current = null
        setBusy(false)
      }
    }
  }

  return (
    <div className="window-weather">
      {!expanded ? (
        <div className="weather-line">
          {result && <small role="status">已选「{skyNames[result]}」，可以手动改选。</small>}
          <button type="button" onClick={() => expand(true)} aria-expanded={false}>
            <CloudSun />
            查天气
          </button>
        </div>
      ) : (
        <div className="weather-lookup">
          <small>
            查询时，Open-Meteo 将收到「{city}
            」和网络地址。选中城市后按市中心附近的天气估算，不读取手机定位。
          </small>
          {message && <small role="status">{message}</small>}
          {cities.length > 0 && (
            <div className="weather-cities" role="group" aria-label="选择天气城市">
              {cities.map((candidate) => (
                <button
                  key={candidate.title}
                  type="button"
                  disabled={busy}
                  onClick={() => lookup(candidate)}
                >
                  {candidate.title}
                  <ChevronRight />
                </button>
              ))}
            </div>
          )}
          <div className="weather-line">
            <button type="button" onClick={close}>
              取消查询
            </button>
            {!cities.length && (
              <button type="button" disabled={busy} onClick={() => lookup()}>
                查询城市
              </button>
            )}
          </div>
        </div>
      )}
      {(expanded || result) && (
        <small className="weather-credits">
          天气转为窗景 ·{' '}
          <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
            Open-Meteo
          </a>
          {' · '}
          <a href="https://www.geonames.org/" target="_blank" rel="noreferrer">
            GeoNames
          </a>
          {' · '}
          <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">
            CC BY 4.0
          </a>
        </small>
      )}
    </div>
  )
}
