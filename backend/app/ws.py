"""
WebSocket manager for real-time graph event broadcasting.
"""
import logging
import json
from typing import List, Dict, Any
from fastapi import APIRouter, WebSocket, WebSocketDisconnect

logger = logging.getLogger(__name__)

router = APIRouter()


class ConnectionManager:
    """Manages WebSocket connections and broadcasts events."""
    
    def __init__(self):
        self.active_connections: List[WebSocket] = []
    
    async def connect(self, websocket: WebSocket):
        """Accept and register a new WebSocket connection."""
        await websocket.accept()
        self.active_connections.append(websocket)
        logger.info(f"Client connected. Total connections: {len(self.active_connections)}")
    
    def disconnect(self, websocket: WebSocket):
        """Remove a WebSocket connection."""
        self.active_connections.remove(websocket)
        logger.info(f"Client disconnected. Total connections: {len(self.active_connections)}")
    
    async def broadcast(self, event: Dict[str, Any]):
        """Broadcast an event to all connected clients."""
        message = json.dumps(event)
        logger.debug(f"Broadcasting event: {event.get('type')}")
        
        disconnected = []
        for connection in self.active_connections:
            try:
                await connection.send_text(message)
            except Exception as e:
                logger.error(f"Error sending to client: {e}")
                disconnected.append(connection)
        
        # Clean up disconnected clients
        for connection in disconnected:
            if connection in self.active_connections:
                self.active_connections.remove(connection)
    
    async def send_node_added(self, node_id: str, name: str, entity_type: str):
        """Broadcast a node_added event."""
        event = {
            "type": "node_added",
            "node": {
                "id": node_id,
                "name": name,
                "entity_type": entity_type
            }
        }
        await self.broadcast(event)
    
    async def send_edge_added(
        self,
        from_id: str,
        to_id: str,
        predicate: str,
        confidence: float,
        created_at: str
    ):
        """Broadcast an edge_added event."""
        event = {
            "type": "edge_added",
            "edge": {
                "from": from_id,
                "to": to_id,
                "predicate": predicate,
                "confidence": confidence,
                "created_at": created_at
            }
        }
        await self.broadcast(event)
    
    async def send_signal_path(
        self,
        query_id: str,
        path: List[str],
        intensity: float
    ):
        """Broadcast a signal_path event."""
        event = {
            "type": "signal_path",
            "query_id": query_id,
            "path": path,
            "intensity": intensity
        }
        await self.broadcast(event)


# Global connection manager instance
manager = ConnectionManager()


@router.websocket("/ws/graph")
async def websocket_endpoint(websocket: WebSocket):
    """WebSocket endpoint for graph event streaming."""
    await manager.connect(websocket)
    try:
        while True:
            # Keep connection alive, listen for client messages if needed
            data = await websocket.receive_text()
            logger.debug(f"Received from client: {data}")
    except WebSocketDisconnect:
        manager.disconnect(websocket)
    except Exception as e:
        logger.error(f"WebSocket error: {e}")
        manager.disconnect(websocket)


def get_manager() -> ConnectionManager:
    """Get the global ConnectionManager instance."""
    return manager
