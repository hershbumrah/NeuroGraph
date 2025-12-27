/**
 * WebSocket client for real-time graph events.
 */

const WS_URL = 'ws://localhost:8000/ws/graph'

type EventHandler = (event: any) => void
type ConnectionHandler = () => void

let socket: WebSocket | null = null
let reconnectTimeout: number | null = null
const RECONNECT_DELAY = 3000

export function connectWebSocket(
  onEvent: EventHandler,
  onConnect: ConnectionHandler,
  onDisconnect: ConnectionHandler
): WebSocket {
  if (socket?.readyState === WebSocket.OPEN) {
    return socket
  }

  console.log('Connecting to WebSocket:', WS_URL)
  socket = new WebSocket(WS_URL)

  socket.onopen = () => {
    console.log('WebSocket connected')
    onConnect()
    
    if (reconnectTimeout) {
      clearTimeout(reconnectTimeout)
      reconnectTimeout = null
    }
  }

  socket.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data)
      onEvent(data)
    } catch (error) {
      console.error('Error parsing WebSocket message:', error)
    }
  }

  socket.onerror = (error) => {
    console.error('WebSocket error:', error)
  }

  socket.onclose = () => {
    console.log('WebSocket disconnected')
    onDisconnect()
    
    // Auto-reconnect
    reconnectTimeout = window.setTimeout(() => {
      console.log('Attempting to reconnect...')
      connectWebSocket(onEvent, onConnect, onDisconnect)
    }, RECONNECT_DELAY)
  }

  return socket
}

export function sendMessage(message: any): void {
  if (socket?.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(message))
  } else {
    console.warn('WebSocket not connected')
  }
}

export function disconnect(): void {
  if (socket) {
    socket.close()
    socket = null
  }
  
  if (reconnectTimeout) {
    clearTimeout(reconnectTimeout)
    reconnectTimeout = null
  }
}
