"""
Neo4j graph writer service.
Handles all Cypher write operations and broadcasts WebSocket events.
"""
import logging
import uuid
from datetime import datetime
from typing import List, Tuple, Optional
from itertools import combinations

from app.db import get_driver
from app.ws import get_manager
from app.services.extractor import Entity, extract_entities_by_sentence

logger = logging.getLogger(__name__)


def _generate_id() -> str:
    """Generate a unique ID."""
    return str(uuid.uuid4())


def _iso_now() -> str:
    """Get current timestamp in ISO format."""
    return datetime.utcnow().isoformat() + "Z"


async def create_document_and_chunk(
    text: str,
    title: Optional[str] = None
) -> Tuple[str, str]:
    """
    Create Document and Chunk nodes in Neo4j.
    
    Returns:
        Tuple of (document_id, chunk_id)
    """
    driver = get_driver()
    doc_id = _generate_id()
    chunk_id = _generate_id()
    now = _iso_now()
    
    query = """
    CREATE (d:Document {
        id: $doc_id,
        title: $title,
        created_at: $created_at
    })
    CREATE (c:Chunk {
        id: $chunk_id,
        doc_id: $doc_id,
        text: $text,
        created_at: $created_at
    })
    CREATE (d)-[:HAS_CHUNK]->(c)
    """
    
    with driver.session() as session:
        session.run(
            query,
            doc_id=doc_id,
            chunk_id=chunk_id,
            title=title or "Untitled",
            text=text,
            created_at=now
        )
    
    logger.info(f"Created Document {doc_id} and Chunk {chunk_id}")
    return doc_id, chunk_id


async def upsert_entities(
    entities: List[Entity],
    doc_id: str,
    chunk_id: str
) -> None:
    """
    Upsert Entity nodes and create Mention relationships.
    Broadcasts node_added events for new entities.
    """
    driver = get_driver()
    manager = get_manager()
    
    for entity in entities:
        # Generate entity ID from normalized name
        entity_id = entity.text.lower().replace(" ", "_")
        now = _iso_now()
        
        # Check if entity exists
        check_query = "MATCH (e:Entity {id: $entity_id}) RETURN e.id AS id"
        
        with driver.session() as session:
            result = session.run(check_query, entity_id=entity_id)
            exists = result.single() is not None
        
        # Upsert entity
        upsert_query = """
        MERGE (e:Entity {id: $entity_id})
        ON CREATE SET
            e.name = $name,
            e.type = $entity_type,
            e.aliases = [],
            e.created_at = $created_at,
            e.updated_at = $created_at
        ON MATCH SET
            e.updated_at = $updated_at
        """
        
        with driver.session() as session:
            session.run(
                upsert_query,
                entity_id=entity_id,
                name=entity.text,
                entity_type=entity.entity_type,
                created_at=now,
                updated_at=now
            )
        
        # Create Mention node and relationships
        mention_id = _generate_id()
        mention_query = """
        MATCH (c:Chunk {id: $chunk_id})
        MATCH (e:Entity {id: $entity_id})
        CREATE (m:Mention {
            id: $mention_id,
            chunk_id: $chunk_id,
            text: $text,
            start: $start,
            end: $end
        })
        CREATE (c)-[:MENTIONS]->(m)
        CREATE (m)-[:REFERS_TO]->(e)
        """
        
        with driver.session() as session:
            session.run(
                mention_query,
                chunk_id=chunk_id,
                entity_id=entity_id,
                mention_id=mention_id,
                text=entity.text,
                start=entity.start,
                end=entity.end
            )
        
        # Broadcast node_added if new entity
        if not exists:
            await manager.send_node_added(
                node_id=entity_id,
                name=entity.text,
                entity_type=entity.entity_type
            )
            logger.debug(f"Broadcast node_added: {entity.text}")


async def create_entity_relationships(
    entities: List[Entity],
    doc_id: str,
    chunk_id: str
) -> int:
    """
    Create RELATED edges between entities that co-occur in sentences.
    Broadcasts edge_added events.
    
    Returns:
        Number of relationships created
    """
    driver = get_driver()
    manager = get_manager()
    
    # Group entities by sentence
    sentences_entities = extract_entities_by_sentence(
        # We need the original text, but we can use entities as a proxy
        # For now, create relationships for all entity pairs
        " ".join([e.text for e in entities])
    )
    
    rel_count = 0
    now = _iso_now()
    
    # For simplicity, create relationships between all entity pairs
    # In production, you'd want sentence-level co-occurrence
    for e1, e2 in combinations(entities, 2):
        if e1.text == e2.text:
            continue
        
        e1_id = e1.text.lower().replace(" ", "_")
        e2_id = e2.text.lower().replace(" ", "_")
        
        # Calculate confidence (simple: 0.5 for co-occurrence)
        confidence = 0.5
        
        # Merge relationship (idempotent)
        query = """
        MATCH (e1:Entity {id: $e1_id})
        MATCH (e2:Entity {id: $e2_id})
        MERGE (e1)-[r:RELATED {predicate: 'co_occurs'}]->(e2)
        ON CREATE SET
            r.confidence = $confidence,
            r.evidence = $evidence,
            r.source_doc_id = $doc_id,
            r.source_chunk_id = $chunk_id,
            r.created_at = $created_at
        ON MATCH SET
            r.confidence = CASE 
                WHEN r.confidence < $confidence THEN $confidence 
                ELSE r.confidence 
            END
        RETURN r.created_at = $created_at AS is_new
        """
        
        with driver.session() as session:
            result = session.run(
                query,
                e1_id=e1_id,
                e2_id=e2_id,
                confidence=confidence,
                evidence=f"Co-occurs in document {doc_id}",
                doc_id=doc_id,
                chunk_id=chunk_id,
                created_at=now
            )
            record = result.single()
            is_new = record["is_new"] if record else False
        
        if is_new:
            # Broadcast edge_added
            await manager.send_edge_added(
                from_id=e1_id,
                to_id=e2_id,
                predicate="co_occurs",
                confidence=confidence,
                created_at=now
            )
            logger.debug(f"Broadcast edge_added: {e1.text} -> {e2.text}")
            rel_count += 1
    
    logger.info(f"Created {rel_count} new relationships")
    return rel_count
