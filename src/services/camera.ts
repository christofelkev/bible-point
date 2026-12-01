export interface CameraDeviceInfo {
  deviceId: string
  label: string
}

/**
 * Lists connected video capture devices (DSLR HDMI capture cards, webcams, OBS Virtual Cam).
 * Requests a brief temporary video permission if labels are hidden by the browser/WebView.
 */
export async function listCameraDevices(): Promise<CameraDeviceInfo[]> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
    return []
  }

  let devices = await navigator.mediaDevices.enumerateDevices()
  let videoInputs = devices.filter((d) => d.kind === 'videoinput')

  const needsLabelUnlock =
    videoInputs.length === 0 || videoInputs.every((d) => !d.label.trim())

  if (needsLabelUnlock && navigator.mediaDevices.getUserMedia) {
    try {
      const tempStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
      for (const track of tempStream.getTracks()) {
        track.stop()
      }
      devices = await navigator.mediaDevices.enumerateDevices()
      videoInputs = devices.filter((d) => d.kind === 'videoinput')
    } catch {
      // Permission denied or no hardware attached; return whatever enumerateDevices found
    }
  }

  return videoInputs.map((d, index) => ({
    deviceId: d.deviceId,
    label: d.label.trim() || `Kamera ${index + 1}`,
  }))
}

/**
 * Opens a MediaStream for the requested capture device, falling back to matching
 * by device label or the system default camera if USB re-enumeration changed deviceId.
 */
export async function openCameraStream(
  deviceId: string,
  label?: string,
): Promise<MediaStream> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    throw new Error('Perangkat video input tidak didukung di lingkungan ini.')
  }

  const videoBase = { width: { ideal: 1920 }, height: { ideal: 1080 } }

  if (deviceId) {
    try {
      return await navigator.mediaDevices.getUserMedia({
        video: { ...videoBase, deviceId: { exact: deviceId } },
        audio: false,
      })
    } catch (err) {
      // Only fall back to label/default on constraint/missing-device errors;
      // surface permission or in-use errors directly unless label recovers a moved USB port.
      const name = err instanceof DOMException ? err.name : ''
      if (name !== 'OverconstrainedError' && name !== 'NotFoundError') {
        throw err
      }
    }
  }

  if (label) {
    const devices = await navigator.mediaDevices.enumerateDevices()
    const matched = devices.find((d) => d.kind === 'videoinput' && d.label === label)
    if (matched) {
      return navigator.mediaDevices.getUserMedia({
        video: { ...videoBase, deviceId: { exact: matched.deviceId } },
        audio: false,
      })
    }
  }

  return navigator.mediaDevices.getUserMedia({ video: videoBase, audio: false })
}
