"""
Graph query endpoints.
Provides search, neighborhood, and path-finding functionality.
"""
import logging
import uuid
from typing import List, Optional
from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

from app.db import get_driver
from app.ws import get_manager

logger = logging.getLogger(__name__)

router = APIRouter()


class EntityResult(BaseModel):
    """Entity search result."""
    id: str
    name: str
    type: str
    aliases: List[str] = []


class NodeData(BaseModel):
    """Node data for graph visualization."""
    id: str
    name: str
    type: str
    degree: Optional[int] = None


class EdgeData(BaseModel):
    """Edge data for graph visualization."""
    from_id: str = Field(..., alias="from")
    to_id: str = Field(..., alias="to")
    predicate: str
    confidence: float
    created_at: str


class NeighborhoodResponse(BaseModel):
    """Response for neighborhood query."""
    nodes: List[NodeData]
    edges: List[EdgeData]


class PathResponse(BaseModel):
    """Response for path query."""
    path: List[str]
    length: int


@router.get("/search", response_model=List[EntityResult])
async def search_entities(q: str = Query(..., min_length=1)):
    """
    Search for entities by name.
    Returns list of matching Entity nodes.
    """
    try:
        driver = get_driver()
        query = """
        MATCH (e:Entity)
        WHERE toLower(e.name) CONTAINS toLower($search_term)
        RETURN e.id AS id, e.name AS name, e.type AS type, 
               COALESCE(e.aliases, []) AS aliases
        LIMIT 50
        """
        
        with driver.session() as session:
            result = session.run(query, search_term=q)
            entities = [
                EntityResult(
                    id=record["id"],
                    name=record["name"],
                    type=record["type"],
                    aliases=record["aliases"]
                )
                for record in result
            ]
        
        logger.info(f"Search for '{q}' returned {len(entities)} results")
        return entities
        
    except Exception as e:
        logger.error(f"Error searching entities: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/neighborhood", response_model=NeighborhoodResponse)
async def get_neighborhood(
    entity_id: str = Query(...),
    depth: int = Query(2, ge=1, le=3),
    limit: int = Query(300, ge=1, le=1000)
):
    """
    Get neighborhood subgraph around an entity.
    Returns nodes and edges within specified depth.
    """
    try:
        driver = get_driver()
        
        # Query for neighborhood
        query = """
        MATCH path = (start:Entity {id: $entity_id})-[:RELATED*1..""" + str(depth) + """]->(neighbor:Entity)
        WITH collect(DISTINCT start) + collect(DISTINCT neighbor) AS allNodes
        UNWIND allNodes AS node
        WITH DISTINCT node, allNodes
        LIMIT $limit
        WITH collect(node) AS nodes
        UNWIND nodes AS n
        WITH nodes, collect(DISTINCT {
            id: n.id, 
            name: n.name, 
            type: n.type,
            degree: COUNT { (n)-[:RELATED]-() }
        }) AS nodeList
        UNWIND nodes AS n1
        OPTIONAL MATCH (n1)-[r:RELATED]->(n2:Entity)
        WHERE n2 IN nodes
        WITH nodeList, r, n1, n2
        WHERE r IS NOT NULL
        RETURN 
            nodeList AS nodes,
            collect(DISTINCT {
                from: n1.id,
                to: n2.id,
                predicate: r.predicate,
                confidence: r.confidence,
                created_at: r.created_at
            }) AS edges
        """
        
        with driver.session() as session:
            result = session.run(query, entity_id=entity_id, limit=limit)
            record = result.single()
            
            if not record:
                return NeighborhoodResponse(nodes=[], edges=[])
            
            nodes = [NodeData(**n) for n in record["nodes"]]
            edges = [EdgeData(**e) for e in record["edges"]]
        
        logger.info(f"Neighborhood query returned {len(nodes)} nodes, {len(edges)} edges")
        return NeighborhoodResponse(nodes=nodes, edges=edges)
        
    except Exception as e:
        logger.error(f"Error getting neighborhood: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/path", response_model=PathResponse)
async def find_path(
    from_id: str = Query(..., alias="from"),
    to_id: str = Query(..., alias="to"),
    max_hops: int = Query(6, ge=1, le=10)
):
    """
    Find shortest path between two entities.
    Broadcasts signal_path event with the result.
    """
    try:
        driver = get_driver()
        
        query = """
        MATCH path = shortestPath(
            (start:Entity {id: $from_id})-[:RELATED*1..""" + str(max_hops) + """]->(end:Entity {id: $to_id})
        )
        RETURN [node IN nodes(path) | node.id] AS path
        """
        
        with driver.session() as session:
            result = session.run(query, from_id=from_id, to_id=to_id)
            record = result.single()
            
            if not record or not record["path"]:
                raise HTTPException(
                    status_code=404,
                    detail=f"No path found between {from_id} and {to_id}"
                )
            
            path = record["path"]
        
        # Broadcast signal_path event
        query_id = str(uuid.uuid4())
        manager = get_manager()
        await manager.send_signal_path(
            query_id=query_id,
            path=path,
            intensity=1.0
        )
        
        logger.info(f"Found path of length {len(path)} between {from_id} and {to_id}")
        return PathResponse(path=path, length=len(path))
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error finding path: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))
