import { useLayoutEffect, useRef, useState } from 'react'
import { ChevronDown, LocateFixed, Map, MapPin, Trash2 } from 'lucide-react'
import { PlacePicker } from './Maps'
import { localAddress, locate, native, preciseRange, validFix } from './lib/location'
import type { PhotoPlace } from './lib/model'
import { useApp } from './lib/store'
import { coordinateName } from './lib/uploadDraft'

type Props = {
  place?: PhotoPlace
  disabled: boolean
  onBusy: (busy: boolean) => void
  onChange: (place?: PhotoPlace, debounce?: boolean) => void
  onBlur: () => void
}

const cleanName = (text: string) => text.replace(/[\x00-\x1f\x7f]/g, ' ').slice(0, 80)

export function PhotoPlaceEditor({ place, disabled, onBusy, onChange, onBlur }: Props) {
  const { session, sharing, canAddPlace } = useApp()
  const [expanded, expand] = useState(!!place)
  const [map, showMap] = useState(false)
  const [progress, setProgress] = useState('')
  const [message, setMessage] = useState('')
  const operation = useRef(0)
  const busy = !!progress
  const coarse = place?.accuracy !== undefined && place.accuracy > preciseRange

  function cancel() {
    operation.current++
    setProgress('')
    onBusy(false)
  }

  // A late OS fix or lookup must never repopulate an abandoned or stale draft.
  useLayoutEffect(() => {
    if (disabled || !canAddPlace) {
      cancel()
      showMap(false)
    }
    return () => {
      operation.current++
    }
  }, [disabled, canAddPlace])

  async function find(source: 'gps' | 'lookup') {
    if (busy || disabled || !canAddPlace) return
    const id = ++operation.current
    const current = () => id === operation.current && !document.hidden
    setProgress(source === 'gps' ? '正在获取当前位置…' : '正在查询地名…')
    setMessage('')
    onBusy(true)
    showMap(false)
    try {
      if (source === 'gps') {
        const fix = await locate(true)
        if (!current()) return
        if (!validFix(fix)) throw Error('未获取到有效位置，请重试或在地图上选点。')
        const name = cleanName(await localAddress(fix))
        if (!current()) return
        const { latitude, longitude, accuracy } = fix
        onChange({ latitude, longitude, accuracy, name })
      } else if (place && sharing.geocoder && !coarse) {
        const name = cleanName(await sharing.controller.lookup(place.latitude, place.longitude))
        if (!current()) return
        if (!name.trim()) throw Error('没有匹配到地名，可手动填写。')
        onChange({ ...place, name })
      }
      expand(true)
    } catch (error) {
      if (current()) setMessage(error instanceof Error ? error.message : '暂时无法获取，请稍后再试。')
    } finally {
      if (id === operation.current) cancel()
    }
  }

  function remove() {
    cancel()
    setMessage('')
    showMap(false)
    expand(false)
    onChange(undefined)
  }

  if (!canAddPlace)
    return (
      <div className="photo-place">
        <small>
          {session && sharing.controller.secure
            ? '升级双人服务后可为照片打卡。'
            : '地点打卡需通过 HTTPS 使用。'}
          {place && '草稿含有地点，暂不能提交。'}
        </small>
        {place && (
          <button disabled={disabled} onClick={remove}>
            移除地点
          </button>
        )}
      </div>
    )

  return (
    <section className="photo-place" aria-label="照片打卡">
      <button
        className="photo-place-toggle"
        aria-label={place ? '编辑地点' : '添加地点'}
        aria-expanded={expanded}
        disabled={busy || disabled}
        onClick={() => expand(!expanded)}
      >
        <MapPin />
        <span>{place ? place.name.trim() || coordinateName(place) : '添加地点'}</span>
        <small>{place ? '已选点' : '可选'}</small>
        <ChevronDown />
      </button>
      {expanded && (
        <div className="photo-place-form">
          <small>
            {session
              ? '保存后，地点和坐标随照片保留在双人相册，另一半可见。'
              : '地点和坐标会随照片保留在本机相册。'}
            选点会存入本机草稿，不开启位置共享。
          </small>
          <small>
            当前位置只定位一次，补发旧照片可用地图选点。
            {native && '系统地图服务可能处理坐标以匹配地名。'}
            选点会向所选地图服务（OpenStreetMap 或 OpenFreeMap）请求浏览区域。
          </small>
          {busy ? (
            <div className="row between">
              <small role="status">{progress}</small>
              <button onClick={cancel}>取消查询</button>
            </div>
          ) : (
            <div className="row split">
              <button disabled={disabled} onClick={() => find('gps')}>
                <LocateFixed />
                使用当前位置
              </button>
              <button
                disabled={disabled}
                aria-expanded={map}
                onClick={() => {
                  setMessage('')
                  showMap(!map)
                }}
              >
                <Map />
                {map ? '收起地图' : '地图选点'}
              </button>
            </div>
          )}
          {map && !disabled && (
            <PlacePicker
              point={place}
              onPick={(latitude: number, longitude: number) => {
                if (
                  !Number.isFinite(latitude) ||
                  Math.abs(latitude) > 90 ||
                  !Number.isFinite(longitude) ||
                  Math.abs(longitude) > 180
                ) {
                  setMessage('打卡位置超出范围，请重新选择。')
                  return
                }
                onChange({ latitude, longitude, name: '' })
                setMessage('')
                showMap(false)
              }}
            />
          )}
          {message && (
            <small role="status" className="upload-caution">
              {message}
            </small>
          )}
          {place && (
            <>
              <label>
                地点名称
                <input
                  value={place.name}
                  aria-label="地点名称"
                  maxLength={80}
                  disabled={disabled || busy}
                  placeholder="给这里起个名字"
                  onBlur={onBlur}
                  onChange={(e) => onChange({ ...place, name: cleanName(e.target.value) }, true)}
                />
              </label>
              <small>
                {place.latitude.toFixed(6)}, {place.longitude.toFixed(6)}
                {place.accuracy !== undefined &&
                  ' · 精度约 ' + Math.max(1, Math.ceil(place.accuracy)) + ' 米'}
                {coarse && '。目前是大致位置，可在地图上重新选点。'}
              </small>
              {sharing.geocoder && !coarse && (
                <div className="photo-place-lookup">
                  <small>点击查询会将这个点的坐标通过服务器发送给腾讯地图，并替换当前地名。</small>
                  <button disabled={disabled || busy} onClick={() => find('lookup')}>
                    用腾讯地图查询地名
                  </button>
                </div>
              )}
              <button className="photo-place-remove" disabled={disabled || busy} onClick={remove}>
                <Trash2 />
                移除地点
              </button>
            </>
          )}
        </div>
      )}
    </section>
  )
}
