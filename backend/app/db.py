"""
Neo4j database connection and lifecycle management.
"""
import logging
import os
from typing import Optional
from neo4j import GraphDatabase, Driver

logger = logging.getLogger(__name__)

_driver: Optional[Driver] = None


def get_neo4j_uri() -> str:
    """Get Neo4j URI from environment or use default."""
    return os.getenv("NEO4J_URI", "bolt://localhost:7687")


def get_neo4j_user() -> str:
    """Get Neo4j username from environment or use default."""
    return os.getenv("NEO4J_USER", "neo4j")


def get_neo4j_password() -> str:
    """Get Neo4j password from environment or use default."""
    return os.getenv("NEO4J_PASSWORD", "password")


def init_db() -> None:
    """Initialize Neo4j driver and create constraints/indexes."""
    global _driver
    
    uri = get_neo4j_uri()
    user = get_neo4j_user()
    password = get_neo4j_password()
    
    logger.info(f"Connecting to Neo4j at {uri}")
    _driver = GraphDatabase.driver(uri, auth=(user, password))
    
    # Verify connectivity
    _driver.verify_connectivity()
    logger.info("Neo4j connection established")
    
    # Create constraints and indexes
    _create_constraints()


def _create_constraints() -> None:
    """Create Neo4j constraints and indexes for the data model."""
    constraints = [
        "CREATE CONSTRAINT entity_id IF NOT EXISTS FOR (e:Entity) REQUIRE e.id IS UNIQUE",
        "CREATE CONSTRAINT document_id IF NOT EXISTS FOR (d:Document) REQUIRE d.id IS UNIQUE",
        "CREATE CONSTRAINT chunk_id IF NOT EXISTS FOR (c:Chunk) REQUIRE c.id IS UNIQUE",
        "CREATE CONSTRAINT mention_id IF NOT EXISTS FOR (m:Mention) REQUIRE m.id IS UNIQUE",
    ]
    
    indexes = [
        "CREATE INDEX entity_name IF NOT EXISTS FOR (e:Entity) ON (e.name)",
        "CREATE INDEX entity_type IF NOT EXISTS FOR (e:Entity) ON (e.type)",
    ]
    
    with _driver.session() as session:
        for constraint in constraints:
            try:
                session.run(constraint)
                logger.info(f"Created constraint: {constraint.split()[2]}")
            except Exception as e:
                logger.debug(f"Constraint already exists or error: {e}")
        
        for index in indexes:
            try:
                session.run(index)
                logger.info(f"Created index: {index.split()[2]}")
            except Exception as e:
                logger.debug(f"Index already exists or error: {e}")


def get_driver() -> Driver:
    """Get the Neo4j driver instance."""
    if _driver is None:
        raise RuntimeError("Database not initialized. Call init_db() first.")
    return _driver


def close_db() -> None:
    """Close the Neo4j driver connection."""
    global _driver
    if _driver is not None:
        _driver.close()
        logger.info("Neo4j connection closed")
        _driver = None
